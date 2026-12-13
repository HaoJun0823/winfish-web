#!/usr/bin/env python3
"""Compare exact parent and candidate Web native Guppy kernels/adapters
using the existing native oracle's input generator. This is a refactor
regression gate, NOT an independent C++ oracle.
"""
import argparse, gzip, hashlib, json, pathlib, runpy, subprocess
from itertools import zip_longest
P=pathlib.Path
PARENT_COMMIT = "74e27266d5256780488137c20d9d72496a83a77f"
PARENT_MODEL_SHA256 = "15e965c2008ed3c77fef4a492370b2425f120a7cdf25f29a36d2d71b4ae424dc"
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--parent',required=True,type=P)
 p.add_argument('--out',required=True,type=P)
 a=p.parse_args();out=a.out.resolve();parent=a.parent.resolve()
 candidate=P(__file__).resolve().parents[2]
 if digest(parent/'dist/gameplay/NativeGuppy.js')!=PARENT_MODEL_SHA256:
  raise ValueError('Parent NativeGuppy compiled hash mismatch; build pinned '+PARENT_COMMIT)
 out.mkdir(parents=True,exist_ok=False)
 gen=candidate/'tools/qa/native-guppy-oracle.py'
 if gen.read_bytes()!=(parent/'tools/qa/native-guppy-oracle.py').read_bytes():
  raise ValueError('Scenario generator differs')
 cases=runpy.run_path(str(gen))['cases']()
 path=out/'cases.json';path.write_text(json.dumps(cases),encoding='utf-8')
 reports=[]
 for driver in ['native-guppy-web.mjs','native-guppy-model-web.mjs']:
  driverpath=P('tools/qa')/driver
  if (parent/driverpath).read_bytes()!=(candidate/driverpath).read_bytes():
   raise ValueError('Driver differs: '+driver)
  for order in ['rtl','ltr']:
   label=driver.removesuffix('.mjs')+'-'+order
   outputs=[]
   for name,repo in [('parent',parent),('candidate',candidate)]:
    target=out/(label+'-'+name+'.jsonl.gz')
    proc=subprocess.run(['node',str(repo/driverpath),str(path),order],cwd=repo,capture_output=True,check=True,timeout=90)
    if proc.stderr:(out/(label+'-'+name+'.stderr')).write_bytes(proc.stderr)
    with gzip.open(target,'wb') as g:g.write(proc.stdout)
    outputs.append(target)
   rows=exact=0;raw=events=bubbles=0;first=None;init=[]
   with gzip.open(outputs[0],'rt') as old,gzip.open(outputs[1],'rt') as new:
    for x,y in zip_longest(old,new):
     if x is None or y is None:raise ValueError('Row count mismatch')
     a,b=json.loads(x),json.loads(y);rows+=1
     raw+=len(a['draws']);events+=len(a['events']);bubbles+=len(a['bubbles'])
     if a['tick']==0:init.append(a['case'])
     if a==b:exact+=1
     elif first is None:first={'parent':a,'candidate':b}
   if init!=list(range(len(cases))):raise ValueError('Incomplete scenario coverage')
   reports.append({'driver':driver,'order':order,'cases':len(cases),'rows':rows,'exact':exact,
     'rawDraws':raw,'events':events,'bubbles':bubbles,'firstDifference':first,
     'files':[{ 'file':f.name,'sha256':digest(f)} for f in outputs]})
 report={'scope':'Web parent/candidate refactor regression, not new native execution',
   'parentCommit':PARENT_COMMIT,'parentCompiledSha256':PARENT_MODEL_SHA256,
   'candidateCompiledSha256':digest(candidate/'dist/gameplay/NativeGuppy.js'),
   'casesSha256':digest(path),'results':reports}
 (out/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
 print(json.dumps(report,indent=2))
 return int(any(r['rows']!=r['exact'] for r in reports))
if __name__=='__main__':raise SystemExit(main())
