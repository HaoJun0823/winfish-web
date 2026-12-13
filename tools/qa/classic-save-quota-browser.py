#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual standalone Classic UI with a controlled quota-bound Storage.
No actual disk exhaustion, native same-origin lock or crash claim."""
import argparse,asyncio,hashlib,json,pathlib,traceback
from playwright.async_api import async_playwright
P=pathlib.Path
FIXTURE=r"""({seed})=>{
 const map=new Map(Object.entries(seed)),writes=[];
 const size=()=>[...map].reduce((n,[k,v])=>n+k.length+v.length,0);
 const state={map,writes,limit:size()};
 const raw={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,
 setItem(k,v){
  k=String(k);v=String(v);writes.push(['set',k]);const old=map.get(k);
  if(size()-(old===undefined?0:k.length+old.length)+k.length+v.length>state.limit)throw new DOMException('Fixture quota exhausted','QuotaExceededError');
  map.set(k,v);
 },removeItem(k){writes.push(['remove',String(k)]);map.delete(String(k));}};
 Object.defineProperty(window,'localStorage',{configurable:true,value:raw});
 Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
 globalThis.__quotaQA={...state,raw,usage:size};
 // Capture exported Blob bytes without relying on filesystem downloads.
 const create=URL.createObjectURL.bind(URL);
 URL.createObjectURL=blob=>{if(blob.type==='application/json')globalThis.__quotaQA.backup=blob;return create(blob);};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 key="winfish-web:save-recovery:v1";alice="winfish-web:classic:v1:Alice";carol="winfish-web:classic:v1:Carol";selected="winfish-web:selected-profile:v1"
 before=json.dumps({"version":1,"name":"Alice","tank":1,"level":1,"shells":642,"finishedGame":False,"unlockedPets":[]},separators=(",",":"))
 after=json.dumps({**json.loads(before),"name":"Carol"},separators=(",",":"))
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=b.version
  try:
   for mode in ["full-startup","full-restore","quota-retry"]:
    page=await b.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None);page.on("dialog",lambda d:d.accept())
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    result={"mode":mode}
    try:
     if mode=="full-startup":seed={alice:before,selected:"Alice"}
     elif mode=="full-restore":seed={carol:after,selected:"Carol",key:json.dumps({"version":1,"entries":[[carol,None,after],[alice,before,None],[selected,"Alice","Carol"]]})}
     else:seed={alice:before,selected:"Alice","fixture-unrelated":"X"*8192,key:json.dumps({"version":1,"entries":[[alice,before+" "*4096,before]]})}
     await page.evaluate(FIXTURE,{"seed":seed})
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     assert await page.locator("#storage-notice").is_hidden(),"readable full storage incorrectly replaced by transient storage"
     assert await page.evaluate("__quotaQA.writes.length") == 0,"startup mutated storage"
     if mode=="full-startup":
      assert await page.locator("#name").input_value()=="Alice","existing player disappeared"
      await page.evaluate("document.getElementById('export-save').dispatchEvent(new Event('click'))")
      backup=await page.evaluate("async()=>JSON.parse(await __quotaQA.backup.text())")
      assert backup["profile"]["shells"]==642 and backup["profile"]["name"]=="Alice"
      await page.locator("#profile-rename").evaluate("(el)=>el.closest('details').open=true")
      await page.locator("#profile-list").select_option("Alice")
      await page.locator("#profile-new-name").fill("Carol")
      await page.locator("#profile-rename").click(timeout=5000)
      status=await page.locator("#profile-status").text_content()
      assert "Not enough storage space" in status,repr(status)
      assert await page.evaluate("({alice,key,carol,before})=>__quotaQA.raw.getItem(alice)===before&&__quotaQA.raw.getItem(key)===null&&__quotaQA.raw.getItem(carol)===null",{"alice":alice,"key":key,"carol":carol,"before":before})
      result.update(existingProfileVisible=True,backupShells=642,failedRenamePreserved=True)
     else:
      assert await page.locator("#profile-create").is_disabled()
      assert not await page.locator("#recovery-restore").is_disabled()
      await page.locator("#recovery-restore").click(timeout=5000)
      if mode=="quota-retry":
       assert "Not enough storage space to restore" in await page.locator("#storage-fault").inner_text()
       assert await page.evaluate("(k)=>!!__quotaQA.raw.getItem(k)",key)
       assert await page.locator("#profile-create").is_disabled()
       await page.evaluate("__quotaQA.raw.removeItem('fixture-unrelated')")
       await page.locator("#recovery-restore").click(timeout=5000)
      want=before+" "*4096 if mode=="quota-retry" else before
      assert await page.evaluate("({alice,key,carol,want})=>__quotaQA.raw.getItem(alice)===want&&__quotaQA.raw.getItem(key)===null&&__quotaQA.raw.getItem(carol)===null",{"alice":alice,"key":key,"carol":carol,"want":want})
      assert not await page.locator("#profile-create").is_disabled()
      result.update(exactRestore=True,journalCleared=True,quotaFailureRetained=mode=="quota-retry")
     result["status"]="passed"
    except Exception as error:result.update(status="failed",reason=str(error),trace=traceback.format_exc())
    result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
  "scope":"Actual standalone UI with capacity-limited injected Storage. Not native disk quota or crash testing."}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=80)))
