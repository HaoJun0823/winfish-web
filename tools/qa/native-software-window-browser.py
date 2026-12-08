#!/usr/bin/env python3
import argparse,asyncio,base64,hashlib,json,pathlib,posixpath,re
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 ap=argparse.ArgumentParser()
 for k in ['winfish','poplib','input','expected','out']:ap.add_argument('--'+k,type=P,required=True)
 ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 roots={'winfish-web':a.winfish.resolve(),'poplib-web':a.poplib.resolve()}
 entry='winfish-web/tools/qa/native-software-window-browser.mjs';modules={}
 def collect(key):
  if key in modules:return
  prefix,rel=key.split('/',1);s=(roots[prefix]/rel).read_text();modules[key]=s
  for spec in re.findall(r"(?m)^\s*import\s+(?:[^;\n]*?\s+from\s+)?['\"]([^'\"]+)['\"]",s):
   if not spec.startswith('.'):raise ValueError('Unexpected external module '+spec)
   collect(posixpath.normpath(posixpath.join(posixpath.dirname(key),spec)))
 collect(entry)
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   page=await b.new_page()
   r=await page.evaluate("""async ({modules,entry,input})=>{
    const urls={},resolve=(k,s)=>{const p=k.split('/');p.pop();for(const v of s.split('/')){if(v==='..')p.pop();else if(v!=='.')p.push(v);}return p.join('/')};
    function url(k){
     if(urls[k])return urls[k];
     if(!(k in modules))throw Error('Missing module '+k);
     const s=modules[k].replace(/(^\\s*import\\s+(?:[^;\\n]*?\\s+from\\s+)?['"])(\\.[^'"]+)(['"])/gm,(_,a,s,c)=>a+url(resolve(k,s))+c);
     return urls[k]=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));
    }
    const r=await (await import(url(entry))).renderInBrowser(input);
    globalThis.qaPixels={pixels:r.pixels,packed:r.packed};
    r.pixelBytes=r.pixels.length;r.packedBytes=r.packed.length;delete r.pixels;delete r.packed;
    for(const u of Object.values(urls))URL.revokeObjectURL(u);return r;
   }""",dict(modules=modules,entry=entry,input=json.loads(a.input.read_text())))
   # Bounded transfers; compare all bytes, not an image similarity metric.
   for key,size,suffix in [('pixels',r['pixelBytes'],'.rgba'),('packed',r['packedBytes'],'.packed')]:
    chunks=[]
    for start in range(0,size,65536):
     value=await page.evaluate("""({key,start})=>{
      const bytes=globalThis.qaPixels[key].subarray(start,start+65536);
      let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);
     }""",dict(key=key,start=start))
     chunks.append(base64.b64decode(value))
    data=b''.join(chunks);assert len(data)==size
    assert data==P(str(a.expected)+suffix).read_bytes(),key
    (a.out/('canvas'+suffix)).write_bytes(data);r[key+'Sha256']=hashlib.sha256(data).hexdigest()
  finally:await b.close()
 r['modules']={k:hashlib.sha256(s.encode()).hexdigest() for k,s in modules.items()}
 (a.out/'report.json').write_text(json.dumps(r,indent=2))
 print(json.dumps({k:v for k,v in r.items() if k!='modules'},indent=2))
if __name__=='__main__':asyncio.run(asyncio.wait_for(main(),timeout=90))
