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
const ulong MEMORYCHECK_ID=0x4beefade;
const int DD_OK=0,DDSD_CAPS=1,DDSD_HEIGHT=2,DDSD_WIDTH=4,DDSD_PIXELFORMAT=8,DDSCAPS_VIDEOMEMORY=16,DDSCAPS_SYSTEMMEMORY=32,DDLOCK_SURFACEMEMORYPTR=64,DDLOCK_WAIT=128,DDCKEY_SRCBLT=1;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct DDSURFACEDESC{unsigned dwSize,dwFlags,dwWidth,dwHeight;struct {unsigned dwCaps;}ddsCaps;void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
using DDSURFACEDESC2=DDSURFACEDESC;
struct DDCOLORKEY{ulong dwColorSpaceLowValue,dwColorSpaceHighValue;};
struct Surface{
 DDSURFACEDESC desc{};
 bool keyed=false;ulong key=0;int locks=0,unlocks=0,refs=1;
 HRESULT Lock(void*,DDSURFACEDESC*out,int,void*){*out=desc;locks++;return DD_OK;}
 void Unlock(void*){unlocks++;}
 HRESULT GetSurfaceDesc(DDSURFACEDESC*out){*out=desc;return DD_OK;}
 HRESULT SetColorKey(int f,DDCOLORKEY*k){assert(f==DDCKEY_SRCBLT&&k->dwColorSpaceLowValue==k->dwColorSpaceHighValue);keyed=true;key=k->dwColorSpaceLowValue;return DD_OK;}
 void Release(){refs--;assert(refs>=0);}
};
using LPDIRECTDRAWSURFACE=Surface*;
struct AutoCrit{explicit AutoCrit(int&){}};
struct NativeDisplay{
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 int mCritSect=0,creates=0;
 bool mIs3D=false;
 Surface primary,backing,draw;Surface*mPrimarySurface=&primary,*mDrawSurface=&draw;
 vector<uint16_t>w16;vector<uint32_t>w32;
 void format(int f){mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  primary.desc.ddpfPixelFormat={f==2?32:16,((1u<<mRedBits)-1)<<mRedShift,((1u<<mGreenBits)-1)<<mGreenShift,(1u<<mBlueBits)-1};}
 HRESULT CreateSurface(DDSURFACEDESC2*d,Surface**out,void*){
  creates++;assert(d->dwWidth&&d->dwHeight);
  int pitch=d->dwWidth+3;bool f=primary.desc.ddpfPixelFormat.dwRGBBitCount==32;
  w16.assign(pitch*d->dwHeight,0x5aa5);w32.assign(pitch*d->dwHeight,0x5aa55aa5);
  backing.desc=*d;backing.desc.ddpfPixelFormat=primary.desc.ddpfPixelFormat;backing.desc.lPitch=pitch*(f?4:2);backing.desc.lpSurface=f?(void*)w32.data():(void*)w16.data();*out=&backing;return DD_OK;
 }
};
class MemoryImage{
 public:
 int mWidth=0,mHeight=0;bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false;
 ulong*mBits=nullptr,*mColorTable=nullptr;void*mD3DData=nullptr;
 virtual ~MemoryImage(){delete[]mBits;}
 virtual void CommitBits();
 virtual ulong*GetBits(){assert(mBits);return mBits;}
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;Surface*mSurface=nullptr;
 bool mWantDDSurface=false,mVideoMemory=false,mFirstPixelTrans=false,mNoLock=false;
 int mLockCount=0;DDSURFACEDESC mLockedSurfaceDesc{};
 explicit DDImage(NativeDisplay*d):mDDInterface(d){}
 static bool Check3D(DDImage*);
 bool LockSurface();bool UnlockSurface();bool GenerateDDSurface();void DeleteDDSurface();void RehupFirstPixelTrans();Surface*GetSurface();
 void CommitBits()override;ulong*GetBits()override;
};
}
#include "extracted-device.inc"
template<class T>void arr(const vector<T>&v){cout<<"[";for(size_t i=0;i<v.size();i++){if(i)cout<<",";cout<<uint32_t(v[i]);}cout<<"]";}
int main(){
 int id,fmt,W,H,first,forced,change,noLock;
 while(cin>>id>>fmt>>W>>H>>first>>forced>>change>>noLock){
  using namespace Sexy;NativeDisplay display;display.format(fmt);
  DDImage im(&display);im.mWidth=W;im.mHeight=H;im.mBits=new Sexy::ulong[W*H+1];
  for(int i=0;i<W*H;i++)cin>>im.mBits[i];im.mBits[W*H]=MEMORYCHECK_ID;
  im.mBitsChanged=true;im.mFirstPixelTrans=first;im.mNoLock=noLock;
  if(forced>=0){im.mForcedMode=true;im.mHasTrans=forced&1;im.mHasAlpha=forced&2;}
  bool created=im.GenerateDDSurface();
  cout<<"{\"case\":"<<id<<",\"created\":"<<(created?"true":"false")<<",\"want\":"<<(im.mWantDDSurface?"true":"false")<<",\"flags\":["<<int(im.mHasTrans)<<","<<int(im.mHasAlpha)<<"],\"key\":";
  if(created&&display.backing.keyed)cout<<display.backing.key;else cout<<"null";
  cout<<",\"words\":";
  if(created){
   arr(fmt==2?display.w32:vector<uint32_t>(display.w16.begin(),display.w16.end()));
   // Change a real surface word and execute the original re-key
   // entry point; subsequent recovery is from the packed data.
   if(change){if(fmt==2)display.w32[0]=0x12345678;else display.w16[0]=0x6bcd;}
   im.RehupFirstPixelTrans();
   cout<<",\"rekey\":";if(display.backing.keyed)cout<<display.backing.key;else cout<<"null";
   // Only recover on the native lockable branch.
   cout<<",\"recovered\":";
   if(!noLock){delete[]im.mBits;im.mBits=nullptr;im.DeleteDDSurface();assert(!im.mSurface&&im.mBits&&im.mBits[W*H]==MEMORYCHECK_ID);arr(vector<uint32_t>(im.mBits,im.mBits+W*H));}
   else{cout<<"null";im.DeleteDDSurface();}
   assert(!im.mSurface&&display.backing.refs==0);
  }else cout<<"null,\"rekey\":null,\"recovered\":null";
  cout<<",\"creates\":"<<display.creates<<",\"locks\":"<<display.backing.locks<<",\"unlocks\":"<<display.backing.unlocks<<"}\n";
  assert(im.mLockCount==0&&display.backing.locks==display.backing.unlocks);
 }
}
