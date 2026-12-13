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
 virtual void StretchBltMirror(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){assert(false);}
};
int memoryCalls=0,hardwareCalls=0,d3dCalls=0,hardwareFlags=0;
static unsigned padding=0;
class MemoryImage:public Image{
 public:
 void*mApp=nullptr;MemoryImage(void*a=nullptr):mApp(a){}
 void Create(int,int);
 static bool StretchBltClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);
 static bool StretchBltMirrorClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);
 void SlowStretchBlt(Image*,const Rect&,const FRect&,const Color&,int);
 void FastStretchBlt(Image*,const Rect&,const FRect&,const Color&,int);
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr,*mRLAdditiveData=nullptr;
 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mIsVolatile=false;
 int mBitsChangedCount=0;
 ~MemoryImage()override{delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;delete[]mRLAdditiveData;}
 void BitsChanged();void CommitBits();void DeleteNativeData();void DeleteSWBuffers();
 void*GetNativeAlphaData(NativeDisplay*);uchar*GetRLAlphaData();uchar*GetRLAdditiveData(NativeDisplay*);
 ulong*GetBits(){
  assert(!mColorTable);
  if(!mBits){int n=mWidth*mHeight;mBits=new ulong[n+4096];std::fill(mBits,mBits+n,0);mBits[n]=MEMORYCHECK_ID;std::fill(mBits+n+1,mBits+n+4096,padding);}
  return mBits;
 }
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
   mBits=new ulong[w*h+4096];std::copy(v.begin(),v.end(),mBits);mBits[w*h]=MEMORYCHECK_ID;std::fill(mBits+w*h+1,mBits+w*h+4096,padding);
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
 void StretchBlt(Image*,const Rect&,const Rect&,const Rect*,const Color&,int,bool,bool=false){assert(false);}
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
 void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool)override;
 void StretchBltMirror(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool)override;
};
class Graphics{
 public:
 enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage;Rect mClipRect;int mTransX=0,mTransY=0,mDrawMode=0,mScaleOrigX=0,mScaleOrigY=0;
 double mScaleX=1,mScaleY=1;bool mColorizeImages=true,mFastStretch=false;Color mColor;
 Graphics(Image*d):mDestImage(d),mClipRect(0,0,d->mWidth,d->mHeight){}
 void DrawImage(Image*,int,int,const Rect&);
 void DrawImageMirror(Image*,int,int,const Rect&,bool);
 void DrawImage(Image*,const Rect&,const Rect&);
 void DrawImageMirror(Image*,const Rect&,const Rect&,bool);
};
}
#include "extracted-renderer.inc"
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


int main(int argc,char**argv){
 assert(argc==2);padding=atoi(argv[1])?0xabcdefa1:0;
 int id,fmt,W,H,DW,DH,sx,sy,sw,sh,x,y,dw,dh,cx,cy,cw,ch,r,g,b,a,mode;
 while(std::cin>>id>>fmt>>W>>H>>DW>>DH>>sx>>sy>>sw>>sh>>x>>y>>dw>>dh>>cx>>cy>>cw>>ch>>r>>g>>b>>a>>mode){
  std::vector<uint32_t>bits(W*H);for(auto&q:bits)std::cin>>q;
  NativeDisplay display;display.format(fmt);
  MemoryImage src;src.set(bits,W,H,false,true);
  DDImage dst(&display);dst.mWidth=DW;dst.mHeight=DH;dst.mForcedMode=true;
  std::vector<uint16_t>w16(DW*DH);std::vector<uint32_t>w32(DW*DH);
  dst.mLockedSurfaceDesc={fmt==2?(void*)w32.data():(void*)w16.data(),DW*(fmt==2?4:2),{fmt==2?32:16,display.mRedMask,display.mGreenMask,display.mBlueMask}};
  Graphics gph(&dst);gph.mColor=Color(r,g,b,a);gph.mDrawMode=mode;gph.mFastStretch=false;gph.mClipRect=Rect(cx,cy,cw,ch);
  Rect sr(sx,sy,sw,sh),dr(x,y,dw,dh),dr2;FRect sr2;
  bool ok=MemoryImage::StretchBltClipHelper(sr,gph.mClipRect,dr,sr2,dr2);
  std::cout<<"{\"case\":"<<id<<",\"temp\":";
  if(ok){
   MemoryImage temp;temp.Create(dr2.mWidth,dr2.mHeight);temp.SlowStretchBlt(&src,Rect(0,0,dr2.mWidth,dr2.mHeight),sr2,gph.mColor,0);
   arr(std::vector<uint32_t>(temp.GetBits(),temp.GetBits()+dr2.mWidth*dr2.mHeight));
   assert(temp.GetBits()[dr2.mWidth*dr2.mHeight]==MEMORYCHECK_ID);
  }else std::cout<<"null";
  gph.DrawImage(&src,dr,sr);
  assert(dst.mLockCount==0&&src.mBits[W*H]==MEMORYCHECK_ID);
  assert(!memoryCalls&&!hardwareCalls&&!d3dCalls);
  std::cout<<",\"bits\":";arr(fmt==2?w32:std::vector<uint32_t>(w16.begin(),w16.end()));std::cout<<"}\n";
 }
}
