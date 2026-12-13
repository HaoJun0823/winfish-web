// Win32-width CPU fixture. Hardware endpoints record requests only.
#include "Common.h"
#include "Color.h"
#include "Rect.h"
#include "SexyMatrix.h"
#include <iostream>
#include <memory>
#include <cassert>
#include <iomanip>
using namespace Sexy;
namespace Sexy {
using DWORD=uint32_t;using ushort=uint16_t;using HRESULT=int;
const ulong MEMORYCHECK_ID=0x4beefade;
#define OPTIMIZE_SOFTWARE_DRAWING
#define DBG_ASSERTE(x) assert(x)
#define FALSE 0
#define ZeroMemory(p,n) memset(p,0,n)
bool gOptimizeSoftwareDrawing=true;
const int DDBLT_WAIT=1,DDBLT_KEYSRC=2,DDLOCK_SURFACEMEMORYPTR=4,DDLOCK_WAIT=8,DD_OK=0;
struct DDBLTFX{unsigned dwSize;};
class NativeDisplay;
class DDImage;
struct SexyAppBase{uchar mAdd8BitMaxTable[512];SexyAppBase(){for(int i=0;i<512;i++)mAdd8BitMaxTable[i]=min(i,255);}};
struct TriVertex{float x,y,u,v;uint32_t color;};
class Image{
 public:
 int mWidth=0,mHeight=0;bool mDrawn=false;
 virtual ~Image()=default;
 int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}
 virtual void Blt(Image*,int,int,const Rect&,const Color&,int){}
 virtual void BltMirror(Image*,int,int,const Rect&,const Color&,int){}
 virtual void BltRotated(Image*,float,float,const Rect&,const Rect&,const Color&,int,double,float,float){}
 virtual void BltF(Image*,float,float,const Rect&,const Rect&,const Color&,int){}
 virtual void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){assert(false);}
};
int memoryCalls=0,hardwareCalls=0,d3dCalls=0,hardwareFlags=0;
class MemoryImage:public Image{
 public:
 ulong*mBits=nullptr,*mColorTable=nullptr,*mNativeAlphaData=nullptr;
 uchar*mColorIndices=nullptr,*mRLAlphaData=nullptr,*mRLAdditiveData=nullptr;
 bool mBitsChanged=false,mForcedMode=false,mHasTrans=false,mHasAlpha=false,mIsVolatile=false;
 int mBitsChangedCount=0;
 SexyAppBase app;SexyAppBase*mApp=&app;
 bool BltRotatedClipHelper(float&,float&,const Rect&,const Rect&,double,FRect&,float,float);
 void BltRotated(Image*,float,float,const Rect&,const Rect&,const Color&,int,double,float,float)override;
 void BltF(Image*,float,float,const Rect&,const Rect&,const Color&,int)override;
 void BltMatrixHelper(Image*,float,float,const SexyMatrix3&,const Rect&,const Color&,int,const Rect&,void*,int,int,bool);
 void BltTrianglesTexHelper(Image*,const TriVertex[][3],int,const Rect&,const Color&,int,void*,int,int,float,float,bool);
 void BltMatrix(Image*,float,float,const SexyMatrix3&,const Rect&,const Color&,int,const Rect&,bool);
 void BltTrianglesTex(Image*,const TriVertex[][3],int,const Rect&,const Color&,int,float,float,bool);
 ~MemoryImage()override{delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;delete[]mRLAlphaData;delete[]mRLAdditiveData;}
 void BitsChanged();void CommitBits();void DeleteNativeData();void DeleteSWBuffers();
 void*GetNativeAlphaData(NativeDisplay*);uchar*GetRLAlphaData();uchar*GetRLAdditiveData(NativeDisplay*);
 // Controlled palette-to-raw endpoint, NOT the original GetBits body.
 // Raw/indexed tests start with committed flags and lossless palettes;
 // no native-alpha, device readback or purge is simulated here.
 ulong*GetBits(){
  if(mColorTable){
   assert(!mBits&&mColorIndices&&!mNativeAlphaData);
   mBits=new ulong[mWidth*mHeight+1];
   for(int i=0;i<mWidth*mHeight;i++)mBits[i]=mColorTable[mColorIndices[i]];
   mBits[mWidth*mHeight]=MEMORYCHECK_ID;
   delete[]mColorTable;mColorTable=nullptr;
   delete[]mColorIndices;mColorIndices=nullptr;
  }
  assert(mBits&&!mColorTable);return mBits;
 }
 ulong pixel(int i){return mColorTable?mColorTable[mColorIndices[i]]:mBits[i];}
 // Used only by the route matrix. Pixel oracle never uses this endpoint.
 void Blt(Image*,int,int,const Rect&,const Color&,int)override{memoryCalls++;}
 void set(const std::vector<ulong>&v,int w,int h,bool indexed,bool commit){
  delete[]mBits;delete[]mColorTable;delete[]mColorIndices;mBits=nullptr;mColorTable=nullptr;mColorIndices=nullptr;
  mWidth=w;mHeight=h;assert((int)v.size()==w*h);
  if(indexed){
   mColorTable=new ulong[256];mColorIndices=new uchar[w*h];std::map<ulong,int>dict;int n=0;
   for(int i=0;i<w*h;i++){
    if(!dict.count(v[i])){assert(n<256);dict[v[i]]=n;mColorTable[n++]=v[i];}
    mColorIndices[i]=dict[v[i]];
   }
   // Defined unused slots do not introduce extra alpha classes.
   for(int i=n;i<256;i++)mColorTable[i]=v[0];
  }else{
   mBits=new ulong[w*h+1];std::copy(v.begin(),v.end(),mBits);mBits[w*h]=MEMORYCHECK_ID;
  }
  BitsChanged();if(commit)CommitBits();
 }
};
struct Surface{
 int Blt(RECT*,Surface*,RECT*,DWORD flags,DDBLTFX*){hardwareCalls++;hardwareFlags=flags;return DD_OK;}
 void Unlock(void*){}
 int Lock(void*,void*,int,void*){return DD_OK;}
};
using LPDIRECTDRAWSURFACE=Surface*;
struct PixelFormat{int dwRGBBitCount;ulong dwRBitMask,dwGBitMask,dwBBitMask;};
struct LockedDesc{void*lpSurface;int lPitch;PixelFormat ddpfPixelFormat;};
struct D3DStub{
 std::vector<int>mTransformStack;
 void Blt(Image*,int,int,const Rect&,const Color&,int){d3dCalls++;}
 void BltMirror(Image*,int,int,const Rect&,const Color&,int){d3dCalls++;}
 void BltRotated(Image*,float,float,const Rect*,const Color&,int,double,float,float,const Rect&){d3dCalls++;}
 void BltClipF(Image*,float,float,const Rect&,const Rect*,const Color&,int){d3dCalls+=2;}
 void Blt(Image*,float,float,const Rect&,const Color&,int,bool){d3dCalls++;}
 void BltTransformed(Image*,const Rect*,const Color&,int,const Rect&,const SexyMatrix3&,bool,float,float,bool){d3dCalls++;}
 void DrawTrianglesTex(const TriVertex[][3],int,const Color&,int,Image*,float,float,bool){d3dCalls++;}

};
class NativeDisplay{
 public:
 bool mIs3D=false;Surface draw;Surface*mDrawSurface=&draw;
 DDImage*mNewCursorAreaImage=nullptr,*mOldCursorAreaImage=nullptr;D3DStub d3d;D3DStub*mD3DInterface=&d3d;
 int mRedBits,mGreenBits,mBlueBits,mRedShift,mGreenShift,mBlueShift;
 ulong mRedMask,mGreenMask,mBlueMask;
 int mRedAddTable[511],mGreenAddTable[511],mBlueAddTable[511];
 void format(int f){
  mRedBits=f==2?8:5;mGreenBits=f==2?8:f==0?6:5;mBlueBits=mRedBits;mBlueShift=0;mGreenShift=mBlueBits;mRedShift=mBlueBits+mGreenBits;
  mRedMask=((1u<<mRedBits)-1)<<mRedShift;mGreenMask=((1u<<mGreenBits)-1)<<mGreenShift;mBlueMask=(1u<<mBlueBits)-1;
  for(int i=0;i<511;i++){mRedAddTable[i]=min(i,(1<<mRedBits)-1);mGreenAddTable[i]=min(i,(1<<mGreenBits)-1);mBlueAddTable[i]=min(i,(1<<mBlueBits)-1);}
 }
};
class DDImage:public MemoryImage{
 public:
 NativeDisplay*mDDInterface;Surface backing;Surface*mSurface=nullptr;
 bool mNoLock=false,mVideoMemory=false,mFirstPixelTrans=false,mDrawToBits=false;
 int mLockCount=0,locks=0,unlocks=0,cleanup=0;
 LockedDesc mLockedSurfaceDesc{};
 explicit DDImage(NativeDisplay*d):mDDInterface(d){}
 static bool Check3D(Image*);static bool Check3D(DDImage*);
 Surface*GetSurface(){return mSurface?mSurface:&backing;}
 bool LockSurface(){assert(mLockedSurfaceDesc.lpSurface);locks++;mLockCount++;return true;}
 void UnlockSurface(){unlocks++;assert(mLockCount>0);mLockCount--;}
 void DeleteAllNonSurfaceData(){cleanup++;}
 void NormalBlt(Image*,int,int,const Rect&,const Color&);
 void AdditiveBlt(Image*,int,int,const Rect&,const Color&);
 void NormalBltMirror(Image*,int,int,const Rect&,const Color&);
 void AdditiveBltMirror(Image*,int,int,const Rect&,const Color&);
 void Blt(Image*,int,int,const Rect&,const Color&,int)override{}
 void BltMirror(Image*,int,int,const Rect&,const Color&,int)override{}
 void BltRotated(Image*,float,float,const Rect&,const Rect&,const Color&,int,double,float,float)override;
 void BltF(Image*,float,float,const Rect&,const Rect&,const Color&,int)override;
 void BltMatrix(Image*,float,float,const SexyMatrix3&,const Rect&,const Color&,int,const Rect&,bool);
 void BltTrianglesTex(Image*,const TriVertex[][3],int,const Rect&,const Color&,int,float,float,bool);
};
class Graphics{
 public:
 enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};
 Image*mDestImage;Rect mClipRect;int mTransX=0,mTransY=0,mDrawMode=0,mScaleOrigX=0,mScaleOrigY=0;
 double mScaleX=1,mScaleY=1;bool mColorizeImages=true,mFastStretch=false;Color mColor;
 Graphics(Image*d):mDestImage(d),mClipRect(0,0,d->mWidth,d->mHeight){}
 void DrawImage(Image*,int,int,const Rect&);
 void DrawImageMirror(Image*,int,int,const Rect&,bool);
};
}

namespace Sexy {
struct SWHelper{
 struct XYZStruct{float mX,mY,mU,mV;int32_t mDiffuse;};
 struct SWVertex{int x,y,a,r,g,b,u,v;};
 struct SWTextureInfo{const unsigned int*pTexture;unsigned int vShift,uMask,vMask;int pitch;unsigned int endpos;int height;};
 struct SWDiffuse{unsigned int a,r,g,b;};
 struct Shape{std::vector<XYZStruct>v;bool vertexColor;int format,mode;bool blend;};
 struct Packet{std::vector<SWVertex>v;bool vertexColor,textureAlpha,globalColor,blend;int format;};
 static std::vector<Shape> shapes;
 static std::vector<Packet> packets;
 static void SWDrawShape(XYZStruct*v,int n,MemoryImage*im,const Color&c,int mode,const Rect&clip,void*surface,int pitch,int fmt,bool blend,bool vc){
  shapes.push_back({std::vector<XYZStruct>(v,v+n),vc,fmt,mode,blend});
  DrawShapeActual(v,n,im,c,mode,clip,surface,pitch,fmt,blend,vc);
 }
 static void DrawShapeActual(XYZStruct*,int,MemoryImage*,const Color&,int,const Rect&,void*,int,int,bool,bool);
 using signed64=int64_t;
 static void DrawTriangleActual(bool,bool,bool,bool,SWVertex*,unsigned int*,const unsigned int,const SWTextureInfo*,SWDiffuse&,int,bool);
 static void SWDrawTriangle(bool textured,bool talpha,bool mod,bool global,SWVertex*v,unsigned int*fb,const unsigned int pitch,const SWTextureInfo*ti,SWDiffuse&diff,int fmt,bool blend){
  assert(textured);
  std::vector<SWVertex>vs;
  for(int i=0;i<3;i++){SWVertex q{};q.x=v[i].x;q.y=v[i].y;q.u=v[i].u;q.v=v[i].v;if(mod){q.a=v[i].a;q.r=v[i].r;q.g=v[i].g;q.b=v[i].b;}vs.push_back(q);}
  packets.push_back({vs,mod,talpha,global,blend,fmt});
  DrawTriangleActual(textured,talpha,mod,global,v,fb,pitch,ti,diff,fmt,blend);
 }

};
std::vector<SWHelper::Shape>SWHelper::shapes;
std::vector<SWHelper::Packet>SWHelper::packets;
}
#include "extracted-swtri.inc"
uint32_t pixel(int i,int v,int seed){
 unsigned a=v==1?255:v==2?(i%2?255:0):v==3?0:v==4?1:v==5?8:v==6?9:v==7?239:v==8?240:v==9?254:std::vector<int>{0,1,127,128,254,255}[i%6];
 uint32_t rgb=(uint32_t(i)*2654435761u+uint32_t(seed)*0x123456u)&0xffffffu;
 return (a<<24)|rgb;
}
std::vector<uint32_t> pixels(int w,int h,int v,int seed){std::vector<uint32_t>out;for(int i=0;i<w*h;i++)out.push_back(pixel(i,v,seed));return out;}
template<class T>void arr(const std::vector<T>&v){std::cout<<"[";for(size_t i=0;i<v.size();i++){if(i)std::cout<<",";std::cout<<uint32_t(v[i]);}std::cout<<"]";}
void shapes(){
 std::cout<<"[";
 for(size_t j=0;j<SWHelper::shapes.size();j++){
  if(j)std::cout<<",";const auto&s=SWHelper::shapes[j];
  std::cout<<"{\"vertices\":[";
  for(size_t i=0;i<s.v.size();i++){
   if(i)std::cout<<",";const auto&v=s.v[i];
   std::cout<<"{\"x\":"<<v.mX<<",\"y\":"<<v.mY<<",\"u\":"<<v.mU<<",\"v\":"<<v.mV<<",\"color\":"<<uint32_t(v.mDiffuse)<<"}";
  }
  std::cout<<"],\"vertexColor\":"<<(s.vertexColor?"true":"false")<<",\"format\":"<<s.format<<",\"mode\":"<<s.mode<<",\"blend\":"<<(s.blend?"true":"false")<<"}";
 }std::cout<<"]";
}
int main(){
 SWTri_AddAllDrawTriFuncs();
 std::cout<<std::setprecision(17);char kind;int id;
 while(std::cin>>kind>>id){
  NativeDisplay disp;SWHelper::shapes.clear();SWHelper::packets.clear();d3dCalls=0;
  int fmt,mode,blend,W,H,sx,sy,sw,sh,cx,cy,cw,ch,variant,bg,r,g,b,a,forced;float x,y;
  std::cin>>fmt>>mode>>blend>>W>>H>>sx>>sy>>sw>>sh>>cx>>cy>>cw>>ch>>variant>>bg>>forced>>r>>g>>b>>a>>x>>y;
  // Variant 10..19 selects the exact same source pixels, indexed.
  assert(variant>=0&&variant<20);
  const bool indexed=variant>=10;
  MemoryImage src;src.set(pixels(W,H,variant%10,11),W,H,indexed,true);
  if(forced>=0){src.mForcedMode=true;src.mHasAlpha=forced&2;src.mHasTrans=forced&1;}
  MemoryImage mem;DDImage dd(&disp);
  mem.set(pixels(24,20,bg,37),24,20,false,true);mem.mForcedMode=fmt==1;mem.mHasAlpha=fmt!=1;mem.mHasTrans=fmt!=1;
  int pitch=27;std::vector<uint16_t>w16;std::vector<uint32_t>w32;
  for(int i=0;i<pitch*20;i++){uint32_t q=i%pitch>=24?0x5aa55aa5:pixel(i,bg,37);if(fmt==4)w32.push_back(q);else w16.push_back(uint16_t(q));}
  dd.mWidth=24;dd.mHeight=20;
  disp.format(fmt==2?0:fmt==3?1:2);
  dd.mLockedSurfaceDesc={fmt==4?(void*)w32.data():(void*)w16.data(),pitch*(fmt==4?4:2),{fmt==4?32:16,disp.mRedMask,disp.mGreenMask,disp.mBlueMask}};
  Color c(r,g,b,a);Rect clip(cx,cy,cw,ch),s(sx,sy,sw,sh);
  if(kind=='M'){
   SexyMatrix3 m;for(int i=0;i<3;i++)for(int j=0;j<3;j++)std::cin>>m.m[i][j];
   if(fmt<2)mem.BltMatrix(&src,x,y,m,clip,c,mode,s,blend);else dd.BltMatrix(&src,x,y,m,clip,c,mode,s,blend);
  }else if(kind=='T'){
   TriVertex v[2][3];for(auto&tri:v)for(auto&q:tri)std::cin>>q.x>>q.y>>q.u>>q.v>>q.color;
   if(fmt<2)mem.BltTrianglesTex(&src,v,2,clip,c,mode,x,y,blend);else dd.BltTrianglesTex(&src,v,2,clip,c,mode,x,y,blend);
  }else assert(false);
  assert(mem.mBits[24*20]==MEMORYCHECK_ID&&dd.mLockCount==0);
  // A clipped/empty request may never need GetBits.
  assert(src.mBits?src.mBits[W*H]==MEMORYCHECK_ID:src.mColorTable&&src.mColorIndices);
  std::cout<<"{\"case\":"<<id<<",\"bits\":";
  arr(fmt<2?std::vector<uint32_t>(mem.mBits,mem.mBits+24*20):fmt==4?w32:std::vector<uint32_t>(w16.begin(),w16.end()));
  std::cout<<",\"packets\":[";
  for(size_t k=0;k<SWHelper::packets.size();k++){
   if(k)std::cout<<",";const auto&p=SWHelper::packets[k];
   std::cout<<"{\"vertices\":[";
   for(size_t j=0;j<p.v.size();j++){
    if(j)std::cout<<",";const auto&v=p.v[j];std::cout<<"{\"x\":"<<v.x<<",\"y\":"<<v.y<<",\"u\":"<<v.u<<",\"v\":"<<v.v;
    if(p.vertexColor)std::cout<<",\"a\":"<<v.a<<",\"r\":"<<v.r<<",\"g\":"<<v.g<<",\"b\":"<<v.b;std::cout<<"}";
   }
   std::cout<<"],\"vertexColor\":"<<(p.vertexColor?"true":"false")<<",\"textureAlpha\":"<<(p.textureAlpha?"true":"false")<<",\"globalColor\":"<<(p.globalColor?"true":"false")<<",\"blend\":"<<(p.blend?"true":"false")<<",\"format\":"<<p.format<<"}";
  }
  std::cout<<"]}\n";
 }
}
