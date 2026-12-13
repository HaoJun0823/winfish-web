#!/usr/bin/env python3
"""Compare old and new actual Web fixed replays after the terminal guard change."""
import argparse,json,pathlib
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('--old',type=P,required=True);ap.add_argument('--new',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 a=ap.parse_args()
 def read(root):return {(r['case'],r['order'],r['inputMode']):r for r in json.loads((root/'summary.json').read_text())['results']}
 old,new=read(a.old),read(a.new);assert old.keys()==new.keys() and len(old)==48
 result=[]
 for key,x in old.items():
  y=new[key];name='-'.join(key)+'.jsonl'
  extra=int(x['reason']=='paused-after-frame')
  assert y['ticks']==x['ticks']+extra
  assert all(x[k]==y[k] for k in ['firstMeal','firstBirth','firstBreederDeath','actions','reason'])
  with (a.old/name).open() as f,(a.new/name).open() as g:
   end=False;records=0
   for line in f:
    r=json.loads(line)
    if r['type']=='end':
     end=True;break
    q=json.loads(next(g))
    if extra and r['type']=='state' and r['name']=='frame' and r['step']==x['ticks']:
     assert r['board']['paused']==1 and q['board']['paused']==0
     r['board']['paused']=0
    assert r==q,(key,r['seq'])
    records+=1
   assert end
   rest=[json.loads(line) for line in g]
   assert rest and rest[-1]['type']=='end'
   if extra:
    frames=[r for r in rest if r['type']=='state' and r['name']=='frame']
    assert len(frames)==1 and frames[0]['step']==y['ticks'] and frames[0]['board']['paused']==1
   else:assert len(rest)==1
  result.append({'case':key[0],'order':key[1],'inputMode':key[2],'oldTicks':x['ticks'],'newTicks':y['ticks'],'firstMeal':y['firstMeal'],'firstBirth':y['firstBirth'],'firstBreederDeath':y['firstBreederDeath'],'matchedOldPrefixExceptTerminalPause':True,'prefixRecords':records})
 a.out.write_text(json.dumps({'scope':'Actual Web old/new trace prefix, not native Board','results':result},indent=2))
 print(len(result),'fixed-input pairs matched old prefix; terminal frame extensions:',sum(r['newTicks']-r['oldTicks'] for r in result))
if __name__=='__main__':main()
