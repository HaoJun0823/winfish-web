// Scoped Win32 texture upload fixture, not a DirectDraw implementation.
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>
using std::min;using std::max;using std::string;
using DWORD=uint32_t;using uchar=uint8_t;using ushort=uint16_t;
#define ulong uint32_t
constexpr int MAX_TEXTURE_SIZE=1024;
enum{D3DImageFlag_MinimizeNumSubdivisions=1,D3DImageFlag_Use64By64Subdivisions=2,D3DImageFlag_UseA4R4G4B4=4,D3DImageFlag_UseA8R8G8B8=8};
enum PixelFormat{PixelFormat_Unknown=0,PixelFormat_A8R8G8B8=1,PixelFormat_A4R4G4B4=2,PixelFormat_R5G6B5=4,PixelFormat_Palette8=8};
int gMinTextureWidth,gMinTextureHeight,gMaxTextureWidth,gMaxTextureHeight,gMaxTextureAspectRatio,gSupportedPixelFormats;
bool paletteSucceeds;
int bpp(PixelFormat f){return f==PixelFormat_A8R8G8B8?4:f==PixelFormat_Palette8?1:2;}
struct MemoryImage{
 int mWidth,mHeight,mD3DFlags,mBitsChangedCount=1;
 bool mBitsChanged=true,mForcedMode=false,mHasTrans=false,mHasAlpha=false;
 std::vector<DWORD> bits,palette;std::vector<uchar> indices;
 DWORD*mBits=nullptr,*mColorTable=nullptr;uchar*mColorIndices=nullptr;
 int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}
 DWORD*GetBits(){assert(mBits);return mBits;}
 void DeleteSWBuffers(){}void CommitBits();
};
struct PALETTEENTRY{uchar r,g,b,a;};
struct Palette{std::vector<PALETTEENTRY>data;};using LPDIRECTDRAWPALETTE=Palette*;
constexpr int DDPCAPS_8BIT=1,DDPCAPS_ALPHA=2,DDPCAPS_ALLOW256=4,DDLOCK_SURFACEMEMORYPTR=1,DDLOCK_WAIT=2,DDLOCK_WRITEONLY=4;
using HRESULT=int;
#define SUCCEEDED(v) ((v)>=0)
string GetDirectXErrorString(int){return "fixture palette allocation rejected";}
struct DDSURFACEDESC2{int dwSize,lPitch,dwHeight;void*lpSurface;};
struct Surface{
 int pitch,h;std::vector<uchar> bytes;Palette*palette=nullptr;
 Surface(int w,int hh,PixelFormat f):pitch((w*bpp(f)+3)/4*4+8),h(hh),bytes(pitch*hh,0xa5){}
 int Lock(void*,DDSURFACEDESC2*d,int,void*){d->lPitch=pitch;d->dwHeight=h;d->lpSurface=bytes.data();return 0;}
 int Unlock(void*){return 0;}void SetPalette(Palette*p){palette=p;}
};
using LPDIRECTDRAWSURFACE7=Surface*;using LPDIRECT3DDEVICE7=void*;
struct Draw{
 int CreatePalette(int,PALETTEENTRY*entries,Palette**out,void*){
  if(!paletteSucceeds)return -1;
  *out=new Palette;(*out)->data.assign(entries,entries+256);return 0;
 }
}draw;
using LPDIRECTDRAW7=Draw*;
struct D3DInterface{static bool CheckDXError(int r,const char*){assert(!r);return r!=0;}};
PixelFormat requested=PixelFormat_Unknown;
Surface*CreateTextureSurface(void*,Draw*,int w,int h,PixelFormat f){
 requested=f;return gSupportedPixelFormats&f?new Surface(w,h,f):nullptr;
}
struct TextureDataPiece{Surface*mTexture=nullptr;int mWidth,mHeight;};
struct TextureData{
 int mTexPieceWidth=64,mTexPieceHeight=64,mTexVecWidth=0,mTexVecHeight=0,mImageFlags=0;
 int mWidth=0,mHeight=0,mBitsChangedCount=0,mTexMemSize=0;
 float mMaxTotalU=0,mMaxTotalV=0;PixelFormat mPixelFormat=PixelFormat_Unknown;Palette*mPalette=nullptr;
 std::vector<TextureDataPiece>mTextures;
 void ReleaseTextures(){for(auto&p:mTextures)delete p.mTexture;mTextures.clear();delete mPalette;mPalette=nullptr;mTexMemSize=0;}
 ~TextureData(){ReleaseTextures();}
 void CreateTextureDimensions(MemoryImage*);
 void CreateTextures(MemoryImage*,LPDIRECT3DDEVICE7,LPDIRECTDRAW7);
 LPDIRECTDRAWSURFACE7 GetTexture(int,int,int&,int&,float&,float&,float&,float&);
};
#include "extracted-texture.inc"
DWORD makeColor(int i,int alphaMode){
 unsigned a=alphaMode==0?255:alphaMode==1?(i%3==0?0:255):(i*43+17)%256;
 return (a<<24)|((unsigned((i*73+19)%256))<<16)|((unsigned((i*11+203)%256))<<8)|unsigned((i*31+7)%256);
}
void printLayout(const TextureData&d,int w,int h){
 std::cout<<"\"layout\":{\"width\":"<<w<<",\"height\":"<<h<<",\"pieceWidth\":"<<d.mTexPieceWidth<<",\"pieceHeight\":"<<d.mTexPieceHeight
 <<",\"columns\":"<<d.mTexVecWidth<<",\"rows\":"<<d.mTexVecHeight<<",\"pieces\":[";
 for(size_t i=0;i<d.mTextures.size();i++){
  if(i)std::cout<<',';auto&p=d.mTextures[i];int x=i%d.mTexVecWidth*d.mTexPieceWidth,y=i/d.mTexVecWidth*d.mTexPieceHeight;
  std::cout<<"{\"x\":"<<x<<",\"y\":"<<y<<",\"width\":"<<p.mWidth<<",\"height\":"<<p.mHeight<<",\"contentWidth\":"<<min(w-x,p.mWidth)<<",\"contentHeight\":"<<min(h-y,p.mHeight)<<'}';
 }
 std::cout<<"]}";
}
int main(int argc,char**argv){
 assert(argc==2);std::ofstream payload(argv[1],std::ios::binary);
 int id,kind,w,h,flags,alphaMode,indexed,allowPalette,sx,sy,sw,sh;
 std::cout<<std::setprecision(17);
 while(std::cin>>id>>kind>>w>>h>>flags>>gMinTextureWidth>>gMinTextureHeight>>gMaxTextureWidth>>gMaxTextureHeight>>gMaxTextureAspectRatio>>gSupportedPixelFormats>>alphaMode>>indexed>>allowPalette>>sx>>sy>>sw>>sh){
  MemoryImage im;im.mWidth=w;im.mHeight=h;im.mD3DFlags=flags;TextureData d;d.mImageFlags=flags;
  requested=PixelFormat_Unknown;paletteSucceeds=allowPalette;
  if(kind){
   if(indexed){for(int i=0;i<256;i++)im.palette.push_back(makeColor(i,alphaMode));for(int i=0;i<w*h;i++)im.indices.push_back((i*17+3)%256);
    im.mColorTable=im.palette.data();im.mColorIndices=im.indices.data();}
   else{for(int i=0;i<w*h;i++)im.bits.push_back(makeColor(i,alphaMode));im.mBits=im.bits.data();}
   d.CreateTextures(&im,nullptr,&draw);
  }else d.CreateTextureDimensions(&im);
  std::cout<<"{\"case\":"<<id<<',';printLayout(d,w,h);
  std::cout<<",\"slices\":[";
  bool first=true;for(int y=sy;y<sy+sh;){
   int hh=0;for(int x=sx;x<sx+sw;){
    int ww=sx+sw-x;hh=sy+sh-y;float u1,v1,u2,v2;
    d.GetTexture(x,y,ww,hh,u1,v1,u2,v2);assert(ww>0&&hh>0);
    if(!first)std::cout<<',';first=false;
    int piece=y/d.mTexPieceHeight*d.mTexVecWidth+x/d.mTexPieceWidth;
    std::cout<<"{\"piece\":"<<piece<<",\"x\":"<<x<<",\"y\":"<<y<<",\"width\":"<<ww<<",\"height\":"<<hh<<",\"u1\":"<<u1<<",\"v1\":"<<v1<<",\"u2\":"<<u2<<",\"v2\":"<<v2<<'}';
    x+=ww;
   }y+=hh;
  }
  std::cout<<']';
  if(kind){
   std::cout<<",\"hasAlpha\":"<<(im.mHasAlpha?"true":"false")<<",\"hasTrans\":"<<(im.mHasTrans?"true":"false")
   <<",\"format\":"<<requested<<",\"supportedFormats\":"<<gSupportedPixelFormats
   <<",\"allocationSupported\":"<<(d.mPixelFormat!=PixelFormat_Unknown?"true":"false")
   <<",\"allocatedBytes\":"<<d.mTexMemSize<<",\"payloadOffset\":"<<payload.tellp()<<",\"pitches\":[";
   bool a=true;for(auto&p:d.mTextures)if(p.mTexture){if(!a)std::cout<<',';a=false;std::cout<<p.mTexture->pitch;
     payload.write((char*)p.mTexture->bytes.data(),p.mTexture->bytes.size());}
   std::cout<<"],\"paletteBytes\":"<<(d.mPalette?1024:0);
   if(d.mPalette)payload.write((char*)d.mPalette->data.data(),1024);
   std::cout<<",\"payloadEnd\":"<<payload.tellp();
  }
  std::cout<<"}\n";
 }
}
