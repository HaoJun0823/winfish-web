// Scoped original ImageFont endpoint fixture. No native bitmap rasterization.
#include "Common.h"
#include "ImageFont.h"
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
struct StretchRecord{Image*image;Rect dest,src;};
class MemoryImage:public Image{
 public:
 std::vector<StretchRecord> stretches;std::vector<ulong> pixels;
 bool palletized=false;
 MemoryImage(SexyAppBase*){}
 void Create(int w,int h){mWidth=w;mHeight=h;pixels.resize(size_t(w)*h+1);}
 ulong*GetBits(){return pixels.data();}
 bool Palletize(){palletized=true;return true;}
};
class SexyAppBase{
 public:
 std::map<std::string,std::unique_ptr<MemoryImage>> images;
 SharedImageRef GetSharedImage(const std::string&path,const std::string&,bool*isNew){
  auto key=StringToUpper(path);auto it=images.find(key);*isNew=it==images.end();
  if(*isNew){
   auto im=std::make_unique<MemoryImage>(this);
   im->Create(32,24);im->name=key;
   it=images.emplace(key,std::move(im)).first;
  }
  return SharedImageRef(it->second.get());
 }
 Image*CopyImage(Image*i){return new MemoryImage(*static_cast<MemoryImage*>(i));}
 void Popup(const std::string&s){std::cerr<<s<<"\n";}
};
struct Paint{Image*image;int x,y;Rect src;Color color;int mode;};
class Graphics{
 MemoryImage* target=nullptr;Color color;bool colorize=false;int mode=0;
 public:std::vector<Paint> paints;
 Graphics()=default;Graphics(MemoryImage*i):target(i){}
 bool GetColorizeImages(){return colorize;}void SetColorizeImages(bool b){colorize=b;}
 Color GetColor(){return color;}void SetColor(const Color&c){color=c;}
 int GetDrawMode(){return mode;}void SetDrawMode(int m){mode=m;}
 void DrawImage(Image*i,int x,int y,const Rect&s){paints.push_back({i,x,y,s,color,mode});}
 void DrawImage(Image*i,const Rect&d,const Rect&s){assert(target);target->stretches.push_back({i,d,s});}
};
}
MemoryImage* SharedImageRef::operator->() const{return static_cast<MemoryImage*>(image);}
std::string StrFormat(const char*s,...){char buf[4096];va_list a;va_start(a,s);vsnprintf(buf,sizeof(buf),s,a);va_end(a);return buf;}
std::string GetFileDir(const std::string&f){auto i=f.find_last_of('/');return i==std::string::npos?"":f.substr(0,i+1);}
std::string GetPathFrom(const std::string&f,const std::string&dir){return dir+f;}
#include "extracted-common.inc"
#include "extracted-parser.inc"
#include "extracted-font.inc"
#include "extracted-imagefont.inc"
void rect(const Rect&r){std::cout<<"["<<r.mX<<","<<r.mY<<","<<r.mWidth<<","<<r.mHeight<<"]";}
void tint(const Color&c){std::cout<<"["<<c.mRed<<","<<c.mGreen<<","<<c.mBlue<<","<<c.mAlpha<<"]";}
void jsonString(const std::string&s){std::cout<<'"'<<s<<'"';}
int main(){
 int id,point,mode,x,y,r,g,b,a,num;double scale;std::string path,text;
 while(std::cin>>id>>path>>point>>scale>>mode>>x>>y>>r>>g>>b>>a>>text>>num){
  SexyAppBase app;MemoryImage dummy(&app);dummy.Create(1,1);
  ImageFont font(&dummy);font.mFontData->DeRef();font.mFontData=new FontData; font.mFontData->Ref();
  // Load actual descriptor through real FontData::Load/DescParser::LoadDescriptor.
  // Start with a valid force-white=false constructor rather than the
  // file constructor's uninitialized flag on a scaled default layer.
  font.mFontData->Load(&app,path);assert(font.mFontData->mInitialized);
  font.SetPointSize(point);font.SetScale(scale);
  std::cout<<"{\"case\":"<<id<<",\"tagResults\":[";
  for(int i=0;i<num;i++){
   std::string op,t;std::cin>>op>>t;bool result=op=="+"?font.AddTag(t):op=="-"?font.RemoveTag(t):font.HasTag(t);
   if(i)std::cout<<",";std::cout<<(result?"true":"false");
  }
  for(char&c:text)if(c=='_')c=' ';
  if(text=="EMPTY")text="";
  font.Prepare();
  std::cout<<"],\"tags\":[";for(size_t i=0;i<font.mTagVector.size();i++){if(i)std::cout<<",";jsonString(font.mTagVector[i]);}
  std::cout<<"],\"metrics\":["<<font.GetAscent()<<","<<font.GetAscentPadding()<<","<<font.GetHeight()<<","<<font.GetLineSpacingOffset()<<"],\"active\":[";
  std::map<FontLayer*,int> layers;int idx=0;for(auto&l:font.mFontData->mFontLayerList)layers[&l]=idx++;
  std::map<Image*,std::string> names;bool first=true;
  for(auto&l:font.mActiveLayerList){
   if(!first)std::cout<<",";first=false;
   int i=layers[l.mBaseFontLayer];auto*im=l.mScaledImage;
   std::string name=l.mOwnsImage?"scaled:"+std::to_string(i):im?im->name:"none";
   if(im)names[im]=name;
   std::cout<<"{\"index\":"<<i<<",\"scaled\":"<<(l.mOwnsImage?"true":"false")<<",\"width\":"<<(im?im->mWidth:0)<<",\"height\":"<<(im?im->mHeight:0)<<",\"rects\":[";
   for(int c=0;c<256;c++){if(c)std::cout<<",";rect(l.mScaledCharImageRects[c]);}
   std::cout<<"],\"stretchRequests\":"<<(l.mOwnsImage?static_cast<MemoryImage*>(im)->stretches.size():0)<<"}";
  }
  std::cout<<"],\"width\":"<<font.StringWidth(text)<<",\"charWidths\":[";
  char prev=0;first=true;for(char c:text){if(!first)std::cout<<",";first=false;std::cout<<font.CharWidthKern(c,prev);prev=c;}
  Graphics gfx;gfx.SetColor(Color(9,8,7,6));gfx.SetDrawMode(mode);gfx.SetColorizeImages(false);
  Rect clip(3,5,12,7);RectList areas;int drawn=0;font.DrawStringEx(&gfx,x,y,text,Color(r,g,b,a),&clip,&areas,&drawn);
  std::cout<<"],\"drawWidth\":"<<drawn<<",\"areas\":[";first=true;for(auto&z:areas){if(!first)std::cout<<",";first=false;rect(z);}
  std::cout<<"],\"paints\":[";first=true;for(auto&z:gfx.paints){
   if(!first)std::cout<<",";first=false;std::cout<<"{\"image\":";jsonString(names[z.image]);std::cout<<",\"x\":"<<z.x<<",\"y\":"<<z.y<<",\"src\":";rect(z.src);
   std::cout<<",\"mode\":"<<z.mode<<",\"color\":";tint(z.color);std::cout<<"}";
  }
  std::cout<<"],\"restored\":[";tint(gfx.GetColor());std::cout<<","<<gfx.GetDrawMode()<<","<<(gfx.GetColorizeImages()?"true":"false")<<"]}\n";
 }
}
