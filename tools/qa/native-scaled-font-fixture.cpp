// Valid-input native software stretch and font atlas fixture.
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
const ulong MEMORYCHECK_ID=0x4BEEFADE;
#define DBG_ASSERTE(x) assert(x)
#define ZeroMemory(p,n) memset(p,0,n)
ulong makePixel(int i,int variant,int seed){
 int k=variant==0?i%4:variant==1?i%91:i;
 const int levels[]={0,1,127,128,254,255},small[]={0,1,128,255};
 unsigned a=variant==3?255:variant==4?0:levels[(k+seed)%6];
 if(variant==0)a=small[(k+seed)%4];
 return (a<<24)|((ulong(k)*2654435761u+seed*0x123456u)&0xffffffu);
}
class MemoryImage:public Image{
 public:
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr;
 bool mBitsChanged=true,mForcedMode=false,mHasTrans=true,mHasAlpha=true,mWantPal=false;
 MemoryImage(SexyAppBase*){}
 ~MemoryImage(){delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;}
 void BitsChanged(){mBitsChanged=true;}
 void Create(int w,int h);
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
class SexyAppBase{
 public:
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
 Image*CopyImage(Image*){assert(false&&"Native DDImage copy not in this oracle");return nullptr;}
 void Popup(const std::string&s){std::cerr<<s<<"\n";}
};
struct Paint{Image*image;int x,y;Rect src;Color color;int mode;};
class Graphics{
 public:
 enum {DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage=nullptr;
 int mTransX=0,mTransY=0,mDrawMode=0;
 bool mColorizeImages=false,mFastStretch=false;
 Color mColor;Rect mClipRect;
 std::vector<Paint> paints;
 Graphics()=default;
 Graphics(MemoryImage*i):mDestImage(i),mClipRect(0,0,i->mWidth,i->mHeight){}
 bool GetColorizeImages(){return mColorizeImages;}void SetColorizeImages(bool b){mColorizeImages=b;}
 Color GetColor(){return mColor;}void SetColor(const Color&c){mColor=c;}
 int GetDrawMode(){return mDrawMode;}void SetDrawMode(int m){mDrawMode=m;}
 void DrawImage(Image*i,int x,int y,const Rect&s){paints.push_back({i,x,y,s,mColor,mDrawMode});}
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
#include "extracted-imagefont.inc"

void rect(const Rect&r){std::cout<<"["<<r.mX<<","<<r.mY<<","<<r.mWidth<<","<<r.mHeight<<"]";}
void tint(const Color&c){std::cout<<"["<<c.mRed<<","<<c.mGreen<<","<<c.mBlue<<","<<c.mAlpha<<"]";}
void arr(const std::vector<uint32_t>&v){std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<v[i];}std::cout<<"]";}
void image(MemoryImage&i){
 int N=i.mWidth*i.mHeight;std::vector<uint32_t>bits,indices,colors;
 for(int k=0;k<N;k++)bits.push_back(i.pixel(k));
 bool pal=i.mColorTable!=nullptr;
 if(pal){
  int count=0;for(int k=0;k<N;k++){indices.push_back(i.mColorIndices[k]);count=std::max(count,1+int(i.mColorIndices[k]));}
  for(int k=0;k<count;k++)colors.push_back(i.mColorTable[k]);
 }
 std::cout<<"{\"width\":"<<i.mWidth<<",\"height\":"<<i.mHeight<<",\"bits\":";arr(bits);
 std::cout<<",\"palletized\":"<<(pal?"true":"false")<<",\"indices\":";arr(indices);
 std::cout<<",\"colors\":";arr(colors);std::cout<<",\"hasTrans\":"<<(i.mHasTrans?"true":"false")<<",\"hasAlpha\":"<<(i.mHasAlpha?"true":"false")<<"}";
}
int main(int argc,char**argv){
 assert(argc==2);gPadding=atoi(argv[1]);
 char kind;int id;
 while(std::cin>>kind>>id){
  std::cout<<"{\"case\":"<<id;
  if(kind=='S'){
   int W,H,sx,sy,sw,sh,DW,DH,dx,dy,dw,dh,variant,background,pal;
   std::cin>>W>>H>>sx>>sy>>sw>>sh>>DW>>DH>>dx>>dy>>dw>>dh>>variant>>background>>pal;
   MemoryImage src(nullptr),dst(nullptr);src.initialize(W,H,variant,11);
   if(pal){src.Palletize();src.padIndexed();}
   if(background<0)dst.Create(DW,DH);else dst.initialize(DW,DH,background,37);
   bool indexed=src.mColorTable!=nullptr;
   Graphics g(&dst);g.DrawImage(&src,Rect(dx,dy,dw,dh),Rect(sx,sy,sw,sh));
   // Materialize empty target for valid zero-area requests.
   dst.GetBits();dst.Palletize();
   std::cout<<",\"sourceIndexed\":"<<(indexed?"true":"false")<<",\"image\":";image(dst);
  }else{
   int point,white,count;double scale;std::string path;
   std::cin>>path>>point>>scale>>white>>gVariant>>count;
   SexyAppBase app;MemoryImage dummy(&app);dummy.Create(1,1);
   ImageFont font(&dummy);font.mFontData->DeRef();font.mFontData=new FontData;font.mFontData->Ref();
   font.mFontData->Load(&app,path);assert(font.mFontData->mInitialized);
   for(auto&v:app.images)v.second->padIndexed();
   font.SetPointSize(point);font.SetScale(scale);font.mForceScaledImagesWhite=white;
   for(int i=0;i<count;i++){std::string tag;std::cin>>tag;font.AddTag(tag);}
   font.Prepare();
   std::map<FontLayer*,int> ids;int idx=0;for(auto&l:font.mFontData->mFontLayerList)ids[&l]=idx++;
   std::cout<<",\"layers\":[";bool first=true;
   for(auto&l:font.mActiveLayerList){
    if(!l.mOwnsImage)continue;
    if(!first)std::cout<<",";first=false;
    std::cout<<"{\"index\":"<<ids[l.mBaseFontLayer]<<",\"image\":";
    image(*static_cast<MemoryImage*>(l.mScaledImage));std::cout<<"}";
   }
   std::cout<<"],\"metrics\":["<<font.GetAscent()<<","<<font.GetAscentPadding()<<","<<font.GetHeight()<<","<<font.GetLineSpacingOffset()<<"]";
   const std::string text="aB CABA";
   std::cout<<",\"width\":"<<font.StringWidth(text);
   std::map<Image*,std::string> names;
   for(auto&l:font.mActiveLayerList)if(l.mScaledImage)names[l.mScaledImage]=l.mOwnsImage?"scaled:"+std::to_string(ids[l.mBaseFontLayer]):l.mScaledImage->name;
   Graphics gfx;gfx.SetColor(Color(9,8,7,6));gfx.SetDrawMode(id%2);gfx.SetColorizeImages(false);
   Rect clip(3,5,12,7);RectList areas;int width=0;
   font.DrawStringEx(&gfx,5,20,text,Color(99,151,231,127),&clip,&areas,&width);
   std::cout<<",\"drawWidth\":"<<width<<",\"areas\":[";
   first=true;for(auto&r:areas){if(!first)std::cout<<",";first=false;rect(r);}
   std::cout<<"],\"paints\":[";
   first=true;for(auto&q:gfx.paints){
    if(q.src.mWidth<=0||q.src.mHeight<=0)continue;
    if(!first)std::cout<<",";first=false;
    std::cout<<"{\"image\":\""<<names[q.image]<<"\",\"x\":"<<q.x<<",\"y\":"<<q.y<<",\"src\":";rect(q.src);
    std::cout<<",\"mode\":"<<q.mode<<",\"color\":";tint(q.color);std::cout<<"}";
   }
   std::cout<<"],\"restored\":[";tint(gfx.GetColor());std::cout<<","<<gfx.GetDrawMode()<<","<<(gfx.GetColorizeImages()?"true":"false")<<"]";
  }
  std::cout<<"}\n";
 }
}
