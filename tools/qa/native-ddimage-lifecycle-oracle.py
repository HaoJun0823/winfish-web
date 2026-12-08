#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'DDImage.h': 'e32936f6526f8bbdf1616c76ab3913014ed45d3383a0762fdf900feff00cc286', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c'}
PINS["MI_GetRLAlphaData.inc"]="b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596"
PINS["ResourceManager.cpp"]="08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806"
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 bodies=[]
 def add(file,sig):bodies.append(sig+extract(texts[file],sig))
 (out/'MI_GetRLAlphaData.inc').write_text(texts['MI_GetRLAlphaData.inc'])
 for sig in ['void MemoryImage::CommitBits()','void MemoryImage::BitsChanged()','void MemoryImage::DeleteNativeData()','void MemoryImage::DeleteSWBuffers()','void MemoryImage::DeleteExtraBuffers()','void MemoryImage::Delete3DBuffers()','void MemoryImage::PurgeBits()','void MemoryImage::ReInit()','ulong* MemoryImage::GetBits()','void* MemoryImage::GetNativeAlphaData(NativeDisplay *theDisplay)','uchar* MemoryImage::GetRLAlphaData()','uchar* MemoryImage::GetRLAdditiveData(NativeDisplay *theNative)']:add('MemoryImage.cpp',sig)
 for sig in ['bool DDImage::Check3D(DDImage *theImage)','bool DDImage::LockSurface()','bool DDImage::UnlockSurface()','bool DDImage::GenerateDDSurface()','void DDImage::DeleteDDSurface()','void DDImage::RehupFirstPixelTrans()','LPDIRECTDRAWSURFACE DDImage::GetSurface()','void DDImage::CommitBits()','ulong* DDImage::GetBits()','void DDImage::BitsChanged()','void DDImage::PurgeBits()','void DDImage::ReInit()','void DDImage::DeleteAllNonSurfaceData()','void DDImage::DeleteNativeData()','void DDImage::DeleteExtraBuffers()','void DDImage::SetVideoMemory(bool wantVideoMemory)','void DDImage::SetSurface(LPDIRECTDRAWSURFACE theSurface)']:add('DDImage.cpp',sig)
 rm=texts['ResourceManager.cpp']
 start=rm.index('aDDImage->mPurgeBits = theRes->mPurgeBits;')
 end=rm.index('if (theRes->mPalletize)',start)
 tail=rm.index('if (aDDImage->mPurgeBits)',end)
 tailend=rm.index('ResourceLoadedHook(theRes);',tail)
 # Extract only the actual raw resource flags block and final purge.
 # No replacement alpha, palette, shared image or animation code.
 (out/'resource-flags-original.inc').write_text(rm[start:end]+rm[tail:tailend])
 bodies.append('void ApplyRawResourceFlags(DDImage* aDDImage,bool ddsurface,bool purge){ struct Res{bool mDDSurface,mPurgeBits;};Res res{ddsurface,purge};Res*theRes=&res;aDDImage->CommitBits();\n'+rm[start:end]+rm[tail:tailend]+'\n}')
 original='\n'.join(bodies);(out/'original-extracted-device.inc').write_text(original)
 # Safe fixture-only adaptations: correct 3 mismatched scalar deletes
 # of native new[] arrays, remove 3 unused rounding locals whose
 # shift count is -1 on 32-bit. Preserve all executed pixel arithmetic.
 adapted=original.replace('delete aUsedColorArray;', 'delete[] aUsedColorArray;').replace('delete a16Bits;', 'delete[] a16Bits;')
 for c in ['R','G','B']:
  import re
  adapted,n=re.subn(r'\s*int a'+c+r'Round = \(1 << \(7 - mDDInterface->m(?:Red|Green|Blue)Bits\)\);','',adapted)
  assert n==1
 (out/'extracted-device.inc').write_text('namespace Sexy {\n'+adapted+'\n}')
 shutil.copyfile(P(__file__).with_name('native-ddimage-lifecycle-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-fwrapv','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)

 patterns=[
  [0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],
  [0x00123456,0xff123456,0xff123457,0x00abcdef,0xff000000,0xfff8fcf8],
  [0x80123456,0xff123456,0x00123456,0xff000000,0x01abcdef,0xffffffff],
  [0x00123456]*6
 ]
 cases=[]
 def add(f,v,first,forced,want,purge,seq,ops):
  cases.append(dict(fmt=f,W=3,H=2,first=first,forced=forced,want=want,purge=purge,seq=seq,bits=patterns[v],ops=ops))
 for f,v,first,forced,want,purge in itertools.product(range(3),range(4),[0,1],[-1,0,1,2,3],[0,1],[0,1]):
  add(f,v,first,forced,want,purge,0,[14,15,16,1,2,3,7,8,0,1,4,7,5,6,9,17,18,7,2])
 # successful device branches, nested lock counts, mutation of
 # locked buffer, first-pixel key, creation and lock failure.
 # Only binary/opaque committed alpha inputs for these sequences.
 for f,v,first in itertools.product(range(3),[0,1,3],[0,1]):
  add(f,v,first,-1,1,0,1,[0,10,10,12,11,13,11,23,2,1,8,7,1,3,0,9,2])
  add(f,v,first,-1,1,0,2,[19,0,1,20,0,0,1,2,3,7,2])
  add(f,v,first,-1,1,0,3,[0,1,21,2,4,22,2,7,23,3,2])
  add(f,v,first,-1,0,0,4,[24,1,4,6,2,23,2,3,7,17,18])
  add(f,v,first,-1,1,0,5,[0,1,20,2,8,7,0,10,12,11,13,2,3])
 for f,v,first,forced,op in itertools.product(range(3),range(4),[0,1],[-1,0,1,2,3],range(25,29)):
  add(f,v,first,forced,0,0,6,[op,14,15,16,2,4,7,op,6,2])
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['fmt'],c['W'],c['H'],c['first'],c['forced'],c['want'],c['purge'],c['seq'],*c['bits'],len(c['ops']),*c['ops']]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-ddimage-lifecycle-web.mjs')),str(out)],stdout=f,check=True)
 count=0;bad=[];steps=0;elements=0
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None
   n=json.loads(x);w=json.loads(y);count+=1;steps+=len(n['steps'])
   elements+=sum(len(s[k] or []) for s in n['steps'] for k in ['raw','native','alpha','additive','surface'])
   if n!=w:
    for i,(ns,ws) in enumerate(zip(n['steps'],w['steps'])):
     if ns!=ws:bad.append(dict(case=n['case'],step=i,native=ns,web=ws));break
 rep=dict(cases=count,matched=count-len(bad),steps=steps,arrayElements=elements,mismatches=bad[:20],scope='Actual DDImage/MemoryImage raw CPU lifecycle, controlled CPU device endpoints, deterministic initialized surface words, create/lock failure injection. No physical driver, indexed palettes or D3D.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='mismatches'},indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
