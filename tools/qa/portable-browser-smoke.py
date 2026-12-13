#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual offline Chromium bootstrap of a generated standalone HTML.
No game assets loaded; this is not a whole-game or GPU acceptance test.
"""
import argparse, asyncio, hashlib, json, pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--html",type=P,required=True)
 p.add_argument("--out",type=P,required=True)
 p.add_argument("--expect-version",required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium")
 a=p.parse_args()
 raw=a.html.read_bytes()
 a.out.mkdir(parents=True,exist_ok=False)
 errors=[];requests=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,
   args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  try:
   page=await browser.new_page()
   page.on("pageerror",lambda e:errors.append(str(e)))
   page.on("request",lambda r:requests.append(r.url))
   # Deny any external network requests, and still count attempted ones.
   await page.route("http://**/*",lambda route:route.abort())
   await page.route("https://**/*",lambda route:route.abort())
   result={"chromium":browser.version}
   try:
    await page.set_content(raw.decode("utf-8"),wait_until="domcontentloaded",timeout=20000)
    result.update(await page.evaluate("""()=>({
     version:document.querySelector('meta[name=winfish-version]')?.content,
     versionLabel:document.querySelector('#project-version')?.textContent,
     wasmValid:WebAssembly.validate(globalThis.__WINFISH_PORTABLE_AUDIO__.wasmBytes),
     boot:!!document.querySelector('#boot'),
     fileInput:!!document.querySelector('#zip-file'),
     storageFallback:!document.querySelector('#storage-notice')?.hidden,
     importedScripts:document.querySelectorAll('script[src]').length,
     importMaps:document.querySelectorAll('script[type=importmap]').length
    })"""))
   except Exception as error:
    errors.append(str(error))
   result.update({"pageErrors":errors,"networkRequests":[x for x in requests if x.startswith(("http:","https:"))],
    "htmlSha256":hashlib.sha256(raw).hexdigest(),"htmlBytes":len(raw),
    "scope":"Actual Chromium standalone bootstrap with no external network, no game asset load, no GPU claim"})
  finally:await browser.close()
 ok=(not result["pageErrors"] and not result["networkRequests"]
  and result.get("version")==a.expect_version and result.get("versionLabel")=="v"+a.expect_version
  and all(result.get(k) is True for k in ("wasmValid","boot","fileInput","storageFallback"))
  and result.get("importedScripts")==0 and result.get("importMaps")==0)
 result["status"]="passed" if ok else "failed"
 (a.out/"report.json").write_text(json.dumps(result,indent=2)+"\n")
 print(json.dumps(result,indent=2))
 return 0 if ok else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
