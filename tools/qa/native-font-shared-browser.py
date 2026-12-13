#!/usr/bin/env python3
import argparse,asyncio,hashlib,json,pathlib,posixpath,re
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 ap=argparse.ArgumentParser()
 for k in ['winfish','poplib','input','out']:ap.add_argument('--'+k,type=P,required=True)
 ap.add_argument('--chromium',default='/usr/bin/chromium');ap.add_argument('--entry',default='native-font-shared-browser.mjs');a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 roots={'winfish-web':a.winfish.resolve(),'poplib-web':a.poplib.resolve()}
 entry='winfish-web/tools/qa/'+a.entry;modules={}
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
    const r=await (await import(url(entry))).resourceBrowser(input);
    for(const u of Object.values(urls))URL.revokeObjectURL(u);return r;
   }""",dict(modules=modules,entry=entry,input=json.loads(a.input.read_text())))
  finally:await b.close()
 r['modules']={k:hashlib.sha256(s.encode()).hexdigest() for k,s in modules.items()}
 (a.out/'report.json').write_text(json.dumps(r,indent=2))
 print(json.dumps({'cases':len(r['cases']),'scenarios':len(r['scenarios']),'optOutUnchanged':r['optOutUnchanged']},indent=2))
if __name__=='__main__':asyncio.run(asyncio.wait_for(main(),timeout=90))
