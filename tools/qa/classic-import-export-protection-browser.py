#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual standalone UI, injected Storage and Android bridge substitute.
No physical Android chooser, native lock, or disk durability claim."""
import argparse,asyncio,hashlib,json,pathlib,traceback
from playwright.async_api import async_playwright
P=pathlib.Path
PROFILE="winfish-web:classic:v1:Alice"
SELECTED="winfish-web:selected-profile:v1"
TRIAL="winfish-web:time-trial-scores:v1"
MARKER="winfish-web:save-recovery:v1"
FIXTURE=r"""seed=>{
 const map=new Map(Object.entries(seed)),writes=[],native=[];
 const raw={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,
 setItem(k,v){writes.push(['set',String(k)]);map.set(String(k),String(v));},removeItem(k){writes.push(['remove',String(k)]);map.delete(String(k));}};
 Object.defineProperty(window,'localStorage',{configurable:true,value:raw});
 Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
 globalThis.__protectionQA={raw,map,writes,native};
}"""
def profile(shells=642):
 return {"version":1,"name":"Alice","tank":1,"level":1,"shells":shells,"finishedGame":False,"unlockedPets":[]}
def backup():
 return {"format":"winfish-web-checkpoint","version":1,"profile":profile(200),
         "timeTrialRecords":[[],[],[],[]],"challengeRecords":[[],[],[],[]]}
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]);version=browser.version
  try:
   for mode in (["cancel-confirm"] if a.parent_negative else ["cancel-confirm","stale-profile","stale-leaderboard","unreadable-target","large-recovery"]):
    page=await browser.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    result={"mode":mode}
    try:
     seed={PROFILE:json.dumps(profile()),SELECTED:"Alice"}
     if mode=="unreadable-target":seed[PROFILE]="broken JSON"
     if mode=="large-recovery":seed[MARKER]="中"*400000
     await page.evaluate(FIXTURE,seed)
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     if mode=="large-recovery":
      await page.evaluate("""()=>{
       window.WinFishNative={saveRecoveryData(id,name,text){__protectionQA.native.push({id,name,text});},saveBackup(){throw Error('legacy export path');}};
      }""")
      await page.locator("#recovery-tools summary").click()
      await page.locator("#export-recovery-journal").click()
      received=await page.evaluate("""()=>{const q=__protectionQA.native[0];return q?{id:q.id,name:q.name,bytes:new TextEncoder().encode(q.text).length,exact:JSON.parse(q.text).value===__protectionQA.raw.getItem('winfish-web:save-recovery:v1')}:null;}""")
      assert received and received["bytes"]>1048576 and received["exact"]
      await page.evaluate("""()=>{window.dispatchEvent(new CustomEvent('winfish-recovery-result',{detail:{id:'old-id',status:'saved'}}));window.dispatchEvent(new Event('winfish-backup-saved'));}""")
      await page.locator("#export-recovery-report").click()
      assert await page.evaluate("__protectionQA.native.length")==1
      assert "previous file export" in (await page.locator("#recovery-export-status").text_content())
      await page.evaluate("""()=>window.dispatchEvent(new CustomEvent('winfish-recovery-result',{detail:{id:__protectionQA.native[0].id,status:'failed'}}))""")
      assert "destination file may be incomplete" in (await page.locator("#recovery-export-status").text_content())
      await page.locator("#export-recovery-journal").click()
      assert await page.evaluate("__protectionQA.native.length===2&&__protectionQA.native[0].id!==__protectionQA.native[1].id")
      await page.evaluate("""()=>window.dispatchEvent(new CustomEvent('winfish-recovery-result',{detail:{id:__protectionQA.native[1].id,status:'saved'}}))""")
      assert "Recovery file exported" in (await page.locator("#recovery-export-status").text_content())
      assert await page.evaluate("__protectionQA.writes.length")==0
      result.update(bytes=received["bytes"],exactRaw=True,staleEventsIgnored=True,failedFileWarning=True,storageWrites=0)
     else:
      # File input is driven by the real Playwright file chooser path.
      await page.locator("#import-save").evaluate("(el)=>{const d=el.closest('details');if(d)d.open=true;}")
      await page.locator("#import-save").set_input_files({"name":"fixture-save.json","mimeType":"application/json","buffer":json.dumps(backup()).encode()})
      await page.wait_for_function("!document.getElementById('apply-save').disabled",timeout=5000)
      preview=await page.locator("#save-preview").text_content()
      if mode=="unreadable-target":assert "Destination: unreadable player" in preview
      elif not a.parent_negative:assert "Destination: existing Tank 1-1, 642 shells" in preview
      # Use real JS confirm handling. The parent applies without asking.
      dialogs=[];accept=[False]
      async def dialog(d):
       dialogs.append(d.message)
       if accept[0]:await d.accept()
       else:await d.dismiss()
      page.on("dialog",dialog)
      if mode in ("stale-profile","stale-leaderboard"):
       if mode=="stale-profile":await page.evaluate("({k,v})=>__protectionQA.map.set(k,v)",{"k":PROFILE,"v":json.dumps(profile(999))})
       else:await page.evaluate("(k)=>__protectionQA.map.set(k,'[[],[],[],[]]')",TRIAL)
       count=await page.evaluate("__protectionQA.writes.length")
       await page.locator("#apply-save").click()
       status=await page.locator("#data-status").text_content()
       assert "Saved data changed after preview" in status,status
       assert await page.locator("#apply-save").is_disabled()
       assert await page.evaluate("__protectionQA.writes.length")==count
       expected=999 if mode=="stale-profile" else 642
       assert await page.evaluate("(k)=>JSON.parse(__protectionQA.raw.getItem(k)).shells",PROFILE)==expected
       result.update(stalePreviewRejected=True,storageWrites=0,profileShells=expected)
      else:
       await page.locator("#apply-save").click()
       expected=seed[PROFILE]
       assert await page.evaluate("(k)=>__protectionQA.raw.getItem(k)",PROFILE)==expected,"cancelled overwrite replaced existing profile"
       assert len(dialogs)==1 and await page.evaluate("__protectionQA.writes.length")==0,"overwrite confirmation missing"
       accept[0]=True
       await page.locator("#apply-save").click()
       assert await page.evaluate("(k)=>JSON.parse(__protectionQA.raw.getItem(k)).shells",PROFILE)==200
       assert await page.locator("#apply-save").is_disabled()
       assert await page.evaluate("(k)=>__protectionQA.raw.getItem(k)",MARKER) is None
       result.update(cancelPreserved=True,explicitConfirmImported=True,dialogs=len(dialogs),unreadableWarning=mode=="unreadable-target")
     result["status"]="passed"
    except Exception as error:result.update(status="failed",reason=str(error),trace=traceback.format_exc())
    result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await browser.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,
 "scope":"Actual portable UI with synthetic Storage and bridge. No real Android file chooser or disk failure."}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=90)))
