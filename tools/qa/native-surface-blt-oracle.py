#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os,random
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'MI_GetRLAlphaData.inc': 'b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596', 'DDI_AlphaBlt.inc': 'ab411b5e810733e229151edaa1dc1e0339a7026f0d6611d6e45ef25754ecb6df', 'DDI_Additive.inc': '942933fae5f030da1f426cfd7c17c2b872af67b90314c54dec1a3f7667173a01', 'DDI_FastBlt_NoAlpha.inc': 'e045a8879453eeb3af5739b49766214a561441f661265f1f10d77d8573fe2bb4', 'DDI_NormalBlt_Volatile.inc': 'dca751419e0cdd56567353ca6ba9853b99742f17cca23a773528873e790a2316'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h','MI_GetRLAlphaData.inc','DDI_AlphaBlt.inc','DDI_Additive.inc','DDI_FastBlt_NoAlpha.inc','DDI_NormalBlt_Volatile.inc']:(out/name).write_text(texts[name])
 (out/'Common.h').write_text(COMMON)
 bodies=[texts['Color.cpp'][texts['Color.cpp'].index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')]
 def add(file,sig):bodies.append('namespace Sexy {\n'+sig+extract(texts[file],sig)+'\n}')
 for sig in ['void MemoryImage::BitsChanged()','void MemoryImage::CommitBits()','void MemoryImage::DeleteNativeData()','void MemoryImage::DeleteSWBuffers()','void* MemoryImage::GetNativeAlphaData(NativeDisplay *theDisplay)','uchar* MemoryImage::GetRLAlphaData()','uchar* MemoryImage::GetRLAdditiveData(NativeDisplay *theNative)']:add('MemoryImage.cpp',sig)
 for sig in ['bool DDImage::Check3D(Image *theImage)','bool DDImage::Check3D(DDImage *theImage)']:add('DDImage.cpp',sig)
 for name in ['NormalBlt','AdditiveBlt','NormalBltMirror','AdditiveBltMirror','Blt','BltMirror']:
  start=texts['DDImage.cpp'].index('void DDImage::'+name+'(');end=texts['DDImage.cpp'].index('{',start);add('DDImage.cpp',texts['DDImage.cpp'][start:end].strip())
 add('Image.cpp','void Image::BltMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor, int theDrawMode)')
 add('Graphics.cpp','void Graphics::DrawImage(Image* theImage, int theX, int theY, const Rect& theSrcRect)')
 add('Graphics.cpp','void Graphics::DrawImageMirror(Image* theImage, int theX, int theY, const Rect& theSrcRect, bool mirror)')
 (out/'extracted-blt.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-surface-blt-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-fsigned-char','-fwrapv','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 colors=[[255,255,255,255],[128,128,128,255],[255,255,255,128],[99,151,231,127],[0,0,0,255],[255,255,255,0]]
 # W,H, source rect, target W,H, x,y, clip rect, translation.
 geos=[[7,5,0,0,7,5,9,7,1,1,0,0,9,7,0,0],
 [7,5,1,1,5,3,9,7,-2,1,0,2,8,4,0,0],
 [7,5,0,0,7,5,9,7,1,-2,2,0,5,5,1,1],
 [7,5,2,2,1,1,9,7,5,2,0,0,9,7,-3,2],
 [7,5,1,0,3,2,9,7,12,1,0,0,9,7,0,0]]
 gkeys=['W','H','sx','sy','sw','sh','DW','DH','x','y','cx','cy','cw','ch','tx','ty']
 cases=[]
 for fmt,mir,mode,vol,pal,v,col,geo in itertools.product(range(3),[0,1],[0,1],[0,1],[0,1],range(6),colors,geos):
  # Volatility ignored for mirror/additive; retain a representative
  # value in those paths. Avoid redundant full Cartesian duplicates.
  if vol and (mir or mode):continue
  cases.append(dict(kind='B',fmt=fmt,mirror=mir,mode=mode,vol=vol,pal=pal,variant=v,forced=-1,**dict(zip(gkeys,geo)),color=col))
 for fmt,pal,forced,v,mir,mode in itertools.product(range(3),[0,1],range(4),[0,2],[0,1],[0,1]):
  cases.append(dict(kind='B',fmt=fmt,mirror=mir,mode=mode,vol=0,pal=pal,variant=v,forced=forced,**dict(zip(gkeys,geos[1])),color=colors[0]))
 # Long black / nonblack runs and one-pixel rows. All source variants
 # use <=7 unique colors, so raw and indexed cases have identical bits.
 for fmt,pal,W,v,mir,mode in itertools.product(range(3),[0,1],[1,300],[1,3,4,5],[0,1],[0,1]):
  cases.append(dict(kind='B',fmt=fmt,mirror=mir,mode=mode,vol=0,pal=pal,variant=v,forced=-1,**dict(zip(gkeys,[W,1,0,0,W,1,W,1,0,0,0,0,W,1,0,0])),color=colors[0]))
 for fmt,pal,v,forced,W in itertools.product(range(3),[0,1],range(6),[-1,0,1,2,3],[1,300]):
  cases.append(dict(kind='C',fmt=fmt,pal=pal,variant=v,forced=forced,W=W,H=2))
 # Deterministic dispatch coverage, plus full combinations of key
 # fallback flags on ordinary white/no-alpha requests.
 rkeys=['mirror','mode','white','is3d','screen','cursor','transform','drawbits','ta','tt','first','nolock','tvideo','sk','ssurface','svideo','vol','stored','variant']
 rng=random.Random(20261207);seen=set()
 def addroute(values):
  k=tuple(values)
  if k not in seen:seen.add(k);cases.append(dict(kind='R',fmt=2,**dict(zip(rkeys,k))))
 for values in itertools.product([0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1]):
  mir,mode,is3d,screen,cursor,drawbits,ta,tt,first=values
  addroute([mir,mode,1,is3d,screen,cursor,1,drawbits,ta,tt,first,0,1,1,1,0,0,0,2])
 for i in range(8192):
  values=[rng.randrange(2) for _ in rkeys];values[13]=rng.randrange(3);values[18]=rng.randrange(6);addroute(values)
 (out/'cases.json').write_text(json.dumps(cases))
 keys={'B':['fmt','mirror','mode','vol','pal','variant','forced',*gkeys],'C':['fmt','pal','variant','forced','W','H'],'R':['fmt',*rkeys]}
 inputs=''.join(' '.join(map(str,[c['kind'],i,*[c[k] for k in keys[c['kind']]],*c.get('color',[])]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:
  subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-surface-blt-web.mjs')),str(out)],stdout=f,check=True)
 native=[json.loads(l) for l in (out/'native.jsonl').open()];web=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(native)==len(web)==len(cases)
 bad=[r['case'] for r,t in zip(native,web) if r!=t]
 from collections import Counter
 rep=dict(cases=len(cases),matched=len(cases)-len(bad),kinds=dict(Counter(c['kind'] for c in cases)),pixelRoutes=dict(Counter(r['route'] for r,c in zip(native,cases) if c['kind']=='B')),dispatchRoutes=dict(Counter(r['route'] for r,c in zip(native,cases) if c['kind']=='R')),hardwareColorKey=sum(r.get('hardware') is not None and r['hardware']['colorKey'] for r in native),outputWords=sum(len(r.get('bits',[]))+sum(len(t['redraw']) for t in r.get('steps',[])) for r in native),nativeAlphaWords=sum(len(r.get('native',[]))+sum(len(t['native']) for t in r.get('steps',[])) for r in native),runBytes=sum(len(r.get('rlAlpha',[]))+len(r.get('rlAdditive',[]))+sum(len(t['rlAlpha'])+len(t['rlAdditive']) for t in r.get('steps',[])) for r in native),cacheSteps=sum(len(r.get('steps',[])) for r in native),mismatchIds=bad[:30],scope='Actual optimized DDImage integer Blt/Mirror, NativeAlpha/RLAlpha/RLAdditive and cache invalidation. CPU locked buffer, controlled raw/indexed source, actual Graphics clip. Hardware/D3D/memory fallback endpoints record routing only. UBSan; no physical driver.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
