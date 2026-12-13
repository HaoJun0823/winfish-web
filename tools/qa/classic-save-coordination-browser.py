#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real Chromium same-origin tabs and Web Locks on a loopback origin.
Only the supplied self-contained HTML is served, via Playwright routes.
If origin navigation is blocked by host policy, report a blocked gate.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
URL="http://127.0.0.1:43191/winfish.html"
KEY="winfish-web:save-recovery:v1"
ALICE="winfish-web:classic:v1:Alice"
BOB="winfish-web:classic:v1:Bob"
SEL="winfish-web:selected-profile:v1"
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);results=[];external=[];errors=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  version=browser.version
  ctx=await browser.new_context(locale="en-US")
  async def route(r):
   if r.request.url==URL:await r.fulfill(content_type="text/html",body=raw)
   elif r.request.url=="http://127.0.0.1:43191/favicon.ico":await r.fulfill(status=204,body="")
   else:external.append(r.request.url);await r.abort()
  await ctx.route("**/*",route)
  async def page():
   p=await ctx.new_page();p.on("pageerror",lambda e:errors.append(str(e)));p.on("dialog",lambda d:d.accept())
   await p.goto(URL,wait_until="domcontentloaded",timeout=12000);return p
  async def writable(p):
   await p.wait_for_function("!document.getElementById('profile-create').disabled",timeout=5000)
  async def create(p,name):
   await p.locator("#profile-create").evaluate("(el)=>el.closest('details').open=true")
   await p.locator("#profile-new-name").fill(name);await p.locator("#profile-create").click(timeout=5000)
  async def read(p,key):return await p.evaluate("(k)=>localStorage.getItem(k)",key)
  try:
   try:
    first=await page()
   except Exception as error:
    results.append({"case":"same-origin-navigation","status":"blocked" if "ERR_BLOCKED_BY_ADMINISTRATOR" in str(error) else "failed","reason":str(error)})
   else:
    try:
     await writable(first)
     await create(first,"Alice");before=await read(first,ALICE);assert before,"profile not created"
     capability=await first.evaluate("({secure:isSecureContext,locks:!!navigator.locks,origin:location.origin})")
     assert capability["locks"],"Web Locks unavailable"
     second=await page()
     await second.wait_for_timeout(100)
     pending=await second.evaluate("document.getElementById('profile-create').disabled")
     assert pending,"second tab allowed simultaneous saved-game writes"
     await second.evaluate("document.getElementById('profile-new-name').value='Bob';document.getElementById('profile-create').dispatchEvent(new Event('click'))")
     assert await read(first,BOB) is None,"blocked tab created profile"
     assert await read(first,ALICE)==before
     await first.close();await writable(second)
     await create(second,"Bob");assert await read(second,BOB)
     results.append({"case":"exclusive-lock-handoff","status":"passed","capability":capability,"blockedSecond":pending,"handoff":True})
     # Inject a crash boundary in a same-origin page before reopening the
     # client. The interrupted journal/partial writes are synthetic, but
     # storage is the browser's real shared localStorage.
     await second.evaluate("""({key,alice,bob,sel})=>{
      const before=localStorage.getItem(alice),after=JSON.stringify({...JSON.parse(before),name:'Carol'});
      const carol='winfish-web:classic:v1:Carol',selected=localStorage.getItem(sel);
      localStorage.setItem(key,JSON.stringify({version:1,entries:[[carol,null,after],[alice,before,null],[sel,selected,'Carol']]}));
      localStorage.setItem(carol,after);localStorage.removeItem(alice);
     }""",{"key":KEY,"alice":ALICE,"bob":BOB,"sel":SEL})
     await second.close();third=await page()
     await third.wait_for_function("!document.getElementById('recovery-restore').disabled",timeout=5000)
     assert await third.locator("#profile-create").is_disabled()
     await third.locator("#recovery-keep").click()
     assert await read(third,KEY),"incomplete journal discarded"
     await third.locator("#recovery-restore").click();await writable(third)
     assert await read(third,ALICE)==before and await read(third,"winfish-web:classic:v1:Carol") is None and await read(third,KEY) is None
     results.append({"case":"persistent-interrupted-recovery","status":"passed","exactPreimage":True,"partialKeepRejected":True})
     # A noncooperating legacy page bypasses the lock. Actual storage
     # events must stop the writer instead of accepting stale state.
     outsider=await page()
     await outsider.evaluate("""k=>{const p=JSON.parse(localStorage.getItem(k));p.shells=999;localStorage.setItem(k,JSON.stringify(p));}""",ALICE)
     await third.wait_for_function("document.getElementById('save-coordination-status').textContent.includes('read-only')",timeout=5000)
     assert await third.locator("#profile-create").is_disabled()
     results.append({"case":"noncooperating-writer","status":"passed","oldPageReadOnly":True})
     await outsider.close();await third.close()
    except Exception as error:results.append({"case":"scenario","status":"failed","reason":str(error)})
  finally:await ctx.close();await browser.close()
 report={"chromium":version,"cases":results,"pageErrors":errors,"externalRequests":external,"htmlSha256":hashlib.sha256(raw).hexdigest(),
 "scope":"Actual same-origin Web Locks and localStorage; synthetic interrupted transaction only, no real process-crash claim"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n");print(json.dumps(report,indent=2))
 return 0 if results and all(r["status"]=="passed" for r in results) and not errors and not external else 2 if results and results[0]["status"]=="blocked" else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=80)))
