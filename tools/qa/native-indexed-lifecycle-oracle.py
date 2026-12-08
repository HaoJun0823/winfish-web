#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'DDImage.h': 'e32936f6526f8bbdf1616c76ab3913014ed45d3383a0762fdf900feff00cc286', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c'}
PINS["MI_GetRLAlphaData.inc"]="b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596"
PINS["ResourceManager.cpp"]="08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806"
PINS["Quantize.cpp"]="1a25ed303131114629e8875245510fcc0c476dcb6c3f7d68b640cd6cdd50f081"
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
 (out/'extracted-device.inc').write_text('namespace Sexy {\n'+adapted+'\n}')
 shutil.copyfile(P(__file__).with_name('native-indexed-lifecycle-fixture.cpp'),out/'oracle.cpp')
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
  add(f,v,first,forced,want,purge,0,[14,15,16,29,14,15,16,1,4,7,2,29,0,1,7,8,7,6,17,18,7,29,2])
 for f,v,first,forced,op in itertools.product(range(3),range(4),[0,1],[-1,0,1,2,3],range(30,34)):
  add(f,v,first,forced,0,0,1,[op,14,15,16,2,4,7,op,6,2,29])
 for f,v,first in itertools.product(range(3),[0,1,3],[0,1]):
  add(f,v,first,-1,1,0,2,[29,19,0,29,20,0,0,1,2,3,7,2])
  add(f,v,first,-1,1,0,3,[0,1,21,29,22,29,2,7,23,3,2])
  add(f,v,first,-1,0,0,4,[24,30,7,1,4,6,2,23,2,3,29,7,17,18])
 # 255 / 256 / 257 different ARGB values. Vary alpha and hidden
 # RGB. Distinct colors include exact duplicates at the end.
 for f,n,alpha in itertools.product(range(3),[1,255,256,257,300],[0,128,255]):
  bits=[(alpha<<24)|((i*173)&0xffffff) for i in range(n)]
  bits+=bits[:min(3,n)]
  cases.append(dict(fmt=f,W=len(bits),H=1,first=0,forced=-1,want=0,purge=0,seq=5,bits=bits,ops=[29,14,15,16,1,4,7,2,29,17,18,7,29,2]))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['fmt'],c['W'],c['H'],c['first'],c['forced'],c['want'],c['purge'],c['seq'],*c['bits'],len(c['ops']),*c['ops']]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-indexed-lifecycle-web.mjs')),str(out)],stdout=f,check=True)
 count=0;bad=[];steps=0;elements=0
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None
   n=json.loads(x);w=json.loads(y);count+=1;steps+=len(n['steps'])
   elements+=sum(len(s[k] or []) for s in n['steps'] for k in ['raw','native','alpha','additive','surface','indices','colors'])
   if n!=w:
    for i,(ns,ws) in enumerate(zip(n['steps'],w['steps'])):
     if ns!=ws:bad.append(dict(case=n['case'],step=i,native=ns,web=ws));break
 rep=dict(cases=count,matched=count-len(bad),steps=steps,arrayElements=elements,mismatches=bad[:20],scope='Actual DDImage/MemoryImage indexed lifecycle and Quantize8Bit plus ResourceManager flag block. Zero-initialized undefined palette tail, controlled CPU device endpoints. No physical driver or D3D.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='mismatches'},indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
