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
int main(int argc,char**argv){
 if(argc!=2)return 2;
 FILE*out=fopen(argv[1],"wb");if(!out)return 3;
 std::string path;int id,alpha,color;
 while(std::cin>>id>>path>>alpha>>color){
  gAlphaComposeColor=color;Image*i=GetImage(path,alpha);
  std::cout<<"{\"case\":"<<id<<",\"found\":"<<(i?"true":"false");
  if(i){
   std::cout<<",\"width\":"<<i->mWidth<<",\"height\":"<<i->mHeight<<",\"offset\":"<<ftell(out);
   for(int k=0;k<i->mWidth*i->mHeight;k++){
    uint32_t c=i->mBits[k];uint8_t v[]={uint8_t(c>>16),uint8_t(c>>8),uint8_t(c),uint8_t(c>>24)};fwrite(v,1,4,out);
   }
   std::cout<<",\"end\":"<<ftell(out);delete i;
  }
  std::cout<<"}\n";
 }
 fclose(out);
}
