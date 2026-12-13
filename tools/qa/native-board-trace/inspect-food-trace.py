#!/usr/bin/env python3
"""Inspect enhanced Food lifecycle evidence from a fresh native Board run.
Existing schema-1 traces remain comparable, but cannot satisfy this gate.
The only alternate source accepted is an explicitly requested fixture.
This is an observation audit, not a native-motion or initialization oracle.
"""
import argparse, hashlib, importlib.util, json, math, pathlib
from collections import Counter
P=pathlib.Path
spec=importlib.util.spec_from_file_location('board_compare',P(__file__).with_name('compare-traces.py'))
compare=importlib.util.module_from_spec(spec);spec.loader.exec_module(compare)
def require(ok,message):
 if not ok:raise ValueError(message)
def finite(value):
 return type(value) in (float,int) and math.isfinite(value)
def integer(value):
 return type(value) is int and -2147483648<=value<=2147483647
def object_id(value):
 return isinstance(value,str) and value.isascii() and value.isdecimal() and 0<int(value)<2**64 and str(int(value))==value
NUMERIC=('x','y','vx','vy')
INTS=('ix','iy','delay','frameDelay','animation','fade','foodType','exotic')
FLAGS=('rising','riseFinished','pickedUp','mouseVisible')
def sample(row):
 require(all(finite(row.get(k)) for k in NUMERIC),'nonfinite Food state')
 require(all(integer(row.get(k)) for k in INTS),'invalid Food integer field')
 require(all(type(row.get(k)) is int and row[k] in (0,1) for k in FLAGS),'invalid Food flags')
 require(row['frameDelay'] in (3,4),'unexpected frame delay')
 return {k:row[k] for k in NUMERIC+INTS+FLAGS}
def inspect(path,plan,*,fixture=False,collect_transitions=False):
 source='fixture' if fixture else 'native'
 t=compare.Trace(path,plan,source)
 require(not t.errors,'Base trace invalid: '+'; '.join(t.errors))
 require(type(t.meta.get('foodTrace')) is int and t.meta['foodTrace'] in (1,2),'Enhanced Food hooks not advertised')
 feature=t.meta['foodTrace']
 transitions=[];external_removals=[];deliveries={}
 rows=0;life=[];active={};updates={};pending=None;meals=[];modes=Counter();first_modes=Counter();sites=Counter();inconsistent_updates=0
 before_count=0;published_count=0;fade_count=0;removed_count=0;attached_count=0;configured_count=0
 previous=None;ready=False;completed=0;action_ordinal=None;action_seen=False;next_action=0
 # Every marker is bound to a constructor sequence, not just a pointer.
 # An allocator can reuse a pointer after Remove.
 for line in path.open(encoding='utf-8'):
  r=json.loads(line);rows+=1;typ=r['type'];seq=r['seq'];prior=previous;previous=r
  def check(ok,msg):
   require(ok,f'seq {seq}: {msg}')
  if typ in ('stage','state'):
   check(isinstance(r.get('rng'),dict) and set(r['rng'])=={'seed','global'},'missing dual RNG checkpoint')
  # Validate Food observations against actual ordered state/action
  # boundaries, not just matching step labels within a callback.
  if typ=='state':
   name=r.get('name')
   if name=='ready':
    check(not ready and r['step']==0 and r['ordinal']==-1,'invalid ready boundary')
    ready=True
   elif name=='before-action':
    check(ready and action_ordinal is None and r['phase']=='input' and r['step']==completed and r['ordinal']==next_action,'invalid before-action boundary')
    action_ordinal=next_action;action_seen=False
   elif name=='after-action':
    check(action_ordinal is not None and action_seen and r['phase']=='input' and r['step']==completed and r['ordinal']==action_ordinal,'invalid after-action boundary')
    next_action+=1;action_ordinal=None;action_seen=False
   elif name=='frame':
    check(ready and action_ordinal is None and r['phase']=='frame' and r['step']==completed+1 and r['ordinal']==-1,'invalid frame boundary')
    completed+=1
  elif typ=='action':
   check(action_ordinal is not None and not action_seen and r['phase']=='input' and r['step']==completed and r['ordinal']==action_ordinal,'action outside boundary')
   action_seen=True
  # Event pairs retain their more specific validation below. Require
  # all actual Food observations to occur at the current trace clock.
  if typ in ('food-state','food-mode','breeder-meal-state'):
   if r['phase']=='frame':
    check(ready and action_ordinal is None and r['step']==completed+1 and r['ordinal']==-1,'Food observation outside open frame')
   elif r['phase']=='input':
    check(ready and action_ordinal is not None and action_seen and r['step']==completed and r['ordinal']==action_ordinal,'Food observation outside input boundary')
   elif r['phase']=='between':
    check(ready and action_ordinal is None and r['step']==completed and r['ordinal']==-1,'Food observation outside between-frame boundary')
   else:
    check(not ready and r['phase'] in compare.START and r['step']==0 and r['ordinal']==-1,'Food observation outside startup boundary')
  if pending:
   name,identity,related=pending
   check(typ=='event' and r.get('name')==name and r.get('id')==identity and (related is None or r.get('related')==related) and all(r[k]==prior[k] for k in ('step','phase','ordinal')),'missing paired '+name+' event')
   pending=None
   continue
  if typ=='food-state':
   identity=r.get('id');site=r.get('site')
   check(object_id(identity),'invalid Food pointer identity')
   value=sample(r)
   check(value['exotic']==0 and value['foodType'] in (0,1,2),'outside ordinary pellet scope')
   if site=='constructed':
    check(identity not in active,'constructor reused live identity')
    check(value['delay']==20 and value['foodType']==0 and value['vx'] in (-3,3) and value['vy']==-2 and value['fade']==0 and value['animation']==0 and value['riseFinished']==0 and value['pickedUp']==0,'unexpected constructor observation')
    item={'id':identity,'generation':seq,'constructed':value,'configured':None,'attachedSeq':None,'firstMode':None,'firstUpdateSeq':None,'modeCounts':{},'inconsistentUpdates':0,'widgetDeliveries':0,'beforeUpdates':0,'published':0,'fadeReturns':0,'removedSeq':None,'lastState':value}
    active[identity]=item;life.append(item)
    continue
   check(identity in active,'Food observation without live constructor')
   item=active[identity]
   if site=='configured':
    check(item['configured'] is None and item['attachedSeq'] is None,'duplicate or late configuration')
    item['configured']=value;configured_count+=1
   elif site=='attached':
    check(item['attachedSeq'] is None and item['configured'] is not None,'unconfigured or duplicate attachment')
    check(prior and prior['type']=='event' and prior.get('name')=='add' and prior.get('id')==identity and all(r[k]==prior[k] for k in ('step','phase','ordinal')),'attachment lacks Board add event')
    check(value==item['configured'],'attachment disagrees with configuration')
    item['attachedSeq']=seq;attached_count+=1
   elif site=='before-update':
    check(item['attachedSeq'] is not None and identity not in updates,'unattached or nested update')
    check(r['phase']=='frame','Food update outside frame')
    check(prior and prior['type']=='event' and prior.get('name')=='update' and prior.get('id')==identity and all(r[k]==prior[k] for k in ('step','phase','ordinal')),'Food callback lacks Widget update delivery')
    check(prior['seq'] in deliveries,'Food update not bound to live Widget delivery')
    del deliveries[prior['seq']]
    check(value==item['lastState'],'unexpected Food change before update')
    updates[identity]={'step':r['step'],'reads':[],'readRows':[],'fade':value['fade'],'before':value,'beforeSeq':seq}
    item['firstUpdateSeq']=seq if item['firstUpdateSeq'] is None else item['firstUpdateSeq']
    item['beforeUpdates']+=1;before_count+=1
   elif site in ('published','fade-return','remove'):
    opened=updates.pop(identity,None)
    if site!='remove':
     check(opened is not None and opened['step']==r['step'] and r['phase']=='frame','completion without matching update')
    if site=='published':
     reads=opened['reads']
     check(reads and opened['fade']==0,'publication without launch evaluation or during fade')
     if feature==2:
      # Preserve the actual short-circuit evaluation order. A value
      # changing between reads is evidence, not a reason to rewrite it.
      count=1 if reads[0]==0 else (2 if len(reads)>1 and reads[1]==2 else 3)
      check(len(reads)==count,'incomplete Food launch branch evaluations')
      if len(set(reads))>1:
       inconsistent_updates+=1;item['inconsistentUpdates']+=1
     item['published']+=1;published_count+=1
    elif site=='fade-return':
     check(not opened['reads'] and opened['fade']>1 and value['fade']==opened['fade']-1,'invalid fade early return')
     item['fadeReturns']+=1;fade_count+=1
    else:
     check(item['attachedSeq'] is not None,'removed before attachment')
     check(opened is None or (opened['step']==r['step'] and r['phase']=='frame'),'removal crosses update boundary')
     item['removedSeq']=seq;removed_count+=1;del active[identity]
     pending=('food-remove',identity,None)
    if collect_transitions:
     if opened is not None:
      transitions.append({'generation':item['generation'],'step':r['step'],'beforeSeq':opened['beforeSeq'],'afterSeq':seq,
       'completion':site,'before':opened['before'],'after':value,'reads':opened['readRows']})
     elif site=='remove':
      external_removals.append({'generation':item['generation'],'step':r['step'],'seq':seq,'phase':r['phase']})
   else:raise ValueError(f'seq {seq}: unknown Food sample site')
   item['lastState']=value
  elif typ=='event' and r.get('name')=='update' and r.get('id') in active:
   item=active[r['id']]
   check(item['attachedSeq'] is not None,'Food Widget delivery before attachment')
   item['widgetDeliveries']+=1
   deliveries[seq]={'seq':seq,'step':r['step'],'phase':r['phase'],'ordinal':r['ordinal'],
    'id':r['id'],'generation':item['generation']}
  elif typ=='food-mode':
   identity=r.get('id');site=r.get('site');mode=r.get('mode')
   check(object_id(identity) and identity in active and integer(mode),'invalid mode observation')
   item=active[identity]
   check(item['attachedSeq'] is not None,'mode read before attachment')
   if site in ('food-update','food-update-two','food-update-one'):
    opened=updates.get(identity)
    check(opened is not None and opened['step']==r['step'] and r['phase']=='frame' and opened['fade']==0,'duplicate or misplaced launch evaluation')
    reads=opened['reads']
    if site=='food-update':
     check(not reads,'duplicate or misplaced launch evaluation')
    elif site=='food-update-two':
     check(feature==2 and len(reads)==1 and reads[0]!=0,'unexpected two-branch evaluation')
    else:
     check(feature==2 and len(reads)==2 and reads[0]!=0 and reads[1]!=2,'unexpected one-branch evaluation')
    reads.append(mode)
    if collect_transitions:opened['readRows'].append({'site':site,'mode':mode,'seq':seq})
   elif site=='board-limit':
    check(r['phase'] in ('input','frame','between','start','init'),'limit read outside known Board phase')
   else:raise ValueError(f'seq {seq}: unknown mode evaluation site')
   sites[site]+=1;modes[str(mode)]+=1;item['modeCounts'][str(mode)]=item['modeCounts'].get(str(mode),0)+1
   if item['firstMode'] is None:
    item['firstMode']={'seq':seq,'site':site,'step':r['step'],'mode':mode}
    first_modes[str(mode)]+=1
  elif typ=='breeder-meal-state':
   identity=r.get('id');food=r.get('foodId')
   check(object_id(identity) and object_id(food) and food in active,'invalid meal identity')
   item=active[food]
   check(item['attachedSeq'] is not None and identity!=food and food not in updates,'meal without live published pellet')
   check(r['phase']=='frame' and all(finite(r.get(k)) for k in ['x','y','foodX','foodY']) and all(integer(r.get(k)) for k in ['ix','iy','foodIX','foodIY','delay','fade','exotic','hunger']),'invalid meal fields')
   v=item['lastState']
   check(all(r[a]==v[b] for a,b in [('foodX','x'),('foodY','y'),('foodIX','ix'),('foodIY','iy'),('delay','delay'),('fade','fade'),('exotic','exotic')]),'meal does not use last observed food coordinates')
   cx=math.trunc(r['x']+40);cy=math.trunc(r['y']+35)
   dx=cx-r['foodIX'];dy=cy-r['foodIY']
   meals.append({'seq':seq,'step':r['step'],'breederId':identity,'foodGeneration':item['generation'],'center':[cx,cy],'publishedFood':[r['foodIX'],r['foodIY']],'delta':[dx,dy],'delay':r['delay'],'fade':r['fade'],'insideStrictRectangle':0<dx<40 and 0<dy<35 and r['delay']==0})
   pending=('breeder-meal',identity,food)
  elif typ=='event' and r.get('name') in ('food-remove','breeder-meal'):
   raise ValueError(f'seq {seq}: legacy lifecycle event without enhanced observation')
  elif typ=='state':
   check(not updates,'unclosed Food callback at state boundary')
   seen=set()
   for f in r['food']:
    identity=f.get('id');check(object_id(identity) and identity in active and identity not in seen,'invalid or unobserved Food in snapshot')
    seen.add(identity);v=active[identity]['lastState']
    check(active[identity]['attachedSeq'] is not None,'snapshot before attachment')
    check(all(f[a]==v[b] for a,b in [('x','x'),('y','y'),('ix','ix'),('iy','iy'),('type','foodType'),('delay','delay'),('frameDelay','frameDelay'),('fade','fade'),('pickedUp','pickedUp')]),'snapshot disagrees with Food observation')
   check(seen==set(active),'live Food omitted from snapshot')
 require(pending is None and not updates and action_ordinal is None and completed==t.frames and next_action==len(t.actions),'incomplete lifecycle at trace end')
 require(life and attached_count==configured_count==len(life) and before_count>0 and modes,'no complete ordinary launch observations')
 # Actual delivery without a paired before-update is incomplete,
 # not necessarily a native defect: an early-return path could be
 # outside the capture hook. Never invent an update or a motion mode.
 gaps=list(deliveries.values())
 for item in life:
  item['unpairedWidgetDeliveries']=item['widgetDeliveries']-item['beforeUpdates']
  require(item['unpairedWidgetDeliveries']>=0,'negative Food delivery count')
  observed=list(item['modeCounts'])
  item['constantObservedMode']=int(observed[0]) if len(observed)==1 else None
 # v1 records only the outer comparison and Board limit; it cannot
 # establish equality of the inner reads. Even v2 reports observations
 # only, not a guarantee of initialization or of an uninstrumented run.
 return {'status':'passed-food-observation-audit','foodTrace':feature,'branchReadsComplete':feature==2,
  'modeReadSites':dict(sites),'inconsistentUpdates':inconsistent_updates,'constantObservedLifetimes':sum(i['constantObservedMode'] is not None for i in life),'source':source,'case':plan['id'],'traceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),
  'widgetDeliveries':sum(i['widgetDeliveries'] for i in life),
  'unpairedFoodDeliveries':gaps,'deliveryCoverageComplete':not gaps,
  'lifetimesWithoutDeliveredUpdate':sum(i['widgetDeliveries']==0 for i in life),
  'rows':rows,'frames':t.frames,'actions':len(t.actions),'constructed':len(life),'configured':configured_count,'attached':attached_count,'beforeUpdates':before_count,
  'published':published_count,'fadeReturns':fade_count,'removed':removed_count,'activeAtEnd':len(active),'modeReads':sum(modes.values()),
  'modeCounts':dict(modes),'firstModeCounts':dict(first_modes),'firstMeal':meals[0] if meals else None,'meals':meals,'lifecycles':life,
  'scope':'Observed ordinary Food lifecycle in an instrumented run; no proof of unknown field initialization, retail binary equivalence, or Web behavior equality.',
  **({'transitions':transitions,'externalRemovals':external_removals} if collect_transitions else {})}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--plan',required=True,type=P);ap.add_argument('--trace',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--fixture',action='store_true');a=ap.parse_args()
 try:r=inspect(a.trace,json.loads(a.plan.read_text(encoding='utf-8')),fixture=a.fixture)
 except (ValueError,KeyError,TypeError,OverflowError,OSError) as e:
  print(json.dumps({'status':'invalid-or-incomplete','error':str(e)},ensure_ascii=False));raise SystemExit(2)
 with a.out.open('x',encoding='utf-8') as f:f.write(json.dumps(r,indent=2)+'\n')
 print(json.dumps({k:v for k,v in r.items() if k not in ('lifecycles','meals')},indent=2))
if __name__=='__main__':main()
