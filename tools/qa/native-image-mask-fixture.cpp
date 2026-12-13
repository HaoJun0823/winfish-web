// Valid-input fixture only; the historical decoder is not safe for arbitrary files.
#include <cstdio>
#include <cstdint>
#include <cstring>
#include <strings.h>
#include <string>
#include <iostream>
#include <algorithm>
#include "png/png.h"
using std::max;
using PFILE=FILE;using BYTE=uint8_t;using WORD=uint16_t;
#define p_fopen fopen
#define p_fread fread
#define p_fclose fclose
#define stricmp strcasecmp
namespace ImageLib {
 struct Image{int mWidth=0,mHeight=0;uint32_t*mBits=nullptr;~Image(){delete[]mBits;}};
 int gAlphaComposeColor=0xffffff;bool gAutoLoadAlpha=true;
 Image*GetImage(const std::string&,bool);
}
using namespace ImageLib;
Image*GetJPEGImage(const std::string&){return nullptr;}
Image*GetGIFImage(const std::string&){return nullptr;}
Image*GetJPEG2000Image(const std::string&){return nullptr;}
#include "extracted-image.inc"

#include <memory>
#include <cstdarg>
struct DDImage{int mWidth,mHeight;uint32_t*mBits;int changed=0;void BitsChanged(){changed++;}};
struct ImageRes{int mRows,mCols;std::string mPath,mAlphaImage,mAlphaGridImage;};
#define SEXY_PERF_BEGIN(a)
#define SEXY_PERF_END(a)
std::string StrFormat(const char*s,...){return s;}
struct ResourceManager{
 bool Fail(const std::string&){return false;}
 bool LoadAlphaImage(ImageRes*,DDImage*);bool LoadAlphaGridImage(ImageRes*,DDImage*);
};
#include "extracted-masks.inc"
int main(int argc,char**argv){
 FILE*out=fopen(argv[1],"wb");if(!out)return 3;
 int id,rows,cols,autoFlag,color;std::string path,alpha,grid;
 while(std::cin>>id>>path>>alpha>>grid>>rows>>cols>>autoFlag>>color){
  // Source DoLoadImage's computed lookForAlpha is not used. The actual
  // fresh SharedImage path calls GetImage(path,true) in SexyAppBase.
  gAlphaComposeColor=color;auto*im=ImageLib::GetImage(path,true);gAlphaComposeColor=0xffffff;
  bool ok=im!=nullptr;int changed=0;
  if(im){
   DDImage dd{im->mWidth,im->mHeight,im->mBits};
   ImageRes res{rows,cols,path,alpha,grid};ResourceManager m;
   if(alpha!="-")ok=m.LoadAlphaImage(&res,&dd);
   if(ok&&grid!="-")ok=m.LoadAlphaGridImage(&res,&dd);
   changed=dd.changed;
  }
  std::cout<<"{\"case\":"<<id<<",\"found\":"<<(ok?"true":"false");
  if(ok){
   std::cout<<",\"width\":"<<im->mWidth<<",\"height\":"<<im->mHeight<<",\"offset\":"<<ftell(out);
   for(int k=0;k<im->mWidth*im->mHeight;k++){uint32_t c=im->mBits[k];uint8_t v[]={uint8_t(c>>16),uint8_t(c>>8),uint8_t(c),uint8_t(c>>24)};fwrite(v,1,4,out);}
   std::cout<<",\"end\":"<<ftell(out);
  }
  std::cout<<"}\n";delete im;
 }
 fclose(out);
}
