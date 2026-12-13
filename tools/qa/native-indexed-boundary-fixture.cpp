// SPDX-License-Identifier: AGPL-3.0-only
// Executes the pinned, archived MI_SlowStretchBlt.inc without changing its
// arithmetic. Deliberately padded fixture storage makes original out-of-
// allocation reads observable; padding is NOT an original engine feature.
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <stdexcept>
#include <type_traits>
#include <vector>
namespace fixture {
using ulong=uint32_t;
using uchar=uint8_t;
using std::floor;using std::ceil;
struct Rect {int mX,mY,mWidth,mHeight;};
struct FRect {double mX,mY,mWidth,mHeight;};
struct Image{
 int mWidth,mHeight;
 int GetWidth(){return mWidth;}
};
struct Result{
 int outside=0,sentinel=0,minIndex=0,maxIndex=0;
 std::vector<ulong> words;
};
struct Dest{
 int mWidth;
 std::vector<ulong> data;
 ulong* GetBits(){return data.data();}
 template<class T> void run(Image* theImage,const Rect& theDestRect,const FRect& theSrcRect,int variant,int pad,Result& result){
  auto* aSrcMemoryImage=theImage;
  int n=theImage->mWidth*theImage->mHeight;
  constexpr int extra=512;
  std::vector<T> store(n+2*extra);
  T* aSrcBits=store.data()+extra;
  ulong palette[256]={};
  for(int i=0;i<n;i++){
   ulong word;
   if(variant==0)word=0xff000000u|((i*41%256)<<16)|((i*73%256)<<8)|(i*19%256);
   else if(variant==1)word=((i%3==0?128u:255u)<<24)|((i*97%256)<<16)|((i*31%256)<<8)|(i*59%256);
   else if(variant==2)word=0xff000000u;
   else word=0xffffffffu;
   palette[i]=word;
   if constexpr(std::is_same_v<T,uchar>)aSrcBits[i]=static_cast<uchar>(i);
   else aSrcBits[i]=word;
  }
  palette[254]=0;palette[255]=0xffffffffu;
  for(int i=-extra;i<n+extra;i++)if(i<0||i>=n){
   if constexpr(std::is_same_v<T,uchar>)aSrcBits[i]=pad?255:254;
   else aSrcBits[i]=i==n?0x4beefadeu:pad?0xffffffffu:0;
  }
  auto read=[&](const T* ptr)->ulong{
   auto k=ptr-aSrcBits;
   if(k<-extra||k>=n+extra)throw std::runtime_error("fixture padding limit");
   result.minIndex=std::min(result.minIndex,int(k));result.maxIndex=std::max(result.maxIndex,int(k));
   if(k==n&&std::is_same_v<T,ulong>)result.sentinel++;
   else if(k<0||k>=n)result.outside++;
   if constexpr(std::is_same_v<T,uchar>)return palette[*ptr];
   else return *ptr;
  };
  ulong* aDestEnd=GetBits()+data.size();
  #define SRC_TYPE T
  #define READ_COLOR(ptr) read(ptr)
  #define ZeroMemory(ptr,bytes) std::memset(ptr,0,bytes)
  #define DBG_ASSERTE(expr) assert(expr)
  #include "MI_SlowStretchBlt.inc"
  #undef DBG_ASSERTE
  #undef ZeroMemory
  #undef READ_COLOR
  #undef SRC_TYPE
  result.words=data;
 }
};
}

int main(){
 using namespace fixture;
 int id,w,h,sx,sy,sw,sh,dx,dy,dw,dh,cx,cy,cw,ch,variant;
 while(std::cin>>id>>w>>h>>sx>>sy>>sw>>sh>>dx>>dy>>dw>>dh>>cx>>cy>>cw>>ch>>variant){
  Image src{w,h};int l=std::max(dx,cx),t=std::max(dy,cy),rr=std::min(dx+dw,cx+cw),bb=std::min(dy+dh,cy+ch);
  if(rr<=l||bb<=t)return 3;
  Rect target{0,0,rr-l,bb-t};
  double fx=double(sw)/dw,fy=double(sh)/dh;
  FRect rect{sx+(l-dx)*fx,sy+(t-dy)*fy,sw+(target.mWidth-dw)*fx,sh+(target.mHeight-dh)*fy};
  for(int indexed=0;indexed<2;indexed++)for(int pad=0;pad<2;pad++){
   Dest dst{target.mWidth,std::vector<uint32_t>(target.mWidth*target.mHeight,0)};
   Result r;
   if(indexed)dst.run<uint8_t>(&src,target,rect,variant,pad,r);
   else dst.run<uint32_t>(&src,target,rect,variant,pad,r);
   std::cout<<"{\"id\":"<<id<<",\"indexed\":"<<indexed<<",\"pad\":"<<pad<<",\"outside\":"<<r.outside<<",\"sentinel\":"<<r.sentinel<<",\"minIndex\":"<<r.minIndex<<",\"maxIndex\":"<<r.maxIndex<<",\"words\":[";
   for(size_t i=0;i<r.words.size();i++){if(i)std::cout<<',';std::cout<<r.words[i];}
   std::cout<<"]}\n";
  }
 }
}
