#!/usr/bin/env python3
"""Produce focused native Board input plans from a pinned sensitivity report.
No new player, no adaptive retargeting, no seed search. The historical
LCG seeds are labels/test inputs, not equivalent initial MT states.
"""
import argparse,hashlib,json,math,pathlib
P=pathlib.Path
SEEDS=(17,101,2026,65537);POLICIES=('legacy','above');SOURCES=('stable','current');LIMIT=201;PETS=(3,13,16)
def require(ok,msg):
 if not ok:raise ValueError(msg)
def plans(raw,expected):
 require(isinstance(expected,str) and len(expected)==64 and all(c in '0123456789abcdef' for c in expected),'Expected lowercase SHA256 pin')
 digest=hashlib.sha256(raw).hexdigest()
 require(digest==expected,'Sensitivity report SHA256 mismatch')
 data=json.loads(raw)
 require(data.get('caseCount')==512 and data.get('defaultParity')==16 and data.get('strictContactParity')==512,'Expected completed sensitivity report')
 expected_groups={(s,p,o) for s in SEEDS for p in POLICIES for o in SOURCES}
 tapes={}
 for entry in data['tapes']:
  key=(entry['seed'],entry['policy'],entry['tapeSource'])
  require(type(key[0]) is int and key in expected_groups and key not in tapes,'Invalid or duplicate tape group')
  tape=entry['tape']
  require(isinstance(tape,list) and 0<len(tape)<=LIMIT,'Empty or invalid attempted-click tape')
  actions=[];last=-1
  for a in tape:
   require(set(a)=={'tick','x','y'} and type(a['tick']) is int and last<a['tick']<LIMIT and a['tick']>=0,'Invalid attempted-click tick')
   require(all(type(a[k]) in (float,int) and math.isfinite(a[k]) for k in ('x','y')) and 31<=a['x']<=586 and 61<=a['y']<=399,'Invalid attempted-click coordinates')
   actions.append({'tick':a['tick'],'x':math.trunc(a['x']),'y':math.trunc(a['y'])});last=a['tick']
  tapes[key]=actions
 require(set(tapes)==expected_groups,'Incomplete frozen tape coverage')
 cases=[]
 for seed in SEEDS:
  for policy in POLICIES:
   for source in SOURCES:
    cases.append({'id':f'fm43-s{seed}-{policy}-{source}','level':3,'seed':seed,'globalSeed':seed,'limit':LIMIT,
     'pets':list(PETS),'petsMask':sum(1<<n for n in PETS),'actions':tapes[seed,policy,source]})
 return {'schema':1,'inputBasis':{'reportSha256':digest,'physicalCoordinates':'truncation of original attempted clicks','seedPolicy':'same numeric inputs to Board Seed and Global MT, not LCG equivalence','caseLimit':LIMIT},'cases':cases}
def make(report,out,expected):
 manifest=plans(report.read_bytes(),expected)
 out.mkdir(parents=True,exist_ok=False)
 for c in manifest['cases']:
  name=c['id']
  (out/(name+'.json')).write_text(json.dumps(c,indent=2)+'\n',encoding='utf-8')
  (out/(name+'.txt')).write_text(f"WFBTRACE1 {name} {c['seed']} {c['globalSeed']} {c['level']} {c['limit']} {c['petsMask']} {len(c['actions'])}\n"+''.join(f"{a['tick']} {a['x']} {a['y']}\n" for a in c['actions']),encoding='ascii')
 (out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
 return manifest
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--report',type=P,required=True);ap.add_argument('--report-sha256',required=True);ap.add_argument('--out',type=P,required=True);a=ap.parse_args()
 r=make(a.report,a.out,a.report_sha256);print(json.dumps({'cases':len(r['cases']),'attemptedClicks':sum(len(c['actions']) for c in r['cases']),'inputBasis':r['inputBasis']},indent=2))
