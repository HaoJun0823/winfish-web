#!/usr/bin/env python3
"""Compare actual old Swimmer and new Ground fixed-opening Web traces."""
import argparse,json,pathlib
from itertools import zip_longest
def main():
 p=argparse.ArgumentParser();p.add_argument('--old',type=pathlib.Path,required=True);p.add_argument('--new',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 left=json.loads((a.old/'summary.json').read_text())['results']
 right=json.loads((a.new/'summary.json').read_text())['results']
 assert left==right and len(left)==48
 files=sorted(a.old.glob('*.jsonl'));assert len(files)==48
 assert {f.name for f in files}=={f.name for f in a.new.glob('*.jsonl')}
 checks=[]
 for f in files:
  count=0
  with f.open() as l,(a.new/f.name).open() as r:
   for x,y in zip_longest(l,r):
    assert x is not None and y is not None,(f.name,'length')
    x,y=json.loads(x),json.loads(y)
    if x['type']=='meta':
     assert x.pop('experiment')=='native-bilaterus'
     assert y.pop('experiment')=='native-protection'
    assert x==y,(f.name,x['seq'])
    count+=1
  checks.append(dict(trace=f.name,rows=count,matched=True))
 a.out.write_text(json.dumps(dict(scope='Web-to-Web, only explicit mode labels excluded',checks=checks),indent=2))
 print(len(checks),'matched traces;',sum(r['rows'] for r in checks),'records')
if __name__=='__main__':main()
