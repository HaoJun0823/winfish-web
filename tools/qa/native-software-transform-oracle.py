#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os,math
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'MI_BltRotated.inc': '46710db7707e1015d8032340dc51072147a53e61b213f23480343a48e16f1cf7', 'MI_BltRotated_Additive.inc': '1f2924ef654c142084cdf6d79f0ee53119844980418fcc54f826ffeb5b645240', 'DDI_BltRotated.inc': '714ad7b338a2780dbf8c4d1ea100f0710581cb9c5f9e281722008e1d93b20b04', 'DDI_BltRotated_Additive.inc': 'ca9313d9984ca694bc59b20f0354112ead83d100f8b9fbd0dbde82f372160bd4', 'BltRotatedHelper.inc': '32f6d98f07ab62be2a6269298237b7b2454be43e079a2fc895e27212a16200c7', 'SexyMatrix.h': 'da36b0d57512a81385976454cfa7d64a8ec1d1dfd2fb501b91f6b78e39e238df', 'SexyMatrix.cpp': '3543821eed47b759113c56507a8dd9b5d774d0661d2e0006c83d008477b526ce', 'SexyVector.h': '1b9904425c4eb3d5f8f47a07fc526ff16a1e0384431de5f8e65413b998f3b3e2', 'SWTri.cpp': '25006413ad329ae3350716b49eba036088244715c83e3f062485eeced801ef0d', 'SWTri.h': '3c9ea7ef77a183da42e49f37a51646434bf86d5db5c92632733e89167063c156'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h','SexyMatrix.h','SexyMatrix.cpp','SexyVector.h','MI_BltRotated.inc','MI_BltRotated_Additive.inc','DDI_BltRotated.inc','DDI_BltRotated_Additive.inc','BltRotatedHelper.inc']:(out/name).write_text(texts[name])
 (out/'Common.h').write_text(COMMON)
 bodies=[texts['Color.cpp'][texts['Color.cpp'].index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')]
 def add(file,sig):bodies.append('namespace Sexy {\n'+sig+extract(texts[file],sig)+'\n}')
 for sig in ['void MemoryImage::BitsChanged()','void MemoryImage::CommitBits()']:add('MemoryImage.cpp',sig)
 add('MemoryImage.cpp','bool MemoryImage::BltRotatedClipHelper(float &theX, float &theY, const Rect &theSrcRect, const Rect &theClipRect, double theRot, FRect &theDestRect, float theRotCenterX, float theRotCenterY)')
 for cls in ['MemoryImage','DDImage']:
  for name in ['BltF','BltRotated','BltMatrix','BltTrianglesTex']+(['BltMatrixHelper','BltTrianglesTexHelper'] if cls=='MemoryImage' else []):
   file=cls+'.cpp';start=texts[file].index('void '+cls+'::'+name+'(');end=texts[file].index('{',start);add(file,texts[file][start:end].strip())
 for sig in ['bool DDImage::Check3D(Image *theImage)','bool DDImage::Check3D(DDImage *theImage)']:add('DDImage.cpp',sig)
 sw=texts['SWTri.cpp']
 a0=sw.index('static SWHelper::XYZStruct');a1=sw.index('void SWHelper::SWDrawShape')
 bodies.append(sw[a0:a1])
 sig=sw[a1:sw.index('{',a1)].strip()
 bodies.append(sig.replace('SWDrawShape','DrawShapeActual')+extract(sw,sig))
 (out/'extracted-transform.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-software-transform-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-fsigned-char','-fwrapv','-Wno-narrowing','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','SexyMatrix.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 colors=[[255,255,255,255],[99,151,231,127],[128,128,128,255],[255,255,255,0]]
 # Source dimensions/rect; destination dimensions and clip.
 geos=[[9,8,0,0,9,8,24,20,0,0,24,20],[9,8,2,1,5,6,24,20,2,1,16,15],[9,8,1,3,7,4,24,20,3,4,9,10],[9,8,7,6,1,1,24,20,0,0,24,20]]
 poses=[(4,3,0,0,0),(4.25,3.5,0,0,0),(7,4,.3,2.5,3),(3.25,2.75,-.7,3.5,2),(7,4,math.pi/2,3,3),(7,4,-math.pi/2,3,3),(7,4,math.pi,3,3),(1.25,-1.5,1.17,4,3),(-2,4,-2.2,3,2),(35,30,.3,2,2),(4,3,.00001,0,0)]
 keys=['W','H','sx','sy','sw','sh','DW','DH','cx','cy','cw','ch']
 cases=[]
 for fmt,mode,pal,v,col,geo,pose in itertools.product(range(4),range(2),range(2),range(5),colors,geos,poses):
  cases.append(dict(kind='B',fmt=fmt,mode=mode,pal=pal,variant=v,**dict(zip(keys,geo)),**dict(zip(['x','y','angle','px','py'],pose)),color=col))
 matrices=[[1,0,0,0,1,0,0,0,1],[1.25,.2,1.1,-.3,.75,-2.25,0,0,1],[-1,0,3,0,1.5,1,0,0,1],[0,-1,0,1,0,0,0,0,1],[.8660254,.5,0,-.5,.8660254,0,.1,.2,2],[0,0,1.25,0,0,-.5,0,0,1]]
 for fmt,mode,blend,geo,xy,m in itertools.product(range(5),range(2),range(2),geos[:3],[(4,3),(3.125,-1.25),(0,0)],matrices):
  cases.append(dict(kind='M',fmt=fmt,mode=mode,blend=blend,**dict(zip(keys[:6],geo[:6])),x=xy[0],y=xy[1],matrix=m))
 for fmt,mode,blend,xy,v in itertools.product(range(5),range(2),range(2),[(0,0),(1.25,-.375)],range(4)):
  tris=[[[-2.5,1.25,.1,.2,0],[10.25,2,.9,.1,0 if v<2 else 0xff0088ff],[4,13,.5,.99,0 if v!=3 else 0x00ffffff]],[[4,13,.5,.99,0],[10.25,2,.9,.1,0],[15.5,16,1,1,0 if v==0 else 0x7fffffff]]]
  cases.append(dict(kind='T',fmt=fmt,mode=mode,blend=blend,W=9,H=8,sx=0,sy=0,sw=9,sh=8,x=xy[0],y=xy[1],triangles=tris))
 for op,is3d,screen,nolock,drawbits,alpha,trans,first in itertools.product(range(4),*([[0,1]]*7)):
  for clipkind in ([0,1,2] if op==1 and is3d and screen else [0]):
   cases.append(dict(kind='R',op=op,is3d=is3d,screen=screen,nolock=nolock,drawbits=drawbits,alpha=alpha,trans=trans,first=first,clipkind=clipkind))
 (out/'cases.json').write_text(json.dumps(cases))
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-software-transform-web.mjs')),str(out)],stdout=f,check=True)
 web=[json.loads(l) for l in (out/'web.jsonl').open()];assert len(web)==len(cases)
 rejected=[dict(case=i,input=cases[i],error=r['error']) for i,r in enumerate(web) if 'error'in r]
 (out/'rejected.json').write_text(json.dumps(rejected,indent=2))
 valid=[i for i,r in enumerate(web) if 'error'not in r]
 inputs=[]
 for i in valid:
  c=cases[i];k=c['kind']
  if k=='R':
   inputs.append(' '.join(map(str,[k,i,*[c[t] for t in ['op','is3d','screen','nolock','drawbits','alpha','trans','first','clipkind']]]))+'\n');continue
  values=[k,i,*[c[t] for t in (['fmt','mode','pal','variant',*keys,'x','y','angle','px','py'] if k=='B' else ['fmt','mode','blend',*keys[:6],'x','y'])]]
  values+=c['color'] if k=='B' else c['matrix'] if k=='M' else [n for tri in c['triangles'] for v in tri for n in v]
  inputs.append(' '.join(map(str,values))+'\n')
 inputs=''.join(inputs);(out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 native=[json.loads(l) for l in (out/'native.jsonl').open()];assert len(native)==len(valid)
 bad=[r['case'] for r in native if r!=web[r['case']]]
 from collections import Counter
 rep=dict(requested=len(cases),rejected=len(rejected),rejectionReasons=dict(Counter(r['error'] for r in rejected)),cases=len(valid),matched=len(valid)-len(bad),kinds=dict(Counter(cases[i]['kind'] for i in valid)),formats=dict(Counter(str(cases[i]['fmt']) for i in valid if cases[i]['kind']=='B')),outputWords=sum(len(r.get('bits',[])) for r in native),shapeRequests=sum(len(r.get('shapes',[])) for r in native),fixedTrianglePackets=sum(len(r.get('packets',[])) for r in native),mismatchIds=bad[:30],scope='Actual MemoryImage/DDImage rotation pixel loops and FRect clipping; actual matrix/triangle geometry, format dispatch and SWDrawShape clipping/fixed-point packets (nonmutating SWDrawTriangle endpoint). Controlled raw/indexed CPU buffers. UBSan, no physical driver or SWTri rasterization.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
