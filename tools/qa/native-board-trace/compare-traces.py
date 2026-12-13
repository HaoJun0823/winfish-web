#!/usr/bin/env python3
"""First-divergence reporter. Native evidence must come from a native run.
Web-vs-Web is an explicit separate mode. Pointer ids and native absolute
WidgetManager clocks are diagnostics, not cross-runtime equality fields."""
import argparse,json,pathlib,math
from collections import defaultdict
P=pathlib.Path
# Rank at each completed step: frame/startup draws, frame/ready state,
# between-frame draws, then input actions in recorded order.
START={'startup','constructor','init','start','music'}
def key(row):
 phase=row['phase'];step=row['step'];ordinal=row['ordinal']
 if phase in START:return (0,0,-1,0)
 if phase=='frame':return (step,0,-1,0)
 if phase=='between':return (step,2,-1,0)
 if phase=='input':return (step,3,ordinal,1)
 raise ValueError('unknown phase '+str(phase))
def statekey(r):
 name=r['name'];s=r['step'];o=r['ordinal']
 if name=='ready':return (0,1,-1,0)
 if name=='frame':return (s,1,-1,0)
 if name=='before-action':return (s,3,o,0)
 if name=='after-action':return (s,3,o,2)
 return None
def location(k):
 return {'step':k[0],'phase':('startup/frame-draws','ready/frame-state','between','input')[k[1]],'ordinal':k[2],'part':k[3]}
class Trace:
 def __init__(self,path,plan,source):
  self.path=path;self.plan=plan;self.states={};self.draws=defaultdict(list);self.actions=[];self.stage={};self.events=defaultdict(list);self.meta=None;self.end=None;self.frames=0;self.errors=[];self.native=source=='native';self.rows=0
  self.read(source)
 def read(self,source):
  last=-1;frames=[];end_count=0
  for ln,line in enumerate(self.path.open(encoding='utf-8'),1):
   try:r=json.loads(line,parse_constant=lambda x:(_ for _ in ()).throw(ValueError('nonfinite JSON '+x)))
   except Exception as e:raise ValueError(f'{self.path}:{ln}: {e}')
   self.rows+=1
   if r['seq']!=last+1:raise ValueError('non-contiguous sequence')
   last=r['seq'];typ=r['type']
   if self.end is not None:raise ValueError('data after end')
   if typ=='meta':
    if ln!=1 or self.meta is not None:raise ValueError('bad meta')
    self.meta=r
   elif self.meta is None:raise ValueError('missing meta')
   elif typ=='stage':
    if r['name'] in self.stage:raise ValueError('duplicate stage')
    self.stage[r['name']]=r
   elif typ=='state':
    k=statekey(r)
    if k is not None:
     if k in self.states:raise ValueError('duplicate state key')
     self.states[k]=r
     if r['name']=='frame':
      frames.append(r['step'])
      if r['tick']!=r['step']:self.errors.append('native/model active tick differs at step '+str(r['step']))
   elif typ=='draw':
    if r['stream'] in ['seed','global']:
     if not all(type(r[n]) is int for n in ['before','after','raw']) or not (0<=r['before']<=624 and 1<=r['after']<=624 and 0<=r['raw']<=0x7fffffff):raise ValueError('invalid RNG row')
     expected=1 if r['before']==624 else r['before']+1
     if r['after']!=expected:raise ValueError('invalid RNG cursor transition')
    self.draws[key(r)].append(r)
   elif typ=='action':
    i=len(self.actions)
    if i>=len(self.plan['actions']) or r['ordinal']!=i or {k:r[k] for k in ['tick','x','y']}!=self.plan['actions'][i] or r['step']!=r['tick']:raise ValueError('input schedule mismatch')
    self.actions.append(r)
   elif typ=='end':self.end=r;end_count+=1
   elif typ in ['event','hit','input-call','food-request','food-state','food-mode','breeder-meal-state']:
    self.events[key(r)].append(r)
    if (typ=='hit' or typ=='input-call' and r.get('name')=='WidgetManager::MouseDown') and r['phase']!='input':self.errors.append('unscripted pointer hit at step '+str(r['step']))
   else:raise ValueError('unknown row type '+str(typ))
  if not self.meta or self.meta.get('schema')!=1 or self.meta.get('source')!=source:raise ValueError('wrong trace source/schema (fixture files are not native evidence)')
  for k,v in [('case',self.plan['id']),('seed',self.plan['seed']),('globalSeed',self.plan['globalSeed']),('level',self.plan['level']),('limit',self.plan['limit']),('petsMask',self.plan['petsMask']),('inputCount',len(self.plan['actions']))]:
   if self.meta.get(k)!=v:raise ValueError('meta mismatch '+k)
  if not self.end:raise ValueError('missing end; trace incomplete')
  if self.end.get('offThreadDraws')!=0:self.errors.append('off-thread RNG observed: trace not sufficient')
  if self.end.get('actionsApplied')!=len(self.actions):self.errors.append('action count differs from end')
  if self.end['reason'] not in ['limit','paused-after-frame','paused-after-input','won']:self.errors.append('unexpected termination '+self.end['reason'])
  if (0,1,-1,0) not in self.states or 'seeded' not in self.stage:raise ValueError('missing seeded/ready state')
  if self.native and not {'seeded','constructed','initialized'}.issubset(self.stage):self.errors.append('missing native startup stages')
  self.frames=len(frames)
  if frames!=list(range(1,self.frames+1)):self.errors.append('missing/noncontiguous frames')
  if self.end['reason']=='limit' and self.frames!=self.plan['limit']:self.errors.append('limit end with incomplete frame count')
  if self.frames>self.plan['limit']:self.errors.append('frame count exceeds plan')
  if self.end['reason']=='limit' and len(self.actions)!=len(self.plan['actions']):self.errors.append('missing actions at limit')
  for i,a in enumerate(self.actions):
   if (a['step'],3,i,0) not in self.states or (a['step'],3,i,2) not in self.states:self.errors.append('missing action boundary '+str(i))
  # A native early pause is a real observation. Never require clicks after
  # that pause. But every scheduled action before a completed frame must exist.
  due=sum(a['tick']<self.frames for a in self.plan['actions'])
  if len(self.actions)<due:self.errors.append('missed due action')
  self.audit_rng()
 def audit_rng(self):
  # Regenerate the two MT streams independently of all game state. This
  # detects dropped/tampered draw rows and incorrect cursor/hash checkpoints.
  class MT:
   def __init__(self,seed):
    self.words=[seed or 4357]
    for i in range(1,624):
     v=self.words[-1];self.words.append((1812433253*(v^(v>>30))+i)&0xffffffff)
    self.index=624;self.cache=None
   def next(self):
    before=self.index
    if before>=624:
     for i in range(624):
      y=(self.words[i]&0x80000000)|(self.words[(i+1)%624]&0x7fffffff)
      self.words[i]=self.words[(i+397)%624]^(y>>1)^(0x9908b0df if y&1 else 0)
     self.index=0;self.cache=None
    y=self.words[self.index];self.index+=1
    y^=y>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>18
    return before,self.index,y&0x7fffffff
   def snapshot(self):
    if self.cache is None:
     h=2166136261
     for v in self.words:
      for j in range(4):h=((h^((v>>(8*j))&255))*16777619)&0xffffffff
     self.cache=h
    return {'index':self.index,'hash':self.cache}
  rng={'seed':MT(self.plan['seed']),'global':MT(self.plan['globalSeed'])};seeded=False
  for line in self.path.open(encoding='utf-8'):
   r=json.loads(line)
   if r['type']=='stage' and r['name']=='seeded':seeded=True
   if not seeded:continue
   if r['type']=='draw' and r['stream'] in rng:
    expected=rng[r['stream']].next()
    if expected!=tuple(r[k] for k in ['before','after','raw']):
     self.errors.append('RNG self-audit mismatch seq '+str(r['seq']));return
   elif r['type'] in ['stage','state'] and 'rng' in r:
    if any(r['rng'].get(k)!=v.snapshot() for k,v in rng.items()):
     self.errors.append('RNG checkpoint mismatch seq '+str(r['seq']));return
def equal(a,b):
 if isinstance(a,(int,float)) and not isinstance(a,bool) and isinstance(b,(int,float)) and not isinstance(b,bool):
  # All integer state/draw/hash differences are exact; only float comparison
  # gets a tiny absolute tolerance, with no relative tolerance.
  if isinstance(a,int) and isinstance(b,int):return a==b
  return math.isclose(a,b,rel_tol=0,abs_tol=1e-9)
 return a==b
def differences(a,b,path=''):
 if isinstance(a,dict) and isinstance(b,dict):
  for k in sorted(set(a)|set(b)):
   if k=='id':continue
   if k not in a or k not in b:yield (path+'.'+k,a.get(k,'<missing>'),b.get(k,'<missing>'));continue
   yield from differences(a[k],b[k],path+'.'+k)
 elif isinstance(a,list) and isinstance(b,list):
  if len(a)!=len(b):yield(path+'.length',len(a),len(b))
  for i,(x,y) in enumerate(zip(a,b)):yield from differences(x,y,f'{path}[{i}]')
 elif not equal(a,b):yield(path,a,b)
def compare(a,b):
 first={};firstAll=None;stateRows=stateSame=0;drawBuckets=drawSame=0;commonFrames=min(a.frames,b.frames)
 def note(k,domain,field,av,bv):
  nonlocal firstAll
  v={'at':location(k),'field':field,'left':av,'right':bv}
  if domain not in first:first[domain]=v
  if firstAll is None:firstAll=v
 def draw_values(rows,stream=None):
  return [(x['stream'],x['before'],x['after'],x['raw']) for x in rows if x['stream'] in ['seed','global'] and (stream is None or x['stream']==stream)]
 def common_key(k):
  if k[0]>commonFrames:return False
  # At a terminal boundary compare only input actions both sides executed.
  if k[1]==3:return k[2]<min(len(a.actions),len(b.actions))
  # Don't compare draws after a terminal frame from only the longer run.
  if k[1]==2 and k[0]>=commonFrames:return False
  return True
 keys=sorted(set(a.states)|set(b.states)|set(a.draws)|set(b.draws))
 for k in keys:
  if not common_key(k):continue
  if k in a.draws or k in b.draws:
   drawBuckets+=1;av=draw_values(a.draws.get(k,[]));bv=draw_values(b.draws.get(k,[]))
   if av==bv:drawSame+=1
   else:
    i=next((i for i,(x,y) in enumerate(zip(av,bv)) if x!=y),min(len(av),len(bv)))
    note(k,'draw-order',f'draw[{i}]',av[i] if i<len(av) else None,bv[i] if i<len(bv) else None)
    for stream in ['seed','global']:
     x=draw_values(a.draws.get(k,[]),stream);y=draw_values(b.draws.get(k,[]),stream)
     if x!=y:
      j=next((j for j,(v,w) in enumerate(zip(x,y)) if v!=w),min(len(x),len(y)))
      note(k,'rng-'+stream,f'{stream}.draw[{j}]',x[j] if j<len(x) else None,y[j] if j<len(y) else None)
  if k in a.states or k in b.states:
   if k not in a.states or k not in b.states:note(k,'coverage','state boundary',k in a.states,k in b.states);continue
   x,y=a.states[k],b.states[k];stateRows+=1;changed=False
   for domain in ['tick','board','rng','breeders','fish','pets','food','bubbles','counts','slots']:
    for field,av,bv in differences(x[domain],y[domain],domain):
     changed=True;note(k,domain,field,av,bv)
   if not changed:stateSame+=1
 if a.frames!=b.frames or a.end['reason']!=b.end['reason'] or len(a.actions)!=len(b.actions):
  note((commonFrames,2,-1,0),'termination','terminal coverage',
       {'frames':a.frames,'reason':a.end['reason'],'actions':len(a.actions)}, {'frames':b.frames,'reason':b.end['reason'],'actions':len(b.actions)})
 context={}
 if firstAll:
  at=firstAll['at'];step=at['step'];ordinal=at['ordinal']
  for label,t in [('left',a),('right',b)]:
   context[label]=[v for k,rows in sorted(t.events.items()) if k[0]==step and (ordinal<0 or k[2]==ordinal) for v in rows if v['type']!='event' or v.get('name') in ['add','remove-list-call','breeder-meal','food-remove']][:80]
 errors={'left':a.errors,'right':b.errors}
 status='invalid-or-incomplete' if a.errors or b.errors else 'different' if first else 'matched-scoped'
 return {'status':status,'case':a.plan['id'],'leftMeta':a.meta,'rightMeta':b.meta,'leftRows':a.rows,'rightRows':b.rows,
  'otherDraws':{'left':sum(x['stream']=='other' for rows in a.draws.values() for x in rows),'right':sum(x['stream']=='other' for rows in b.draws.values() for x in rows)},
  'commonFrames':commonFrames,'matchedStateRows':stateSame,'stateRows':stateRows,'matchedDrawBuckets':drawSame,'drawBuckets':drawBuckets,
  'firstDifference':firstAll,'firstByDomain':first,'eventContext':context,'validationErrors':errors,
  'scope':'Fixed-input comparison of mapped states, raw dual RNG sequences and terminal coverage. Pointer identities, absolute WidgetManager clocks, full widget list, native-only lifecycle events and unsupported objects are diagnostic only.'}
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--plan',required=True,type=P);ap.add_argument('--left',required=True,type=P);ap.add_argument('--right',required=True,type=P);ap.add_argument('--kind',choices=['native-web','web-web'],default='native-web');ap.add_argument('--out',type=P);args=ap.parse_args()
 plan=json.loads(args.plan.read_text(encoding='utf-8'));a=Trace(args.left,plan,'native' if args.kind=='native-web' else 'web');b=Trace(args.right,plan,'web')
 result=compare(a,b)
 if args.out:args.out.write_text(json.dumps(result,indent=2),encoding='utf-8')
 print(json.dumps(result,indent=2))
 if result['status']=='invalid-or-incomplete':raise SystemExit(2)
if __name__=='__main__':main()
