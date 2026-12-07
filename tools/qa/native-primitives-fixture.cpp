// Scoped source primitive oracle, Win32 packed words in CPU buffers.
#include "Common.h"
#include "Rect.h"
#include "Color.h"
#include <iostream>
#include <iomanip>
#include <cassert>
#include <memory>
using namespace Sexy;
namespace Sexy {
using DWORD=uint32_t;using ushort=uint16_t;
using std::abs;
#define OPTIMIZE_SOFTWARE_DRAWING
class Graphics;
class Image {
public:
 int mWidth=0,mHeight=0;
 virtual ~Image()=default;
 virtual void FillRect(const Rect&,const Color&,int);
 virtual void ClearRect(const Rect&);
 virtual void DrawRect(const Rect&,const Color&,int);
 virtual void DrawLine(double,double,double,double,const Color&,int);
 virtual void DrawLineAA(double,double,double,double,const Color&,int);
};
struct SexyAppBase{uchar mAdd8BitMaxTable[512];SexyAppBase(){for(int i=0;i<512;i++)mAdd8BitMaxTable[i]=min(i,255);}};
class MemoryImage:public Image{
public:
 SexyAppBase*mApp;std::vector<ulong>words;
 ulong*mBits=nullptr,*mColorTable=nullptr;
 bool mBitsChanged=false,mForcedMode=false,mHasAlpha=false,mHasTrans=false;
 int dirty=0;
 MemoryImage(SexyAppBase*a,int w,int h):mApp(a),words(w*h){mWidth=w;mHeight=h;mBits=words.data();}
 ulong*GetBits(){return mBits;}
 void BitsChanged(){mBitsChanged=true;dirty++;}
 void CommitBits();
 void FillRect(const Rect&,const Color&,int)override;
 void ClearRect(const Rect&)override;
 void DrawLine(double,double,double,double,const Color&,int)override;
 void DrawLineAA(double,double,double,double,const Color&,int)override;
 void NormalDrawLine(double,double,double,double,const Color&);
 void AdditiveDrawLine(double,double,double,double,const Color&);
 void NormalDrawLineAA(double,double,double,double,const Color&);
 void AdditiveDrawLineAA(double,double,double,double,const Color&);
};
struct Surface{};
using LPDIRECTDRAWSURFACE=Surface*;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct LockedDesc{void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
struct D3DStub{
 void FillRect(const Rect&,const Color&,int){assert(false);}
 void DrawLine(double,double,double,double,const Color&,int){assert(false);}
};
struct NativeDisplay{
 bool mIs3D=false;
 Surface* mDrawSurface=nullptr;
 D3DStub*mD3DInterface=nullptr;
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 ulong mRedMask,mGreenMask,mBlueMask;
 int mRedAddTable[511],mGreenAddTable[511],mBlueAddTable[511];
 void format(int f){
  mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;
  mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  for(int i=0;i<511;i++){mRedAddTable[i]=min(i,(1<<mRedBits)-1);mGreenAddTable[i]=min(i,(1<<mGreenBits)-1);mBlueAddTable[i]=min(i,(1<<mBlueBits)-1);}
 }
};
class DDImage:public MemoryImage{
public:
 NativeDisplay*mDDInterface;Surface*mSurface=nullptr,stub;
 bool mDrawToBits=false,mNoLock=false,mFirstPixelTrans=false;
 LockedDesc mLockedSurfaceDesc{};
 int locks=0,unlocks=0,cleanup=0;
 DDImage(SexyAppBase*a,NativeDisplay*d,int w,int h):MemoryImage(a,w,h),mDDInterface(d){}
 static bool Check3D(Image*);
 static bool Check3D(DDImage*);
 Surface*GetSurface(){assert(mLockedSurfaceDesc.lpSurface);return &stub;}
 bool LockSurface(){assert(mLockedSurfaceDesc.lpSurface);locks++;return true;}
 void UnlockSurface(){unlocks++;}
 void DeleteAllNonSurfaceData(){cleanup++;}
 void FillRect(const Rect&,const Color&,int)override;
 void DrawLine(double,double,double,double,const Color&,int)override;
 void DrawLineAA(double,double,double,double,const Color&,int)override;
 void NormalFillRect(const Rect&,const Color&);
 void AdditiveFillRect(const Rect&,const Color&);
 void NormalDrawLine(double,double,double,double,const Color&);
 void AdditiveDrawLine(double,double,double,double,const Color&);
 void NormalDrawLineAA(double,double,double,double,const Color&);
 void AdditiveDrawLineAA(double,double,double,double,const Color&);
};
class Graphics{
public:
 enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage;Rect mClipRect;int mTransX=0,mTransY=0,mDrawMode=0;Color mColor;
 Graphics(Image*i):mDestImage(i),mClipRect(0,0,i->mWidth,i->mHeight){}
 void FillRect(int,int,int,int);
 void ClearRect(int,int,int,int);
 void DrawRect(int,int,int,int);
 bool DrawLineClipHelper(double*,double*,double*,double*);
 void DrawLine(int,int,int,int);
 void DrawLineAA(int,int,int,int);
};
}
#include "extracted-primitives.inc"
using Sexy::DWORD;
uint32_t pixel(int i,int bg){
 const int a[]={0,1,127,128,254,255};
 unsigned alpha=bg==0?0:bg==1?255:bg==2?a[i%6]:128;
 return (alpha<<24)|((uint32_t(i)*2654435761u+0x315b27u)&0xffffffu);
}
void arr(const std::vector<uint32_t>&v){std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<v[i];}std::cout<<"]";}
int main(){
 std::cout<<std::setprecision(17);
 int id,path,fmt,kind,W,H,cx,cy,cw,ch,tx,ty,x,y,X,Y,bg,mode,r,g,b,a;
 while(std::cin>>id>>path>>fmt>>kind>>W>>H>>cx>>cy>>cw>>ch>>tx>>ty>>x>>y>>X>>Y>>bg>>mode>>r>>g>>b>>a){
  SexyAppBase app;NativeDisplay display;display.format(fmt);
  std::unique_ptr<MemoryImage> dst;
  if(path==0)dst=std::make_unique<MemoryImage>(&app,W,H);else dst=std::make_unique<DDImage>(&app,&display,W,H);
  DDImage*dd=dynamic_cast<DDImage*>(dst.get());
  int pitch=W+3;std::vector<uint16_t>w16;std::vector<uint32_t>w32;
  if(path==2){
   for(int i=0;i<pitch*H;i++){uint32_t v=i%pitch>=W?0x5aa55aa5:pixel(i,bg);if(fmt==2)w32.push_back(v);else w16.push_back(uint16_t(v));}
   dd->mLockedSurfaceDesc={fmt==2?(void*)w32.data():(void*)w16.data(),pitch*(fmt==2?4:2),{fmt==2?32:16,display.mRedMask,display.mGreenMask,display.mBlueMask}};
  }else{
   for(int i=0;i<W*H;i++)dst->words[i]=bg<0?0:pixel(i,bg);
   dst->mBitsChanged=true;dst->CommitBits();
   if(path==1)dd->mDrawToBits=true;
  }
  Graphics gfx(dst.get());gfx.mClipRect=Rect(cx,cy,cw,ch);gfx.mTransX=tx;gfx.mTransY=ty;gfx.mDrawMode=mode;gfx.mColor=Color(r,g,b,a);
  std::cout<<"{\"case\":"<<id<<",\"region\":";
  if(kind>=3){
   double sx=x+tx,sy=y+ty,ex=X+tx,ey=Y+ty;
   if(gfx.DrawLineClipHelper(&sx,&sy,&ex,&ey))std::cout<<"["<<sx<<","<<sy<<","<<ex<<","<<ey<<"]";else std::cout<<"null";
  }else std::cout<<"null";
  if(kind==0)gfx.FillRect(x,y,X,Y);
  if(kind==1)gfx.ClearRect(x,y,X,Y);
  if(kind==2)gfx.DrawRect(x,y,X,Y);
  if(kind==3)gfx.DrawLine(x,y,X,Y);
  if(kind==4)gfx.DrawLineAA(x,y,X,Y);
  std::vector<uint32_t>out=path==2?(fmt==2?w32:std::vector<uint32_t>(w16.begin(),w16.end())):dst->words;
  std::cout<<",\"bits\":";arr(out);std::cout<<"}\n";
 }
}
