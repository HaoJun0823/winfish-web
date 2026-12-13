#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real Chromium WebGL2, offline via Blob URLs.
Without --pixi-bundle only the real Classic FramePresenter is tested. The
optional local UMD bundle must be from the repository's exact pinned version.
"""
import argparse,asyncio,base64,hashlib,json,pathlib,posixpath,re
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 ap=argparse.ArgumentParser()
 for k in ['winfish','poplib','out']:ap.add_argument('--'+k,type=P,required=True)
 ap.add_argument('--pixi-bundle',type=P);ap.add_argument('--require-pixi',action='store_true');ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 modules={};logs=[];sources={}
 roots={'winfish':a.winfish.resolve(),'poplib':a.poplib.resolve()}
 entry='winfish/tools/qa/webgl-recovery-browser.mjs'
 def collect(key):
  if key in sources:return
  prefix,rel=key.split('/',1);path=(roots[prefix]/rel).resolve()
  if not path.is_relative_to(roots[prefix]):raise ValueError('Module outside roots')
  data=path.read_bytes();sources[key]=data.decode();modules[key]=hashlib.sha256(data).hexdigest()
  for spec in re.findall(r"(?m)^\s*import\s+(?:[^;\n]*?\s+from\s+)?['\"]([^'\"]+)['\"]",sources[key]):
   collect(spec[1:] if spec.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(key),spec)))
 collect(entry)
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  try:
   page=await b.new_page(viewport={'width':800,'height':600})
   page.on('console',lambda m:logs.append({'type':m.type,'text':m.text}))
   page.on('pageerror',lambda e:logs.append({'type':'pageerror','text':str(e)}))
   preflight=await page.evaluate("""()=>{const canvas=document.createElement('canvas'),errors=[];canvas.addEventListener('webglcontextcreationerror',e=>errors.push(e.statusMessage));const gl=canvas.getContext('webgl2');return {available:!!gl,lossExtension:!!gl?.getExtension('WEBGL_lose_context'),errors,userAgent:navigator.userAgent};}""")
   webgl_available=preflight['available'] and preflight['lossExtension']
   pixi_loaded=False;pixi_load_error=None
   if a.pixi_bundle and webgl_available:
    try:
     data=a.pixi_bundle.read_bytes();modules['pixi-bundle']=hashlib.sha256(data).hexdigest()
     await page.add_script_tag(content=data.decode())
     if await page.evaluate('typeof PIXI === "undefined"'):raise RuntimeError('UMD PIXI not exposed')
     pixi_loaded=True
    except Exception as error:
     pixi_load_error=str(error)
   result=await page.evaluate(r"""async ({sources,entry,withPixi,webglAvailable,contextAvailable})=>{
    const urls={},resolve=(key,spec)=>{if(spec.startsWith('/'))return spec.slice(1);const p=key.split('/');p.pop();for(const v of spec.split('/')){if(v==='..')p.pop();else if(v!=='.')p.push(v);}return p.join('/')};
    function url(key){if(urls[key])return urls[key];if(!(key in sources))throw Error('Missing module '+key);
     const s=sources[key].replace(/(^\s*import\s+(?:[^;\n]*?\s+from\s+)?['"])([^'"]+)(['"])/gm,(_,a,b,c)=>a+url(resolve(key,b))+c);
     return urls[key]=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));}
    try{return await (await import(url(entry))).run(withPixi?globalThis.PIXI:null,{webglAvailable,contextAvailable});}
    finally{for(const u of Object.values(urls))URL.revokeObjectURL(u);}
   }""",dict(sources=sources,entry=entry,withPixi=pixi_loaded,webglAvailable=webgl_available,contextAvailable=preflight["available"]))
   if pixi_load_error:result['pixi']={'status':'failed','reason':pixi_load_error}
   for group in ('fallback','presenter','pixi'):
    for i,case in enumerate(result[group].get('cases',[])):
     for key,hashkey in [('pixelBase64','sha256'),('latestPixelBase64','latestSha256')]:
      if key in case:
       data=base64.b64decode(case.pop(key));case[hashkey]=hashlib.sha256(data).hexdigest();(a.out/f'{group}-{i}-{key}.rgba').write_bytes(data)
   statuses=[result[group]['status'] for group in ('fallback','presenter','pixi')]
   result['status']='failed' if 'failed' in statuses else 'blocked' if not webgl_available else 'passed' if all(s=='passed' for s in statuses) else 'partial'
   result['preflight']=preflight;result['chromiumVersion']=b.version;result['modules']=modules;result['requirePixi']=a.require_pixi
   (a.out/'report.json').write_text(json.dumps(result,indent=2)+'\n')
   print(json.dumps({k:v for k,v in result.items() if k!='modules'},indent=2))
   if result['status']=='failed':return 1
   if result['status']=='blocked' or (a.require_pixi and result['status']!='passed'):return 2
   return 0
  finally:
   (a.out/'console.json').write_text(json.dumps(logs,indent=2)+'\n');await b.close()
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=100)) or 0)
