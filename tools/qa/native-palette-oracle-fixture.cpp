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
 bool mWantPal=false;uchar*mNativeAlphaData=nullptr;
 DWORD*mBits=nullptr,*mColorTable=nullptr;uchar*mColorIndices=nullptr;
 int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}
 DWORD*GetBits(){assert(mBits);return mBits;}
 void DeleteSWBuffers(){}void CommitBits();bool Palletize();
 ~MemoryImage(){delete[]mBits;delete[]mColorTable;delete[]mColorIndices;delete[]mNativeAlphaData;}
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
 Surface(int w,int hh,PixelFormat f):pitch(w*bpp(f)),h(hh),bytes(pitch*hh,0){}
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
#undef ulong
#include "Quantize.h"
using Sexy::Quantize8Bit;
#define ulong uint32_t
#include "extracted-texture.inc"

DWORD color(int key,int alphaMode){
 uint32_t a=alphaMode==0?255:alphaMode==1?(key%3==0?0:255):(key*43+17)%256;
 return (a<<24)|((uint32_t(key)*2654435761u+0x123456u)&0xffffffu);
}
int main(int argc,char**argv){
 assert(argc==2);std::ofstream payload(argv[1],std::ios::binary);
 int id,w,h,count,mode,order,attempt,flags,allowPalette;
 while(std::cin>>id>>w>>h>>count>>mode>>order>>attempt>>flags>>gSupportedPixelFormats>>allowPalette){
  gMinTextureWidth=gMinTextureHeight=8;gMaxTextureWidth=gMaxTextureHeight=16;gMaxTextureAspectRatio=2;
  paletteSucceeds=allowPalette;requested=PixelFormat_Unknown;
  MemoryImage im;im.mWidth=w;im.mHeight=h;im.mD3DFlags=flags;im.mBits=new DWORD[w*h];
  for(int i=0;i<w*h;i++){
   int k=i%count;if(order==1)k=count-1-k;else if(order==2)k=(k+count/2)%count;
   im.mBits[i]=color(k,mode);
  }
  std::vector<DWORD> original(im.mBits,im.mBits+w*h);
  // Direct Quantize8Bit has a defined prefix and may modify its outputs
  // before returning false. Compare the wrapper's transactional state,
  // and verify the native direct algorithm never fills the unused tail.
  DWORD table[256];std::fill(table,table+256,0xdeadbeefu);
  std::vector<uchar> indices(w*h,0xa5);
  bool direct=Sexy::Quantize8Bit(im.mBits,w,h,indices.data(),table);
  assert(direct==(count<=256));
  if(direct)for(int k=count;k<256;k++)assert(table[k]==0xdeadbeefu);
  im.mNativeAlphaData=new uchar[1];
  bool success=attempt?im.Palletize():false;
  bool preserved=im.mBits&&std::equal(original.begin(),original.end(),im.mBits);
  bool idempotent=false,expandedExact=false,tailUntouched=direct;
  if(success){
   assert(im.mColorTable&&im.mColorIndices&&!im.mBits&&!im.mNativeAlphaData&&im.mWantPal);
   expandedExact=true;
   for(int i=0;i<w*h;i++){
    assert(im.mColorIndices[i]==indices[i]);assert(im.mColorIndices[i]<count);
    expandedExact &= im.mColorTable[im.mColorIndices[i]]==original[i];
   }
   for(int i=0;i<count;i++)assert(im.mColorTable[i]==table[i]);
   auto*t=im.mColorTable;auto*j=im.mColorIndices;idempotent=im.Palletize()&&t==im.mColorTable&&j==im.mColorIndices;
   // Native new[] does not initialize unused entries. Only this fixture
   // fills them, to make later packed palette records deterministic.
   std::fill(im.mColorTable+count,im.mColorTable+256,0u);
  }else assert(preserved&&im.mNativeAlphaData&&!im.mColorTable&&!im.mColorIndices&&!im.mWantPal);
  TextureData d;d.CreateTextures(&im,nullptr,&draw);
  std::cout<<"{\"case\":"<<id<<",\"directSuccess\":"<<(direct?"true":"false")
   <<",\"converted\":"<<(success?"true":"false")<<",\"rawPreserved\":"<<(preserved?"true":"false")
   <<",\"idempotent\":"<<(idempotent?"true":"false")<<",\"expandedExact\":"<<(expandedExact?"true":"false")
   <<",\"hasAlpha\":"<<(im.mHasAlpha?"true":"false")<<",\"hasTrans\":"<<(im.mHasTrans?"true":"false")
   <<",\"format\":"<<requested<<",\"supportedFormats\":"<<gSupportedPixelFormats
   <<",\"allocationSupported\":"<<(d.mPixelFormat!=PixelFormat_Unknown?"true":"false")
   <<",\"allocatedBytes\":"<<d.mTexMemSize<<",\"definedPaletteEntries\":"<<(success?count:0)
   <<",\"payloadOffset\":"<<payload.tellp();
  if(success){payload.write((char*)im.mColorIndices,w*h);payload.write((char*)im.mColorTable,count*4);}
  for(auto&p:d.mTextures)if(p.mTexture)payload.write((char*)p.mTexture->bytes.data(),p.mTexture->bytes.size());
  if(d.mPalette)payload.write((char*)d.mPalette->data.data(),1024);
  std::cout<<",\"payloadEnd\":"<<payload.tellp()<<"}\n";
 }
}
