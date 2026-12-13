// Win32-width CPU oracle, no physical DirectDraw device.
#include <algorithm>
#include <cstdint>
#include <cstring>
#include <vector>
#include <iostream>
#include <cassert>
using namespace std;
namespace Sexy {
using ulong=uint32_t;using ushort=uint16_t;using uchar=uint8_t;using HRESULT=int;
#define DBG_ASSERTE(x) assert(x)
#define ZeroMemory(p,n) memset(p,0,n)
#define FAILED(x) ((x)!=0)
#define SEXY_PERF_BEGIN(x)
#define SEXY_PERF_END(x)
const ulong MEMORYCHECK_ID=0x4beefade;
const int DD_OK=0,DDSD_CAPS=1,DDSD_HEIGHT=2,DDSD_WIDTH=4,DDSD_PIXELFORMAT=8,DDSCAPS_VIDEOMEMORY=16,DDSCAPS_SYSTEMMEMORY=32,DDLOCK_SURFACEMEMORYPTR=64,DDLOCK_WAIT=128,DDCKEY_SRCBLT=1;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct DDSURFACEDESC{unsigned dwSize,dwFlags,dwWidth,dwHeight;struct {unsigned dwCaps;}ddsCaps;void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
using DDSURFACEDESC2=DDSURFACEDESC;
struct DDCOLORKEY{ulong dwColorSpaceLowValue,dwColorSpaceHighValue;};
struct Surface{
 DDSURFACEDESC desc{};
 bool keyed=false,failLock=false;ulong key=0;int locks=0,unlocks=0,refs=0,keys=0;int*releaseCount=nullptr;
 HRESULT Lock(void*,DDSURFACEDESC*out,int,void*){locks++;if(failLock){failLock=false;return -1;}*out=desc;return DD_OK;}
 void Unlock(void*){unlocks++;}
 HRESULT GetSurfaceDesc(DDSURFACEDESC*out){*out=desc;return DD_OK;}
 HRESULT SetColorKey(int f,DDCOLORKEY*k){assert(f==DDCKEY_SRCBLT&&k->dwColorSpaceLowValue==k->dwColorSpaceHighValue);keyed=true;key=k->dwColorSpaceLowValue;keys++;return DD_OK;}
 void Release(){refs--;assert(refs>=0);if(releaseCount)(*releaseCount)++;}
 void AddRef(){refs++;}
};
using LPDIRECTDRAWSURFACE=Surface*;
struct AutoCrit{explicit AutoCrit(int&){}};
struct NativeDisplay{
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 int mCritSect=0,creates=0,releases=0;
 bool failCreate=false;ulong mRedMask,mGreenMask,mBlueMask;
 bool mIs3D=false;
 Surface primary,backing,draw;Surface*mPrimarySurface=&primary,*mDrawSurface=&draw;
 vector<uint16_t>w16;vector<uint32_t>w32;
 struct D3D{bool RecoverBits(void*){assert(false);return false;}}d3d;D3D*mD3DInterface=&d3d;
 void format(int f){mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  primary.desc.ddpfPixelFormat={f==2?32:16,mRedMask,mGreenMask,mBlueMask};}
 HRESULT CreateSurface(DDSURFACEDESC2*d,Surface**out,void*){
  creates++;if(failCreate){failCreate=false;return -1;}assert(d->dwWidth&&d->dwHeight);
  int pitch=d->dwWidth+3;bool f=primary.desc.ddpfPixelFormat.dwRGBBitCount==32;
  w16.assign(pitch*d->dwHeight,0x5aa5);w32.assign(pitch*d->dwHeight,0x5aa55aa5);
  assert(backing.refs==0);backing.refs=1;backing.keyed=false;backing.key=0;backing.releaseCount=&releases;backing.desc=*d;backing.desc.ddpfPixelFormat=primary.desc.ddpfPixelFormat;backing.desc.lPitch=pitch*(f?4:2);backing.desc.lpSurface=f?(void*)w32.data():(void*)w16.data();*out=&backing;return DD_OK;
 }
};

struct App{NativeDisplay*mDDInterface;int remove3D=0;bool Is3DAccelerated(){return false;}void Remove3DData(void*){remove3D++;}};
App*gSexyAppBase=nullptr;
class MemoryImage{
 public:
 int mWidth=0,mHeight=0,mBitsChangedCount=0;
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
 bool mWantDDSurface=false,mVideoMemory=false,mFirstPixelTrans=false,mNoLock=false,mSurfaceSet=false;
 int mLockCount=0;DDSURFACEDESC mLockedSurfaceDesc{};
 explicit DDImage(NativeDisplay*d):mDDInterface(d){}
 ~DDImage()override{if(mSurface)mSurface->Release();assert(mLockCount==0);}
 static bool Check3D(DDImage*);
 bool LockSurface();bool UnlockSurface();bool GenerateDDSurface();void DeleteDDSurface();void RehupFirstPixelTrans();Surface*GetSurface();
 void CommitBits()override;ulong*GetBits()override;
 void BitsChanged()override;void PurgeBits()override;void ReInit()override;
 void DeleteAllNonSurfaceData();void DeleteNativeData()override;void DeleteExtraBuffers()override;
 void SetVideoMemory(bool);void SetSurface(Surface*);bool Palletize()override;
};
bool Quantize8Bit(const ulong*,int,int,uchar*,ulong*);
}
#include "extracted-device.inc"
template<class T>void arr(const vector<T>&v){cout<<"[";for(size_t i=0;i<v.size();i++){if(i)cout<<",";cout<<uint32_t(v[i]);}cout<<"]";}

template<class T>void buf(T*p,int n){if(p)arr(vector<uint32_t>(p,p+n));else cout<<"null";}
int main(){
 int id,fmt,W,H,first,forced,want,purge,seq;
 while(cin>>id>>fmt>>W>>H>>first>>forced>>want>>purge>>seq){
  using namespace Sexy;NativeDisplay display;display.format(fmt);App app{&display};gSexyAppBase=&app;
  DDImage im(&display);im.mWidth=W;im.mHeight=H;int n=W*H;im.mBits=new Sexy::ulong[n+1];
  for(int i=0;i<n;i++)cin>>im.mBits[i];im.mBits[n]=MEMORYCHECK_ID;
  im.mFirstPixelTrans=first;im.mWantDDSurface=want;im.mPurgeBits=purge;
  if(forced>=0){im.mForcedMode=true;im.mHasTrans=forced&1;im.mHasAlpha=forced&2;}
  im.BitsChanged();im.CommitBits();
  cout<<"{\"case\":"<<id<<",\"steps\":[";
  vector<int>ops;int count;cin>>count;for(int j=0;j<count;j++){int op;cin>>op;ops.push_back(op);}
  ops.insert(ops.begin(),-1);
  for(size_t j=0;j<ops.size();j++){
   int op=ops[j],result=-1;
   switch(op){
    case 0:result=im.GenerateDDSurface();break;
    case 1:im.PurgeBits();break;
    case 2:result=im.GetBits()!=nullptr;break;
    case 3:im.DeleteDDSurface();break;
    case 4:im.DeleteNativeData();break;
    case 5:im.DeleteSWBuffers();break;
    case 6:im.DeleteExtraBuffers();break;
    case 7:im.ReInit();break;
    case 8:im.SetVideoMemory(true);break;
    case 9:im.SetVideoMemory(false);break;
    case 10:result=im.LockSurface();break;
    case 11:result=im.UnlockSurface();break;
    case 12:assert(im.mLockCount);if(fmt==2)display.w32[0]=0x12345678;else display.w16[0]=0x6bcd;break;
    case 13:im.RehupFirstPixelTrans();break;
    case 14:im.GetNativeAlphaData(&display);break;
    case 15:im.GetRLAlphaData();break;
    case 16:im.GetRLAdditiveData(&display);break;
    case 17:im.GetBits();for(int i=0;i<n;i++)im.mBits[i]=0xffabcdef;im.BitsChanged();break;
    case 18:im.CommitBits();break;
    case 19:display.failCreate=true;break;
    case 20:display.backing.failLock=true;break;
    case 21:im.mNoLock=true;break;
    case 22:im.mNoLock=false;break;
    case 23:im.DeleteAllNonSurfaceData();break;
    case 24: // controlled external attach, same dimensions/format
     {assert(!im.mSurface);DDSURFACEDESC d{};d.dwWidth=W;d.dwHeight=H;d.ddsCaps.dwCaps=DDSCAPS_SYSTEMMEMORY;
      Surface*external=nullptr;assert(display.CreateSurface(&d,&external,nullptr)==DD_OK);
      im.SetSurface(external);external->Release();break;}
    case 25:case 26:case 27:case 28:ApplyResourceFlags(&im,(op-25)&1,(op-25)&2,false);break;
    case 29:result=im.Palletize();break;
    case 30:case 31:case 32:case 33:ApplyResourceFlags(&im,(op-30)&1,(op-30)&2,true);break;
   }
   if(im.mBits)assert(im.mBits[n]==MEMORYCHECK_ID);
   if(j)cout<<",";
   cout<<"{\"op\":"<<op<<",\"result\":"<<result<<",\"state\":["
    <<int(im.mBitsChanged)<<","<<int(im.mHasTrans)<<","<<int(im.mHasAlpha)<<","<<int(im.mBits!=nullptr)<<","<<int(im.mNativeAlphaData!=nullptr)<<","<<int(im.mRLAlphaData!=nullptr)<<","<<int(im.mRLAdditiveData!=nullptr)<<","<<int(im.mPurgeBits)<<","<<int(im.mSurface!=nullptr)<<","<<int(im.mWantDDSurface)<<","<<int(im.mVideoMemory)<<","<<int(im.mFirstPixelTrans)<<","<<int(im.mNoLock)<<","<<int(im.mSurfaceSet)<<","<<im.mLockCount<<","<<int(im.mWantPal)<<","<<int(im.mColorTable!=nullptr)<<"],\"key\":";
   if(im.mSurface&&display.backing.keyed)cout<<display.backing.key;else cout<<"null";
   cout<<",\"counts\":["<<display.creates<<","<<display.backing.locks<<","<<display.backing.unlocks<<","<<display.releases<<","<<display.backing.keys<<","<<app.remove3D<<"],\"raw\":";buf(im.mBits,n);
   cout<<",\"native\":";buf(im.mNativeAlphaData,im.mColorTable?256:n);
   cout<<",\"alpha\":";buf(im.mRLAlphaData,n);
   cout<<",\"additive\":";buf(im.mRLAdditiveData,n);
   cout<<",\"indices\":";buf(im.mColorIndices,n);cout<<",\"colors\":";buf(im.mColorTable,256);
   cout<<",\"surface\":";if(im.mSurface)arr(fmt==2?display.w32:vector<uint32_t>(display.w16.begin(),display.w16.end()));else cout<<"null";
   cout<<"}";
  }
  cout<<"]}\n";assert(im.mLockCount==0);
 }
}
