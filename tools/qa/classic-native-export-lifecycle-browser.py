#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real standalone client with injected Storage and native bridge.
No Android device, OS document picker, or actual BFCache claim."""
import argparse,asyncio,hashlib,json,pathlib,traceback
from playwright.async_api import async_playwright
P=pathlib.Path
KEY="winfish-web:classic:v1:Alice"
MARKER="winfish-web:save-recovery:v1"
FIXTURE=r"""seed=>{
 const map=new Map(Object.entries(seed)),writes=[],native=[];
 const raw={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,
 setItem(k,v){writes.push(['set',String(k)]);map.set(String(k),String(v));},removeItem(k){writes.push(['remove',String(k)]);map.delete(String(k));}};
 Object.defineProperty(window,'localStorage',{configurable:true,value:raw});
 Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
 globalThis.__fileQA={map,writes,native,raw};
 window.WinFishNative={
  saveBackupRequest(id,name,text){native.push({id,name,text,channel:'backup'});},
  saveRecoveryData(id,name,text){native.push({id,name,text,channel:'recovery'});},
  saveBackup(name,text){native.push({name,text,channel:'legacy'});}
 };
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 profile={"version":1,"name":"Alice","tank":1,"level":1,"shells":642,"finishedGame":False,"unlockedPets":[]}
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]);version=b.version
  try:
   for mode in (["correlated-backup"] if a.parent_negative else ["correlated-backup","synchronous-result","persisted-pagehide","terminal-pagehide","cross-host-wire"]):
    page=await b.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    result={"mode":mode}
    try:
     seed={KEY:json.dumps(profile),"winfish-web:selected-profile:v1":"Alice"}
     if mode=="cross-host-wire":
      before=json.dumps(profile,ensure_ascii=False);after=json.dumps({**profile,"shells":999},ensure_ascii=False)
      seed[KEY]=after
      seed[MARKER]=json.dumps({"version":1,"entries":[[KEY,before,after]]})
      seed["winfish-web:classic:v1:Unreadable"]="中"*400000+"🐠"
     await page.evaluate(FIXTURE,seed)
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     if mode=="cross-host-wire":
      await page.locator("#recovery-tools summary").click()
      await page.locator("#export-recovery-report").click()
      report=await page.evaluate("__fileQA.native[0]")
      assert report["channel"]=="recovery" and report["name"]=="winfish-recovery-diagnostic-save.json"
      raw_report=report["text"].encode("utf-8")
      assert len(raw_report)>1048576
      doc=json.loads(report["text"])
      assert doc["consistency"]=="observed-stable" and doc["journal"]["status"]=="complete-after"
      assert any(e.get("value")==seed["winfish-web:classic:v1:Unreadable"] for e in doc["entries"])
      (a.out/"bridge-diagnostic.json").write_bytes(raw_report)
      await page.evaluate("id=>window.dispatchEvent(new CustomEvent('winfish-recovery-result',{detail:{id,status:'saved'}}))",report["id"])
      await page.locator("#export-recovery-journal").click()
      marker=await page.evaluate("__fileQA.native[1]")
      assert json.loads(marker["text"])["value"]==seed[MARKER]
      (a.out/"bridge-journal.json").write_bytes(marker["text"].encode("utf-8"))
      assert await page.evaluate("__fileQA.writes.length")==0
      result.update(status="passed",diagnosticBytes=len(raw_report),rawExact=True,storageWrites=0)
     else:
      await page.locator("#export-save").evaluate("(el)=>{const d=el.closest('details');if(d)d.open=true;}")
      if mode=="synchronous-result":
       await page.evaluate("""()=>{window.WinFishNative.saveBackupRequest=(id,name,text)=>{
        __fileQA.native.push({id,name,text,channel:'backup'});
        window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id,status:'cancelled'}}));
       };}""")
      await page.locator("#export-save").click(timeout=5000)
      q=await page.evaluate("__fileQA.native.map(({id,channel,name})=>({id,channel,name}))")
      assert len(q)==1 and q[0]["channel"]=="backup" and q[0].get("id"),"ordinary backup used uncorrelated legacy bridge"
      first=q[0]["id"]
      assert await page.evaluate("JSON.parse(__fileQA.native[0].text).profile.shells")==642
      if mode=="correlated-backup":
       (a.out/"bridge-backup.json").write_bytes((await page.evaluate("__fileQA.native[0].text")).encode("utf-8"))
       await page.evaluate("""id=>{
        window.dispatchEvent(new Event('winfish-backup-saved'));
        window.dispatchEvent(new CustomEvent('winfish-recovery-result',{detail:{id,status:'saved'}}));
        window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id:'old-id',status:'saved'}}));
       }""",first)
       await page.locator("#export-save").click()
       assert await page.evaluate("__fileQA.native.length")==1
       await page.evaluate("id=>window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id,status:'cancelled'}}))",first)
       assert "Backup export cancelled" in await page.locator("#data-status").text_content()
       await page.locator("#export-save").click()
       second=await page.evaluate("__fileQA.native[1].id");assert first!=second
       await page.evaluate("id=>window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id,status:'failed'}}))",first)
       assert "Choose where" in await page.locator("#data-status").text_content()
       await page.evaluate("id=>window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id,status:'saved'}}))",second)
       assert "Saved checkpoint exported" in await page.locator("#data-status").text_content()
       result.update(staleEventsIgnored=True,retryAfterCancel=True,uniqueIds=True)
      elif mode=="synchronous-result":
       assert "Backup export cancelled" in await page.locator("#data-status").text_content()
       await page.locator("#export-save").click();assert await page.evaluate("__fileQA.native.length")==2
       result.update(synchronousCompletionPreserved=True)
      else:
       persisted=mode=="persisted-pagehide"
       await page.evaluate("persisted=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted}))",persisted)
       before=await page.locator("#data-status").text_content()
       await page.evaluate("id=>window.dispatchEvent(new CustomEvent('winfish-export-result',{detail:{id,status:'saved'}}))",first)
       if persisted:
        assert "Saved checkpoint exported" in await page.locator("#data-status").text_content()
        await page.locator("#export-save").click();assert await page.evaluate("__fileQA.native.length")==2
       else:
        assert await page.locator("#data-status").text_content()==before
        await page.evaluate("document.getElementById('export-save').dispatchEvent(new Event('click'))")
        assert await page.evaluate("__fileQA.native.length")==1
       result.update(syntheticPagehide=True,persisted=persisted,correctResultScope=True)
      assert await page.evaluate("__fileQA.writes.length")==0
      result.update(status="passed",storageWrites=0)
    except Exception as error:result.update(status="failed",reason=str(error),trace=traceback.format_exc())
    result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
  "scope":"Actual portable UI, injected native bridge and Storage, synthetic pagehide; not Android or actual BFCache."}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=90)))
