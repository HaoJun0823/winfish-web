#!/usr/bin/env python3
"""Compare only delivered Food / initial-Breeder callback roles.
Native and fixture inputs must pass the enhanced lifecycle audit.
Web rows are actual instrumented model callbacks, not native Widgets.
Object ids are local, and no cross-runtime identity mapping is inferred.
"""
import argparse,json,pathlib,hashlib,importlib.util
from collections import defaultdict
P=pathlib.Path
HERE=P(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('inspector',HERE/'inspect-food-trace.py')
audit=importlib.util.module_from_spec(spec);spec.loader.exec_module(audit)
def project(path,plan,source):
 t=audit.compare.Trace(path,plan,source)
 audit.require(not t.errors,'invalid base trace: '+'; '.join(t.errors))
 native=source in ('native','fixture')
 packet=audit.inspect(path,plan,fixture=source=='fixture',collect_transitions=True) if native else None
 if native:audit.require(packet['foodTrace']==2,'v2 Food observations required')
 initial=t.states[(0,1,-1,0)].get('breeders',[])
 audit.require(len(initial)==1 and audit.object_id(initial[0].get('id')),'initial single Breeder required')
 mother=initial[0]['id']
 # Stop comparing as soon as the initial single-breeder scope ends.
 # No identity matching by coordinates or positional array indices.
 eligible=0;scope_end=None
 for step in range(1,t.frames+1):
  state=t.states[(step,1,-1,0)]
  bs=state.get('breeders',[])
  if len(bs)!=1 or bs[0].get('id')!=mother or state.get('board',{}).get('paused',0):
   scope_end={'step':step,'reason':'initial single Breeder / active frame scope ended'};break
  eligible=step
 roles=defaultdict(list)
 unpaired=packet['unpairedFoodDeliveries'] if native else []
 before={u['beforeSeq']:u for u in packet['transitions']} if native else {}
 for line in path.open(encoding='utf-8'):
  r=json.loads(line);step=r['step']
  if r['phase']!='frame' or not 1<=step<=eligible:continue
  if native and r['seq'] in before:
   u=before[r['seq']]
   roles[step].append({'role':'food','seq':r['seq'],'id':r['id'],'generation':u['generation']})
  elif r['type']=='event' and r.get('name')=='update':
   if r.get('id')==mother:
    audit.require(native or r.get('modelMethod')=='updateFish','wrong initial Breeder method')
    roles[step].append({'role':'breeder','seq':r['seq'],'id':mother})
   elif not native and r.get('modelMethod')=='tickBoardFood':
    audit.require(audit.object_id(r.get('id')),'invalid Web Food callback id')
    roles[step].append({'role':'food','seq':r['seq'],'id':r['id']})
 rows=[]
 for step in range(1,eligible+1):
  events=roles[step]
  labels=[x['role'] for x in events]
  rows.append({'step':step,'roles':labels,'events':events,
   'breederCallbacks':labels.count('breeder'),'foodCallbacks':labels.count('food')})
 return {'source':source,'frames':t.frames,'eligibleFrames':eligible,'scopeEnd':scope_end,'case':plan['id'],
  'traceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'unpairedFoodDeliveries':unpaired,'rows':rows}
def compare_order(a,b):
 n=min(a['eligibleFrames'],b['eligibleFrames']);first=None;matched=0;with_food=0;matched_with_food=0
 for x,y in zip(a['rows'][:n],b['rows'][:n]):
  has_food=bool(x['foodCallbacks'] or y['foodCallbacks'])
  with_food+=has_food
  if x['roles']==y['roles']:
   matched+=1;matched_with_food+=has_food
  elif first is None:first={'step':x['step'],'left':x,'right':y}
 breeder_coverage=all(x['breederCallbacks']==y['breederCallbacks']==1 for x,y in zip(a['rows'][:n],b['rows'][:n]))
 unpaired=sum(x['phase']=='frame' and 1<=x['step']<=n for p in (a,b) for x in p['unpairedFoodDeliveries'])
 all_gaps=sum(len(p['unpairedFoodDeliveries']) for p in (a,b))
 coverage_complete=n==a['frames']==b['frames'] and n>0 and breeder_coverage and not all_gaps
 # Matching empty/no-food windows do not satisfy a food-order gate.
 status='different' if first else 'matched-scoped' if coverage_complete and with_food else 'incomplete'
 return {'status':status,'case':a['case'],'left':a,'right':b,'commonEligibleFrames':n,'matchedFrames':matched,
  'framesWithFood':with_food,'matchedFramesWithFood':matched_with_food,'coverageComplete':coverage_complete,'singleBreederDeliveryComplete':breeder_coverage,'unpairedFoodDeliveriesInCommonFrames':unpaired,'unpairedFoodDeliveriesTotal':all_gaps,'firstDifference':first,
  'scope':'Role/count/order of actual delivered ordinary Food and initial Breeder callbacks in complete active single-mother frames. No cross-runtime object identity, full Board order, state equality or original initialization claim.'}
def main():
 ap=argparse.ArgumentParser()
 for name in ['plan','left','right','out']:ap.add_argument('--'+name,type=P,required=True)
 ap.add_argument('--left-source',choices=['native','fixture','web'],default='native')
 ap.add_argument('--right-source',choices=['web','fixture','native'],default='web')
 a=ap.parse_args()
 try:
  plan=json.loads(a.plan.read_text(encoding='utf-8'))
  r=compare_order(project(a.left,plan,a.left_source),project(a.right,plan,a.right_source))
 except (ValueError,KeyError,TypeError,OverflowError,OSError) as e:
  print(json.dumps({'status':'invalid-or-incomplete','error':str(e)}));raise SystemExit(2)
 with a.out.open('x',encoding='utf-8') as f:json.dump(r,f,indent=2);f.write('\n')
 print(json.dumps({k:v for k,v in r.items() if k not in ('left','right')},indent=2))
 raise SystemExit(0 if r['status']=='matched-scoped' else 1)
if __name__=='__main__':main()
