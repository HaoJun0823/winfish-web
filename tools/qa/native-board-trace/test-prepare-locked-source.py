#!/usr/bin/env python3
"""Regression against the supplied 25-pin original source tree."""
import argparse, hashlib, importlib.util, json, pathlib, shutil, tempfile
P=pathlib.Path;HERE=P(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('prep',HERE/'prepare-native-trace.py')
prep=importlib.util.module_from_spec(spec);spec.loader.exec_module(prep)
def sha(b):return hashlib.sha256(b).hexdigest()
def inventory(root):
 return {f.relative_to(root).as_posix():sha(f.read_bytes()) for f in sorted(root.rglob('*')) if f.is_file()}
def verify(source,out):
 initial=inventory(source);pre=prep.preflight(source)
 assert pre['status']=='passed' and pre['matched']==pre['required']==25
 with tempfile.TemporaryDirectory() as tmp:
  root=P(tmp);a=root/'a';b=root/'b'
  manifest=prep.prepare(source,a);assert prep.prepare(source,b)==manifest
  assert inventory(a)==inventory(b),'repeat source preparation differs'
  assert inventory(source)==initial,'source mutated'
  changed=[];added=[]
  for rel,pin in prep.PINS.items():
   m=manifest[rel];assert m['normalizedSha256']==pin
   assert sha((source/rel).read_bytes())==m['rawSha256']
   assert sha((a/rel).read_bytes())==m.get('patchedRawSha256',m['rawSha256'])
   if 'patchedRawSha256' in m:changed.append(rel)
  for rel,m in manifest.items():
   if 'addedRawSha256' in m:
    assert sha((a/rel).read_bytes())==m['addedRawSha256'];added.append(rel)
  food=(a/'source/WinFish/Food.cpp').read_text();board=(a/'source/WinFish/Board.cpp').read_text()
  assert food.count('WFTrace::FoodState("published",this);')==1
  assert board.count('WFTrace::FoodState("configured",aFood);')==1
  assert food.count('WFTrace::FoodMode(')==3
  assert board.count('WFTrace::FoodMode("board-limit"')==1
  assert not list(a.rglob('*.dll')) and not list(a.rglob('*.exe'))
  try:prep.prepare(source,a)
  except ValueError:pass
  else:raise AssertionError('existing destination accepted')
  bad=root/'bad';bad.mkdir()
  for rel in prep.PINS:
   f=bad/rel;f.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source/rel,f)
  f=bad/'source/WinFish/Food.cpp';f.write_bytes(f.read_bytes()+b'\n')
  target=root/'must-not-exist'
  try:prep.prepare(bad,target)
  except ValueError as e:assert 'Pinned native source preflight failed' in str(e) and not target.exists()
  else:raise AssertionError('mutated source accepted')
  report={'status':'passed','sourcePins':25,'changed':changed,'added':added,
   'sourceFilesUnchanged':len(initial),'preparedFiles':len(inventory(a)),
   'twoIndependentCopiesExact':True,'negativeCases':['existing-output','mutated-pin'],
   'scope':'Actual locked source preparation, not Windows compilation'}
 with out.open('x',encoding='utf-8') as f:f.write(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--source',required=True,type=P);ap.add_argument('--out',required=True,type=P);args=ap.parse_args()
 verify(args.source,args.out)
