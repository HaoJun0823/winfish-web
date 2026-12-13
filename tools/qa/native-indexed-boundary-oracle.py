#!/usr/bin/env python3
"""Pinned native slow-stretch include, padded observation, and strict Web comparison."""
import argparse,collections,hashlib,json,os,pathlib,shutil,subprocess
P=pathlib.Path
PIN="fde45936701fafdb170ffd5194b94da17eade246308753f1dfb7eacd2437b16f"
def matrix():
 cases=[];seen=set()
 def add(w,h,s,d,c):
  dx,dy,dw,dh=d;cx,cy,cw,ch=c
  if max(dx,cx)>=min(dx+dw,cx+cw) or max(dy,cy)>=min(dy+dh,cy+ch):return
  for v in range(4):
   a=dict(w=w,h=h,s=s,d=d,clip=c,variant=v);k=json.dumps(a,sort_keys=True)
   if k not in seen:
    seen.add(k);cases.append(dict(id=len(cases),**a))
 for w,h,s in [(8,2,[0,0,8,2]),(8,3,[0,0,8,2]),(8,3,[0,1,8,2]),(8,3,[7,2,1,1]),(1,1,[0,0,1,1]),(9,7,[2,1,5,4]),(9,7,[4,3,5,4]),(16,4,[0,0,16,4])]:
  sw,sh=s[2:]
  for dw,dh in [(sw,sh),(max(1,sw//2),max(1,sh//2)),(sw*2,sh*2),(26,6),(15,5),(30,7),(max(1,sw//2),sh*2),(sw*2,max(1,sh//2)),(1,1),(1,7),(7,1)]:
   add(w,h,s,[1,2,dw,dh],[0,0,dw+3,dh+4])
   if dw>1 and dh>1:
    add(w,h,s,[-1,-1,dw,dh],[0,0,dw,dh])
    add(w,h,s,[1,2,dw,dh],[2,3,max(1,dw-1),max(1,dh-1)])
 return cases
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--include',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--compiler',default='g++');ap.add_argument('--asan',action='store_true');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);source=a.include.read_bytes()
 assert hashlib.sha256(source).hexdigest()==PIN,'unrecognized upstream include'
 (out/'MI_SlowStretchBlt.inc').write_bytes(source)
 script=P(__file__).resolve();shutil.copyfile(script.with_name('native-indexed-boundary-fixture.cpp'),out/'oracle.cpp')
 cases=matrix();(out/'cases.json').write_text(json.dumps(cases,indent=2))
 inp=''.join(' '.join(map(str,[c['id'],c['w'],c['h'],*c['s'],*c['d'],*c['clip'],c['variant']]))+'\n' for c in cases)
 (out/'inputs.txt').write_text(inp)
 flags=['-std=c++17','-O2','-ffp-contract=off','-fwrapv','-fsanitize='+('address,' if a.asan else '')+'undefined,float-cast-overflow','-fno-sanitize-recover=all']
 with (out/'compile.log').open('w') as log:subprocess.run([a.compiler,*flags,'oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 env=dict(os.environ)
 if a.asan:env.pop('LD_PRELOAD',None)
 with (out/'native.jsonl').open('w') as f,(out/'native.log').open('w') as log:
  subprocess.run([str(out/'oracle')],cwd=out,input=inp,text=True,stdout=f,stderr=log,env=env,check=True)
 with (out/'web.jsonl').open('w') as f,(out/'web.log').open('w') as log:
  subprocess.run(['node',str(script.with_name('native-indexed-boundary-web.mjs')),str(out/'cases.json')],stdout=f,stderr=log,check=True)
 def rows(p):return [json.loads(l) for l in p.read_text().splitlines()]
 nr=rows(out/'native.jsonl');wr=rows(out/'web.jsonl')
 n={(r['id'],r['indexed'],r['pad']):r for r in nr};w={(r['id'],r['indexed']):r for r in wr}
 assert len(n)==len(nr)==4*len(cases) and len(w)==len(wr)==2*len(cases)
 counts=collections.Counter();rejected=[]
 for c in cases:
  for indexed in [0,1]:
   k=(c['id'],indexed);b=w[k];a0=n[(*k,0)];a1=n[(*k,1)]
   assert a0['outside']==a1['outside'] and a0['sentinel']==a1['sentinel']
   dep=a0['words']!=a1['words']
   counts['nativeDefined' if not a0['outside'] else 'nativePaddedRead']+=1
   if dep:counts['nativePaddingDependent']+=1
   if b['status']=='ok':
    assert not dep and b['words']==a0['words'],f'pixel mismatch {k}'
    counts['accepted']+=1;counts['acceptedDefined' if not a0['outside'] else 'acceptedPaddedIndependent']+=1
   else:
    assert indexed and a0['outside'] and b['status']=='rejected' and 'indexed source sample outside image' in b['error'],f'unexpected rejection {k}'
    counts['rejected']+=1;counts['rejectedPaddingDependent' if dep else 'rejectedPaddingIndependent']+=1
    rejected.append(dict(id=c['id'],indexed=indexed,paddingDependent=dep,error=b['error']))
 # Pin the complete matrix outcome, not just success for an arbitrary subset.
 assert dict(counts)==dict(nativeDefined=1092,accepted=1388,acceptedDefined=1092,nativePaddedRead=380,acceptedPaddedIndependent=296,rejected=84,nativePaddingDependent=73,rejectedPaddingDependent=73,rejectedPaddingIndependent=11),counts
 report=dict(scope='actual pinned native include in controlled padded fixture; two pads; no original full-engine or undefined-behavior equivalence claim',sourceSha256=PIN,compiler=a.compiler,sanitizers=flags[4],cases=len(cases),nativeExecutions=len(n),webExecutions=len(w),counts=dict(counts),rejected=rejected)
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='rejected'},indent=2))
if __name__=='__main__':main()
