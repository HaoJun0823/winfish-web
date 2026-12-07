// Win32-width CPU fixture. Hardware endpoints record requests only.
#include "Common.h"
#include "Color.h"
#include "Rect.h"
#include <iostream>
#include <memory>
#include <cassert>
#include <iomanip>
using namespace Sexy;
namespace Sexy {
using DWORD=uint32_t;using ushort=uint16_t;using HRESULT=int;
const ulong MEMORYCHECK_ID=0x4beefade;
#define OPTIMIZE_SOFTWARE_DRAWING
#define DBG_ASSERTE(x) assert(x)
#define ZeroMemory(p,n) memset(p,0,n)
bool gOptimizeSoftwareDrawing=true;
const int DDBLT_WAIT=1,DDBLT_KEYSRC=2,DDLOCK_SURFACEMEMORYPTR=4,DDLOCK_WAIT=8,DD_OK=0;
struct DDBLTFX{unsigned dwSize;};
class NativeDisplay;
class DDImage;
class Image{
 public:
 int mWidth=0,mHeight=0;bool mDrawn=false;
 virtual ~Image()=default;
 int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}
 virtual void Blt(Image*,int,int,const Rect&,const Color&,int){}
 virtual void BltMirror(Image*,int,int,const Rect&,const Color&,int);
 virtual void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){assert(false);}
};
int memoryCalls=0,hardwareCalls=0,d3dCalls=0,hardwareFlags=0;
class MemoryImage:public Image{
 public:
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr,*mRLAdditiveData=nullptr;
 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mIsVolatile=false;
 int mBitsChangedCount=0;
 ~MemoryImage()override{delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;delete[]mRLAdditiveData;}
 void BitsChanged();void CommitBits();void DeleteNativeData();void DeleteSWBuffers();
 void*GetNativeAlphaData(NativeDisplay*);uchar*GetRLAlphaData();uchar*GetRLAdditiveData(NativeDisplay*);
 ulong*GetBits(){assert(mBits&&!mColorTable);return mBits;}
 ulong pixel(int i){return mColorTable?mColorTable[mColorIndices[i]]:mBits[i];}
 // Used only by the route matrix. Pixel oracle never uses this endpoint.
 void Blt(Image*,int,int,const Rect&,const Color&,int)override{memoryCalls++;}
 void set(const std::vector<ulong>&v,int w,int h,bool indexed,bool commit){
  delete[]mBits;delete[]mColorTable;delete[]mColorIndices;mBits=nullptr;mColorTable=nullptr;mColorIndices=nullptr;
  mWidth=w;mHeight=h;assert((int)v.size()==w*h);
  if(indexed){
   mColorTable=new ulong[256];mColorIndices=new uchar[w*h];std::map<ulong,int>dict;int n=0;
   for(int i=0;i<w*h;i++){
    if(!dict.count(v[i])){assert(n<256);dict[v[i]]=n;mColorTable[n++]=v[i];}
    mColorIndices[i]=dict[v[i]];
   }
   // Defined unused slots do not introduce extra alpha classes.
   for(int i=n;i<256;i++)mColorTable[i]=v[0];
  }else{
   mBits=new ulong[w*h+1];std::copy(v.begin(),v.end(),mBits);mBits[w*h]=MEMORYCHECK_ID;
  }
  BitsChanged();if(commit)CommitBits();
 }
};
struct Surface{
 int Blt(RECT*,Surface*,RECT*,DWORD flags,DDBLTFX*){hardwareCalls++;hardwareFlags=flags;return DD_OK;}
 void Unlock(void*){}
 int Lock(void*,void*,int,void*){return DD_OK;}
};
using LPDIRECTDRAWSURFACE=Surface*;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct LockedDesc{void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
struct D3DStub{
 std::vector<int>mTransformStack;
 void Blt(Image*,int,int,const Rect&,const Color&,int){d3dCalls++;}
 void BltMirror(Image*,int,int,const Rect&,const Color&,int){d3dCalls++;}
};
class NativeDisplay{
 public:
 bool mIs3D=false;Surface draw;Surface*mDrawSurface=&draw;
 DDImage*mNewCursorAreaImage=nullptr,*mOldCursorAreaImage=nullptr;D3DStub d3d;D3DStub*mD3DInterface=&d3d;
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 ulong mRedMask,mGreenMask,mBlueMask;
 int mRedAddTable[511],mGreenAddTable[511],mBlueAddTable[511];
 void format(int f){
  mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  for(int i=0;i<511;i++){mRedAddTable[i]=min(i,(1<<mRedBits)-1);mGreenAddTable[i]=min(i,(1<<mGreenBits)-1);mBlueAddTable[i]=min(i,(1<<mBlueBits)-1);}
 }
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;Surface backing;Surface*mSurface=nullptr;
 bool mNoLock=false,mVideoMemory=false,mFirstPixelTrans=false,mDrawToBits=false;
 int mLockCount=0,locks=0,unlocks=0,cleanup=0;
 LockedDesc mLockedSurfaceDesc{};
 explicit DDImage(NativeDisplay*d):mDDInterface(d){}
 static bool Check3D(Image*);static bool Check3D(DDImage*);
 Surface*GetSurface(){return mSurface?mSurface:&backing;}
 bool LockSurface(){assert(mLockedSurfaceDesc.lpSurface);locks++;mLockCount++;return true;}
 void UnlockSurface(){unlocks++;assert(mLockCount>0);mLockCount--;}
 void DeleteAllNonSurfaceData(){cleanup++;}
 void NormalBlt(Image*,int,int,const Rect&,const Color&);
 void AdditiveBlt(Image*,int,int,const Rect&,const Color&);
 void NormalBltMirror(Image*,int,int,const Rect&,const Color&);
 void AdditiveBltMirror(Image*,int,int,const Rect&,const Color&);
 void Blt(Image*,int,int,const Rect&,const Color&,int)override;
 void BltMirror(Image*,int,int,const Rect&,const Color&,int)override;
};
class Graphics{
 public:
 enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage;Rect mClipRect;int mTransX=0,mTransY=0,mDrawMode=0,mScaleOrigX=0,mScaleOrigY=0;
 double mScaleX=1,mScaleY=1;bool mColorizeImages=true,mFastStretch=false;Color mColor;
 Graphics(Image*d):mDestImage(d),mClipRect(0,0,d->mWidth,d->mHeight){}
 void DrawImage(Image*,int,int,const Rect&);
 void DrawImageMirror(Image*,int,int,const Rect&,bool);
};
}
#include "extracted-blt.inc"
uint32_t pixel(int i,int v,int seed){
 int k=v==0?i%6:v==1?i%7:v==2?i%5:v==3?i%3:v==4?i%4:i%2;
 unsigned a=v==1?255:v==2?((k+seed)%2?255:0):v==3?0:v==4?1:v==5?255:std::vector<int>{0,1,127,128,254,255}[(k+seed)%6];
 uint32_t rgb=(uint32_t(k)*2654435761u+uint32_t(seed)*0x123456u)&0xffffffu;
 if(v==5)rgb=k?0:0xffffff;
 if(v==4)rgb=k?0xffffff:0x10203;
 return (a<<24)|rgb;
}
std::vector<uint32_t> pixels(int w,int h,int v,int seed){std::vector<uint32_t>out;for(int i=0;i<w*h;i++)out.push_back(pixel(i,v,seed));return out;}
template<class T>void arr(const std::vector<T>&v){std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<uint32_t(v[i]);}std::cout<<"]";}
void state(MemoryImage&s){
 std::cout<<"["<<int(s.mBitsChanged)<<","<<int(s.mHasTrans)<<","<<int(s.mHasAlpha)<<","<<int(s.mNativeAlphaData!=nullptr)<<","<<int(s.mRLAlphaData!=nullptr)<<","<<int(s.mRLAdditiveData!=nullptr)<<"]";
}
void caches(MemoryImage&s,NativeDisplay&d){
 std::cout<<",\"native\":";auto*a=(uint32_t*)s.GetNativeAlphaData(&d);std::vector<uint32_t>n;for(int i=0;i<s.mWidth*s.mHeight;i++)n.push_back(s.mColorTable?a[s.mColorIndices[i]]:a[i]);arr(n);
 std::cout<<",\"rlAlpha\":";auto*r=s.GetRLAlphaData();arr(std::vector<uint8_t>(r,r+s.mWidth*s.mHeight));
 std::cout<<",\"rlAdditive\":";r=s.GetRLAdditiveData(&d);arr(std::vector<uint8_t>(r,r+s.mWidth*s.mHeight));
}
std::string route(MemoryImage*s,DDImage&d,int mode){
 if(hardwareCalls)return "hardware";if(d3dCalls)return "d3d";if(memoryCalls)return "memory";
 if(!s)return "none";if(!d.locks)return d.cleanup&&d.mNoLock?"no-lock":"none";
 if(s->mRLAdditiveData)return "additive";if(s->mRLAlphaData)return "alpha";if(s->mNativeAlphaData)return "fast-no-alpha";return "volatile";
}
int main(){
 char kind;int id;
 while(std::cin>>kind>>id){
  memoryCalls=hardwareCalls=d3dCalls=hardwareFlags=0;
  NativeDisplay display;
  std::cout<<"{\"case\":"<<id;
  if(kind=='B'){
   int fmt,mirror,mode,vol,pal,variant,forced,W,H,sx,sy,sw,sh,DW,DH,x,y,cx,cy,cw,ch,tx,ty,r,g,b,a;
   std::cin>>fmt>>mirror>>mode>>vol>>pal>>variant>>forced>>W>>H>>sx>>sy>>sw>>sh>>DW>>DH>>x>>y>>cx>>cy>>cw>>ch>>tx>>ty>>r>>g>>b>>a;
   display.format(fmt);MemoryImage src;src.set(pixels(W,H,variant,11),W,H,pal,true);src.mIsVolatile=vol;
   if(forced>=0){src.mForcedMode=true;src.mHasTrans=forced&1;src.mHasAlpha=forced&2;}
   DDImage dst(&display);dst.mWidth=DW;dst.mHeight=DH;dst.mForcedMode=true;
   int pitch=DW+3;std::vector<uint16_t>w16;std::vector<uint32_t>w32;
   for(int i=0;i<pitch*DH;i++){uint32_t v=i%pitch>=DW?0x5aa55aa5:pixel(i,0,37);if(fmt==2)w32.push_back(v);else w16.push_back(v);}
   dst.mLockedSurfaceDesc={fmt==2?(void*)w32.data():(void*)w16.data(),pitch*(fmt==2?4:2),{fmt==2?32:16,display.mRedMask,display.mGreenMask,display.mBlueMask}};
   Graphics gph(&dst);gph.mTransX=tx;gph.mTransY=ty;gph.mClipRect=Rect(cx,cy,cw,ch);gph.mColor=Color(r,g,b,a);gph.mDrawMode=mode;
   Rect sr(sx,sy,sw,sh);
   if(mirror)gph.DrawImageMirror(&src,x,y,sr,true);else gph.DrawImage(&src,x,y,sr);
   assert(!memoryCalls&&!hardwareCalls&&!d3dCalls&&dst.mLockCount==0);
   std::cout<<",\"route\":\""<<route(&src,dst,mode)<<"\",\"state\":";state(src);
   std::cout<<",\"bits\":";arr(fmt==2?w32:std::vector<uint32_t>(w16.begin(),w16.end()));
   caches(src,display);
  }else if(kind=='C'){
   int fmt,pal,variant,forced,W,H;
   std::cin>>fmt>>pal>>variant>>forced>>W>>H;display.format(fmt);
   MemoryImage src;src.set(pixels(W,H,variant,11),W,H,pal,true);
   if(forced>=0){src.mForcedMode=true;src.mHasTrans=forced&1;src.mHasAlpha=forced&2;}
   std::cout<<",\"steps\":[";
   for(int step=0;step<5;step++){
    if(step==1)src.DeleteNativeData();
    if(step==2){display.format((fmt+1)%3);src.DeleteNativeData();}
    if(step==3)src.set(pixels(W,H,(variant+1)%6,21),W,H,pal,false);
    if(step==4)src.DeleteSWBuffers();
    if(step)std::cout<<",";
    std::cout<<"{\"before\":";state(src);caches(src,display);std::cout<<",\"after\":";state(src);
    // Exercise a real cached-source redraw after each lifecycle step,
    // including format change, new pixels and forced source alpha flags.
    int f=step<2?fmt:(fmt+1)%3,pitch=7;
    DDImage dst(&display);dst.mWidth=5;dst.mHeight=2;dst.mForcedMode=true;
    std::vector<uint16_t>w16;std::vector<uint32_t>w32;
    for(int i=0;i<14;i++){uint32_t v=i%pitch>=5?0x5aa55aa5:pixel(i,0,37);if(f==2)w32.push_back(v);else w16.push_back(uint16_t(v));}
    dst.mLockedSurfaceDesc={f==2?(void*)w32.data():(void*)w16.data(),pitch*(f==2?4:2),{f==2?32:16,display.mRedMask,display.mGreenMask,display.mBlueMask}};
    Graphics g(&dst);g.mColor=Color(101,151,211,173);Rect rect(std::max(0,W-3),0,std::min(3,W),2);
    g.DrawImageMirror(&src,1,0,rect,true);g.mDrawMode=1;g.mColor=Color::White;g.DrawImage(&src,0,0,rect);
    assert(dst.mLockCount==0);
    std::cout<<",\"redraw\":";arr(f==2?w32:std::vector<uint32_t>(w16.begin(),w16.end()));
    std::cout<<"}";
   }
   std::cout<<"]";
  }else if(kind=='R'){
   int fmt,mirror,mode,white,is3d,screen,cursor,transform,drawbits,ta,tt,first,nolock,tvideo,sk,ssurface,svideo,vol,stored,variant;
   std::cin>>fmt>>mirror>>mode>>white>>is3d>>screen>>cursor>>transform>>drawbits>>ta>>tt>>first>>nolock>>tvideo>>sk>>ssurface>>svideo>>vol>>stored>>variant;
   display.format(fmt);display.mIs3D=is3d;
   if(!transform)display.d3d.mTransformStack.push_back(1);
   MemoryImage mem;DDImage ddi(&display);Image other;MemoryImage*src=sk==0?&mem:sk==1?&ddi:nullptr;
   Image*source=src?(Image*)src:&other;
   source->mWidth=2;source->mHeight=2;
   if(src){src->set(pixels(2,2,variant,11),2,2,false,true);src->mIsVolatile=vol;src->mHasAlpha=stored;src->mHasTrans=variant%2;src->mBitsChanged=true;}
   ddi.mSurface=ssurface?&ddi.backing:nullptr;ddi.mVideoMemory=svideo;
   DDImage dst(&display);dst.mWidth=2;dst.mHeight=2;dst.mForcedMode=true;dst.mHasAlpha=ta;dst.mHasTrans=tt;dst.mFirstPixelTrans=first;dst.mDrawToBits=drawbits;dst.mNoLock=nolock;dst.mVideoMemory=tvideo;
   dst.mSurface=screen?display.mDrawSurface:&dst.backing;if(cursor)display.mNewCursorAreaImage=&dst;
   std::vector<uint32_t>out(4,0xff876543);dst.mLockedSurfaceDesc={out.data(),8,{32,display.mRedMask,display.mGreenMask,display.mBlueMask}};
   // Route matrix uses 32-bit target; it records actual endpoints.
   Color col=white?Color::White:Color(99,151,231,127);
   if(mirror)dst.BltMirror(source,0,0,Rect(0,0,2,2),col,mode);else dst.Blt(source,0,0,Rect(0,0,2,2),col,mode);
   assert(dst.mLockCount==0);
   std::cout<<",\"route\":\""<<route(src,dst,mode)<<"\",\"hardware\":";
   if(hardwareCalls)std::cout<<"{\"wait\":"<<((hardwareFlags&DDBLT_WAIT)?"true":"false")<<",\"colorKey\":"<<((hardwareFlags&DDBLT_KEYSRC)?"true":"false")<<"}";else std::cout<<"null";
  }else assert(false);
  std::cout<<"}\n";
 }
}
