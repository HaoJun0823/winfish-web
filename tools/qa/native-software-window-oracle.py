#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os,random
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'MI_GetRLAlphaData.inc': 'b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596', 'DDI_AlphaBlt.inc': 'ab411b5e810733e229151edaa1dc1e0339a7026f0d6611d6e45ef25754ecb6df', 'DDI_Additive.inc': '942933fae5f030da1f426cfd7c17c2b872af67b90314c54dec1a3f7667173a01', 'DDI_FastBlt_NoAlpha.inc': 'e045a8879453eeb3af5739b49766214a561441f661265f1f10d77d8573fe2bb4', 'DDI_NormalBlt_Volatile.inc': 'dca751419e0cdd56567353ca6ba9853b99742f17cca23a773528873e790a2316', 'MI_SlowStretchBlt.inc': 'fde45936701fafdb170ffd5194b94da17eade246308753f1dfb7eacd2437b16f', 'DDI_FastStretch.inc': '601a8858b940413f96f2b089423627f7fb6f4c01b3d44dd87750d2f167b04a95', 'DDI_FastStretch_Additive.inc': '956d31e61f613a52ff1b68063c74bf761d9074a0632f27afccd4106a5054dc0f'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h']+[k for k in texts if k.endswith('.inc')]:(out/name).write_text(texts[name])
 (out/'Common.h').write_text(COMMON)
 bodies=[texts['Color.cpp'][texts['Color.cpp'].index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')]
 def add(file,sig):bodies.append('namespace Sexy {\n'+sig+extract(texts[file],sig)+'\n}')
 for sig in ['void MemoryImage::BitsChanged()','void MemoryImage::CommitBits()','void MemoryImage::DeleteNativeData()','void MemoryImage::DeleteSWBuffers()','void* MemoryImage::GetNativeAlphaData(NativeDisplay *theDisplay)','uchar* MemoryImage::GetRLAlphaData()','uchar* MemoryImage::GetRLAdditiveData(NativeDisplay *theNative)','void MemoryImage::Create(int theWidth, int theHeight)','bool MemoryImage::StretchBltClipHelper(const Rect &theSrcRect, const Rect &theClipRect, const Rect &theDestRect, FRect &theSrcRectOut, Rect &theDestRectOut)','bool MemoryImage::StretchBltMirrorClipHelper(const Rect &theSrcRect, const Rect &theClipRect, const Rect &theDestRect, FRect &theSrcRectOut, Rect &theDestRectOut)','void MemoryImage::SlowStretchBlt(Image* theImage, const Rect& theDestRect, const FRect& theSrcRect, const Color& theColor, int theDrawMode)','void MemoryImage::FastStretchBlt(Image* theImage, const Rect& theDestRect, const FRect& theSrcRect, const Color& theColor, int theDrawMode)']:add('MemoryImage.cpp',sig)
 for sig in ['bool DDImage::Check3D(Image *theImage)','bool DDImage::Check3D(DDImage *theImage)']:add('DDImage.cpp',sig)
 for name in ['NormalBlt','AdditiveBlt','NormalBltMirror','AdditiveBltMirror','Blt','BltMirror','StretchBlt','StretchBltMirror']:
  start=texts['DDImage.cpp'].index('void DDImage::'+name+'(');end=texts['DDImage.cpp'].index('{',start);add('DDImage.cpp',texts['DDImage.cpp'][start:end].strip())
 add('Image.cpp','void Image::BltMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor, int theDrawMode)')
 for sig in ['void Graphics::DrawImage(Image* theImage, int theX, int theY, const Rect& theSrcRect)','void Graphics::DrawImageMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, bool mirror)','void Graphics::DrawImage(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect)','void Graphics::DrawImageMirror(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect, bool mirror)']:add('Graphics.cpp',sig)
 (out/'extracted-renderer.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-software-window-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-fsigned-char','-fwrapv','-Wno-narrowing','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)

 # Large nonzero-origin requested atlas regions and all actual
 # software branch types; include entire misses, clipped mirrors,
 # clipped magnification/minification and integral 1:1 slow.
 cases=[]
 for fmt,variant,mode in itertools.product(range(3),range(6),range(2)):
  steps=[]
  poses=[
   (0,0,[13,11,480,320],[-143,-93,480,320],[3,2,49,35]),
   (1,0,[13,11,480,320],[-143,-93,480,320],[3,2,49,35]),
   (0,0,[0,0,512,384],[15,12,512,384],[0,0,64,48]),
   (2,1,[13,11,480,320],[-20,-8,100,65],[2,1,50,40]),
   (3,0,[13,11,480,320],[-20,-8,100,65],[2,1,50,40]),
   (2,0,[13,11,480,320],[-145,-95,480,320],[3,2,49,35]),
   (2,0,[3,4,35,24],[5,3,49,37],[2,1,59,44]),
   (2,0,[3,4,35,24],[-5,-3,49,37],[2,1,59,44]),
   (2,0,[3,4,35,24],[5,3,18,12],[2,1,59,44]),
   (2,0,[3,4,35,24],[5,3,18,37],[2,1,59,44]),
   (0,0,[13,11,480,320],[700,700,480,320],[0,0,64,48]),
   (2,0,[3,4,35,24],[12,6,35,24],[0,0,64,48])
  ]
  for i,(op,fast,sr,dr,clip) in enumerate(poses):
   steps.append(dict(op=op,fast=fast,mode=mode if i%3 else 1-mode,src=sr,dest=dr,clip=clip,color=[[255,255,255,255],[99,151,231,127],[128,128,128,255]][i%3]))
  cases.append(dict(fmt=fmt,variant=variant,W=512,H=384,DW=64,DH=48,steps=steps))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['fmt'],c['W'],c['H'],c['DW'],c['DH'],c['variant'],len(c['steps']),*[n for q in c['steps'] for n in [q['op'],q['mode'],q['fast'],*q['src'],*q['dest'],*q['clip'],*q['color']]]]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 for pad in [0,1]:
  with (out/f'native-pad{pad}.jsonl').open('w') as f,(out/f'execute-pad{pad}.log').open('w') as log:
   subprocess.run([str(out/'oracle'),str(pad)],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 assert (out/'native-pad0.jsonl').read_bytes()==(out/'native-pad1.jsonl').read_bytes()
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-software-window-web.mjs')),str(out)],stdout=f,check=True)
 bad=[];count=0;steps=0;words=0
 with (out/'native-pad0.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None
   n=json.loads(x);w=json.loads(y);count+=1;steps+=len(n['steps']);words+=sum(map(len,n['steps']))
   if n!=w:bad.append(n['case'])
 rep=dict(cases=count,matched=count-len(bad),steps=steps,outputWords=words,paddingInvariant=True,mismatchIds=bad[:20],scope='Actual original Graphics/DDImage sequential integer, mirror, fast/mirror stretch and slow temporary+blit against optimized source windows and workspace, nonzero-origin atlas clipping, pitch padding, 3 formats.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
