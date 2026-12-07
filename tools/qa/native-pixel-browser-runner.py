#!/usr/bin/env python3
"""Actual Chromium Canvas readback from offline compiled ES modules.

No local server or network navigation. Playwright and Chromium are
optional QA dependencies, not game runtime requirements.
"""
import argparse,asyncio,base64,hashlib,json,pathlib,posixpath,re
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('--winfish',type=P,required=True);ap.add_argument('--poplib',type=P,required=True)
 ap.add_argument('--geometry',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--chromium',default='/usr/bin/chromium');ap.add_argument('--texture-pieces',action='store_true');ap.add_argument('--automatic-palette',action='store_true');a=ap.parse_args()
 a.out.mkdir(parents=True,exist_ok=False)
 entry='winfish-web/tools/qa/'+('native-palette-browser.mjs' if a.automatic_palette else 'native-texture-browser.mjs' if a.texture_pieces else 'native-pixel-browser.mjs');modules={}
 roots={'winfish-web':a.winfish.resolve(),'poplib-web':a.poplib.resolve()}
 def collect(key):
  if key in modules:return
  prefix,rel=key.split('/',1);path=roots[prefix]/rel
  text=path.read_text();modules[key]=text
  for spec in re.findall(r"(?:from\s*|import\s*)['\"]([^'\"]+)['\"]",text):
   if spec.startswith('.'):collect(posixpath.normpath(posixpath.join(posixpath.dirname(key),spec)))
   else:raise ValueError('Unexpected external module: '+spec)
 collect(entry)
 rows=json.loads((a.geometry/'cases.json').read_text())
 raw=json.loads((a.geometry/'native.jsonl').open().readline())['atlases' if a.texture_pieces or a.automatic_palette else 'texture']
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   page=await browser.new_page()
   result=await page.evaluate("""async ({modules,entry,rows,raw})=>{
    const urls={},resolve=(key,spec)=>{const p=key.split('/');p.pop();for(const part of spec.split('/')){if(part==='..')p.pop();else if(part!=='.')p.push(part);}return p.join('/')};
    function url(key){
     if(urls[key])return urls[key];
     if(!(key in modules))throw Error('Missing offline module: '+key);
     const source=modules[key].replace(/((?:from\\s*|import\\s*)['"])(\\.[^'"]+)(['"])/g,(_,a,s,b)=>a+url(resolve(key,s))+b);
     return urls[key]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    }
    const m=await import(url(entry));const r=await m.runRasterBrowser(rows,raw);
    for(const key of ['referenceBytes','canvasBytes']){
     if(!r[key])continue;
     const bytes=r[key];delete r[key];let parts=[];
     for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
     r[key+'Base64']=btoa(parts.join(''));
    }
    for(const u of Object.values(urls))URL.revokeObjectURL(u);
    r.userAgent=navigator.userAgent;return r;
   }""",dict(modules=modules,entry=entry,rows=rows,raw=raw))
  finally:await browser.close()
 for key,name in [('referenceBytes','reference-browser.rgba'),('canvasBytes','canvas-browser.rgba')]:
  if key+'Base64' not in result:continue
  data=base64.b64decode(result.pop(key+'Base64'))
  (a.out/name).write_bytes(data);result[key+'Sha256']=hashlib.sha256(data).hexdigest()
 result['modules']={key:hashlib.sha256(text.encode()).hexdigest() for key,text in modules.items()}
 (a.out/'report.json').write_text(json.dumps(result,indent=2))
 print(json.dumps({k:v for k,v in result.items() if k!='modules'},indent=2))
if __name__=='__main__':asyncio.run(main())
