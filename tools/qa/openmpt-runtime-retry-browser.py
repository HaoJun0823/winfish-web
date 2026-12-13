#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Chromium startup/retry of actual vendored libopenmpt, no MO3 assets.
HTTP requests are fulfilled by local Playwright routes, never the Internet.
"""
import argparse,asyncio,base64,hashlib,json,pathlib,re
from playwright.async_api import async_playwright
P=pathlib.Path
ORIGIN="http://winfish-runtime.test"
EMBEDDED=r"""async ({source,glue,wasm})=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const moduleUrl=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 const scriptUrl=URL.createObjectURL(new Blob([glue],{type:'text/javascript'}));
 const bytes=Uint8Array.from(atob(wasm),x=>x.charCodeAt(0));
 const {OpenmptMusicPlayer}=await import(moduleUrl);
 const make=b=>new OpenmptMusicPlayer({}, {getFile:()=>null},undefined,{scriptUrl,wasmBytes:b});
 const bad=make(new Uint8Array([1,2,3,4])),start=performance.now();
 const failure=await Promise.race([bad.Prepare().then(()=>null,e=>String(e)),new Promise(r=>setTimeout(()=>r('still pending'),1500))]);
 const failureMs=performance.now()-start;
 check(failure&&failure!=='still pending','invalid WASM did not reject promptly');
 check(document.querySelectorAll('iframe').length===0,'failed runtime frame remained');
 const a=make(bytes),b=make(bytes),p=a.Prepare();a.Dispose();
 await Promise.all([p,b.Prepare()]);
 check(a.runtime===null&&b.runtime?.memory instanceof WebAssembly.Memory,'cancelled/live ownership');
 const c=make(bytes);await c.Prepare();check(c.runtime===b.runtime,'shared runtime changed');
 const ptr=c.runtime.api._malloc(64);check(ptr>0,'real allocation failed');c.runtime.api._free(ptr);
 const frames=document.querySelectorAll('iframe').length;
 check(frames===1,'expected one successful frame');
 check(!('libopenmpt' in window)&&!('Module' in window),'parent global polluted');
 b.Dispose();c.Dispose();bad.Dispose();
 URL.revokeObjectURL(moduleUrl);URL.revokeObjectURL(scriptUrl);
 return {failure,failureMs,frames,cancelledAdopted:false,sharedRuntime:true,parentGlobalsUnchanged:true,realMallocFree:true};
}"""
TIMEOUT=r"""async ({source,glue,wasm})=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const moduleUrl=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 const scriptUrl=URL.createObjectURL(new Blob([glue],{type:'text/javascript'}));
 const bytes=Uint8Array.from(atob(wasm),x=>x.charCodeAt(0));
 const {OpenmptMusicPlayer}=await import(moduleUrl);
 const make=()=>new OpenmptMusicPlayer({}, {getFile:()=>null},undefined,{scriptUrl,wasmBytes:bytes});
 const append=document.body.appendChild.bind(document.body);
 let held,attempts=0,staleLoad,staleError;
 document.body.appendChild=function(node){
  const result=append(node);
  if(node.tagName==='IFRAME'&&++attempts===1){
   node.contentDocument.head.appendChild=function(script){
    held=script;staleLoad=script.onload;staleError=script.onerror;return script;
   };
  }
  return result;
 };
 try{
  const a=make(),begin=performance.now();
  const error=await a.Prepare().then(()=>null,e=>String(e));
  const elapsed=performance.now()-begin;
  check(error?.includes('initialization timeout')&&elapsed>=14500&&elapsed<30000,'wrong timeout '+error+' '+elapsed);
  check(held&&document.querySelectorAll('iframe').length===0,'failed frame remained');
  check(held.onload===null&&held.onerror===null,'stale handlers not detached');
  const b=make();await b.Prepare();const live=b.runtime;
  staleLoad();staleError();
  check(live===b.runtime&&live.memory instanceof WebAssembly.Memory,'stale callback changed runtime');
  check(attempts===2&&document.querySelectorAll('iframe').length===1,'retry frame count');
  const ptr=live.api._malloc(64);check(ptr>0,'real allocation failed');live.api._free(ptr);
  a.Dispose();b.Dispose();
  return {error,elapsed,attempts,frames:1,staleCallbacksIgnored:true,realMallocFree:true,
   faultInjection:'First iframe script append held; native browser timer and retry runtime executed'};
 }finally{document.body.appendChild=append;URL.revokeObjectURL(moduleUrl);URL.revokeObjectURL(scriptUrl);}
}"""
REMOTE=r"""async ({timeoutCase})=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const {OpenmptMusicPlayer}=await import('/openmpt.js');
 const make=()=>new OpenmptMusicPlayer({}, {getFile:()=>null});
 const player=make(),begin=performance.now();
 const error=await player.Prepare().then(()=>null,e=>String(e));
 const elapsed=performance.now()-begin;
 check(error&&(timeoutCase?error.includes('initialization timeout'):error.includes('HTTP 503')),'wrong failure: '+error);
 check(document.querySelectorAll('iframe').length===0,'failed frame remained');
 const second=make();await second.Prepare();
 check(second.runtime?.memory instanceof WebAssembly.Memory,'retry failed');
 const other=make();await other.Prepare();check(other.runtime===second.runtime,'runtime not shared');
 const ptr=second.runtime.api._malloc(32);check(ptr>0,'real malloc failed');second.runtime.api._free(ptr);
 check(!('libopenmpt' in window)&&!('Module' in window),'parent globals polluted');
 check(document.querySelectorAll('iframe').length===1,'wrong frame count');
 player.Dispose();second.Dispose();other.Dispose();
 if(timeoutCase)check(elapsed>=14500&&elapsed<30000,'unexpected real timeout '+elapsed);
 else check(elapsed<5000,'network failure delayed');
 return {error,elapsed,frames:1,sharedRuntime:true,parentGlobalsUnchanged:true,realMallocFree:true};
}"""
PORTABLE=r"""async ()=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const u=globalThis.__WINFISH_PORTABLE_AUDIO__.scriptUrl;
 const before=await (await fetch(u)).text();
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
 const after=await fetch(u).then(r=>r.text(),()=>null);
 check(after===before,'persisted pagehide revoked embedded decoder');
 window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));
 const revoked=await fetch(u).then(()=>false,()=>true);
 check(revoked,'terminal pagehide did not revoke embedded decoder');
 return {persistedRetained:true,terminalRevoked:true,syntheticPagehide:true,scriptBytes:before.length};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 for k in ("winfish","poplib","html","out"):p.add_argument("--"+k,type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium")
 p.add_argument("--parent-negative",action="store_true")
 p.add_argument("--local-only",action="store_true",help="Skip staged HTTP navigation; still run actual timeout in about:blank")
 a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 source=(a.poplib/"dist/resources/openmpt.js").read_text()
 glue=(a.poplib/"dist/assets/libopenmpt/libopenmpt.js").read_text()
 wasm=(a.poplib/"dist/assets/libopenmpt/libopenmpt.wasm").read_bytes()
 csp=re.search(r'CLIENT_CSP="([^"]+)"',(a.winfish/"scripts/stage-client.mjs").read_text()).group(1)
 results=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=browser.version
  async def record(name,fn):
   page=await browser.new_page();errors=[];external=[];warnings=[]
   page.on("pageerror",lambda e:errors.append(str(e)))
   page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
   try:
    result=await asyncio.wait_for(fn(page,external),timeout=40)
    result.update(case=name,status="passed")
   except Exception as e:result={"case":name,"status":"failed","reason":str(e)}
   result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
   if errors or external:result["status"]="failed"
   results.append(result);await page.close()
  async def deny(page,external):
   async def handler(route):
    external.append(route.request.url);await route.abort()
   await page.route("http://**/*",handler);await page.route("https://**/*",handler)
  async def embedded(page,external):
   await deny(page,external)
   return await page.evaluate(EMBEDDED,{"source":source,"glue":glue,"wasm":base64.b64encode(wasm).decode()})
  async def timeout(page,external):
   await deny(page,external)
   return await page.evaluate(TIMEOUT,{"source":source,"glue":glue,"wasm":base64.b64encode(wasm).decode()})
  async def remote(page,external,timeout_case):
   requests=[];script_count=0;wasm_count=0;release=asyncio.Event()
   async def handler(route):
    nonlocal script_count,wasm_count
    url=route.request.url
    if not url.startswith(ORIGIN+"/"):external.append(url);await route.abort();return
    path=url[len(ORIGIN):];requests.append(path)
    if path=="/":
     await route.fulfill(content_type="text/html",body=f'<meta http-equiv="Content-Security-Policy" content="{csp}"><body></body>')
    elif path=="/openmpt.js":await route.fulfill(content_type="text/javascript",body=source)
    elif path.endswith("/libopenmpt.js"):
     script_count+=1
     if timeout_case and script_count==1:
      await release.wait()
      try:await route.fulfill(content_type="text/javascript",body=glue)
      except Exception:pass
     else:
      if timeout_case:release.set()
      await route.fulfill(content_type="text/javascript",body=glue)
    elif path.endswith("/libopenmpt.wasm"):
     wasm_count+=1
     if not timeout_case and wasm_count==1:await route.fulfill(status=503,body="fixture unavailable")
     else:await route.fulfill(content_type="application/wasm",body=wasm)
    else:await route.fulfill(status=404,body="not found")
   await page.route("http://**/*",handler);await page.route("https://**/*",handler)
   try:
    await page.goto(ORIGIN+"/")
    result=await page.evaluate(REMOTE,{"timeoutCase":timeout_case})
    result.update(scriptRequests=script_count,wasmRequests=wasm_count,requests=requests,originalCsp=csp)
    assert script_count==2 and wasm_count==(1 if timeout_case else 2),result
    return result
   finally:release.set()
  async def portable(page,external):
   await deny(page,external)
   await page.set_content(a.html.read_text(),wait_until="domcontentloaded",timeout=20000)
   return await page.evaluate(PORTABLE)
  try:
   await record("embedded-invalid-wasm-retry",embedded)
   if not a.parent_negative:
    await record("real-timer-held-script-retry",timeout)
    if not a.local_only:
     await record("staged-http-503-retry",lambda page,ext:remote(page,ext,False))
     await record("real-script-load-timeout-retry",lambda page,ext:remote(page,ext,True))
   await record("portable-persisted-script-url",portable)
  finally:await browser.close()
 report={"chromium":version,"cases":results,
  "glueSha256":hashlib.sha256(glue.encode()).hexdigest(),"wasmSha256":hashlib.sha256(wasm).hexdigest(),
  "playerSha256":hashlib.sha256(source.encode()).hexdigest(),"htmlSha256":hashlib.sha256(a.html.read_bytes()).hexdigest(),
  "scope":"Actual Chromium runtime initialization, failure/retry and real malloc/free; local route fixtures, held-script fault injection, synthetic pagehide; no original MO3 or actual audio playback claim","localOnly":a.local_only}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 print(json.dumps(report,indent=2));return 0 if all(x["status"]=="passed" for x in results) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=100)))
