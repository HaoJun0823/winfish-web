#!/usr/bin/env python3
"""Verify fixed-input conversion against the actual supplied sensitivity report."""
import argparse,copy,hashlib,importlib.util,json,pathlib,tempfile
P=pathlib.Path;HERE=P(__file__).resolve().parent
def load(name,file):
 spec=importlib.util.spec_from_file_location(name,HERE/file);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
gen=load('gen','make-first-meal-cases.py');prep=load('prep','prepare-native-trace.py')
ap=argparse.ArgumentParser();ap.add_argument('--report',type=P,required=True);ap.add_argument('--report-sha256',required=True);ap.add_argument('--out',type=P,required=True);a=ap.parse_args()
raw=a.report.read_bytes();data=json.loads(raw);pin=a.report_sha256
manifest=gen.plans(raw,pin);assert len(manifest['cases'])==16
assert sum(len(c['actions']) for c in manifest['cases'])==20
assert all(c['limit']==201 and c['pets']==[3,13,16] for c in manifest['cases'])
results=[]
def reject(name,fn,expected,repin=True):
 obj=copy.deepcopy(data);fn(obj);b=json.dumps(obj).encode()
 try:gen.plans(b,hashlib.sha256(b).hexdigest() if repin else pin)
 except ValueError as e:
  assert expected in str(e),(name,str(e));results.append({'name':name,'rejected':True,'reason':str(e)})
 else:raise AssertionError('accepted '+name)
reject('changed-report-pin',lambda d:None,'SHA256 mismatch',False)
reject('missing-group',lambda d:d['tapes'].pop(),'Incomplete')
reject('duplicate-group',lambda d:d['tapes'].append(d['tapes'][0]),'duplicate')
reject('wrong-seed',lambda d:d['tapes'][0].update(seed=0),'Invalid')
reject('wrong-policy',lambda d:d['tapes'][0].update(policy='other'),'Invalid')
reject('wrong-source',lambda d:d['tapes'][0].update(tapeSource='other'),'Invalid')
reject('empty-tape',lambda d:d['tapes'][0].update(tape=[]),'Empty')
reject('duplicate-tick',lambda d:d['tapes'][0]['tape'].append(d['tapes'][0]['tape'][0]),'Invalid attempted-click tick')
reject('out-of-range-tick',lambda d:d['tapes'][0]['tape'][0].update(tick=201),'Invalid attempted-click tick')
reject('nonfinite-coordinate',lambda d:d['tapes'][0]['tape'][0].update(x=float('inf')),'Invalid attempted-click coordinates')
reject('bad-coordinate',lambda d:d['tapes'][0]['tape'][0].update(y=400),'Invalid attempted-click coordinates')
reject('incomplete-contact-audit',lambda d:d.update(strictContactParity=511),'completed sensitivity')
with tempfile.TemporaryDirectory() as tmp:
 root=P(tmp);out=root/'plans';gen.make(a.report,out,pin)
 assert json.loads((out/'manifest.json').read_text())==manifest
 for c in manifest['cases']:
  name=c['id'];assert json.loads((out/(name+'.json')).read_text())==c
  lines=(out/(name+'.txt')).read_text().splitlines()
  assert lines[0].split()==['WFBTRACE1',name,str(c['seed']),str(c['globalSeed']),'3','201',str(c['petsMask']),str(len(c['actions']))]
  assert [list(map(int,l.split())) for l in lines[1:]]==[[p['tick'],p['x'],p['y']] for p in c['actions']]
 try:gen.make(a.report,out,pin)
 except FileExistsError:results.append({'name':'existing-plan-output','rejected':True})
 else:raise AssertionError('overwrite accepted')
 src=root/'wrong-source';src.mkdir()
 rel=next(iter(prep.PINS));f=src/rel;f.parent.mkdir(parents=True);f.write_text('wrong bytes')
 report=prep.preflight(src);assert report['required']==25 and report['matched']==0
 assert report['files'][rel]['status']=='mismatch'
 assert sum(v['status']=='missing' for v in report['files'].values())==24
 target=root/'must-not-exist'
 try:prep.prepare(src,target)
 except ValueError as e:
  assert 'Pinned native source preflight failed' in str(e) and not target.exists()
  results.append({'name':'source-pin-mismatch-before-copy','rejected':True})
 else:raise AssertionError('wrong native source accepted')
report={'status':'passed','cases':16,'attemptedClicks':20,'negativeCases':results,'scope':'Actual pinned historical Web input report; no native execution.'}
with a.out.open('x',encoding='utf-8') as f:f.write(json.dumps(report,indent=2)+'\n')
print(json.dumps({'status':'passed','cases':16,'attemptedClicks':20,'negativeCases':len(results)}))
