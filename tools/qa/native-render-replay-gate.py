#!/usr/bin/env python3
"""Evidence gate for complete 3 x 32 rendered matrix and fixed replay.
Does not replace executing native-held-level-replay.mjs."""
import argparse,gzip,json,pathlib,math
P=pathlib.Path
def read(f):return json.loads(f.read_text())
def main():
 p=argparse.ArgumentParser();p.add_argument('evidence',type=P);a=p.parse_args();d=a.evidence
 compare=read(d/'schedule-comparison.json')['schedules']
 totals=dict(cases=0,updates=0,draws=0,inputEvents=0,commands=0,stateCheckpoints=0,drawCheckpoints=0,traceInstructions=0)
 report={'status':'matched-web-render-replay','schedules':{},'totals':totals}
 expected={f'{order}-{policy}-{case}-{seed}.json.gz' for order in ['rtl','ltr'] for policy in ['legacy','above'] for case in ['4-3-breeder','4-4-ground'] for seed in [17,101,2026,65537]}
 for s in ['every-update','batch-3','pause-repeat']:
  matrix=read(d/s/'matrix.json')['results'];replay=read(d/(s+'-replay.json'))['results']
  assert len(matrix)==len(replay)==32,s
  byname={r['file']:r for r in replay};assert set(byname)==expected,s
  assert {r['key']+'.json.gz' for r in matrix}==expected,s
  assert all(compare[s][k]==32 for k in ['cases','sameInputUpdate','sameRngCalls','sameMappedFinal','sameMatrixFields','sameActionTally']),s
  for row in matrix:
   name=row['key']+'.json.gz'
   with gzip.open(d/s/name,'rt') as f:t=json.load(f)
   assert t['schema']==2 and t['drawSchedule']==s
   rep=t['report'];r=byname[name]
   assert rep['draw']==row['draw'] and rep['tally']==row['held'] and r['exact'] is True
   assert r['commands']==len(t['commands']) and r['frames']==rep['tally']['frames']
   assert r['rngHash']==rep['rngHash'] and r['eventHash']==rep['eventHash'] and r['drawHash']==rep['draw']['commands']['sha256']
   assert r['draws']==rep['draw']['draws'] and r['paintCommands']==rep['draw']['commands']['commands']
   assert r['checkpoints']==len(rep['checkpoints']) and r['drawCheckpoints']==len(rep['draw']['checkpoints'])
   tick=draws=inputs=zero=last=0
   for i,cmd in enumerate(t['commands']):
    op=cmd[0]
    if op=='t':
     assert len(cmd)==2 and isinstance(cmd[1],int) and cmd[1]>0
     if s=='batch-3':assert (tick%3)+cmd[1]<=3,(name,i,cmd)
     else:assert cmd[1]==1,(name,i,cmd)
     tick+=cmd[1]
    elif op=='r':
     assert cmd==['r'];gap=tick-last
     assert gap==(3 if s=='batch-3' else 1) or (s=='pause-repeat' and gap==0),(name,i,cmd,gap)
     zero+=gap==0;last=tick;draws+=1
    else:
     assert op in ['m','d','u','c'] and len(cmd)==4 and all(math.isfinite(v) for v in cmd[1:]) and isinstance(cmd[3],int) and 0<=cmd[3]<=7,(name,i,cmd)
     inputs+=1
   assert tick==r['frames'] and draws==r['draws'] and inputs==rep['tally']['inputs'] and zero==rep['draw']['zeroUpdateDraws']
   assert draws==(tick//3 if s=='batch-3' else tick+zero)
   totals['cases']+=1;totals['updates']+=tick;totals['draws']+=draws;totals['inputEvents']+=inputs
   totals['commands']+=r['paintCommands'];totals['stateCheckpoints']+=r['checkpoints'];totals['drawCheckpoints']+=r['drawCheckpoints'];totals['traceInstructions']+=len(t['commands'])
  report['schedules'][s]={'cases':32,'exact':32,'wins':sum(r['outcome']=='win' for r in matrix)}
 (d/'render-replay-gate.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
if __name__=='__main__':main()
