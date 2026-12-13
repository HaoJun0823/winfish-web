#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'SexyAppFramework/Quantize.cpp': '1a25ed303131114629e8875245510fcc0c476dcb6c3f7d68b640cd6cdd50f081', 'SexyAppFramework/Quantize.h': '4d3d1ffc346c6911b8e8b82cff71511151f3fee0d71d9d914c4246a1d1ecfe5c', 'SexyAppFramework/MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'SexyAppFramework/D3DInterface.cpp': 'ea3f6355a7a9e40800ec24400a3bea139a2daeca86a326c285cabe724434e409', 'SexyAppFramework/D3DInterface.h': 'de6c5c83b75e833cbf6685656ea472206b85bec4066daf07621ac4aabe83137b', 'SexyAppFramework/ResourceManager.cpp': '08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806', 'SexyAppFramework/DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'SexyAppFramework/SexyAppBase VS2005.vcxproj': '66ad8a39b5211d71d2c4fd533d76e24b87a85d4bac21058d4d2bda5cfa45b77a'}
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
 add('MemoryImage.cpp','bool MemoryImage::Palletize()')
 (out/'extracted-texture.inc').write_text('\n'.join(bodies))
 for name in ['Quantize.cpp','Quantize.h']:shutil.copyfile(a.native_source/'SexyAppFramework'/name,out/name)
 # Compatibility-only Common.h: original MSVC ulong is 32-bit.
 (out/'Common.h').write_text('#pragma once\n#include <cstdint>\n#include <cstring>\nnamespace Sexy {using uchar=uint8_t;using ulong=uint32_t;}\n')
 shutil.copyfile(P(__file__).with_name('native-palette-oracle-fixture.cpp'),out/'oracle.cpp')
 r=subprocess.run([a.compiler,'-std=c++17','-O2','-fno-strict-aliasing','oracle.cpp','Quantize.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)

 cases=[]
 # Exact thresholds, descending/rotated first-seen orders, alpha
 # distinctions, native capability fallbacks and nopal-like bypass.
 for count,mode,order,flags,mask,attempt,palette in itertools.product([1,2,16,63,128,255,256,257,300,512],range(3),range(3),[0,4,8],[7,15],[0,1],[1]):
  if attempt==0 and order!=0:continue
  w,h=(33,17) if count>256 else (19,17) if count>128 else (17,9) if count>16 else (7,5)
  cases.append(dict(w=w,h=h,count=count,mode=mode,order=order,attempt=attempt,flags=flags,mask=mask,palette=palette))
 for count,mode,mask,palette in itertools.product([1,256,257],range(3),[2,4,8,15],[0,1]):
  cases.append(dict(w=19,h=17,count=count,mode=mode,order=2,attempt=1,flags=0,mask=mask,palette=palette))
 (out/'cases.json').write_text(json.dumps(cases))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 keys=['w','h','count','mode','order','attempt','flags','mask','palette']
 inputs=''.join(' '.join(map(str,[i]+[c[k] for k in keys]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle'),str(out/'native.bin')],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-palette-web.mjs')),str(out/'cases.json'),str(out/'web.bin')],stdout=f,check=True)
 native=[json.loads(l) for l in (out/'native.jsonl').open()];web=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(native)==len(web)==len(cases)
 diffs=[i for i,(x,y) in enumerate(zip(native,web)) if x!=y]
 nb=(out/'native.bin').read_bytes();wb=(out/'web.bin').read_bytes()
 rep=dict(status='matched-scoped' if not diffs and nb==wb else 'mismatch',compiler=a.compiler,cases=len(cases),matched=len(cases)-len(diffs),directSuccess=sum(c['directSuccess'] for c in native),converted=sum(c['converted'] for c in native),rejected=sum(c['attempt'] and not r['converted'] for c,r in zip(cases,native)),bypassed=sum(not c['attempt'] for c in cases),allocationRejected=sum(not c['allocationSupported'] for c in native),formats={str(k):sum(c['format']==k and c['allocationSupported'] for c in native) for k in [1,2,4,8]},definedPaletteEntries=sum(c['definedPaletteEntries'] for c in native),bytes=len(nb),payloadExact=nb==wb,nativeSha256=hashlib.sha256(nb).hexdigest(),differences=[dict(input=cases[i],native=native[i],web=web[i]) for i in diffs[:2]],scope='Actual Quantize.cpp compiled with original header and 32-bit Common.h shim; actual Palletize/CommitBits/CreateTextures/layout/upload. Defined palette prefix and valid indices compared; unused palette tail normalized to zero only after conversion, tight zero-initialized mock surfaces. Not a native hardware or allocation-lifetime emulation.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if diffs or nb!=wb:raise SystemExit(1)
if __name__=='__main__':main()
