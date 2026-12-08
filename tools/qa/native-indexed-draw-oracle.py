#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'DDImage.h': 'e32936f6526f8bbdf1616c76ab3913014ed45d3383a0762fdf900feff00cc286', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c'}
PINS["MI_GetRLAlphaData.inc"]="b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596"
PINS["ResourceManager.cpp"]="08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806"
PINS.update({'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'MI_GetRLAlphaData.inc': 'b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596', 'DDI_AlphaBlt.inc': 'ab411b5e810733e229151edaa1dc1e0339a7026f0d6611d6e45ef25754ecb6df', 'DDI_Additive.inc': '942933fae5f030da1f426cfd7c17c2b872af67b90314c54dec1a3f7667173a01', 'DDI_FastBlt_NoAlpha.inc': 'e045a8879453eeb3af5739b49766214a561441f661265f1f10d77d8573fe2bb4', 'DDI_NormalBlt_Volatile.inc': 'dca751419e0cdd56567353ca6ba9853b99742f17cca23a773528873e790a2316', 'MI_SlowStretchBlt.inc': 'fde45936701fafdb170ffd5194b94da17eade246308753f1dfb7eacd2437b16f', 'DDI_FastStretch.inc': '601a8858b940413f96f2b089423627f7fb6f4c01b3d44dd87750d2f167b04a95', 'DDI_FastStretch_Additive.inc': '956d31e61f613a52ff1b68063c74bf761d9074a0632f27afccd4106a5054dc0f'})
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
PINS["Quantize.cpp"]="1a25ed303131114629e8875245510fcc0c476dcb6c3f7d68b640cd6cdd50f081"
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h']+[k for k in texts if k.endswith('.inc')]:(out/name).write_text(texts[name])
 (out/'Common.h').write_text(COMMON)
 bodies=[]
 def add(file,sig):bodies.append(sig+extract(texts[file],sig))
 (out/'MI_GetRLAlphaData.inc').write_text(texts['MI_GetRLAlphaData.inc'])
 for sig in ['void MemoryImage::CommitBits()','void MemoryImage::BitsChanged()','void MemoryImage::DeleteNativeData()','void MemoryImage::DeleteSWBuffers()','void MemoryImage::DeleteExtraBuffers()','void MemoryImage::Delete3DBuffers()','void MemoryImage::PurgeBits()','void MemoryImage::ReInit()','ulong* MemoryImage::GetBits()','void* MemoryImage::GetNativeAlphaData(NativeDisplay *theDisplay)','uchar* MemoryImage::GetRLAlphaData()','uchar* MemoryImage::GetRLAdditiveData(NativeDisplay *theNative)']:add('MemoryImage.cpp',sig)
 for sig in ['bool DDImage::Check3D(DDImage *theImage)','bool DDImage::LockSurface()','bool DDImage::UnlockSurface()','bool DDImage::GenerateDDSurface()','void DDImage::DeleteDDSurface()','void DDImage::RehupFirstPixelTrans()','LPDIRECTDRAWSURFACE DDImage::GetSurface()','void DDImage::CommitBits()','ulong* DDImage::GetBits()','void DDImage::BitsChanged()','void DDImage::PurgeBits()','void DDImage::ReInit()','void DDImage::DeleteAllNonSurfaceData()','void DDImage::DeleteNativeData()','void DDImage::DeleteExtraBuffers()','void DDImage::SetVideoMemory(bool wantVideoMemory)','void DDImage::SetSurface(LPDIRECTDRAWSURFACE theSurface)']:add('DDImage.cpp',sig)
 for sig in ['bool DDImage::Check3D(Image *theImage)']:add('DDImage.cpp',sig)
 for name in ['NormalBlt','AdditiveBlt','NormalBltMirror','AdditiveBltMirror','Blt','BltMirror','StretchBlt','StretchBltMirror']:
  start=texts['DDImage.cpp'].index('void DDImage::'+name+'(');end=texts['DDImage.cpp'].index('{',start);add('DDImage.cpp',texts['DDImage.cpp'][start:end].strip())
 for sig in ['bool MemoryImage::StretchBltClipHelper(const Rect &theSrcRect, const Rect &theClipRect, const Rect &theDestRect, FRect &theSrcRectOut, Rect &theDestRectOut)','bool MemoryImage::StretchBltMirrorClipHelper(const Rect &theSrcRect, const Rect &theClipRect, const Rect &theDestRect, FRect &theSrcRectOut, Rect &theDestRectOut)']:add('MemoryImage.cpp',sig)
 add('Image.cpp','void Image::BltMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor, int theDrawMode)')
 for sig in ['void Graphics::DrawImage(Image* theImage, int theX, int theY, const Rect& theSrcRect)','void Graphics::DrawImageMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, bool mirror)','void Graphics::DrawImage(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect)','void Graphics::DrawImageMirror(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect, bool mirror)']:add('Graphics.cpp',sig)
 add('MemoryImage.cpp','bool MemoryImage::Palletize()')
 add('DDImage.cpp','bool DDImage::Palletize()')
 add('Quantize.cpp','bool Sexy::Quantize8Bit(const ulong* theSrcBits, int theWidth, int theHeight, uchar* theDestColorIndices, ulong* theDestColorTable)')
 bodies[-1]=bodies[-1].replace('bool Sexy::Quantize8Bit','bool Quantize8Bit',1)
 rm=texts['ResourceManager.cpp']
 start=rm.index('aDDImage->mPurgeBits = theRes->mPurgeBits;')
 end=rm.index('if (theRes->mA4R4G4B4)',start)
 tail=rm.index('if (aDDImage->mPurgeBits)',end)
 tailend=rm.index('ResourceLoadedHook(theRes);',tail)
 # Extract only the actual raw resource flags block and final purge.
 # No replacement alpha, palette, shared image or animation code.
 (out/'resource-flags-original.inc').write_text(rm[start:end]+rm[tail:tailend])
 bodies.append('void ApplyResourceFlags(DDImage* aDDImage,bool ddsurface,bool purge,bool pal){ struct Res{bool mDDSurface,mPurgeBits,mPalletize;};Res res{ddsurface,purge,pal};Res*theRes=&res;aDDImage->CommitBits();\n'+rm[start:end]+rm[tail:tailend]+'\n}')
 original='\n'.join(bodies);(out/'original-extracted-device.inc').write_text(original)
 # Safe fixture-only adaptations: correct 3 mismatched scalar deletes
 # of native new[] arrays, remove 3 unused rounding locals whose
 # shift count is -1 on 32-bit. Preserve all executed pixel arithmetic.
 adapted=original.replace('mColorTable = new ulong[256];','mColorTable = new ulong[256]();').replace('delete aUsedColorArray;', 'delete[] aUsedColorArray;').replace('delete a16Bits;', 'delete[] a16Bits;')
 for c in ['R','G','B']:
  import re
  adapted,n=re.subn(r'\s*int a'+c+r'Round = \(1 << \(7 - mDDInterface->m(?:Red|Green|Blue)Bits\)\);','',adapted)
  assert n==1
 (out/'extracted-device.inc').write_text(texts['Color.cpp'][texts['Color.cpp'].index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')+'\nnamespace Sexy {\n'+adapted+'\n}')
 shutil.copyfile(P(__file__).with_name('native-indexed-draw-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-fwrapv','-Wno-narrowing','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)


 patterns=[
  [0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],
  [0x00123456,0xff123456,0xff123457,0x00abcdef,0xff000000,0xfff8fcf8],
  [0x80123456,0xff123456,0x00123456,0xff000000,0x01abcdef,0xffffffff],
  [0x00123456]*6
 ]
 cases=[]
 poses=[
  (0,0,0,1,1,3,2,0,0,12,10,255,255,255,255),
  (2,0,1,2,2,7,5,0,0,12,10,255,255,255,255),
  (0,0,0,-1,1,3,2,0,0,12,10,99,151,231,127),
  (1,0,0,4,3,3,2,0,0,12,10,255,255,255,255),
  (0,1,0,1,2,3,2,0,0,12,10,128,128,128,191),
  (2,1,1,2,2,7,5,0,0,12,10,255,255,255,255),
  (3,0,0,-1,-1,7,5,0,0,12,10,255,255,255,255),
  (4,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (5,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (6,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (0,0,0,2,1,3,2,0,0,12,10,255,255,255,255),
  (7,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (8,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (2,0,1,-1,2,8,5,0,0,12,10,255,255,255,255),
  (9,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (1,0,0,2,1,3,2,0,0,12,10,99,151,231,127),
  (3,1,0,1,2,6,5,0,0,12,10,128,128,128,191),
  (10,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (6,0,0,0,0,0,0,0,0,12,10,255,255,255,255),
  (0,0,0,2,1,3,2,0,0,12,10,255,255,255,255)
 ]
 for f,bits,first,dd,purge in itertools.product(range(3),patterns,[0,1],[0,1],[0,1]):
  cases.append(dict(fmt=f,W=3,H=2,first=first,dd=dd,purge=purge,bits=bits,ops=poses))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['fmt'],c['W'],c['H'],c['first'],c['dd'],c['purge'],len(c['ops']),*c['bits'],*[v for q in c['ops'] for v in q]]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-indexed-draw-web.mjs')),str(out)],stdout=f,check=True)
 count=0;bad=[];steps=0;elements=0
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None
   n=json.loads(x);w=json.loads(y);count+=1;steps+=len(n['steps'])
   elements+=sum(len(s[k] or []) for s in n['steps'] for k in ['raw','native','alpha','additive','surface','indices','colors','target'])
   if n!=w:
    for i,(ns,ws) in enumerate(zip(n['steps'],w['steps'])):
     if ns!=ws:bad.append(dict(case=n['case'],step=i,native=ns,web=ws));break
 rep=dict(cases=count,matched=count-len(bad),steps=steps,arrayElements=elements,mismatches=bad[:20],scope='Actual ResourceManager palette flag block and indexed Graphics/DDImage integer/mirror/fast stretch. Defined palette entries and zero-tail convention; hardware endpoint is controlled CPU copy/nearest resize.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='mismatches'},indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
