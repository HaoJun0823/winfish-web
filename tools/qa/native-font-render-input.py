#!/usr/bin/env python3
import argparse,base64,json,pathlib,struct
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 rows=[json.loads(l) for l in (a.oracle/'native.jsonl').open()]
 cases=json.loads((a.oracle/'cases.json').read_text())
 assert len(rows)==len(cases)
 files={f.name:base64.b64encode(f.read_bytes()).decode() for f in sorted((a.oracle/'assets').glob('*.txt'))}
 for name,seed in [('base',11),('shadow',53),('small',97)]:
  hdr=struct.pack('<BBBHHBHHHHBB',0,0,2,0,0,0,0,0,32,24,32,40)
  colors=[(seed,200,255,255),(200,seed,40,128),(255,80,seed,0),(100,160,210,255)]
  raw=bytes(v for i in range(32*24) for v in colors[(i//3+i//32)%4])
  files[name+'.tga']=base64.b64encode(hdr+raw).decode()
 inp=dict(files=files,cases=[])
 for c,r in zip(cases,rows):
  if any(v['scaled'] for v in r['active']):continue
  expected={k:r[k] for k in ['case','tagResults','tags','metrics','width','drawWidth','areas','paints','restored']}
  expected['paints']=[q for q in expected['paints'] if q['src'][2]>0 and q['src'][3]>0]
  inp['cases'].append(dict(c=c,expected=expected))
 a.out.write_text(json.dumps(inp))
if __name__=='__main__':main()
