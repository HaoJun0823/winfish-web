#!/usr/bin/env python3
import argparse,collections,json,pathlib
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 cases=json.loads((a.oracle/'cases.json').read_text());groups=collections.defaultdict(list)
 for l in (a.oracle/'native.jsonl').open():
  r=json.loads(l);c=cases[r['case']]
  if c['kind']=='B':key=(c['kind'],c['fmt'],c['mode'],c['angle']==0,c['pal'])
  elif c['kind']=='M':key=(c['kind'],c['fmt'],c['mode'],c['blend'])
  elif c['kind']=='T':key=(c['kind'],c['fmt'],c['blend'])
  else:key=(c['kind'],c['op'],r['route'])
  groups[key].append(dict(c=c,expected=r))
 chosen=[g[(j*17+3)%len(g)] for j,(key,g) in enumerate(sorted(groups.items(),key=lambda v:str(v[0])))]
 a.out.write_text(json.dumps(dict(cases=chosen)))
 print(dict(collections.Counter(x['c']['kind'] for x in chosen)))
if __name__=='__main__':main()
