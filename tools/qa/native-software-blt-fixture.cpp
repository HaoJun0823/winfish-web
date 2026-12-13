// Actual source MemoryImage blits, offscreen DDImage copy and font Duplicate.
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
 virtual void BitsChanged(){mBitsChanged=true;delete[]mRLAlphaData;mRLAlphaData=nullptr;}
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
   mBits[N]=gPadding?0xfedcba75u:MEMORYCHECK_ID;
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
 int Lock(void*,int*,int,void*){assert(false);return -1;}
 void Release(){assert(false);}
};
struct D3DStub{
 std::vector<int>mTransformStack;
 void Blt(Image*,int,int,const Rect&,const Color&,int){assert(false);}
};
struct NativeDisplay{
 SexyAppBase*mApp=nullptr;bool mIs3D=false;Surface*mDrawSurface=nullptr;
 DDImage*mNewCursorAreaImage=nullptr,*mOldCursorAreaImage=nullptr;D3DStub*mD3DInterface=nullptr;
 void AddDDImage(DDImage*){}void RemoveDDImage(DDImage*){}
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;
 Surface*mSurface=nullptr;bool mNoLock=false,mVideoMemory=false,mFirstPixelTrans=false,mWantDDSurface=false,mDrawToBits=false,mSurfaceSet=false;
 int mLockCount=0,mLockedSurfaceDesc=0;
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
 void DeleteAllNonSurfaceData(){assert(false);}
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


void arr(const std::vector<uint32_t>&v){std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<v[i];}std::cout<<"]";}
void image(MemoryImage&i){
 std::vector<uint32_t>bits;
 i.GetBits(); // only called after copy/non-indexed blit, never destroys source palette
 for(int k=0;k<i.mWidth*i.mHeight;k++)bits.push_back(i.pixel(k));
 std::cout<<"{\"width\":"<<i.mWidth<<",\"height\":"<<i.mHeight<<",\"bits\":";arr(bits);
 std::cout<<",\"cols\":"<<i.mNumCols<<",\"rows\":"<<i.mNumRows<<",\"anim\":"<<(i.mAnimInfo?i.mAnimInfo->marker:-1)<<"}";
}
void fill(MemoryImage&i,int w,int h,int v,int seed){
 i.initialize(w,h,v,seed);i.CommitBits();
}
int main(){
 char kind;int id;
 while(std::cin>>kind>>id){
  SexyAppBase app;
  std::cout<<"{\"case\":"<<id;
  if(kind=='B'){
   int W,H,sx,sy,sw,sh,DW,DH,dx,dy,cx,cy,cw,ch,tx,ty,variant,bg,pal,mode,r,g,b,a;
   std::cin>>W>>H>>sx>>sy>>sw>>sh>>DW>>DH>>dx>>dy>>cx>>cy>>cw>>ch>>tx>>ty>>variant>>bg>>pal>>mode>>r>>g>>b>>a;
   MemoryImage src(&app),dst(&app);fill(src,W,H,variant,11);
   if(pal){src.Palletize();src.padIndexed();}
   if(bg<0){dst.Create(DW,DH);dst.GetBits();dst.CommitBits();}else fill(dst,DW,DH,bg,37);
   bool indexed=src.mColorTable!=nullptr;
   auto*rl=src.GetRLAlphaData();std::vector<uint32_t>run(rl,rl+W*H);
   Graphics gfx(&dst);gfx.mTransX=tx;gfx.mTransY=ty;gfx.mClipRect=Rect(cx,cy,cw,ch);gfx.SetColor(Color(r,g,b,a));gfx.SetColorizeImages(true);gfx.SetDrawMode(mode);
   gfx.DrawImage(&src,dx,dy,Rect(sx,sy,sw,sh));
   std::cout<<",\"sourceIndexed\":"<<(indexed?"true":"false")<<",\"rl\":";arr(run);std::cout<<",\"image\":";image(dst);
  }else if(kind=='C'){
   int W,H,rx,ry,rw,rh,variant,pal,three,depth;
   std::cin>>W>>H>>rx>>ry>>rw>>rh>>variant>>pal>>three>>depth;
   app.display.mIs3D=three;
   MemoryImage src(&app);fill(src,W,H,variant,11);if(pal){src.Palletize();src.padIndexed();}
   src.mNumCols=3;src.mNumRows=2;src.mAnimInfo=new AnimInfo{17};
   std::unique_ptr<DDImage>copy(app.CopyImage(&src,Rect(rx,ry,rw,rh)));
   assert(!copy->mSurface&&!copy->mColorTable);
   for(int i=1;i<depth;i++)copy.reset(app.CopyImage(copy.get()));
   assert(copy->mAnimInfo&&copy->mAnimInfo!=src.mAnimInfo);
   std::cout<<",\"image\":";image(*copy);
  }else{
   int point,white,variant,three,depth,tagged,bg;double scale;std::string path;
   std::cin>>path>>point>>scale>>white>>variant>>three>>depth>>tagged>>bg;
   gVariant=variant;app.display.mIs3D=three;
   MemoryImage dummy(&app);dummy.Create(1,1);
   ImageFont font(&dummy);font.mFontData->DeRef();font.mFontData=new FontData;font.mFontData->Ref();
   font.mFontData->Load(&app,path);assert(font.mFontData->mInitialized);
   for(auto&v:app.images)v.second->padIndexed();
   font.SetPointSize(point);font.SetScale(scale);font.mForceScaledImagesWhite=white;
   if(tagged){font.AddTag("GLOW");font.AddTag("COLOR");}font.Prepare();
   ImageFont*cur=&font;std::unique_ptr<ImageFont>owned;
   for(int i=0;i<depth;i++){auto*next=static_cast<ImageFont*>(cur->Duplicate());owned.reset(next);cur=next;}
   std::map<FontLayer*,int>ids;int idx=0;for(auto&l:font.mFontData->mFontLayerList)ids[&l]=idx++;
   std::cout<<",\"layers\":[";bool first=true;
   for(auto&l:cur->mActiveLayerList){
    if(!l.mOwnsImage)continue;
    auto*im=static_cast<MemoryImage*>(l.mScaledImage);
    assert(!im->mColorTable);
    if(!first)std::cout<<",";first=false;
    std::cout<<"{\"index\":"<<ids[l.mBaseFontLayer]<<",\"image\":";image(*im);
    std::cout<<",\"softwareFlags\":["<<(im->mHasTrans?"true":"false")<<","<<(im->mHasAlpha?"true":"false")<<","<<(im->mBitsChanged?"true":"false")<<"]}";
   }
   MemoryImage dst(&app);if(bg<0){dst.Create(96,48);dst.GetBits();dst.CommitBits();}else fill(dst,96,48,bg,37);
   Graphics gfx(&dst);gfx.mClipRect=Rect(2,3,90,42);gfx.SetDrawMode(id%2);
   Rect clip(3,5,12,7);RectList areas;int drawn=0;
   cur->DrawStringEx(&gfx,4,26,"aB CABA",Color(99,151,231,127),&clip,&areas,&drawn);
   std::cout<<"],\"width\":"<<cur->StringWidth("aB CABA")<<",\"drawWidth\":"<<drawn<<",\"image\":";image(dst);
  }
  std::cout<<"}\n";
 }
}
