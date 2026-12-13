#!/usr/bin/env python3
import argparse,json,pathlib
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 cases=json.loads((a.oracle/'cases.json').read_text());groups={};rows={}
 for line in (a.oracle/'native.jsonl').open():
  r=json.loads(line);c=cases[r['case']];row={'c':c,'expected':r}
  rows[r['case']]=row
  groups.setdefault((c['kind'],c['fmt'],c['mode'],c['blend']),row)
  for p in r['packets']:
   groups.setdefault(('dispatch',p['format'],p['textureAlpha'],p['vertexColor'],p['globalColor'],p['blend']),row)
 chosen={v['expected']['case']:v for v in groups.values()}
 for line in (a.oracle/'web.jsonl').open():
  r=json.loads(line)
  if 'error'in r:chosen[r['case']]={'c':cases[r['case']],'expected':r}
 result=[chosen[k] for k in sorted(chosen)]
 a.out.write_text(json.dumps({'cases':result}))
 print('Browser cases',len(result),'accepted',sum('bits'in v['expected'] for v in result),'rejected',sum('error'in v['expected'] for v in result))
if __name__=='__main__':main()
