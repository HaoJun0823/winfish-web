#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os,random
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'DDInterface.cpp': 'b8322a020b2a195d0b7560f304e5d31ab833c95a302a082f33b799d722796c8e', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'MI_BltRotated.inc': '46710db7707e1015d8032340dc51072147a53e61b213f23480343a48e16f1cf7', 'MI_BltRotated_Additive.inc': '1f2924ef654c142084cdf6d79f0ee53119844980418fcc54f826ffeb5b645240', 'DDI_BltRotated.inc': '714ad7b338a2780dbf8c4d1ea100f0710581cb9c5f9e281722008e1d93b20b04', 'DDI_BltRotated_Additive.inc': 'ca9313d9984ca694bc59b20f0354112ead83d100f8b9fbd0dbde82f372160bd4', 'BltRotatedHelper.inc': '32f6d98f07ab62be2a6269298237b7b2454be43e079a2fc895e27212a16200c7', 'SexyMatrix.h': 'da36b0d57512a81385976454cfa7d64a8ec1d1dfd2fb501b91f6b78e39e238df', 'SexyMatrix.cpp': '3543821eed47b759113c56507a8dd9b5d774d0661d2e0006c83d008477b526ce', 'SexyVector.h': '1b9904425c4eb3d5f8f47a07fc526ff16a1e0384431de5f8e65413b998f3b3e2', 'SWTri.cpp': '25006413ad329ae3350716b49eba036088244715c83e3f062485eeced801ef0d', 'SWTri.h': '3c9ea7ef77a183da42e49f37a51646434bf86d5db5c92632733e89167063c156', 'SWTri_DrawTriangle.cpp': '924dbcf6620aa4f7ada1afaa59a43589e43a0e5eb4a4994fc2b66b7591cfd390', 'SWTri_DrawTriangleInc1.cpp': '8ec20c0a2fdf0dfef4873bdb6679e6bb2121c1399adeacfe2fde3ba06bd26aa1', 'SWTri_Loop.cpp': '295e1da2162ff3d90993cb3a7eed99aedd807af09008ded15849083274873ef0', 'SWTri_GetTexel.cpp': 'c2d3881a1ed1c93cbc9b8581678ad462b73b89f0232ba2c20fae325a110521a8', 'SWTri_TexelARGB.cpp': '1b42dec3e9913b364b3252e6b2ac162368ccfacedfe6bd619457d49b4b4e727a', 'SWTri_Pixel8888.cpp': 'df4c18f5c80d2f266ed5801ac69e7ad91ac78f9024b85019f6719bb9368d1b61', 'SWTri_Pixel888.cpp': '5a297856e928411ba9e5dedb8681dcb6b372f39bee28b73f9315d630e049d759', 'SWTri_Pixel565.cpp': '13eec9fd8f6a4844fa9bc8464b7afa08b746f89b28a94d72a6bf27918e669dcd', 'SWTri_Pixel555.cpp': 'eb37757ba00940918d285659c71e476e85394d27e242ad2f0196aa5e71702d84'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
def make_cases(indexed_sources=False):
 colors=[[255,255,255,255],[99,151,231,127],[255,255,255,0],[128,128,128,255],[231,13,47,1]]
 matrices=[[1,0,0,0,1,0,0,0,1],[1.25,.2,1.1,-.3,.75,-2.25,0,0,1],[-1,0,3,0,1.5,1,0,0,1],[0,-1,0,1,0,0,0,0,1],[.8660254,.5,0,-.5,.8660254,0,.1,.2,2],[0,0,1.25,0,0,-.5,0,0,1]]
 geos=[(9,8,0,0,9,8,0,0,24,20,9,8),(9,8,2,1,5,6,2,1,16,15,3.125,-1.25),(8,8,0,0,8,8,0,0,24,20,4.25,5.5),(1,1,0,0,1,1,0,0,24,20,7,8)]
 keys=['W','H','sx','sy','sw','sh','cx','cy','cw','ch','x','y']
 cases=[]
 # Full mode/blend/format/geometry/matrix grid with deterministic
 # varied alpha/background/tint; explicit small edge matrix below.
 for fmt,mode,blend,geo,m in itertools.product(range(5),range(2),range(2),geos,matrices):
  j=len(cases);cases.append(dict(kind='M',fmt=fmt,mode=mode,blend=blend,**dict(zip(keys,geo)),matrix=m,variant=j%10,bg=[0,1,3][j//7%3],forced=-1,color=colors[j//3%5]))
 triangles=[
 [[[-2.5,1.25,.1,.2,0],[10.25,2,.9,.1,0],[4,13,.5,.99,0]],[[4,13,.5,.99,0],[10.25,2,.9,.1,0],[15.5,16,1,1,0]]],
 [[[-5,-3,-.25,.25,0xff2244cc],[28,3,1.25,-.125,0x8088ff33],[3,24,.5,1.25,0x00ffffff]],[[2,3,0,0,0xffeeffff],[18,18,1,1,0x90ff8033],[20,3,1,0,0x10ff9933]]],
 [[[2,2,0,0,0xff0000ff],[18,2,1,0,0x7fff0000],[2,18,0,1,0xff00ff00]],[[2,18,0,1,0],[18,2,1,0,0],[18,18,1,1,0]]],
 [[[2,2,.5,.5,0xff000000],[2,2,.5,.5,0x7fffffff],[2,2,.5,.5,0x00ffffff]],[[20,20,1,1,0],[24,24,1,1,0],[30,24,1,1,0]]],
 [[[1.25,2.5,-.1,-.2,0],[19.25,3,1.15,.1,0],[7.5,18.75,.1,1.15,0]],[[4,4,.5,.5,0],[15,5,.5,.5,0],[10,14,.5,.5,0]]]
 ]
 for fmt,mode,blend,ti,geo in itertools.product(range(5),range(2),range(2),range(5),geos[:3]):
  j=len(cases);cases.append(dict(kind='T',fmt=fmt,mode=mode,blend=blend,**dict(zip(keys,geo)),triangles=triangles[ti],variant=j%10,bg=[0,1,3][j//3%3],forced=-1,color=colors[j//7%5]))
 # Force all alpha-cutoff and near-opaque source families, forced source
 # flags, modulation and filter choices across all four pixel formats.
 for fmt,blend,v,forced,col in itertools.product(range(5),range(2),range(10),[-1,0,3],[colors[0],colors[1],colors[2]]):
  cases.append(dict(kind='T',fmt=fmt,mode=0,blend=blend,**dict(zip(keys,geos[0])),triangles=triangles[0 if col==colors[0] else 2],variant=v,bg=1,forced=forced,color=col))
 # Dedicated zero-alpha division boundary; safe implementation rejects.
 for blend,col,ti in itertools.product(range(2),[colors[2],colors[4]],range(3)):
  cases.append(dict(kind='T',fmt=0,mode=0,blend=blend,**dict(zip(keys,geos[0])),triangles=triangles[ti],variant=1,bg=3,forced=-1,color=col))
 # Independent full textured flag grid: four format classes, five
 # target entry paths; paired normal/additive requests.
 for fmt,mode,blend,ta,vc,gc in itertools.product(range(5),range(2),range(2),range(2),range(2),range(2)):
  cases.append(dict(kind='T',fmt=fmt,mode=mode,blend=blend,**dict(zip(keys,geos[0])),triangles=triangles[1 if vc else 0],variant=0 if ta else 1,bg=1,forced=-1,color=colors[1 if gc else 0]))
 rng=random.Random(20261208)
 for j in range(320):
  tr=[]
  for t in range(2):
   verts=[]
   for k in range(3):
    verts.append([rng.randint(-20,105)/4,rng.randint(-16,90)/4,rng.randint(-4,20)/16,rng.randint(-4,20)/16,rng.choice([0,0,0xffffffff,0x7f4488cc,0x10ff7700])])
   tr.append(verts)
  cases.append(dict(kind='T',fmt=j%5,mode=j//5%2,blend=j//10%2,**dict(zip(keys,geos[j%len(geos)])),triangles=tr,variant=j%10,bg=[0,1,3][j//3%3],forced=-1,color=colors[j//7%len(colors)]))
 if indexed_sources:
  cases += [dict(c,indexed=True) for c in cases]
 return cases

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');ap.add_argument('--indexed-sources',action='store_true',help='Append matched lossless indexed counterparts (controlled GetBits endpoint)');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['Color.h','Rect.h','Point.h','SexyMatrix.h','SexyMatrix.cpp','SexyVector.h','MI_BltRotated.inc','MI_BltRotated_Additive.inc','DDI_BltRotated.inc','DDI_BltRotated_Additive.inc','BltRotatedHelper.inc']+[k for k in texts if k.startswith('SWTri_')]:
  s=texts[name]
  # Win32 32-bit unsigned long vs LP64 host; unused untextured asm nop.
  if name=='SWTri_DrawTriangle.cpp':s=s.replace('#define PTYPE unsigned long','#define PTYPE uint32_t')
  if name=='SWTri_Pixel8888.cpp':s=s.replace('_asm nop','(void)0;')
  (out/name).write_text(s)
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
 # All actual native function declarations and original dispatch table.
 header=texts['SWTri.h'];start=header.index('typedef void(*DrawTriFunc)');end=header.rindex('} // namespace Sexy')
 bodies.append('namespace Sexy {\n'+header[start:end]+'\n}')
 bodies.append(sw[sw.index('static DrawTriFunc gDrawTriFunc'):].replace('void\tSWHelper::SWDrawTriangle(','void\tSWHelper::DrawTriangleActual(').replace('DBG_ASSERT(','assert('))
 (out/'extracted-swtri.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-swtri-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O1','-ffp-contract=off','-fsigned-char','-fwrapv','-Wno-narrowing','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','SexyMatrix.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 cases=make_cases(a.indexed_sources)
 (out/'cases.json').write_text(json.dumps(cases))
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-swtri-web.mjs')),str(out)],stdout=f,check=True)
 web=[json.loads(l) for l in (out/'web.jsonl').open()];assert len(web)==len(cases)
 rejected=[dict(case=i,input=cases[i],error=r['error'],unchanged=r['unchanged']) for i,r in enumerate(web) if 'error'in r]
 (out/'rejected.json').write_text(json.dumps(rejected,indent=2))
 assert all(r['unchanged'] for r in rejected)
 valid=[i for i,r in enumerate(web) if 'error'not in r]
 keys=['W','H','sx','sy','sw','sh','cx','cy','cw','ch','x','y']
 def inputline(i):
  c=cases[i];k=c['kind']
  values=[k,i,*[c[t] for t in ['fmt','mode','blend',*keys[:-2],'variant','bg','forced']],*c['color'],c['x'],c['y']]
  # Preserve the old raw input protocol: 10..19 encodes indexed source.
  if c.get('indexed'):values[2+['fmt','mode','blend',*keys[:-2],'variant','bg','forced'].index('variant')]+=10
  values+=c['matrix'] if k=='M' else [n for tri in c['triangles'] for v in tri for n in v]
  return ' '.join(map(str,values))+'\n'
 inputs=''.join(inputline(i) for i in valid);(out/'inputs.txt').write_text(inputs)
 probes=[]
 for row in rejected:
  assert row['error']=='Undefined native SW zero alpha division',row
  i=row['case']
  proc=subprocess.run([str(out/'oracle')],input=inputline(i),text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
  probes.append(dict(case=i,returncode=proc.returncode,stdout=proc.stdout,stderr=proc.stderr))
 (out/'rejection-ubsan-probes.json').write_text(json.dumps(probes,indent=2))
 assert all(p['returncode']!=0 and 'division by zero' in p['stderr'] for p in probes),probes[:2]
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 native=[json.loads(l) for l in (out/'native.jsonl').open()];assert len(native)==len(valid)
 bad=[r['case'] for r in native if r!=web[r['case']]]
 from collections import Counter
 rep=dict(requested=len(cases),rejected=len(rejected),rejectionReasons=dict(Counter(r['error'] for r in rejected)),cases=len(valid),matched=len(valid)-len(bad),kinds=dict(Counter(cases[i]['kind'] for i in valid)),formats=dict(Counter(str(cases[i]['fmt']) for i in valid)),outputWords=sum(len(r['bits']) for r in native),fixedTrianglePackets=sum(len(r['packets']) for r in native),mismatchIds=bad[:30],rejectedNativeUBSanConfirmed=len(probes),texturedDispatchVariants=len(set((p['format'],p['textureAlpha'],p['vertexColor'],p['globalColor'],p['blend']) for r in native for p in r['packets'])),scope='Actual MemoryImage/DDImage matrix and textured triangles, SWDrawShape clipping and real SWDrawTriangle dispatch and raster templates; standard four formats; raw CPU source, controlled locked surfaces; rejected cases independently stopped by native UBSan before undefined division.')
 if a.indexed_sources:
  half=len(cases)//2
  # Paired representation check in addition to each independent native/Web match.
  def payload(r):return {k:v for k,v in r.items() if k!='case'}
  pairs=[i for i in range(half) if payload(web[i])!=payload(web[i+half])]
  byid={r['case']:r for r in native}
  native_pairs=[i for i in range(half) if i in byid and i+half in byid and payload(byid[i])!=payload(byid[i+half])]
  rep.update(indexedRequested=half,indexedMatched=sum(r['case']>=half and r==web[r['case']] for r in native),webRepresentationMismatches=pairs[:30],nativeRepresentationMismatches=native_pairs[:30],scope=rep['scope']+' Paired indexed sources use a controlled lossless GetBits expansion endpoint; not original resource lifecycle.')
  bad+=pairs+native_pairs
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
