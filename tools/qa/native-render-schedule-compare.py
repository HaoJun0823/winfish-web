#!/usr/bin/env python3
"""Compare the archived held input traces with each actual Draw schedule.
A matching pointer/update stream is evidence of the same player actions,
not evidence that different draw schedules produce identical snapshots.
"""
import argparse,gzip,json,pathlib,hashlib
P=pathlib.Path
def load(path):
 with gzip.open(path,'rt',encoding='utf8') as f:return json.load(f)
def normalize(rows):
 out=[]
 for r in rows:
  if r[0]=='r':continue
  if r[0]=='t' and out and out[-1][0]=='t':out[-1][1]+=r[1]
  else:out.append(r[:])
 return out
def sha(rows):
 return hashlib.sha256(json.dumps(rows,separators=(',',':')).encode()).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--previous',type=P,required=True);p.add_argument('--current',type=P,required=True);p.add_argument('--out',type=P,required=True);a=p.parse_args()
 old=json.loads((a.previous/'matrix.json').read_text());oldmap={r['key']:r for r in old['results']}
 report={'scope':'Compare same normal-start case and normalized pointer/update instructions, mapped final fields and RNG call digest. Event phase and rendering cadence intentionally differ; not full state equivalence.', 'schedules':{}}
 for s in ['every-update','batch-3','pause-repeat']:
  current=json.loads((a.current/s/'matrix.json').read_text());rows=[]
  for row in current['results']:
   key=row['key'];prior=oldmap[key];x=load(a.previous/(key+'.json.gz'));y=load(a.current/s/(key+'.json.gz'))
   before=x['report'];after=y['report'];op=normalize(x['commands']);np=normalize(y['commands'])
   first=next((i for i,(u,v) in enumerate(zip(op,np)) if u!=v),min(len(op),len(np))) if op!=np else None
   fields=[k for k in prior if k not in ('traceHash','held') and prior[k]!=row.get(k)]
   finalFields=[k for k in before['final'] if k not in ('rng','activeHash') and before['final'][k]!=after['final'].get(k)]
   # Same mapped model action counts, except sound (phase and draw count).
   tallyFields=[k for k in before['tally'] if k!='sound' and before['tally'][k]!=after['tally'].get(k)]
   rows.append({'key':key,'outcome':row['outcome'],'ticks':row['ticks'],'sameInputUpdate':op==np,'normalizedHash':sha(np),'firstInputDifference':first,'oldLength':len(op),'newLength':len(np),'rngCallsEqual':before['rngHash']==after['rngHash'],'matrixFieldDifferences':fields,'mappedFinalDifferences':finalFields,'tallyDifferences':tallyFields,'oldSonar':before['tally']['sound'].get('SONAR',0),'newSonar':after['tally']['sound'].get('SONAR',0),'drawSonar':after['draw']['sonarDraws'],'draws':after['draw']['draws'],'commandHash':after['draw']['commands']['sha256']})
  report['schedules'][s]={'cases':len(rows),'sameInputUpdate':sum(r['sameInputUpdate'] for r in rows),'sameRngCalls':sum(r['rngCallsEqual'] for r in rows),'sameMappedFinal':sum(not r['mappedFinalDifferences'] for r in rows),'sameMatrixFields':sum(not r['matrixFieldDifferences'] for r in rows),'sameActionTally':sum(not r['tallyDifferences'] for r in rows),'rows':rows}
 a.out.write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({s:{k:v for k,v in d.items() if k!='rows'} for s,d in report['schedules'].items()},indent=2))
if __name__=='__main__':main()
