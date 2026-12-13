#!/usr/bin/env python3
"""Negative cases against an actual Web trace. Never forge native evidence."""
import argparse,importlib.util,json,pathlib,copy
P=pathlib.Path
s=importlib.util.spec_from_file_location('compare',P(__file__).with_name('compare-traces.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
ap=argparse.ArgumentParser();ap.add_argument('--plan',required=True,type=P);ap.add_argument('--trace',required=True,type=P);ap.add_argument('--out',required=True,type=P);a=ap.parse_args()
plan=json.loads(a.plan.read_text());base=m.Trace(a.trace,plan,'web')
assert not base.errors
rows=[json.loads(l) for l in a.trace.open()];a.out.mkdir(parents=True,exist_ok=False)
results=[]
def check(name,mutate,expected,source='web'):
 data=copy.deepcopy(rows);mutate(data);path=a.out/(name+'.jsonl')
 with path.open('w') as f:
  for r in data:f.write(json.dumps(r)+'\n')
 try:
  t=m.Trace(path,plan,source);r=m.compare(base,t);actual=r['status']
  detail=r['firstDifference'] or r['validationErrors']
 except ValueError as e:actual='rejected';detail=str(e)
 assert actual==expected,(name,actual,expected)
 results.append(dict(case=name,status=actual,detail=detail))
def bad_draw(rs):next(r for r in rs if r['type']=='draw')['raw']^=1
def bad_state(rs):next(r for r in rs if r['type']=='state' and r['name']=='frame')['breeders'][0]['x']+=.125
def bad_action(rs):next(r for r in rs if r['type']=='action')['x']+=1
def bad_hash(rs):next(r for r in rs if r['type']=='state' and r['name']=='ready')['rng']['seed']['hash']^=1
check('missing-end',lambda r:r.pop(),'rejected')
check('gap-sequence',lambda r:r.pop(4),'rejected')
check('changed-click',bad_action,'rejected')
check('changed-draw',bad_draw,'invalid-or-incomplete')
check('changed-hash',bad_hash,'invalid-or-incomplete')
check('nonfinite-state',lambda r:next(x for x in r if x['type']=='state' and x['name']=='frame')['breeders'][0].update(x=float('nan')),'rejected')
check('changed-state',bad_state,'different')
check('off-thread-draw',lambda r:r[-1].update(offThreadDraws=1),'invalid-or-incomplete')
check('wrong-source',lambda r:None,'rejected','native')
check('fixture-not-native',lambda r:r[0].update(source='fixture'),'rejected','native')
# Do not distribute mutated traces, only explicit negative-test results.
for f in a.out.glob('*.jsonl'):f.unlink()
(a.out/'report.json').write_text(json.dumps({'passed':len(results),'results':results},indent=2));print(len(results),'negative cases passed')
