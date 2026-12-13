#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Classic client restart, with controlled AudioContext.close delay.
All assets are synthetic. No navigation, commercial assets or GPU claim.
"""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name("classic-boot-close-browser.py")))["SETUP"]
INSTRUMENT=r"""()=>{
 const Real=globalThis.AudioContext,records=[],events=[];
 globalThis.__retirementTest={records,events};
 globalThis.AudioContext=function(...args){
  const context=new Real(...args),index=records.length;
  const entry={context,closeCalls:0,resumeCalls:0,activation:navigator.userActivation.isActive,release:null};
  records.push(entry);events.push('create-'+index);
  const close=context.close.bind(context),resume=context.resume.bind(context);
  context.resume=()=>{entry.resumeCalls++;return resume();};
  context.close=()=>{
   entry.closeCalls++;events.push('close-start-'+index);
   const wait=index===0?new Promise(resolve=>entry.release=resolve):Promise.resolve();
   return wait.then(()=>close()).then(()=>{events.push('close-end-'+index);});
  };
  return context;
 };
}"""
SNAPSHOT=r"""()=>{
 const t=globalThis.__retirementTest;
 return {bootDisabled:document.getElementById('boot').disabled,setupHidden:document.getElementById('setup').hidden,
  canvases:document.querySelectorAll('#game canvas').length,
  records:t.records.map(({context,closeCalls,resumeCalls,activation})=>({state:context.state,closeCalls,resumeCalls,activation})),
  events:t.events.slice()};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true")
 a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False);raw=a.html.read_bytes();cases=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=browser.version
  try:
   for mode in (["normal-switch"] if a.parent_negative else ["normal-switch","blank-frame-fault","exit-during-retirement"]):
    page=await browser.new_page();errors=[];external=[];warnings=[];result={"mode":mode}
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    try:
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     await page.evaluate(INSTRUMENT)
     await page.evaluate(SETUP,{"block":"never.png"})
     await page.locator("#boot").click()
     await page.wait_for_function("document.getElementById('setup').hidden && !document.getElementById('boot').disabled && document.querySelector('#game canvas')",timeout=15000)
     result["before"]=await page.evaluate(SNAPSHOT)
     await page.evaluate("""({fault})=>{
      const t=__retirementTest;t.oldCanvas=document.querySelector('#game canvas');
      if(fault)document.getElementById('back-setup').addEventListener('click',()=>{
       const c=t.oldCanvas.getContext('2d');c.fillRect=()=>{throw Error('fixture blank frame failed');};
      },{capture:true,once:true});
     }""",{"fault":mode=="blank-frame-fault"})
     await page.locator("#back-setup").click()
     await page.wait_for_function("__retirementTest.records[0].closeCalls===1",timeout=4000)
     result["pending"]=await page.evaluate(SNAPSHOT)
     assert result["pending"]["bootDisabled"],"restart enabled while old context closing"
     assert result["pending"]["canvases"]==0 and not result["pending"]["setupHidden"],"old canvas still published"
     assert result["pending"]["records"][0]["state"]!="closed"
     # Bypass native button disabled handling; the boot handler itself
     # must reject a stale/synthetic request during retirement.
     await page.evaluate("document.getElementById('boot').dispatchEvent(new Event('click'))")
     await page.wait_for_timeout(80)
     assert len((await page.evaluate(SNAPSHOT))["records"])==1,"overlapping contexts"
     if mode=="exit-during-retirement":
      await page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}))")
     await page.evaluate("__retirementTest.records[0].release()")
     await page.wait_for_function("__retirementTest.records[0].context.state==='closed' && __retirementTest.oldCanvas.width===0",timeout=5000)
     if mode=="exit-during-retirement":
      await page.evaluate("document.getElementById('boot').dispatchEvent(new Event('click'))")
      await page.wait_for_timeout(80)
      result["after"]=await page.evaluate(SNAPSHOT)
      assert len(result["after"]["records"])==1 and result["after"]["canvases"]==0 and result["after"]["bootDisabled"]
     else:
      await page.wait_for_function("!document.getElementById('boot').disabled",timeout=5000)
      result["drained"]=await page.evaluate(SNAPSHOT)
      assert len(result["drained"]["records"])==1,"automatic restart consumed user activation"
      await page.locator("#boot").click()
      await page.wait_for_function("document.getElementById('setup').hidden && !document.getElementById('boot').disabled && __retirementTest.records.length===2",timeout=15000)
      result["restarted"]=await page.evaluate(SNAPSHOT)
      assert all(r["activation"] for r in result["restarted"]["records"]),"audio constructed outside user gesture"
      assert result["restarted"]["events"][:4]==["create-0","close-start-0","close-end-0","create-1"]
      stale=await page.evaluate("""()=>{
       const t=__retirementTest,before=t.records[1].resumeCalls;
       const allowed=t.oldCanvas.dispatchEvent(new MouseEvent('contextmenu',{cancelable:true}));
       t.oldCanvas.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:5,buttons:1}));
       return {contextMenuAllowed:allowed,resumes:t.records[1].resumeCalls-before};
      }""")
      result["staleInput"]=stale
      assert stale=={"contextMenuAllowed":True,"resumes":0},"detached canvas affected new session"
      await page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}))")
      await page.wait_for_function("__retirementTest.records[1].context.state==='closed'",timeout=5000)
      result["after"]=await page.evaluate(SNAPSHOT)
      assert result["after"]["canvases"]==0 and all(r["closeCalls"]==1 and r["state"]=="closed" for r in result["after"]["records"])
     if mode=="blank-frame-fault":assert any("fixture blank frame failed" in m for m in warnings),"fault not reached"
     result["status"]="passed"
    except Exception as e:result.update(status="failed",reason=str(e))
    result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await browser.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
  "scope":"Actual standalone Classic boot, real AudioContext, held close boundary, synthetic pagehide and optional blank-frame fault; no commercial assets"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 print(json.dumps(report,indent=2));return 0 if all(c["status"]=="passed" for c in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=110)))
