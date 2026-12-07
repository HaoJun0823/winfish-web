#!/usr/bin/env python3
import argparse,collections,json,pathlib
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 cases=json.loads((a.oracle/'cases.json').read_text())
 groups=collections.defaultdict(list);routes=[]
 for line in (a.oracle/'native.jsonl').open():
  r=json.loads(line);c=cases[r['case']]
  if c['kind']=='R':routes.append(dict(c=c,expected=r));continue
  keys=['kind','fmt','pal','forced','W','H']
  if c['kind']=='B':keys+=['mirror','mode','vol','sx','sy','sw','sh','DW','DH','x','y','cx','cy','cw','ch','tx','ty']
  else:keys+=['variant']
  groups[tuple(c[k] for k in keys)].append(dict(c=c,expected=r))
 chosen=[g[(j*17+3)%len(g)] for j,(key,g) in enumerate(sorted(groups.items()))]+routes
 a.out.write_text(json.dumps(dict(cases=chosen)))
 print(dict(collections.Counter(x['c']['kind'] for x in chosen)))
if __name__=='__main__':main()
