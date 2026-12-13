#!/usr/bin/env python3
# Actual native layout, format selection, raw upload and UV slicing.
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'SexyAppFramework/D3DInterface.cpp': 'ea3f6355a7a9e40800ec24400a3bea139a2daeca86a326c285cabe724434e409', 'SexyAppFramework/D3DInterface.h': 'de6c5c83b75e833cbf6685656ea472206b85bec4066daf07621ac4aabe83137b', 'SexyAppFramework/MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'SexyAppFramework/ResourceManager.cpp': '08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806'}
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 bodies=[]
 def add(file,sig,outSig=None):bodies.append((outSig or sig)+extract(texts['SexyAppFramework/'+file],sig))
 for name in ['8888','4444','565','Palette8']:
  add('D3DInterface.cpp',f'static void CopyImageToTexture{name}(void *theDest, DWORD theDestPitch, MemoryImage *theImage, int offx, int offy, int theWidth, int theHeight, bool rightPad)')
 for sig in ['static void CopyImageToTexture(LPDIRECTDRAWSURFACE7 theTexture, MemoryImage *theImage, int offx, int offy, int texWidth, int texHeight, PixelFormat theFormat)',
 'static int GetClosestPowerOf2Above(int theNum)','static bool IsPowerOf2(int theNum)',
 'static void GetBestTextureDimensions(int &theWidth, int &theHeight, bool isEdge, bool usePow2, DWORD theImageFlags)',
 'void TextureData::CreateTextureDimensions(MemoryImage *theImage)',
 'void TextureData::CreateTextures(MemoryImage *theImage, LPDIRECT3DDEVICE7 theDevice, LPDIRECTDRAW7 theDraw)',
 'LPDIRECTDRAWSURFACE7 TextureData::GetTexture(int x, int y, int &width, int &height, float &u1, float &v1, float &u2, float &v2)']:add('D3DInterface.cpp',sig)
 add('MemoryImage.cpp','void MemoryImage::CommitBits()')
 (out/'extracted-texture.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-texture-oracle-fixture.cpp'),out/'oracle.cpp')
 r=subprocess.run([a.compiler,'-std=c++17','-O2','-fno-strict-aliasing','oracle.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cases=[]
 caps=[(1,1,16,16,4),(8,8,64,64,1),(4,8,128,64,4),(1,1,256,256,65536),(16,16,1024,1024,8),(64,64,64,64,1)]
 def case(kind,w,h,flags,cap,mask=15,alpha=0,indexed=0,palette=1):
  x,y=(w//3,h//4) if (len(cases)%2) else (0,0)
  cases.append(dict(kind=kind,w=w,h=h,flags=flags,caps=dict(zip(['minWidth','minHeight','maxWidth','maxHeight','maxAspect'],cap),supportedFormats=mask),
   alpha=alpha,indexed=indexed,palette=palette,sx=x,sy=y,sw=w-x,sh=h-y))
 sizes=[(1,1),(3,9),(16,17),(63,64),(64,65),(65,127),(127,128),(129,193),(191,257),(192,256),(193,257),(255,256),(257,385),(320,240),(640,480),(800,720),(1023,1024),(1025,513),(1600,640),(1920,1080)]
 for cap,(w,h),flags in itertools.product(caps,sizes,[0,1,2,3]):case(0,w,h,flags,cap)
 # Small raw/indexed images including unused palette colors, all flags,
 # fallback formats, forced 64 allocations, genuine pitch padding.
 for cap,alpha,indexed,flags,mask,palette in itertools.product([caps[0],caps[1]],range(3),range(2),[0,1,2,4,8,12],[1,2,4,7,15],[0,1]):
  # palette outcome is irrelevant unless indexed and palette supported.
  if palette==0 and not(indexed and mask&8):continue
  w,h=[(3,5),(13,7),(19,17),(31,9)][len(cases)%4]
  case(1,w,h,flags,cap,mask,alpha,indexed,palette)
 # Larger nontrivial edge and corner allocation uploads.
 for cap,(w,h),alpha,flags in itertools.product([caps[1],caps[2],caps[5]],[(65,67),(131,33)],range(3),[0,1,2,4,8]):case(1,w,h,flags,cap,7,alpha)
 (out/'cases.json').write_text(json.dumps(cases))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 keys=['alpha','indexed','palette','sx','sy','sw','sh']
 inputs=''.join(' '.join(map(str,[i,c['kind'],c['w'],c['h'],c['flags'],*c['caps'].values(),*[c[k] for k in keys]]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle'),str(out/'native.bin')],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-texture-web.mjs')),str(out/'cases.json'),str(out/'web.bin')],stdout=f,check=True)
 native=[json.loads(l) for l in (out/'native.jsonl').open()];web=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(native)==len(web)==len(cases)
 mismatches=[i for i,(x,y) in enumerate(zip(native,web)) if x!=y]
 nb=(out/'native.bin').read_bytes();wb=(out/'web.bin').read_bytes()
 byteExact=nb==wb
 rep=dict(status='matched-scoped' if not mismatches and byteExact else 'mismatch',compiler=a.compiler,
 cases=len(cases),layoutCases=sum(not c['kind'] for c in cases),uploadCases=sum(c['kind'] for c in cases),
 matched=len(cases)-len(mismatches),pieceCount=sum(len(c['layout']['pieces']) for c in native),slices=sum(len(c['slices']) for c in native),
 nativeBytes=len(nb),webBytes=len(wb),payloadExact=byteExact,nativeSha256=hashlib.sha256(nb).hexdigest(),
 uploadSucceeded=sum(c.get('allocationSupported',False) for c in native),allocationRejected=sum(c.get('allocationSupported') is False for c in native),
 formats={str(k):sum(c.get('format')==k and c.get('allocationSupported',False) for c in native) for k in [1,2,4,8]},
 mismatches=[dict(case=i,input=cases[i],native=native[i],web=web[i]) for i in mismatches[:2]],scope='Actual CommitBits/CreateTextures/CreateTextureDimensions/GetTexture and all four CopyImageToTexture routines. Controlled normalized caps, mock DirectDraw allocation/palette/Lock, initialized 0xa5 surface memory, exact complete pitched byte comparison, not original device allocation.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='mismatches'},indent=2))
 if mismatches:print(json.dumps(rep['mismatches'][0])[:2500])
 if mismatches or not byteExact:raise SystemExit(1)
if __name__=='__main__':main()
