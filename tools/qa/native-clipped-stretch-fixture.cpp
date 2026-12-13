// Scoped actual MemoryImage clipped stretch and DDImage locked-surface stretch.
#include "Common.h"
#include "ImageFont.h"
#include "Quantize.h"
#include <fstream>
#include <iostream>
#include <memory>
#include <iomanip>
#include <cassert>
#include <cstdarg>
#include <strings.h>
using namespace Sexy;
#define stricmp strcasecmp
using PFILE=FILE;
#define p_fopen fopen
#define p_fclose fclose
#define p_feof feof
#define p_fgetc fgetc
struct CritSect{};struct AutoCrit{AutoCrit(CritSect&){}};
namespace Sexy {
static int gVariant=0,gPadding=0;
#define OPTIMIZE_SOFTWARE_DRAWING
class DDImage;
struct NativeDisplay;
const ulong MEMORYCHECK_ID=0x4BEEFADE;
#define DBG_ASSERTE(x) assert(x)
#define ZeroMemory(p,n) memset(p,0,n)
ulong makePixel(int i,int variant,int seed){
 int k=variant==0?i%4:variant==1?i%91:variant==5?i%5:i;
 const int levels[]={0,1,127,128,254,255},small[]={0,1,128,255};
 unsigned a=variant==3?255:variant==4?0:levels[(k+seed)%6];
 if(variant==0)a=small[(k+seed)%4];
 if(variant==5)a=(k+seed)%2?255:0;
 return (a<<24)|((ulong(k)*2654435761u+seed*0x123456u)&0xffffffu);
}
class MemoryImage:public Image{
 public:
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr;
 SexyAppBase*mApp;
 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mWantPal=false;
 MemoryImage(SexyAppBase*a):mApp(a){}
 ~MemoryImage(){delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;}
 virtual void BitsChanged(){mBitsChanged=true;delete[]mRLAlphaData;mRLAlphaData=nullptr;delete[]mNativeAlphaData;mNativeAlphaData=nullptr;}
 virtual void Create(int w,int h);
 uchar*GetRLAlphaData();
 void NormalBlt(Image*,int,int,const Rect&,const Color&);
 void AdditiveBlt(Image*,int,int,const Rect&,const Color&);
 void Blt(Image*,int,int,const Rect&,const Color&,int) override;
 // New image allocation / palette expansion projection of GetBits.
 // Add controlled padding to fixture allocations because source
 // SlowStretchBlt reads unused far columns beyond its requested rect.
 ulong*GetBits(){
  if(!mBits){
   int N=mWidth*mHeight;
   mBits=new ulong[N+4096];std::fill(mBits,mBits+N,0);
   mBits[N]=MEMORYCHECK_ID;
   std::fill(mBits+N+1,mBits+N+4096,gPadding?0xabcdefa1u:0u);
   if(mColorTable){
    for(int i=0;i<N;i++)mBits[i]=mColorTable[mColorIndices[i]];
    delete[]mColorTable;mColorTable=nullptr;delete[]mColorIndices;mColorIndices=nullptr;
   }
  }
  return mBits;
 }
 ulong pixel(int i)const{return mColorTable?mColorTable[mColorIndices[i]]:mBits[i];}
 void initialize(int w,int h,int variant,int seed){
  Create(w,h);auto*b=GetBits();for(int i=0;i<w*h;i++)b[i]=makePixel(i,variant,seed);BitsChanged();
 }
 // Original Palletize allocates exactly N indices. Padding only on
 // fixture source images, after successful conversion. Padding
 // variants must not affect the recorded visible destination.
 void padIndexed(){
  if(!mColorIndices)return;int N=mWidth*mHeight;auto*p=new uchar[N+4096];
  std::copy(mColorIndices,mColorIndices+N,p);std::fill(p+N,p+N+4096,gPadding?mColorIndices[N-1]:mColorIndices[0]);
  delete[]mColorIndices;mColorIndices=p;
 }
 void CommitBits();bool Palletize();
 void*GetNativeAlphaData(NativeDisplay*);
 static bool StretchBltMirrorClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);
 static bool StretchBltClipHelper(const Rect&,const Rect&,const Rect&,FRect&,Rect&);
 void SlowStretchBlt(Image*,const Rect&,const FRect&,const Color&,int);
 void FastStretchBlt(Image*,const Rect&,const FRect&,const Color&,int);
 void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool) override;
};
// The only tested DDImage destination is fresh offscreen memory.
// D3D/surface paths must never be called by the fixture.
struct DDBLTFX{unsigned dwSize;};
using DWORD=uint32_t;using HRESULT=int;
const int DDBLT_WAIT=1,DDBLT_KEYSRC=2,DDLOCK_SURFACEMEMORYPTR=4,DDLOCK_WAIT=8,DD_OK=0;
struct Surface{
 int Blt(RECT*,Surface*,RECT*,DWORD,DDBLTFX*){assert(false);return -1;}
 void Unlock(void*){assert(false);}
 int Lock(void*,void*,int,void*){assert(false);return -1;}
 void Release(){assert(false);}
};
using LPDIRECTDRAWSURFACE=Surface*;
using ushort=uint16_t;
struct PixelFormat{int dwRGBBitCount=32;ulong dwRBitMask=0xff0000,dwGBitMask=0xff00,dwBBitMask=0xff;};
struct LockedDesc{void*lpSurface=nullptr;int lPitch=0;PixelFormat ddpfPixelFormat;};
struct D3DStub{
 std::vector<int>mTransformStack;
 void Blt(Image*,int,int,const Rect&,const Color&,int){assert(false);}
 void StretchBlt(Image*,const Rect&,const Rect&,const Rect*,const Color&,int,bool,bool=false){assert(false);}
};
struct NativeDisplay{
 SexyAppBase*mApp=nullptr;bool mIs3D=false;Surface*mDrawSurface=nullptr;
 int mRedBits=8,mGreenBits=8,mBlueBits=8,mRedShift=16,mGreenShift=8,mBlueShift=0;
 ulong mRedMask=0xff0000,mGreenMask=0xff00,mBlueMask=0xff;
 int mRedAddTable[511],mGreenAddTable[511],mBlueAddTable[511];
 void format(int f){
  mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;
  mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  for(int i=0;i<511;i++){mRedAddTable[i]=std::min(i,(1<<mRedBits)-1);mGreenAddTable[i]=std::min(i,(1<<mGreenBits)-1);mBlueAddTable[i]=std::min(i,(1<<mBlueBits)-1);}
 }
 DDImage*mNewCursorAreaImage=nullptr,*mOldCursorAreaImage=nullptr;D3DStub*mD3DInterface=nullptr;
 void AddDDImage(DDImage*){}void RemoveDDImage(DDImage*){}
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;
 Surface*mSurface=nullptr;bool mNoLock=false,mVideoMemory=false,mFirstPixelTrans=false,mWantDDSurface=false,mDrawToBits=false,mSurfaceSet=false;
 int mLockCount=0,locks=0,unlocks=0,cleanup=0;
 LockedDesc mLockedSurfaceDesc;
 bool LockSurface(){assert(mLockedSurfaceDesc.lpSurface);locks++;return true;}
 void UnlockSurface(){unlocks++;}
 void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool) override;
 void StretchBltMirror(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool) override;
 DDImage(NativeDisplay*);
 ~DDImage()override=default;
 void Init();
 static bool Check3D(Image*);
 static bool Check3D(DDImage*);
 void Create(int,int)override;
 void BitsChanged()override;
 void Blt(Image*,int,int,const Rect&,const Color&,int)override;
 Surface*GetSurface(){assert(false);return nullptr;}
 void NormalBlt(Image*,int,int,const Rect&,const Color&){assert(false);}
 void AdditiveBlt(Image*,int,int,const Rect&,const Color&){assert(false);}
 void DeleteAllNonSurfaceData(){cleanup++;}
};
class SexyAppBase{
 public:
 NativeDisplay display;
 Surface drawSurface;
 NativeDisplay*mDDInterface=&display;
 uchar mAdd8BitMaxTable[512];
 SexyAppBase(){display.mApp=this;display.mDrawSurface=&drawSurface;for(int i=0;i<512;i++)mAdd8BitMaxTable[i]=std::min(i,255);}
 DDImage*CopyImage(Image*,const Rect&);
 DDImage*CopyImage(Image*);
 std::map<std::string,std::unique_ptr<MemoryImage>> images;
 SharedImageRef GetSharedImage(const std::string&path,const std::string&,bool*isNew){
  auto key=StringToUpper(path);auto it=images.find(key);*isNew=it==images.end();
  if(*isNew){
   auto im=std::make_unique<MemoryImage>(this);
   im->initialize(32,24,gVariant,key.find("SHADOW")!=std::string::npos?53:key.find("SMALL")!=std::string::npos?97:11);im->name=key;
   it=images.emplace(key,std::move(im)).first;
  }
  return SharedImageRef(it->second.get());
 }

 void Popup(const std::string&s){std::cerr<<s<<"\n";}
};
struct Paint{Image*image;int x,y;Rect src;Color color;int mode;};
class Graphics{
 public:
 enum {DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage=nullptr;
 int mTransX=0,mTransY=0,mDrawMode=0,mScaleOrigX=0,mScaleOrigY=0;
 double mScaleX=1,mScaleY=1;
 bool mColorizeImages=false,mFastStretch=false;
 Color mColor;Rect mClipRect;
 std::vector<Paint> paints;
 Graphics()=default;
 Graphics(MemoryImage*i):mDestImage(i),mClipRect(0,0,i->mWidth,i->mHeight){}
 bool GetColorizeImages(){return mColorizeImages;}void SetColorizeImages(bool b){mColorizeImages=b;}
 Color GetColor(){return mColor;}void SetColor(const Color&c){mColor=c;}
 int GetDrawMode(){return mDrawMode;}void SetDrawMode(int m){mDrawMode=m;}
 void DrawImage(Image*,int,int,const Rect&);
 void DrawImage(Sexy::Image*,int,int);
 void DrawImage(Image*,const Rect&,const Rect&);
 void DrawImageMirror(Image*,const Rect&,const Rect&,bool);
};
}
MemoryImage* SharedImageRef::operator->() const{return static_cast<MemoryImage*>(image);}
std::string StrFormat(const char*s,...){char buf[4096];va_list a;va_start(a,s);vsnprintf(buf,sizeof(buf),s,a);va_end(a);return buf;}
std::string GetFileDir(const std::string&f){auto i=f.find_last_of('/');return i==std::string::npos?"":f.substr(0,i+1);}
std::string GetPathFrom(const std::string&f,const std::string&dir){return dir+f;}
#include "extracted-common.inc"
#include "extracted-parser.inc"
#include "extracted-font.inc"
#include "extracted-software.inc"
#include "extracted-blt.inc"
#include "extracted-imagefont.inc"
#include "extracted-stretch.inc"


void arr(const std::vector<uint32_t>&v){
 std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<v[i];}std::cout<<"]";
}
template<class T>void rect(const TRect<T>&r){std::cout<<"["<<r.mX<<","<<r.mY<<","<<r.mWidth<<","<<r.mHeight<<"]";}
int main(int argc,char**argv){
 assert(argc==2);gPadding=atoi(argv[1]);std::cout<<std::setprecision(17);
 int id,kind,format,mirror,fast,mode,variant,bg,pal,W,H,sx,sy,sw,sh,DW,DH,dx,dy,dw,dh,cx,cy,cw,ch,tx,ty,r,g,b,a;
 while(std::cin>>id>>kind>>format>>mirror>>fast>>mode>>variant>>bg>>pal>>W>>H>>sx>>sy>>sw>>sh>>DW>>DH>>dx>>dy>>dw>>dh>>cx>>cy>>cw>>ch>>tx>>ty>>r>>g>>b>>a){
  SexyAppBase app;app.display.format(format);
  MemoryImage src(&app);src.initialize(W,H,variant,11);src.CommitBits();
  if(pal){
   src.Palletize();src.padIndexed();
   if(src.mColorTable){
    int maxIndex=0;for(int i=0;i<W*H;i++)maxIndex=std::max(maxIndex,int(src.mColorIndices[i]));
    // Unused palette slots are never sampled; define their values so
    // original 256-entry native-alpha conversion does not read indeterminate words.
    for(int i=maxIndex+1;i<256;i++)src.mColorTable[i]=0;
   }
  }
  bool indexed=src.mColorTable!=nullptr;
  Rect sr(sx,sy,sw,sh),dr(dx,dy,dw,dh),clip(cx,cy,cw,ch),absolute=dr;
  absolute.Offset(tx,ty);
  FRect fr;Rect clipped;
  bool ok=mirror?MemoryImage::StretchBltMirrorClipHelper(sr,clip,absolute,fr,clipped):MemoryImage::StretchBltClipHelper(sr,clip,absolute,fr,clipped);
  std::cout<<"{\"case\":"<<id<<",\"region\":";
  if(ok&&clipped.mWidth&&clipped.mHeight){
   std::cout<<"{\"src\":";rect(fr);std::cout<<",\"dest\":";rect(clipped);std::cout<<"}";
  }else std::cout<<"null";
  std::cout<<",\"sourceIndexed\":"<<(indexed?"true":"false");
  if(kind==0){
   MemoryImage dst(&app);dst.Create(DW,DH);auto*bits=dst.GetBits();
   if(bg>=0)for(int i=0;i<DW*DH;i++)bits[i]=makePixel(i,bg,37);
   dst.CommitBits();Graphics gfx(&dst);gfx.mTransX=tx;gfx.mTransY=ty;gfx.mFastStretch=fast;gfx.mClipRect=clip;gfx.SetColorizeImages(true);gfx.SetColor(Color(r,g,b,a));gfx.SetDrawMode(mode);
   if(mirror)gfx.DrawImageMirror(&src,dr,sr,true);else gfx.DrawImage(&src,dr,sr);
   std::vector<uint32_t>words(bits,bits+DW*DH);
   std::cout<<",\"sourceIndexedAfter\":"<<(src.mColorTable?"true":"false")<<",\"drawn\":"<<(src.mDrawn?"true":"false")<<",\"bits\":";arr(words);
  }else{
   // Actual DDImage methods dispatch into their locked-surface loops.
   // The backing memory has three padding words per row.
   DDImage dst(&app.display);dst.Create(DW,DH);
   int pitch=DW+3,N=pitch*DH;std::vector<uint16_t>w16;std::vector<uint32_t>w32;
   auto mask=app.display.mRedMask|app.display.mGreenMask|app.display.mBlueMask;
   for(int i=0;i<N;i++){
    Sexy::ulong v=makePixel(i,bg<0?3:bg,37);
    if(i%pitch>=DW)v=0x5aa55aa5;
    if(format==2)w32.push_back(v);else w16.push_back(uint16_t(v));
   }
   dst.mLockedSurfaceDesc.lpSurface=format==2?(void*)w32.data():(void*)w16.data();
   dst.mLockedSurfaceDesc.lPitch=pitch*(format==2?4:2);
   dst.mLockedSurfaceDesc.ddpfPixelFormat={format==2?32:16,app.display.mRedMask,app.display.mGreenMask,app.display.mBlueMask};
   // Force a committed opaque destination for this isolated locked surface.
   dst.mBitsChanged=false;dst.mHasAlpha=false;dst.mHasTrans=false;
   Graphics gfx(&dst);gfx.mTransX=tx;gfx.mTransY=ty;gfx.mFastStretch=fast;gfx.mClipRect=clip;gfx.SetColorizeImages(true);gfx.SetColor(Color(r,g,b,a));gfx.SetDrawMode(mode);
   if(mirror)gfx.DrawImageMirror(&src,dr,sr,true);else gfx.DrawImage(&src,dr,sr);
   std::vector<uint32_t>out=format==2?w32:std::vector<uint32_t>(w16.begin(),w16.end());
   std::cout<<",\"sourceIndexedAfter\":"<<(src.mColorTable?"true":"false")<<",\"drawn\":"<<(src.mDrawn?"true":"false")<<",\"bits\":";arr(out);
   std::cout<<",\"locks\":["<<dst.locks<<","<<dst.unlocks<<","<<dst.cleanup<<"],\"nativeAlpha\":";
   auto*data=(Sexy::ulong*)src.GetNativeAlphaData(&app.display);std::vector<uint32_t>alpha;
   for(int i=0;i<W*H;i++)alpha.push_back(src.mColorTable?data[src.mColorIndices[i]]:data[i]);arr(alpha);
  }
  std::cout<<"}\n";
 }
}
