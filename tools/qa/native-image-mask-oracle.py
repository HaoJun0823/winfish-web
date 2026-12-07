#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil
P=pathlib.Path
base=runpy.run_path(str(P(__file__).with_name('native-image-decode-oracle.py')))
extract=base['extract'];png_bytes=base['png_bytes'];tga_bytes=base['tga_bytes']
PINS={'ResourceManager.cpp': '08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806', 'SexyAppBase.cpp': 'ce7af21012bff4bc58278c227d60984397800139cd977487d3dbee19ad77205b', 'ImageFont.cpp': '99bb86518e9d39f2e3bd0dd079aa849055c402623055548d91ab6cbb9f955148'}
def main():
 p=argparse.ArgumentParser();p.add_argument('--framework-source',type=P,required=True);p.add_argument('--decoder-build',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--cxx',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);build=a.decoder_build.resolve()
 hashes={}
 for rel,pin in PINS.items():
  raw=(a.framework_source/rel).read_bytes();assert hashlib.sha256(raw.replace(b'\r\n',b'\n')).hexdigest()==pin
  hashes[rel]=dict(rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin)
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 s=(a.framework_source/'ResourceManager.cpp').read_text()
 sigs=['bool ResourceManager::LoadAlphaGridImage(ImageRes *theRes, DDImage *theImage)','bool ResourceManager::LoadAlphaImage(ImageRes *theRes, DDImage *theImage)']
 (out/'extracted-masks.inc').write_text('\n'.join(sig+extract(s,sig) for sig in sigs).replace('unsigned long','uint32_t'))
 shutil.copyfile(build/'extracted-image.inc',out/'extracted-image.inc')
 shutil.copyfile(P(__file__).with_name('native-image-mask-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:
  subprocess.run([a.cxx,'-std=c++14','-O2','-I',str(build),'oracle.cpp',*map(str,sorted(build.glob('*.o'))),'-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 assets=out/'assets';assets.mkdir();cases=[]
 for fmt,kind,baseMode,maskMode,autoFlag in itertools.product(['png','tga'],['explicit','grid','both','none'],['direct','alpha-only'],['direct','alpha-only','missing','bad-size'],[0,1]):
  folder=f'{fmt}-{kind}-{baseMode}-{maskMode}-{autoFlag}';d=assets/folder;d.mkdir()
  w,h=7,5
  def put(name,W,H,seed):
   (d/(name+'.'+fmt)).write_bytes(png_bytes(W,H,8,6,seed,5) if fmt=='png' else tga_bytes(W,H,seed))
  if baseMode=='direct':put('base',w,h,7)
  put('_base',w,h,19)
  # A missing explicit/grid image is a failure. For alpha-only masks,
  # GetImage returns a WHITE RGB image even when its own mask is nonwhite.
  for name,W,H in [('mask',w,h),('grid',w//2,h//2)]:
   if maskMode=='bad-size':W+=1
   if maskMode=='alpha-only':put('_'+name,W,H,31)
   elif maskMode!='missing':put(name,W,H,31)
  cases.append(dict(path=folder+'/base',alphaImage=folder+'/mask' if kind in ['explicit','both'] else None,
   alphaGrid=folder+'/grid' if kind in ['grid','both'] else None,rows=2,cols=2,autoAlpha=bool(autoFlag),alphaColor=0x2693df))
 (out/'cases.json').write_text(json.dumps(cases,indent=2))
 inputs=''.join(f"{i} {c['path']} {c['alphaImage'] or '-'} {c['alphaGrid'] or '-'} {c['rows']} {c['cols']} {int(c['autoAlpha'])} {c['alphaColor']}\n" for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle'),str(out/'native.rgba')],cwd=assets,input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-image-mask-web.mjs')),str(out),str(out/'web.rgba')],stdout=f,check=True)
 x=[json.loads(l) for l in (out/'native.jsonl').open()];y=[json.loads(l) for l in (out/'web.jsonl').open()]
 nb=(out/'native.rgba').read_bytes();wb=(out/'web.rgba').read_bytes()
 assert len(x)==len(y)==len(cases)
 bad=[i for i,(a,b) in enumerate(zip(x,y)) if a!=b or a['found'] and nb[a['offset']:a['end']]!=wb[b['offset']:b['end']]]
 rep=dict(cases=len(x),matched=len(x)-len(bad),loaded=sum(r['found'] for r in x),rejected=sum(not r['found'] for r in x),bytes=len(nb),payloadExact=nb==wb,sha256=hashlib.sha256(nb).hexdigest(),differences=[dict(case=cases[i],native=x[i],web=y[i]) for i in bad[:3]],scope='Actual LoadAlphaImage/LoadAlphaGridImage and ImageLib decoder, fresh-image base auto-alpha projection from source GetSharedImage; no shared cache or full ResourceManager native execution.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad or nb!=wb:raise SystemExit(1)
if __name__=='__main__':main()
