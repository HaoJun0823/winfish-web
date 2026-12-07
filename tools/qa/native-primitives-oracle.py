#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'SexyAppBase.cpp': 'ce7af21012bff4bc58278c227d60984397800139cd977487d3dbee19ad77205b', 'GENERIC_DrawLineAA.inc': '0bd09022e02e1ee813941fb5fa2606761589e8c474c3ea0b4705ced0f8a941bb'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');ap.add_argument('--sanitize',action='store_true');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h','GENERIC_DrawLineAA.inc']:(out/name).write_text(texts[name])
 (out/'Common.h').write_text(COMMON)
 bodies=[texts['Color.cpp'][texts['Color.cpp'].index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')]
 def add(file,sig):bodies.append('namespace Sexy {\n'+sig+extract(texts[file],sig)+'\n}')
 for cls,file in [('Image','Image.cpp'),('MemoryImage','MemoryImage.cpp'),('DDImage','DDImage.cpp')]:
  names=['FillRect','DrawLine','DrawLineAA']
  if cls!='DDImage':names+=['ClearRect']
  if cls=='Image':names+=['DrawRect']
  else:names+=['NormalDrawLine','AdditiveDrawLine','NormalDrawLineAA','AdditiveDrawLineAA']
  if cls=='DDImage':names+=['NormalFillRect','AdditiveFillRect']
  for name in names:
   # exact signatures via the source's first declaration
   start=texts[file].index(f'void {cls}::{name}(');end=texts[file].index('{',start)
   sig=texts[file][start:end].strip()
   add(file,sig)
 add('MemoryImage.cpp','void MemoryImage::CommitBits()')
 for sig in ['bool DDImage::Check3D(Image *theImage)','bool DDImage::Check3D(DDImage *theImage)']:add('DDImage.cpp',sig)
 for name in ['ClearRect','FillRect','DrawRect','DrawLineClipHelper','DrawLine','DrawLineAA']:
  sig=next(l.strip() for l in texts['Graphics.cpp'].splitlines() if l.startswith(('void Graphics::'+name+'(','bool Graphics::'+name+'(')))
  add('Graphics.cpp',sig)
 (out/'extracted-primitives.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-primitives-fixture.cpp'),out/'oracle.cpp')
 cmd=[a.compiler,'-std=c++17','-O2','-fsigned-char','-fwrapv','-Wno-narrowing','oracle.cpp','-o','oracle']
 if a.sanitize:cmd[2:2]=['-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','-fno-omit-frame-pointer']
 with (out/'compile.log').open('w') as log:subprocess.run(cmd,cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 W,H=14,12
 # The fixture uses a deliberately padded locked surface (W+3)
 # and real transparent/opaque/partial-alpha memory buffers.
 colors=[[255,255,255,255],[3,17,231,255],[255,0,128,128],[79,183,241,173],[255,255,255,1],[250,123,7,0]]
 rects=[(1,1,7,5),(3,2,0,0),(4,1,0,6),(1,3,7,0),(-3,-2,8,7),(10,8,8,7),(20,20,3,2),(1,1,12,10)]
 lines=[(2,2,10,2),(4,9,4,2),(2,2,2,2),(2,2,10,6),(2,8,10,4),(10,6,2,2),(10,4,2,8),(2,2,6,10),(10,2,6,10),(6,10,2,2),(2,2,10,10),(10,2,2,10),(-3,0,12,7),(0,-3,8,10),(16,1,2,9),(-2,11,15,-1),(13,11,0,1),(1,1,2,2),(1,1,2,5),(20,20,25,25),(0,0,13,11),(0,11,13,0),(0,2,1,9),(1,0,0,10),(4,4,13,11)]
 clips=[(0,0,W,H,0,0),(2,1,10,9,1,0),(3,3,7,5,-1,1)]
 cases=[]
 for path in [0,1,2]:
  for fmt in (range(3) if path==2 else [2]):
   for kind in range(5):
    if path==2 and kind==1:continue # no packed ClearRect claim
    geos=rects if kind<3 else lines
    for geo,clip,col,mode,bg in itertools.product(geos,clips,colors,[0,1],([1,2] if path==2 else [-1,1,2])):
     # DDImage memory fallback with mDrawToBits=true. Explicitly retain
     # all requested rows, including native-undefined alpha cases.
     cases.append(dict(path=path,fmt=fmt,kind=kind,W=W,H=H,cx=clip[0],cy=clip[1],cw=clip[2],ch=clip[3],tx=clip[4],ty=clip[5],x=geo[0],y=geo[1],X=geo[2],Y=geo[3],bg=bg,mode=mode,color=col))
 # Deterministically reduce redundant clear rows, other cases untouched.
 cases=[c for c in cases if c['kind']!=1 or c['color']==colors[0] and c['mode']==0]
 (out/'cases.json').write_text(json.dumps(cases))
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-primitives-web.mjs')),str(out)],stdout=f,check=True)
 web=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(web)==len(cases)
 rejected=[dict(case=i,input=cases[i],error=r['error']) for i,r in enumerate(web) if 'error'in r]
 (out/'rejected.json').write_text(json.dumps(rejected,indent=2))
 valid=[i for i,r in enumerate(web) if 'error'not in r]
 keys=['path','fmt','kind','W','H','cx','cy','cw','ch','tx','ty','x','y','X','Y','bg','mode']
 inputs=''.join(' '.join(map(str,[i,*[cases[i][k] for k in keys],*cases[i]['color']]))+'\n' for i in valid)
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:
  subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 native=[json.loads(l) for l in (out/'native.jsonl').open()]
 assert len(native)==len(valid)
 bad=[r['case'] for r in native if r!=web[r['case']]]
 from collections import Counter
 rep=dict(requested=len(cases),rejected=len(rejected),cases=len(valid),matched=len(valid)-len(bad),rejectionReasons=dict(Counter(r['error'] for r in rejected)),
 paths=dict(Counter(str(cases[i]['path']) for i in valid)),operations=dict(Counter(str(cases[i]['kind']) for i in valid)),
 formats=dict(Counter(str(cases[i]['fmt']) for i in valid if cases[i]['path']==2)),
 outputWords=sum(len(r['bits']) for r in native),fractionalLineRegions=sum(r['region'] is not None and any(v!=int(v) for v in r['region']) for r in native),
 mismatchIds=bad[:30],sanitized=a.sanitize,scope='Actual Graphics primitive clipping, Image outline, MemoryImage fill/clear/normal/additive/AA, DDImage offscreen and locked RGB surface branches. Controlled GetBits/LockSurface/alpha state. Undefined inputs rejected by Web preflight; sanitizer checks accepted native calls. No real display driver.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
