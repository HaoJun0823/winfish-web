#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual standalone UI; injected readable Storage and native bridge stub.
No disk corruption, actual Android chooser or native Web Locks claim."""
import argparse,asyncio,hashlib,json,pathlib,traceback
from playwright.async_api import async_playwright
P=pathlib.Path
FIXTURE=r"""({seed})=>{
 const map=new Map(Object.entries(seed)),writes=[],exports=[];
 const raw={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,
 setItem(k,v){writes.push(['set',String(k)]);map.set(String(k),String(v));},removeItem(k){writes.push(['remove',String(k)]);map.delete(String(k));}};
 Object.defineProperty(window,'localStorage',{configurable:true,value:raw});
 Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
 const create=URL.createObjectURL.bind(URL);
 URL.createObjectURL=blob=>{if(blob.type==='application/json')exports.push(blob);return create(blob);};
 globalThis.__diagnosticQA={map,writes,exports,raw,native:[]};
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");p.add_argument("--parent-negative",action="store_true");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 alice="winfish-web:classic:v1:Alice";bob="winfish-web:classic:v1:Bob";marker="winfish-web:save-recovery:v1"
 bad="not a profile\n<untrusted>";bad_marker='{"unfinished":"<x>\\n'
 before=json.dumps({"version":1,"name":"Alice","tank":1,"level":1,"shells":642,"finishedGame":False,"unlockedPets":[]},separators=(",",":"))
 after=json.dumps({**json.loads(before),"name":"Bob"},separators=(",",":"))
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]);version=b.version
  try:
   for mode in (["corrupt-selected"] if a.parent_negative else ["corrupt-selected","interrupted-transaction","native-export"]):
    page=await b.new_page(locale="en-US");errors=[];external=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http:","https:")) else None)
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    result={"mode":mode}
    try:
     seed={alice:bad,marker:bad_marker,"winfish-web:selected-profile:v1":"Alice","winfish-web:challenge-scores:v1":"bad records","unrelated-secret":"not for export"}
     if mode=="interrupted-transaction":seed={bob:after,marker:json.dumps({"version":1,"entries":[[alice,before,None],[bob,None,after],["winfish-web:selected-profile:v1","Alice","Bob"]]}),"winfish-web:selected-profile:v1":"Alice"}
     await page.evaluate(FIXTURE,{"seed":seed})
     await page.set_content(raw.decode(),wait_until="domcontentloaded",timeout=20000)
     if mode=="corrupt-selected":
      option=await page.locator("#profile-list option[value=Alice]").count()
      assert option==1,"corrupted selected profile prevented player list population"
      assert "unreadable save" in (await page.locator("#profile-list option[value=Alice]").text_content())
     assert await page.locator("#boot").is_disabled()
     assert await page.locator("#profile-create").is_disabled()
     await page.locator("#recovery-tools summary").click(timeout=5000)
     await page.locator("#inspect-saves").click(timeout=5000)
     assert not await page.locator("#recovery-diagnostic-details").is_hidden()
     if mode=="native-export":
      await page.evaluate("""()=>{window.WinFishNative={saveBackup(name,text){__diagnosticQA.native.push({name,text});}};}""")
      await page.locator("#export-recovery-journal").click()
      assert await page.evaluate("JSON.parse(__diagnosticQA.native[0].text).value")==bad_marker
      await page.locator("#export-recovery-report").click()
      assert await page.evaluate("__diagnosticQA.native.length")==1
      assert "previous file export" in (await page.locator("#recovery-export-status").text_content())
      await page.evaluate("window.dispatchEvent(new Event('winfish-backup-saved'))")
      assert "Recovery file exported" in (await page.locator("#recovery-export-status").text_content())
      await page.evaluate("(k)=>__diagnosticQA.map.set(k,'中'.repeat(400000))",marker)
      await page.locator("#export-recovery-journal").click()
      assert await page.evaluate("__diagnosticQA.native.length")==1
      assert "exceeds 1 MiB" in (await page.locator("#recovery-export-status").text_content())
      result.update(nativeBridgeStub=True,oversizedRejected=True,overlapBlocked=True)
     else:
      await page.locator("#export-recovery-journal").click()
      j=await page.evaluate("async()=>JSON.parse(await __diagnosticQA.exports.at(-1).text())")
      assert j["value"]==seed[marker] and j["format"]=="winfish-web-recovery-journal"
      await page.locator("#export-recovery-report").click()
      report=await page.evaluate("async()=>JSON.parse(await __diagnosticQA.exports.at(-1).text())")
      assert report["format"]=="winfish-web-recovery-diagnostic" and report["consistency"]=="observed-stable"
      entries={e["key"]:e for e in report["entries"]}
      assert "unrelated-secret" not in entries and entries[marker]["value"]==seed[marker]
      if mode=="corrupt-selected":
       assert report["journal"]["status"]=="invalid" and entries[alice]["value"]==bad and entries[alice]["diagnosis"]=="invalid-profile"
       assert entries["winfish-web:challenge-scores:v1"]["diagnosis"]=="invalid-records"
       assert await page.locator("#recovery-restore").is_disabled()
      else:
       assert report["journal"]["status"]=="partial" and entries[alice]["status"]=="missing"
       assert not await page.locator("#recovery-restore").is_disabled()
      result.update(rawJournalExact=True,rawDiagnosticExact=True,journalStatus=report["journal"]["status"],scopeExcluded=True)
      (a.out/(mode+"-report.json")).write_text(json.dumps(report,ensure_ascii=True,indent=2)+"\n")
     assert await page.evaluate("__diagnosticQA.writes.length")==0
     assert await page.locator("#boot").is_disabled()
     result.update(status="passed",storageWrites=0)
    except Exception as error:result.update(status="failed",reason=str(error),trace=traceback.format_exc())
    result.update(pageErrors=errors,externalRequests=external,consoleWarnings=warnings)
    if errors or external:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"chromium":version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"cases":cases,"scope":"Actual standalone UI, injected Storage/bridge, captured JSON Blobs, not actual Android chooser or physical disk corruption"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if all(x["status"]=="passed" for x in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=80)))
