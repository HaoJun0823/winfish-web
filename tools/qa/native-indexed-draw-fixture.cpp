// Win32-width CPU oracle, no physical DirectDraw device.
#include "Common.h"
#include "Color.h"
#include "Rect.h"
#include <algorithm>
#include <cstdint>
#include <cstring>
#include <vector>
#include <iostream>
#include <cassert>
using namespace std;
using namespace Sexy;
namespace Sexy {
using ushort=uint16_t;using HRESULT=int;using DWORD=uint32_t;
#define DBG_ASSERTE(x) assert(x)
#define ZeroMemory(p,n) memset(p,0,n)
#define FAILED(x) ((x)!=0)
#define SEXY_PERF_BEGIN(x)
#define SEXY_PERF_END(x)
#define OPTIMIZE_SOFTWARE_DRAWING
bool gOptimizeSoftwareDrawing=true;
const ulong MEMORYCHECK_ID=0x4beefade;
const int DD_OK=0,DDSD_CAPS=1,DDSD_HEIGHT=2,DDSD_WIDTH=4,DDSD_PIXELFORMAT=8,DDSCAPS_VIDEOMEMORY=16,DDSCAPS_SYSTEMMEMORY=32,DDLOCK_SURFACEMEMORYPTR=64,DDLOCK_WAIT=128,DDCKEY_SRCBLT=1;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct DDSURFACEDESC{unsigned dwSize,dwFlags,dwWidth,dwHeight;struct {unsigned dwCaps;}ddsCaps;void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
using DDSURFACEDESC2=DDSURFACEDESC;
struct DDCOLORKEY{ulong dwColorSpaceLowValue,dwColorSpaceHighValue;};
const int DDBLT_WAIT=1,DDBLT_KEYSRC=2;
struct DDBLTFX{unsigned dwSize;};
int copyRequests=0,copyFailures=0;
struct Surface{
 DDSURFACEDESC desc{};
 bool keyed=false,failLock=false;ulong key=0;int locks=0,unlocks=0,refs=0,keys=0;int*releaseCount=nullptr;
 HRESULT Lock(void*,DDSURFACEDESC*out,int,void*){locks++;if(failLock){failLock=false;return -1;}*out=desc;return DD_OK;}
 void Unlock(void*){unlocks++;}
 HRESULT GetSurfaceDesc(DDSURFACEDESC*out){*out=desc;return DD_OK;}
 HRESULT SetColorKey(int f,DDCOLORKEY*k){assert(f==DDCKEY_SRCBLT&&k->dwColorSpaceLowValue==k->dwColorSpaceHighValue);keyed=true;key=k->dwColorSpaceLowValue;keys++;return DD_OK;}
 void Release(){refs--;assert(refs>=0);if(releaseCount)(*releaseCount)++;}

 void AddRef(){refs++;}
 HRESULT Blt(RECT*d,Surface*s,RECT*r,DWORD flags,DDBLTFX*){
  copyRequests++;assert(flags&DDBLT_WAIT);
  int dw=d->right-d->left,dh=d->bottom-d->top,sw=r->right-r->left,sh=r->bottom-r->top;
  if(((flags&DDBLT_KEYSRC)&&!s->keyed)||sw<=0||sh<=0){copyFailures++;return -1;}
  assert(d->left>=0&&d->top>=0&&d->right<=int(desc.dwWidth)&&d->bottom<=int(desc.dwHeight));
  assert(r->left>=0&&r->top>=0&&r->right<=int(s->desc.dwWidth)&&r->bottom<=int(s->desc.dwHeight));
  bool f=desc.ddpfPixelFormat.dwRGBBitCount==32;assert(desc.ddpfPixelFormat.dwRGBBitCount==s->desc.ddpfPixelFormat.dwRGBBitCount);
  for(int y=0;y<dh;y++)for(int x=0;x<dw;x++){
   int sx=r->left+x*sw/dw,sy=r->top+y*sh/dh;
   if(f){auto q=((uint32_t*)s->desc.lpSurface)[sy*s->desc.lPitch/4+sx];if(!(flags&DDBLT_KEYSRC)||q!=s->key)((uint32_t*)desc.lpSurface)[(d->top+y)*desc.lPitch/4+d->left+x]=q;}
   else{auto q=((uint16_t*)s->desc.lpSurface)[sy*s->desc.lPitch/2+sx];if(!(flags&DDBLT_KEYSRC)||q!=s->key)((uint16_t*)desc.lpSurface)[(d->top+y)*desc.lPitch/2+d->left+x]=q;}
  }return DD_OK;
 }

};
using LPDIRECTDRAWSURFACE=Surface*;
struct AutoCrit{explicit AutoCrit(int&){}};
class Image;
class DDImage;
struct NativeDisplay{
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 int mCritSect=0,creates=0,releases=0;
 bool failCreate=false;ulong mRedMask,mGreenMask,mBlueMask;
 bool mIs3D=false;
 DDImage*mNewCursorAreaImage=nullptr,*mOldCursorAreaImage=nullptr;
 int mRedAddTable[511],mGreenAddTable[511],mBlueAddTable[511];
 Surface primary,backing,draw;Surface*mPrimarySurface=&primary,*mDrawSurface=&draw;
 vector<uint16_t>w16;vector<uint32_t>w32;
 struct D3D{
  vector<int>mTransformStack;
  bool RecoverBits(void*){assert(false);return false;}
  void Blt(Image*,int,int,const Rect&,const Color&,int){assert(false);}
  void BltMirror(Image*,int,int,const Rect&,const Color&,int){assert(false);}
  void StretchBlt(Image*,const Rect&,const Rect&,const Rect*,const Color&,int,bool,bool=false){assert(false);}
 }d3d;D3D*mD3DInterface=&d3d;
 void format(int f){mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  primary.desc.ddpfPixelFormat={f==2?32:16,mRedMask,mGreenMask,mBlueMask};
 for(int i=0;i<511;i++){mRedAddTable[i]=min(i,(1<<mRedBits)-1);mGreenAddTable[i]=min(i,(1<<mGreenBits)-1);mBlueAddTable[i]=min(i,(1<<mBlueBits)-1);}}
 HRESULT CreateSurface(DDSURFACEDESC2*d,Surface**out,void*){
  creates++;if(failCreate){failCreate=false;return -1;}assert(d->dwWidth&&d->dwHeight);
  int pitch=d->dwWidth+3;bool f=primary.desc.ddpfPixelFormat.dwRGBBitCount==32;
  w16.assign(pitch*d->dwHeight,0x5aa5);w32.assign(pitch*d->dwHeight,0x5aa55aa5);
  assert(backing.refs==0);backing.refs=1;backing.keyed=false;backing.key=0;backing.releaseCount=&releases;backing.desc=*d;backing.desc.ddpfPixelFormat=primary.desc.ddpfPixelFormat;backing.desc.lPitch=pitch*(f?4:2);backing.desc.lpSurface=f?(void*)w32.data():(void*)w16.data();*out=&backing;return DD_OK;
 }
};

struct App{NativeDisplay*mDDInterface;int remove3D=0;bool Is3DAccelerated(){return false;}void Remove3DData(void*){remove3D++;}};
App*gSexyAppBase=nullptr;
class Image{
 public:int mWidth=0,mHeight=0;bool mDrawn=false;
 virtual ~Image()=default;
 int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}
 virtual void Blt(Image*,int,int,const Rect&,const Color&,int){assert(false);}
 virtual void BltMirror(Image*,int,int,const Rect&,const Color&,int);
 virtual void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){assert(false);}
 virtual void StretchBltMirror(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){assert(false);}
};
class MemoryImage:public Image{
 public:
 int mBitsChangedCount=0;bool mIsVolatile=false;
 MemoryImage(App*a=gSexyAppBase):mApp(a){}
 void Create(int,int){assert(false);}
 void SlowStretchBlt(Image*,const Rect&,const FRect&,const Color&,int){assert(false);}
 void FastStretchBlt(Image*,const Rect&,const FRect&,const Color&,int){assert(false);}
 static bool StretchBltClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);
 static bool StretchBltMirrorClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);

 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mPurgeBits=false,mWantPal=false;
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr,*mRLAdditiveData=nullptr;
 void*mD3DData=nullptr;App*mApp=gSexyAppBase;
 virtual ~MemoryImage(){delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;delete[]mRLAdditiveData;}
 virtual void CommitBits();virtual ulong*GetBits();
 virtual void BitsChanged();virtual void PurgeBits();virtual void ReInit();
 virtual void DeleteNativeData();virtual void DeleteSWBuffers();virtual void DeleteExtraBuffers();virtual void Delete3DBuffers();
 virtual void*GetNativeAlphaData(NativeDisplay*);virtual uchar*GetRLAlphaData();virtual uchar*GetRLAdditiveData(NativeDisplay*);
 virtual bool Palletize();
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;Surface*mSurface=nullptr;
 bool mWantDDSurface=false,mVideoMemory=false,mFirstPixelTrans=false,mNoLock=false,mSurfaceSet=false,mDrawToBits=false;
 int mLockCount=0;DDSURFACEDESC mLockedSurfaceDesc{};
 explicit DDImage(NativeDisplay*d):mDDInterface(d){}
 ~DDImage()override{if(mSurface)mSurface->Release();assert(mLockCount==0);}
 static bool Check3D(DDImage*);static bool Check3D(Image*);
 bool LockSurface();bool UnlockSurface();bool GenerateDDSurface();void DeleteDDSurface();void RehupFirstPixelTrans();Surface*GetSurface();
 void CommitBits()override;ulong*GetBits()override;
 void BitsChanged()override;void PurgeBits()override;void ReInit()override;
 void DeleteAllNonSurfaceData();void DeleteNativeData()override;void DeleteExtraBuffers()override;
 void SetVideoMemory(bool);void SetSurface(Surface*);bool Palletize()override;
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
bool Quantize8Bit(const ulong*,int,int,uchar*,ulong*);
}
#include "extracted-device.inc"

template<class T>void arr(const vector<T>&v){cout<<"[";for(size_t i=0;i<v.size();i++){if(i)cout<<",";cout<<uint32_t(v[i]);}cout<<"]";}

template<class T>void buf(T*p,int n){if(p)arr(vector<uint32_t>(p,p+n));else cout<<"null";}

int main(){
 int id,fmt,W,H,first,dd,purge,count;
 while(cin>>id>>fmt>>W>>H>>first>>dd>>purge>>count){
  using namespace Sexy;
  copyRequests=copyFailures=0;
  NativeDisplay sd,td;sd.format(fmt);td.format(fmt);App app{&sd};gSexyAppBase=&app;
  DDImage im(&sd),dst(&td);
  im.mWidth=W;im.mHeight=H;int n=W*H;im.mBits=new Sexy::ulong[n+1];
  for(int i=0;i<n;i++)cin>>im.mBits[i];im.mBits[n]=MEMORYCHECK_ID;
  im.mFirstPixelTrans=first;im.BitsChanged();im.CommitBits();ApplyResourceFlags(&im,dd,purge,true);
  dst.mWidth=12;dst.mHeight=10;dst.mForcedMode=true;dst.mBits=new Sexy::ulong[121];
  fill(dst.mBits,dst.mBits+120,0xff000000);dst.mBits[120]=MEMORYCHECK_ID;assert(dst.GenerateDDSurface());
  Graphics g(&dst);
  cout<<"{\"case\":"<<id<<",\"steps\":[";
  for(int j=0;j<count;j++){
   int op,mode,fast,x,y,dw,dh,cx,cy,cw,ch,r,gc,b,a;
   cin>>op>>mode>>fast>>x>>y>>dw>>dh>>cx>>cy>>cw>>ch>>r>>gc>>b>>a;
   g.mColor=Color(r,gc,b,a);g.mDrawMode=mode;g.mFastStretch=fast;g.mClipRect=Rect(cx,cy,cw,ch);
   Rect sr(0,0,W,H),dr(x,y,dw,dh);
   if(op==0)g.DrawImage(&im,x,y,sr);
   if(op==1)g.DrawImageMirror(&im,x,y,sr,true);
   if(op==2)g.DrawImage(&im,dr,sr);
   if(op==3)g.DrawImageMirror(&im,dr,sr,true);
   if(op==4)im.PurgeBits();
   if(op==5)im.SetVideoMemory(true);
   if(op==6)im.ReInit();
   if(op==7)im.DeleteDDSurface();
   if(op==8)im.SetVideoMemory(false);
   if(op==9)im.Palletize();
   if(op==10)im.GetBits();
   if(j)cout<<",";
   cout<<"{\"op\":"<<op<<",\"state\":["<<int(im.mHasTrans)<<","<<int(im.mHasAlpha)<<","<<int(im.mBits!=nullptr)<<","<<int(im.mNativeAlphaData!=nullptr)<<","<<int(im.mRLAlphaData!=nullptr)<<","<<int(im.mRLAdditiveData!=nullptr)<<","<<int(im.mSurface!=nullptr)<<","<<int(im.mWantDDSurface)<<","<<int(im.mVideoMemory)<<","<<int(im.mWantPal)<<","<<int(im.mColorTable!=nullptr)<<"],\"key\":";
   if(im.mSurface&&sd.backing.keyed)cout<<sd.backing.key;else cout<<"null";
   cout<<",\"raw\":";buf(im.mBits,n);cout<<",\"native\":";buf(im.mNativeAlphaData,im.mColorTable?256:n);
   cout<<",\"alpha\":";buf(im.mRLAlphaData,n);cout<<",\"additive\":";buf(im.mRLAdditiveData,n);
   cout<<",\"indices\":";buf(im.mColorIndices,n);cout<<",\"colors\":";buf(im.mColorTable,256);
   cout<<",\"surface\":";if(im.mSurface)arr(fmt==2?sd.w32:vector<uint32_t>(sd.w16.begin(),sd.w16.end()));else cout<<"null";
   cout<<",\"copies\":["<<copyRequests<<","<<copyFailures<<"],\"target\":";arr(fmt==2?td.w32:vector<uint32_t>(td.w16.begin(),td.w16.end()));cout<<"}";
  }
  cout<<"]}\n";assert(im.mLockCount==0&&dst.mLockCount==0);
 }
}
