#!/usr/bin/env python3
import argparse,collections,json,pathlib
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 cases=json.loads((a.oracle/'cases.json').read_text())
 groups=collections.defaultdict(list)
 for line in (a.oracle/'native.jsonl').open():
  r=json.loads(line);c=cases[r['case']]
  key=tuple(c[k] for k in ['path','fmt','kind','W','H','cx','cy','cw','ch','tx','ty','x','y','X','Y','mode'])
  groups[key].append((c,r))
 selected=[]
 for j,(key,group) in enumerate(sorted(groups.items())):
  c,r=group[(17*j+3)%len(group)]
  selected.append(dict(c=c,expected=r))
 rejects=[dict(c=r['input'],expected=dict(case=r['case'],error=r['error'])) for r in json.loads((a.oracle/'rejected.json').read_text())]
 a.out.write_text(json.dumps(dict(cases=selected+rejects)))
 print('Accepted',len(selected),'rejected',len(rejects))
if __name__=='__main__':main()
