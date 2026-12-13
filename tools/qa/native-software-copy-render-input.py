#!/usr/bin/env python3
import argparse,base64,collections,json,pathlib,struct
P=pathlib.Path
def make_tga(variant,seed):
 w,h=32,24
 header=struct.pack('<BBBHHBHHHHBB',0,0,2,0,0,0,0,0,w,h,32,40)
 data=bytearray()
 for i in range(w*h):
  k=i%4 if variant==0 else i%91 if variant==1 else i%5 if variant==5 else i
  a=[0,1,128,255][(k+seed)%4] if variant==0 else 255 if variant==3 else 0 if variant==4 else (255 if (k+seed)%2 else 0) if variant==5 else [0,1,127,128,254,255][(k+seed)%6]
  rgb=(k*2654435761+seed*0x123456)&0xffffff
  data.extend([rgb&255,(rgb>>8)&255,rgb>>16,a])
 return base64.b64encode(header+data).decode()
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 rows=[json.loads(l) for l in (a.oracle/'native.jsonl').open()]
 cases=json.loads((a.oracle/'cases.json').read_text());assert len(rows)==len(cases)
 groups=collections.defaultdict(list)
 for c,r in zip(cases,rows):
  if c['kind']=='F':groups[(c['path'],c['point'],c['scale'],c['white'],c['variant'],c['depth'])].append((c,r))
 selected=[]
 for j,(k,items) in enumerate(sorted(groups.items())):
  matches=[v for v in items if v[0]['three']==(j//2)%2 and v[0]['tagged']==j%2]
  assert len(matches)==1;selected.extend(matches)
 files={}
 for variant in sorted({c['variant'] for c,r in selected}):
  for f in sorted((a.oracle/'assets').glob('*.txt')):
   files[f'v{variant}/'+f.name]=base64.b64encode(f.read_bytes()).decode()
  for name,seed in [('base',11),('shadow',53),('small',97)]:
   files[f'v{variant}/{name}.tga']=make_tga(variant,seed)
 a.out.write_text(json.dumps(dict(files=files,cases=[dict(c=c,expected=r) for c,r in selected])))
if __name__=='__main__':main()
