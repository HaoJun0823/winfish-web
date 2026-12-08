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
struct App;extern App*gSexyAppBase;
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
 App*mApp=nullptr;bool mPurgeBits=false,mWantPal=false;void*mD3DData=nullptr;
 void PurgeBits();void ReInit();void SetBits(ulong*,int,int,bool);bool Palletize(){assert(false);return false;}
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr,*mRLAdditiveData=nullptr;
 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mIsVolatile=false;
 int mBitsChangedCount=0;
 ~MemoryImage()override{delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;delete[]mRLAdditiveData;}
 void BitsChanged();void CommitBits();void DeleteNativeData();void DeleteSWBuffers();
 void*GetNativeAlphaData(NativeDisplay*);uchar*GetRLAlphaData();uchar*GetRLAdditiveData(NativeDisplay*);
 ulong*GetBits();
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
 bool RecoverBits(MemoryImage*){assert(false);return false;}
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
struct App{NativeDisplay*mDDInterface;bool Is3DAccelerated(){return false;}};
App*gSexyAppBase=nullptr;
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
#include "extracted-cache.inc"
uint32_t pixel(int i,int v,int seed){
 if(v==6)return i%2?0x80ff7f3fu:0x00c86432u;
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

void life(MemoryImage&s){
 std::cout<<"["<<int(s.mBitsChanged)<<","<<int(s.mHasTrans)<<","<<int(s.mHasAlpha)<<","<<int(s.mBits!=nullptr)<<","<<int(s.mNativeAlphaData!=nullptr)<<","<<int(s.mRLAlphaData!=nullptr)<<","<<int(s.mRLAdditiveData!=nullptr)<<","<<int(s.mPurgeBits)<<"]";
}
int main(){
 int id,fmt,v,W,H,forced,sequence;
 while(std::cin>>id>>fmt>>v>>W>>H>>forced>>sequence){
  NativeDisplay d;d.format(fmt);App app{&d};gSexyAppBase=&app;
  MemoryImage src;src.mApp=&app;src.set(pixels(W,H,v,11),W,H,false,true);
  if(forced>=0){src.mForcedMode=true;src.mHasTrans=forced&1;src.mHasAlpha=forced&2;}
  std::cout<<"{\"case\":"<<id<<",\"steps\":[";
  // Actual native lifecycle. Observe without recovering raw data
  // except at the explicit GetBits steps.
  for(int step=0;step<11;step++){
   if(step==1){if(sequence%2==0){src.GetRLAlphaData();src.GetRLAdditiveData(&d);}src.PurgeBits();}
   if(step==2){src.GetRLAlphaData();src.GetRLAdditiveData(&d);}
   if(step==3){if(sequence%3==0)src.GetBits();else if(sequence%3==1)src.DeleteNativeData();else src.DeleteSWBuffers();}
   if(step==4)src.ReInit();
   if(step==5){src.DeleteNativeData();d.format((fmt+1)%3);}
   if(step==6)src.ReInit();
   if(step==7)src.GetBits();
   if(step==8){auto q=pixels(W,H,(v+1)%6,21);src.SetBits(q.data(),W,H,false);}
   if(step==9)src.ReInit();
   if(step==10){src.DeleteSWBuffers();src.GetBits();}
   if(src.mBits)assert(src.mBits[W*H]==MEMORYCHECK_ID);
   if(step)std::cout<<",";
   std::cout<<"{\"state\":";life(src);
   std::cout<<",\"raw\":";if(src.mBits)arr(std::vector<uint32_t>(src.mBits,src.mBits+W*H));else std::cout<<"null";
   std::cout<<",\"native\":";if(src.mNativeAlphaData)arr(std::vector<uint32_t>(src.mNativeAlphaData,src.mNativeAlphaData+W*H));else std::cout<<"null";
   std::cout<<",\"alpha\":";if(src.mRLAlphaData)arr(std::vector<uint8_t>(src.mRLAlphaData,src.mRLAlphaData+W*H));else std::cout<<"null";
   std::cout<<",\"additive\":";if(src.mRLAdditiveData)arr(std::vector<uint8_t>(src.mRLAdditiveData,src.mRLAdditiveData+W*H));else std::cout<<"null";
   std::cout<<"}";
  }
  std::cout<<"]}\n";gSexyAppBase=nullptr;
 }
}
