#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'DDImage.h': 'e32936f6526f8bbdf1616c76ab3913014ed45d3383a0762fdf900feff00cc286', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c'}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 bodies=[]
 def add(file,sig):bodies.append(sig+extract(texts[file],sig))
 add('MemoryImage.cpp','void MemoryImage::CommitBits()')
 for sig in ['bool DDImage::Check3D(DDImage *theImage)','bool DDImage::LockSurface()','bool DDImage::UnlockSurface()','bool DDImage::GenerateDDSurface()','void DDImage::DeleteDDSurface()','void DDImage::RehupFirstPixelTrans()','LPDIRECTDRAWSURFACE DDImage::GetSurface()','void DDImage::CommitBits()','ulong* DDImage::GetBits()']:add('DDImage.cpp',sig)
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
 shutil.copyfile(P(__file__).with_name('native-ddimage-surface-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-fwrapv','-fsanitize=undefined,float-cast-overflow','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 # Include opaque, binary transparent, partial-alpha rejected,
 # color-key collisions including 16-bit quantized collisions,
 # fully used first occupancy half-word, and forced flags.
 patterns=[
  [0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],
  [0x00123456,0xff123456,0xff123457,0x00abcdef,0xff000000,0xfff8fcf8],
  [0x00123456,0xff123457,0xff112233,0xfff8fcf8,0x00000000,0xffffffff],
  [0x80123456,0xff123456,0x00123456,0xff000000,0x01abcdef,0xffffffff],
  [0x00123456]*6,
  [0xff000000,0x00000000,0xff000008,0xff000010,0xff000018,0xff000020],
  [0xfff8fcf8,0x00f8fcf8,0xffffffff,0xfff8fcff,0xff000000,0xff101010],
 ]
 cases=[dict(fmt=f,W=3,H=2,first=first,forced=forced,change=change,noLock=lock,bits=bits) for f,bits,first,forced,change,lock in itertools.product(range(3),patterns,[0,1],[-1,0,1,2,3],[0,1],[0,1])]
 # Force 0xFFFF occupancy at first 32-bit bucket; original skips
 # that half-filled bucket (not a conventional all-bits-used check).
 for f in range(3):
  for first in [0,1]:
   cases.append(dict(fmt=f,W=17,H=1,first=first,forced=-1,change=1,noLock=0,bits=[0]+[0xff000000+i for i in range(16)]))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['fmt'],c['W'],c['H'],c['first'],c['forced'],c['change'],c['noLock'],*c['bits']]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True,env={k:v for k,v in os.environ.items() if k!='LD_PRELOAD'})
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-ddimage-surface-web.mjs')),str(out)],stdout=f,check=True)
 count=0;bad=[];created=0;words=0
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None
   n=json.loads(x);w=json.loads(y);count+=1;created+=n['created'];words+=len(n['words'] or [])+len(n['recovered'] or [])
   # Native device-call counts are evidence of the original actual
   # endpoints, not simulated by the Web pure pixel API.
   for k in ['creates','locks','unlocks','want']:n.pop(k)
   if n!=w:bad.append(n['case'])
 rep=dict(cases=count,matched=count-len(bad),created=created,rejected=count-created,outputWords=words,mismatchIds=bad[:20],scope='Actual GenerateDDSurface raw upload, successful locked CPU buffers, RehupFirstPixelTrans and GetBits/DeleteDDSurface recovery. Pure Web pixel projection, not COM or hardware lifecycle. Original allocation/delete and unused negative-shift locals adapted in fixture only.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
