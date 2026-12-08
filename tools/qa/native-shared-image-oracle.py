#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,itertools,runpy,shutil,os,random
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'SharedImage.cpp': '2429a4b32b29f959c32dc51428214baa379a1c4fc931f262ec53fd66180aae53', 'SharedImage.h': '8a216dfb7e5507f3ed17c0f51a46bfb6da1129bc134a9a302a16bf20aac528e5', 'SexyAppBase.cpp': 'ce7af21012bff4bc58278c227d60984397800139cd977487d3dbee19ad77205b', 'Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e'}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 (out/'SharedImage.h').write_text(texts['SharedImage.h'])
 (out/'Common.h').write_text('#pragma once\n#include <map>\n#include <string>\n')
 bodies=[texts['SharedImage.cpp'][texts['SharedImage.cpp'].index('using namespace Sexy;'):]]
 for file,sig in [('Common.cpp','std::string Sexy::StringToUpper(const std::string& theString)'),('SexyAppBase.cpp','SharedImageRef SexyAppBase::GetSharedImage(const std::string& theFileName, const std::string& theVariant, bool* isNew)'),('SexyAppBase.cpp','void SexyAppBase::CleanSharedImages()')]:bodies.append(sig+extract(texts[file],sig))
 (out/'shared-original.inc').write_text('\n'.join(bodies))
 shutil.copyfile(P(__file__).with_name('native-shared-image-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,'-std=c++17','-O2','-fsanitize=undefined','-fno-sanitize-recover=all','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 # Explicit resurrection before cleanup, variant and path casing,
 # missing image retention, copy/assignment, and deterministic random
 # sequences using four independent reference holders.
 cases=[]
 for base in ['art/a.png','missing.png','!generated']:
  for variant in ['~','warm','WARM','blue']:
   cases.append([[0,0,0,base,variant],[0,1,0,base.upper(),variant.upper()],[1,2,0,'~','~'],[2,0,0,'~','~'],[2,1,0,'~','~'],[3,0,0,'~','~'],[2,2,0,'~','~'],[0,3,0,base,variant],[3,0,0,'~','~'],[2,3,0,'~','~'],[3,0,0,'~','~'],[0,0,0,base,variant],[0,1,0,base,'DIFFERENT'],[1,1,0,'~','~'],[2,0,0,'~','~'],[2,1,0,'~','~'],[3,0,0,'~','~']])
 files=['art/a.png','ART/A.PNG','art/b.png','missing.png','MISSING.PNG','!generated']
 variants=['~','warm','WARM','blue']
 for seed in range(48):
  rng=random.Random(seed);ops=[]
  for j in range(40):
   op=rng.randrange(4);slot=rng.randrange(4);arg=(slot+rng.randrange(1,4))%4
   ops.append([op,slot,arg,rng.choice(files),rng.choice(variants)])
  cases.append(ops)
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,len(ops),*[n for q in ops for n in q]]))+'\n' for i,ops in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f,(out/'execute.log').open('w') as log:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,stderr=log,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-shared-image-web.mjs')),str(out)],stdout=f,check=True)
 count=steps=0;bad=[]
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in itertools.zip_longest(a,b):
   assert x is not None and y is not None;n=json.loads(x);w=json.loads(y);count+=1;steps+=len(n['steps'])
   if n!=w:
    for i,(ns,ws) in enumerate(zip(n['steps'],w['steps'])):
     if ns!=ws:bad.append(dict(case=n['case'],step=i,native=ns,web=ws));break
 rep=dict(cases=count,matched=count-len(bad),steps=steps,mismatches=bad[:20],scope='Actual original SharedImageRef shared reference constructors/assignment/release and SexyAppBase::GetSharedImage/CleanSharedImages, ASCII uppercase identity, controlled decode and destructor endpoints. Not unshared pointer ownership or native concurrency.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='mismatches'},indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
