#!/usr/bin/env python3
"""Convert observed Web external dropFood actions to fixed physical clicks."""
import argparse,json,math,pathlib
P=pathlib.Path
def make(source,out):
 data=json.loads(source.read_text(encoding='utf-8'));out.mkdir(parents=True,exist_ok=False)
 cases=[];seen=set()
 for c in data['cases']:
  level={'4-3-breeder':3,'4-4-ground':4}[c['case']]
  seed=c['seed'];policy=c['policy'];pets=[3,13,16 if level==3 else 17]
  assert isinstance(seed,int) and 0<=seed<=0xffffffff and policy in ['legacy','above']
  assert c['mode']=='guppy' and c['order']=='rtl'
  name=f't4{level}-s{seed}-{policy}';assert name not in seen;seen.add(name)
  mask=sum(1<<p for p in pets);actions=[];last=-1
  for a in c['actions']:
   assert a['method']=='dropFood' and len(a['args'])==2 and isinstance(a['tick'],int)
   t=a['tick'];x,y=map(math.trunc,a['args']);assert last<=t<1200 and 0<=x<640 and 0<=y<480
   actions.append({'tick':t,'x':x,'y':y});last=t
  plan={'id':name,'level':level,'seed':seed,'globalSeed':seed,'limit':1200,'pets':pets,'petsMask':mask,'actions':actions}
  (out/(name+'.json')).write_text(json.dumps(plan,indent=2),encoding='utf-8')
  (out/(name+'.txt')).write_text(f'WFBTRACE1 {name} {seed} {seed} {level} 1200 {mask} {len(actions)}\n'+''.join(f"{a['tick']} {a['x']} {a['y']}\n" for a in actions),encoding='ascii')
  cases.append(plan)
 (out/'manifest.json').write_text(json.dumps({'schema':1,'cases':cases},indent=2),encoding='utf-8')
 print(len(cases),'cases;',sum(len(c['actions']) for c in cases),'fixed clicks')
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--input',type=P,default=P(__file__).with_name('early-native-replay-inputs.json'));ap.add_argument('--out',type=P,required=True);a=ap.parse_args();make(a.input,a.out)
