#!/usr/bin/env python3
"""Real compiled C++ fixture, actual Web replay, deliberately mutated tests.
All artifacts are fixtures, not native traces. Pass an existing small
fixture trace and its matching plan; no edits to the original file.
"""
import argparse,copy,importlib.util,json,pathlib
P=pathlib.Path
HERE=P(__file__).resolve().parent
def load(name,file):
 spec=importlib.util.spec_from_file_location(name,HERE/file)
 mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
motion=load('motion','compare-food-motion.py')
order=load('order','compare-food-update-order.py')
def run(trace,plan_path,web,out):
 out.mkdir()
 plan=json.loads(plan_path.read_text(encoding='utf-8'))
 rows=[json.loads(l) for l in trace.open(encoding='utf-8')]
 results=[]
 def run_case(name,mutate,verify):
  data=copy.deepcopy(rows);mutate(data)
  for i,r in enumerate(data):r['seq']=i
  path=out/(name+'.fixture.jsonl')
  path.write_text(''.join(json.dumps(r,allow_nan=False)+'\n' for r in data))
  try:report,packet=motion.compare_motion(path,plan,web,fixture=True)
  except ValueError as e:report={'status':'rejected','reason':str(e)};packet=None
  verify(report,packet)
  (out/(name+'.report.json')).write_text(json.dumps(report,indent=2)+'\n')
  results.append({'name':name,'status':report['status']})
  return report
 def row(rs,kind,site=None):
  return next(r for r in rs if r['type']==kind and (site is None or r.get('site')==site))
 def reject_reason(reason):
  def verify(r,p):assert r['status']=='rejected' and reason in r['reason'],r
  return verify
 def matched(r,p):
  assert r['status']=='matched-scoped' and r['totals']['local']['different']==r['totals']['continuous']['different']==0
 run_case('positive',lambda r:None,matched)
 # Input evidence must retain fixture provenance.
 try:motion.compare_motion(trace,plan,web,fixture=False)
 except ValueError as e:assert 'wrong trace source' in str(e);results.append({'name':'fixture-not-native','status':'rejected'})
 else:raise AssertionError('fixture accepted as native')
 def wrong_pair(rs,site):
  i=next(i for i,r in enumerate(rs) if r['type']=='food-state' and r['site']==site)
  rs[i-1]['step']+=1
 run_case('stale-add-pair',lambda r:wrong_pair(r,'attached'),reject_reason('attachment lacks Board add event'))
 run_case('stale-update-pair',lambda r:wrong_pair(r,'before-update'),reject_reason('Food callback lacks Widget update delivery'))
 def wrong_remove(rs):
  i=next(i for i,r in enumerate(rs) if r['type']=='food-state' and r['site']=='remove')
  rs[i+1]['step']+=1
 run_case('stale-remove-pair',wrong_remove,reject_reason('missing paired food-remove event'))
 run_case('missing-inner-read',lambda r:r.remove(row(r,'food-mode','food-update-one')),reject_reason('incomplete Food launch branch evaluations'))
 def old(rs):
  rs[:]=[r for r in rs if not (r['type']=='food-mode' and r['site'] in ('food-update-one','food-update-two'))]
  rs[0]['foodTrace']=1
 def old_check(r,p):
  assert r['status']=='incomplete' and r['totals']['local']['skipped']==r['transitionCount']
  assert r['totals']['continuous']['skipped']==r['transitionCount']
 run_case('v1-incomplete',old,old_check)
 def inconsistent(rs):row(rs,'food-mode','food-update-one')['mode']=3
 def inconsistent_check(r,p):
  assert r['status']=='incomplete' and p['inconsistentUpdates']==1
  assert r['totals']['local']['skipped']==1 and r['totals']['local']['different']==0
  assert r['totals']['continuous']['skipped']>1 and r['totals']['continuous']['different']==0
 run_case('inconsistent-reads',inconsistent,inconsistent_check)
 def variable(rs):
  outer=row(rs,'food-mode','food-update');identity=outer['id'];step=outer['step']
  # Both explicit noncanonical modes have the same arithmetic. Do not
  # let local agreement masquerade as a constant lifetime observation.
  for r in rs:
   if r['type']=='food-mode' and r['id']==identity and r['step']==step:r['mode']=3
 def variable_check(r,p):
  assert r['status']=='incomplete' and p['inconsistentUpdates']==0
  assert r['totals']['local']['matched']==r['transitionCount'] and r['totals']['continuous']['skipped']>1
 run_case('variable-lifetime',variable,variable_check)
 def wrong_velocity(rs):
  f=row(rs,'food-state','published');f['vx']+=.1
  nxt=next(r for r in rs if r['seq']>f['seq'] and r['type']=='food-state' and r['id']==f['id'] and r['site']=='before-update')
  nxt['vx']=f['vx']
 def velocity_check(r,p):
  assert r['status']=='different'
  assert r['firstDifference']['local']['step']==1
  assert any(x['field']=='vx' for x in r['firstDifference']['local']['differences'])
  assert r['firstDifference']['continuous']['step']==1
 run_case('wrong-velocity',wrong_velocity,velocity_check)
 def drift(rs):
  # Select a stationary-in-x rising pellet, not the two fixture meals.
  ident=next(r['id'] for r in rs if r['type']=='food-state' and r['site']=='configured' and r['x']==220 and r['rising']==1)
  eps=.6e-9
  for r in rs:
   if r['type']=='food-state' and r['id']==ident and r['phase']=='frame':
    r['x']+=eps*(r['step']-1 if r['site']=='before-update' else r['step'])
   if r['type']=='state' and r['name']=='frame':
    for f in r['food']:
     if f['id']==ident:f['x']+=eps*r['step']
 def drift_check(r,p):
  assert r['status']=='different' and r['totals']['local']['different']==0
  assert r['firstDifference']['continuous']['step']==2
  assert any(x['field']=='x' for x in r['firstDifference']['continuous']['differences'])
 run_case('cumulative-drift',drift,drift_check)
 a=order.project(trace,plan,'fixture')
 assert order.compare_order(a,a)['status']=='matched-scoped'
 b=copy.deepcopy(a)
 b['rows'][1]['roles'].reverse()
 r=order.compare_order(a,b);assert r['status']=='different' and r['firstDifference']['step']==2
 results.append({'name':'role-order-divergence','status':'different'})
 b=copy.deepcopy(a)
 for x in b['rows']:
  x['roles']=['food'];x['breederCallbacks']=0
 r=order.compare_order(b,b);assert r['status']=='incomplete'
 results.append({'name':'missing-breeder-coverage','status':'incomplete'})
 b=copy.deepcopy(a)
 for x in b['rows']:
  x['roles']=['breeder'];x['foodCallbacks']=0
 r=order.compare_order(b,b);assert r['status']=='incomplete'
 results.append({'name':'no-food-coverage','status':'incomplete'})
 b=copy.deepcopy(a);b['eligibleFrames']-=1
 r=order.compare_order(b,b);assert r['status']=='incomplete'
 results.append({'name':'truncated-scope','status':'incomplete'})
 # Extra real-delivery marker without a corresponding observation.
 # The fixture is intentionally mutated, never labelled native.
 data=copy.deepcopy(rows)
 f=row(data,'food-state','before-update')
 idx=next(i for i,r in enumerate(data) if r['type']=='state' and r['name']=='frame' and r['step']==1)
 data.insert(idx,{'type':'event','name':'update','id':f['id'],'phase':'frame','step':1,'ordinal':-1})
 for i,x in enumerate(data):x['seq']=i
 path=out/'unpaired-delivery.fixture.jsonl'
 path.write_text(''.join(json.dumps(x)+'\n' for x in data))
 b=order.project(path,plan,'fixture')
 r=order.compare_order(b,b)
 assert r['status']=='incomplete' and r['unpairedFoodDeliveriesInCommonFrames']==2
 results.append({'name':'unpaired-food-delivery','status':'incomplete'})
 r,p=motion.compare_motion(path,plan,web,fixture=True)
 assert r['status']=='incomplete' and p['widgetDeliveries']==p['beforeUpdates']+1
 assert r['totals']['local']['different']==0 and r['totals']['continuous']['skipped']>0
 assert r['firstCoverageGap']['step']==1 and r['firstDifference']=={'local':None,'continuous':None}
 results.append({'name':'motion-unpaired-delivery','status':'incomplete'})
 def mislabel(rs):
  i=next(i for i,r in enumerate(rs) if r['type']=='food-state' and r['site']=='before-update')
  j=next(j for j in range(i,len(rs)) if rs[j]['type']=='food-state' and rs[j]['site']=='published')
  for r in rs[i-1:j+1]:r['step']+=1
 run_case('mislabelled-entire-callback',mislabel,reject_reason('Food observation outside open frame'))
 def terminal_gap(rs):
  # Last actual frame, after its last completed callback but before
  # its snapshot. No later observation exists to expose the gap.
  last=next(r for r in reversed(rs) if r['type']=='food-state' and r['site']=='published')
  i=next(i for i,r in enumerate(rs) if r['type']=='state' and r['name']=='frame' and r['step']==last['step'])
  rs.insert(i,{'type':'event','name':'update','id':last['id'],'phase':'frame','step':last['step'],'ordinal':-1})
 def terminal_check(r,p):
  assert r['status']=='incomplete' and r['firstCoverageGap']['step']==p['frames']
  assert r['totals']['local']['matched']==r['transitionCount']==r['totals']['continuous']['matched']
 run_case('terminal-coverage-gap',terminal_gap,terminal_check)
 def wrong_input(rs):
  row(rs,'food-state','configured')['ordinal']+=1
 run_case('wrong-input-ordinal',wrong_input,reject_reason('Food observation outside input boundary'))
 def after_closed_frame(rs):
  last=next(r for r in reversed(rs) if r['type']=='food-state' and r['site']=='published')
  i=rs.index(last)
  end=next(j for j in range(i,len(rs)) if rs[j]['type']=='state' and rs[j]['name']=='frame')
  # Move an actual mode read (not a fake update) after closed state.
  rs.insert(end+1,{'type':'food-mode','id':last['id'],'site':'board-limit','mode':0,'phase':'frame','step':last['step'],'ordinal':-1})
 run_case('late-mode-read',after_closed_frame,reject_reason('Food observation outside open frame'))

 summary={'status':'passed','cases':results,'scope':'Actual compiled fixture and deliberately mutated diagnostic inputs; not original game execution'}
 (out/'report.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary,indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser()
 for k in ('trace','plan','web','out'):ap.add_argument('--'+k,type=P,required=True)
 a=ap.parse_args();run(a.trace,a.plan,a.web,a.out)
