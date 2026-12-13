#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual portable UI audio ownership. Synthetic local files and controlled
faults; no commercial music assets, audible output or real process unload.
"""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name("classic-boot-close-browser.py")))["SETUP"]
SETUP=SETUP.replace("async ({block})=>","async ({block,native})=>").replace(
 " const native=globalThis.createImageBitmap,reads=[],finished=[];",
 """ if(native)for(const name of ['insaniq2','alien','lullaby'])file([new Uint8Array([77,79,51,0])],'music/'+name+'.mo3','application/octet-stream');
 const nativeDecode=globalThis.createImageBitmap,reads=[],finished=[];""").replace(
 "await native(f,...args)","await nativeDecode(f,...args)").replace(
 "globalThis.createImageBitmap=native}","globalThis.createImageBitmap=nativeDecode}")
INSTRUMENT=r"""({mode})=>{
 const Real=globalThis.AudioContext,records=[],events=[];
 globalThis.__audioOwner={records,events,mode,attempts:0};
 const report=globalThis.__audioOwner;
 globalThis.AudioContext=function(...args){
  report.attempts++;
  if(mode==='constructor-failure')throw Error('fixture AudioContext unavailable');
  const context=new Real(...args);
  const entry={context,closeCalls:0,resumeCalls:0,masterDisconnects:0,createdGains:0};
  records.push(entry);
  const close=context.close.bind(context),resume=context.resume.bind(context),create=context.createGain.bind(context);
  context.close=()=>{entry.closeCalls++;events.push('close');return close();};
  context.resume=()=>{entry.resumeCalls++;return resume();};
  context.createGain=()=>{
   const gain=create(),n=++entry.createdGains,disconnect=gain.disconnect.bind(gain);
   if(n===1){
    gain.disconnect=(...a)=>{entry.masterDisconnects++;events.push('master-disconnect');return disconnect(...a);};
    if(mode==='gain-failure')gain.connect=()=>{throw Error('fixture master connection failure');};
   }
   return gain;
  };
  return context;
 };
 // Actual decoder rejects these deliberately invalid bytes; no music played.
 if(mode==='runtime-failure')globalThis.__WINFISH_PORTABLE_AUDIO__.wasmBytes=new Uint8Array([1,2,3,4]);
}"""
VERIFY=r"""async ()=>{
 const t=globalThis.__bootCloseTest,a=globalThis.__audioOwner;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const wait=async(fn,msg)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error(msg);};
 const r=a.records[0],failure=a.mode==='gain-failure',noContext=a.mode==='constructor-failure';
 if(failure)await wait(()=>r.context.state==='closed','orphan context not closed');
 const before={canvas:document.querySelectorAll('#game canvas').length,attempts:a.attempts,contexts:a.records.length,
  closeCalls:r?.closeCalls??0,masterDisconnects:r?.masterDisconnects??0,resumeCalls:r?.resumeCalls??0,state:r?.context.state??null};
 check(before.canvas===1&&before.attempts===1,'game did not reach resource loading');
 if(noContext)check(before.contexts===0,'unexpected context after construction failure');
 else if(failure)check(before.closeCalls===1&&before.masterDisconnects===1,'failed master leaked');
 else check(before.closeCalls===0&&before.masterDisconnects===0,'live mixer lost context');
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
 check((r?.closeCalls??0)===before.closeCalls,'persisted event closed context');
 window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));
 check(document.querySelectorAll('#game canvas').length===0,'terminal event did not detach game');
 check((r?.closeCalls??0)===before.closeCalls,'closed before resource drain');
 t.release();
 await wait(()=>t.finished.includes(t.block),'decode did not settle');
 if(r)await wait(()=>r.context.state==='closed','context did not close');
 await new Promise(r=>setTimeout(r,80));
 const after={canvas:document.querySelectorAll('#game canvas').length,closeCalls:r?.closeCalls??0,masterDisconnects:r?.masterDisconnects??0,
  state:r?.context.state??null,iframes:document.querySelectorAll('iframe').length};
 check(after.canvas===0,'late canvas resurrection');
 if(!noContext)check(after.closeCalls===1&&after.masterDisconnects===1,'close/disconnect was not exactly once');
 if(a.mode==='runtime-failure')check(after.iframes===0,'failed WASM runtime frame remained');
 t.restore();
 return {before,after,events:a.events,syntheticPagehide:true,decodeFinished:true};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=b.version
  try:
   modes=["constructor-failure","gain-failure"] if a.parent_negative else ["normal","constructor-failure","gain-failure","runtime-failure"]
   for mode in modes:
    page=await b.new_page();errors=[];requests=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:requests.append(r.url))
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    try:
     await page.set_content(raw.decode("utf-8"),wait_until="domcontentloaded",timeout=20000)
     await page.evaluate(INSTRUMENT,{"mode":mode})
     await page.evaluate(SETUP,{"block":"TITLEPAGE.png","native":mode=="runtime-failure"})
     await page.locator("#boot").click()
     await page.wait_for_function("window.__bootCloseTest.reads.includes(window.__bootCloseTest.block)",timeout=5000)
     result=await page.evaluate(VERIFY);result["status"]="passed"
    except Exception as error:result={"status":"failed","reason":str(error)}
    result.update({"mode":mode,"pageErrors":errors,"networkRequests":[u for u in requests if u.startswith(("http:","https:"))],"consoleWarnings":warnings})
    if errors or result["networkRequests"]:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"cases":cases,"htmlSha256":hashlib.sha256(raw).hexdigest(),"scope":"Actual portable UI, real AudioContext plus injected construction/connect/WASM faults and synthetic pagehide; synthetic assets only"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 print(json.dumps(report,indent=2));return 0 if all(c["status"]=="passed" for c in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=80)))
