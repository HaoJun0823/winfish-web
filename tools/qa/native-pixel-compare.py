#!/usr/bin/env python3
"""Compare every opaque RGB pixel, preserving all per-frame maxima."""
import argparse,hashlib,json,pathlib
def main():
 p=argparse.ArgumentParser()
 p.add_argument('reference',type=pathlib.Path);p.add_argument('actual',type=pathlib.Path)
 p.add_argument('--width',type=int,default=64);p.add_argument('--height',type=int,default=48)
 p.add_argument('--tolerance',type=int,default=2);p.add_argument('--diagnostic',action='store_true')
 p.add_argument('--out',type=pathlib.Path,required=True)
 a=p.parse_args();x=a.reference.read_bytes();y=a.actual.read_bytes();size=a.width*a.height*4
 assert size>0 and len(x)==len(y) and len(x)%size==0 and len(x)>0
 maximum=[];over=0;total=0
 for frame in range(len(x)//size):
  maxerr=0
  for i in range(frame*size,(frame+1)*size,4):
   assert x[i+3]==y[i+3]==255,('Nonopaque framebuffer',frame,i)
   dr=abs(x[i]-y[i]);dg=abs(x[i+1]-y[i+1]);db=abs(x[i+2]-y[i+2])
   e=max(dr,dg,db);maxerr=max(maxerr,e);over+=e>a.tolerance;total+=dr+dg+db
  maximum.append(maxerr)
 r=dict(frames=len(maximum),exact=maximum.count(0),withinTolerance=sum(e<=a.tolerance for e in maximum),
  maxError=max(maximum),pixelsOverTolerance=over,rgbChannelsCompared=len(x)//4*3,pixelsCompared=len(x)//4,
  meanAbsRGBError=total/(len(x)//4*3),tolerance=a.tolerance,maxPerCase=maximum,
  sha256Reference=hashlib.sha256(x).hexdigest(),sha256Actual=hashlib.sha256(y).hexdigest(),
  scope='opaque framebuffer RGB; alpha checked opaque only')
 a.out.write_text(json.dumps(r,indent=2));print(json.dumps({k:v for k,v in r.items() if k!='maxPerCase'}))
 if over and not a.diagnostic:raise SystemExit(1)
if __name__=='__main__':main()
