#!/usr/bin/env python3
import argparse,base64,collections,json,pathlib,struct
P=pathlib.Path
def make_tga(w,h,v):
 head=struct.pack('<BBBHHBHHHHBB',0,0,2,0,0,0,0,0,w,h,32,40)
 bits=bytearray()
 for i in range(w*h):
  k=i%4 if v==0 else i%91 if v==1 else i%5 if v==5 else i
  a=[0,1,128,255][(k+11)%4] if v==0 else 255 if v==3 else 0 if v==4 else (255 if (k+11)%2 else 0) if v==5 else [0,1,127,128,254,255][(k+11)%6]
  rgb=(k*2654435761+11*0x123456)&0xffffff
  bits.extend([rgb&255,(rgb>>8)&255,rgb>>16,a])
 return base64.b64encode(head+bits).decode()
def main():
 ap=argparse.ArgumentParser();ap.add_argument('oracle',type=P);ap.add_argument('out',type=P);a=ap.parse_args()
 cases=json.loads((a.oracle/'cases.json').read_text())
 native=[json.loads(l) for l in (a.oracle/'native-pad0.jsonl').open()]
 groups=collections.defaultdict(list)
 for r in native:
  c=cases[r['case']]
  key=tuple(c[k] for k in ['kind','format','mirror','fast','mode','W','H','sx','sy','sw','sh','dx','dy','dw','dh','cx','cy','cw','ch','tx','ty'])
  groups[key].append((c,r))
 files={};selected=[]
 for j,(key,group) in enumerate(sorted(groups.items())):
  c,r=group[(j*17+3)%len(group)]
  name=f"src-{c['W']}-{c['H']}-{c['variant']}.tga"
  if name not in files:files[name]=make_tga(c['W'],c['H'],c['variant'])
  selected.append(dict(c=c,expected=r,path=name))
 a.out.write_text(json.dumps(dict(files=files,cases=selected)))
 print('Browser fixtures:',len(selected),'encoded assets:',len(files))
if __name__=='__main__':main()
