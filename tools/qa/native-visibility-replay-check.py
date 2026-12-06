#!/usr/bin/env python3
"""Read-only comparison of fixed Settlement vs Visibility Web replays."""
import argparse,json,pathlib,hashlib
from itertools import zip_longest
def main():
 p=argparse.ArgumentParser();p.add_argument('--old',type=pathlib.Path,required=True);p.add_argument('--new',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 old=json.loads((a.old/'summary.json').read_text())['results'];new=json.loads((a.new/'summary.json').read_text())['results']
 assert len(old)==len(new)==48
 files=sorted(a.old.glob('*.jsonl'));assert len(files)==48
 assert {f.name for f in files}=={f.name for f in a.new.glob('*.jsonl')}
 checks=[]
 for f in files:
  prefix=equal=oldRows=newRows=0;first=None;oh=hashlib.sha256();nh=hashlib.sha256()
  with f.open('rb') as l,(a.new/f.name).open('rb') as r:
   for x,y in zip_longest(l,r):
    if x is not None:oldRows+=1;oh.update(x)
    if y is not None:newRows+=1;nh.update(y)
    xx=json.loads(x) if x else None;yy=json.loads(y) if y else None
    if xx and xx['type']=='meta':
     assert xx.pop('experiment')=='native-settlement';assert yy.pop('experiment')=='native-visibility'
    if xx==yy:
     equal+=1
     if first is None:prefix+=1
    elif first is None:first={'old':xx,'new':yy}
  checks.append(dict(trace=f.name,oldRows=oldRows,newRows=newRows,commonPrefix=prefix,equalSameIndexRecords=equal,matched=first is None,firstDifference=first,oldSha256=oh.hexdigest(),newSha256=nh.hexdigest()))
 a.out.write_text(json.dumps(dict(scope='Web-to-Web, only explicit mode labels excluded; common prefix and same-index comparisons, no resynchronization',summaryMatches=sum(x==y for x,y in zip(old,new)),checks=checks),indent=2))
 print(sum(x['matched'] for x in checks),'fully matched traces;',sum(x['commonPrefix'] for x in checks),'common-prefix records;',sum(x['oldRows'] for x in checks),'old /',sum(x['newRows'] for x in checks),'new records')
if __name__=='__main__':main()
