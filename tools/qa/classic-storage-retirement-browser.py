#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Classic client with deterministic storage and AudioContext faults.
Synthetic assets, synthetic profile click for the active-game boundary;
no commercial assets, real browser unload or GPU claims.
"""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name("classic-boot-close-browser.py")))["SETUP"]
STORAGE=r"""()=>{
 const map=new Map(),writes=[];
 const state={map,writes,mode:'none',failed:false};
 const selected='winfish-web:selected-profile:v1',alice='winfish-web:classic:v1:Alice';
 const storage={
  get length(){return map.size;},key:i=>[...map.keys()][i]??null,
  getItem:k=>map.get(String(k))??null,
  setItem(k,v){k=String(k);v=String(v);writes.push(['set',k]);
   if(state.mode!=='none'&&k===selected){state.failed=true;throw Error('fixture selection denied');}
   if(state.mode==='uncertain'&&state.failed&&k===alice)throw Error('fixture restore denied');
   map.set(k,v);
  },
  removeItem(k){k=String(k);writes.push(['remove',k]);map.delete(k);}
 };
 Object.defineProperty(window,'localStorage',{configurable:true,value:storage});
 globalThis.__storageTest=state;
}"""
AUDIO=r"""({mode})=>{
 const Real=globalThis.AudioContext;
 const records=[];globalThis.__closeTest={records,mode};
 globalThis.AudioContext=function(...args){
  const ctx=new Real(...args),record={ctx,called:0,release:null,start:null};records.push(record);
  const close=ctx.close.bind(ctx);
  ctx.close=()=>{
   record.called++;record.start=performance.now();
   if(mode==='slow')return new Promise(resolve=>record.release=resolve).then(()=>close());
   return close().then(()=>{throw Error('fixture audio close rejected after native close');});
  };
  return ctx;
 };
}"""
STORAGE_CHECK=r"""async ()=>{
 const $=id=>document.getElementById(id),t=__storageTest,check=(v,m)=>{if(!v)throw Error(m);};
 const key='winfish-web:classic:v1:Alice',bob='winfish-web:classic:v1:Bob',selected='winfish-web:selected-profile:v1';
 const original=document.querySelector('#game canvas');
 check(original&&t.map.has(key),'profile not booted');
 $('profile-list').value='Alice';$('profile-new-name').value='Bob';
 t.mode='verified';t.failed=false;
 $('profile-rename').dispatchEvent(new Event('click'));
 const verified={canvas:document.querySelector('#game canvas')===original,profile:t.map.has(key),bob:t.map.has(bob),
  selected:t.map.get(selected),error:$('profile-status').textContent};
 check(verified.canvas&&verified.profile&&!verified.bob&&verified.selected==='Alice','verified rollback did not preserve session');
 check(verified.error.includes('fixture selection denied')&&!verified.error.includes('rollback failed'),'incorrect rollback diagnosis');
 t.mode='uncertain';t.failed=false;
 $('profile-rename').dispatchEvent(new Event('click'));
 const wait=async(fn,message)=>{for(let i=0;i<500;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error(message);};
 await wait(()=>original.width===0,'uncertain session not retired');
 const uncertain={canvas:document.querySelectorAll('#game canvas').length,profile:t.map.has(key),bob:t.map.has(bob),
  bootDisabled:$('boot').disabled,createDisabled:$('profile-create').disabled,
  warning:$('storage-fault')?.textContent??''};
 check(uncertain.canvas===0&&!uncertain.profile&&!uncertain.bob&&uncertain.bootDisabled&&uncertain.createDisabled,'uncertain storage did not block session');
 check(uncertain.warning.includes('Storage recovery could not be verified'),'missing persistent warning');
 t.mode='none';const before=t.writes.length;
 $('profile-new-name').value='Carol';$('profile-create').dispatchEvent(new Event('click'));
 $('boot').dispatchEvent(new Event('click'));$('save-now').dispatchEvent(new Event('click'));
 await new Promise(r=>setTimeout(r,100));
 check(t.writes.length===before&&!t.map.has('winfish-web:classic:v1:Carol'),'write after storage quarantine');
 $('export-save').dispatchEvent(new Event('click'));
 check($('data-status').textContent.includes('Player not found'),'export fabricated missing profile');
 return {verified,uncertain,blockedWrites:t.writes.length-before,missingProfileExportRejected:true,syntheticProfileClicks:true};
}"""
CLOSE_CHECK=r"""async ()=>{
 const $=id=>document.getElementById(id),t=__closeTest,check=(v,m)=>{if(!v)throw Error(m);};
 const wait=async(fn,message,limit=1500)=>{for(let i=0;i<limit;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error(message);};
 const r=t.records[0],canvas=t.canvas;
 check(r&&canvas,'missing real context or canvas');
 // Real button interaction is driven by the browser harness before entry.
 await wait(()=>r.called===1,'close not called');
 const pending={disabled:$('boot').disabled,status:$('session-status')?.textContent??'',canvases:document.querySelectorAll('#game canvas').length};
 check(pending.disabled&&pending.canvases===0,'pending restart gate open');
 let slowMs=null;
 if(t.mode==='slow'){
  check(pending.status.includes('Closing the previous game'),'pending status missing');
  await wait(()=>$('session-status').textContent.includes('taking longer'),'slow status missing');
  slowMs=performance.now()-r.start;
  check(slowMs>=9500&&$('boot').disabled&&r.ctx.state!=='closed','slow status unlocked prematurely');
  $('boot').dispatchEvent(new Event('click'));check(t.records.length===1,'new context while slow');
  r.release();
 }
 await wait(()=>t.mode==='slow'?!$('boot').disabled:$('session-status').textContent.includes('Reload the page before loading another game'),'retirement gate did not reach its expected terminal state');
 check(canvas===null||canvas.width===0,'renderer not destroyed');
 check(r.ctx.state==='closed'&&r.called===1,'context close mismatch');
 const finalStatus=$('session-status')?.textContent??'';
 if(t.mode==='slow')check(finalStatus==='','slow status not cleared');
 else check(finalStatus.includes('Reload the page before loading another game'),'missing close failure block');
 return {pending,slowMs,finalStatus,closed:r.ctx.state==='closed',closeCalls:r.called,bootDisabled:$('boot').disabled};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=b.version
  try:
   for mode in ["storage-rollback","slow-close","rejected-close"]:
    page=await b.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    try:
     if mode=="storage-rollback":await page.evaluate(STORAGE)
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     if mode!="storage-rollback":await page.evaluate(AUDIO,{"mode":"slow" if mode=="slow-close" else "reject"})
     await page.evaluate(SETUP,{"block":"never.png"})
     await page.locator("#name").fill("Alice")
     await page.locator("#boot").click()
     await page.wait_for_function("document.getElementById('setup').hidden && !document.getElementById('boot').disabled && document.querySelector('#game canvas')",timeout=15000)
     if mode=="storage-rollback":result=await page.evaluate(STORAGE_CHECK)
     else:
      # Capture old canvas before removing it. Rejected-close is allowed
      # to settle immediately; use the same real back button and check
      # the observable final state rather than require pending UI linger.
      await page.evaluate("__closeTest.canvas=document.querySelector('#game canvas')")
      await page.locator("#back-setup").click()
      if mode=="slow-close":
       result=await page.evaluate(CLOSE_CHECK)
       assert await page.evaluate("__closeTest.canvas.width===0")
      else:
       await page.wait_for_function("document.getElementById('boot').disabled && __closeTest.records[0].ctx.state==='closed' && document.getElementById('session-status').textContent.includes('Reload the page before loading another game')",timeout=5000)
       result=await page.evaluate("""()=>{
        const r=__closeTest.records[0];return {closed:r.ctx.state==='closed',closeCalls:r.called,canvasDestroyed:__closeTest.canvas.width===0,
        finalStatus:document.getElementById('session-status').textContent,bootDisabled:document.getElementById('boot').disabled};
       }""")
       assert result["closed"] and result["closeCalls"]==1 and result["canvasDestroyed"] and result["bootDisabled"] and "Reload the page before loading another game" in result["finalStatus"],result
     result.update(status="passed")
    except Exception as e:result={"status":"failed","reason":str(e)}
    result.update(mode=mode,pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
  "scope":"Real portable UI, controlled Storage and real AudioContext with injected close boundary; synthetic assets/profile clicks; no original assets or GPU"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 print(json.dumps(report,indent=2));return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=100)))
