#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real standalone UI with controlled persistent Storage and lock queue.
Works without same-origin navigation; not a native Web Locks test."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name("classic-boot-close-browser.py")))["SETUP"]
FIXTURE=r"""({seed,held})=>{
 const map=new Map(Object.entries(seed??{})),writes=[];
 const raw={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,
 setItem(k,v){writes.push(['set',String(k)]);map.set(String(k),String(v));},removeItem(k){writes.push(['remove',String(k)]);map.delete(String(k));}};
 Object.defineProperty(window,'localStorage',{configurable:true,value:raw});
 let grant;const gate=new Promise(r=>grant=r);
 if(held)Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(name,opts,callback)=>{await gate;return callback({name,mode:'exclusive'});}}});
 else Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
 globalThis.__saveQA={raw,map,writes,grant};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 key="winfish-web:save-recovery:v1";alice="winfish-web:classic:v1:Alice";bob="winfish-web:classic:v1:Bob";selected="winfish-web:selected-profile:v1"
 before=json.dumps({"version":1,"name":"Alice","tank":1,"level":1,"shells":200,"finishedGame":False,"unlockedPets":[]},separators=(",",":"))
 after=json.dumps({**json.loads(before),"name":"Bob"},separators=(",",":"))
 seed={bob:after,selected:"Alice",key:json.dumps({"version":1,"entries":[[bob,None,after],[alice,before,None],[selected,"Alice","Bob"]]})}
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=b.version
  try:
   for mode in (["waiting","recovery"] if a.parent_negative else ["waiting","recovery","newer-data","active-conflict"]):
    page=await b.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    page.on("dialog",lambda d:d.accept())
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    try:
     data=seed if mode=="recovery" else {**seed,alice:json.dumps({**json.loads(before),"shells":777})} if mode=="newer-data" else {}
     await page.evaluate(FIXTURE,{"seed":data,"held":mode=="waiting"})
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     if mode=="waiting":
      assert await page.locator("#profile-create").is_disabled(),"waiting writer could mutate saves"
      await page.evaluate("document.getElementById('profile-new-name').value='Alice';document.getElementById('profile-create').dispatchEvent(new Event('click'))")
      assert await page.evaluate("(k)=>__saveQA.raw.getItem(k)",alice) is None
      await page.evaluate("__saveQA.grant()")
      await page.wait_for_function("!document.getElementById('profile-create').disabled",timeout=5000)
      await page.locator("#profile-create").evaluate("(el)=>el.closest('details').open=true")
      await page.locator("#profile-create").click(timeout=5000)
      assert await page.evaluate("(k)=>!!__saveQA.raw.getItem(k)",alice)
      result={"blockedBeforeGrant":True,"createdAfterGrant":True,"journalCleared":await page.evaluate("(k)=>__saveQA.raw.getItem(k)===null",key)}
      assert result["journalCleared"]
     elif mode in ("recovery","newer-data"):
      assert await page.locator("#profile-create").is_disabled(),"journal did not block saved-game mutations"
      await page.locator("#recovery-keep").click()
      assert await page.evaluate("(k)=>!!__saveQA.raw.getItem(k)",key)
      await page.locator("#recovery-restore").click()
      if mode=="recovery":
       assert await page.evaluate("({alice,bob,before,key,selected})=>__saveQA.raw.getItem(alice)===before&&__saveQA.raw.getItem(bob)===null&&__saveQA.raw.getItem(key)===null&&__saveQA.raw.getItem(selected)==='Alice'",{"alice":alice,"bob":bob,"before":before,"key":key,"selected":selected})
       assert not await page.locator("#profile-create").is_disabled()
       result={"partialKeepRejected":True,"restoredExactBytes":True,"unblocked":True}
      else:
       assert await page.evaluate("({alice,key})=>JSON.parse(__saveQA.raw.getItem(alice)).shells===777&&!!__saveQA.raw.getItem(key)",{"alice":alice,"key":key})
       assert await page.locator("#profile-create").is_disabled()
       result={"newerBytesPreserved":True,"stillBlocked":True}
     else:
      await page.evaluate(SETUP,{"block":"never.png"})
      await page.locator("#name").fill("Alice");await page.locator("#boot").click()
      await page.wait_for_function("document.getElementById('setup').hidden&&!document.getElementById('boot').disabled&&document.querySelector('#game canvas')",timeout=15000)
      await page.evaluate("""k=>{
       const old=document.querySelector('#game canvas');__saveQA.canvas=old;
       const p=JSON.parse(__saveQA.raw.getItem(k));p.shells=9876;__saveQA.raw.setItem(k,JSON.stringify(p));
       window.dispatchEvent(new StorageEvent('storage',{key:k}));
      }""",alice)
      await page.wait_for_function("__saveQA.canvas.width===0 && document.getElementById('boot').disabled",timeout=5000)
      count=await page.evaluate("__saveQA.writes.length")
      await page.evaluate("document.getElementById('save-now').dispatchEvent(new Event('click'));document.getElementById('boot').dispatchEvent(new Event('click'))")
      assert await page.evaluate("(k)=>JSON.parse(__saveQA.raw.getItem(k)).shells===9876",alice)
      assert await page.evaluate("__saveQA.writes.length")==count
      result={"gameRetired":True,"newerBytesPreserved":True,"blockedWrites":0}
     result["status"]="passed"
    except Exception as e:result={"status":"failed","reason":str(e)}
    result.update(mode=mode,pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
 "scope":"Actual standalone UI, injected Storage/lock scheduling, synthetic storage event, no real cross-tab mutex or crash claim"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=90)))
