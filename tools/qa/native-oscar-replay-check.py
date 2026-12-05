#!/usr/bin/env python3
"""Compare previous terminal-mode and new Oscar-mode fixed Web traces."""
import argparse,json,pathlib
from itertools import zip_longest
def main():
 p=argparse.ArgumentParser();p.add_argument('--old',type=pathlib.Path,required=True);p.add_argument('--new',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 old=json.loads((a.old/'summary.json').read_text())['results']
 new=json.loads((a.new/'summary.json').read_text())['results']
 assert old==new and len(old)==48
 files=sorted(a.old.glob('*.jsonl'));assert len(files)==48
 rows=[]
 for f in files:
  count=0
  with f.open() as l,(a.new/f.name).open() as r:
   for x,y in zip_longest(l,r):
    assert x is not None and y is not None,(f.name,'length')
    x,y=json.loads(x),json.loads(y)
    if x['type']=='meta':assert y.pop('experiment')=='native-oscar'
    assert x==y,(f.name,x['seq'])
    count+=1
  rows.append(dict(trace=f.name,rows=count,matched=True))
 a.out.write_text(json.dumps(dict(scope='Web-to-Web, metadata marker excluded',checks=rows),indent=2))
 print(len(rows),'matched traces;',sum(r['rows'] for r in rows),'records')
if __name__=='__main__':main()
