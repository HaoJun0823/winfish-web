#!/usr/bin/env python3
"""Isolated real-browser startup / resume / export / reload smoke.

Requires Python Playwright and a locally built WinFish checkout.
This does not certify native parity, audio audibility, or actual phones.
No existing browser profile is opened. No network upload is needed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.parse import urlparse

def parse_checkpoint(repo, path):
    script = """
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {parseBackup,restoreRun}=await import(pathToFileURL(resolve('dist/index.js')).href);
const p=parseBackup(readFileSync(process.argv[1],'utf8')).profile;
const s=p.liveRuns?.adventure;
if(!s)throw Error('Missing adventure checkpoint');
const m=restoreRun(s);
console.log(JSON.stringify({name:p.name,tank:p.tank,level:p.level,ticks:m.tickCount,money:m.money,fish:m.fish.length}));
"""
    r=subprocess.run(["node","--input-type=module","-e",script,str(path)],cwd=repo,text=True,
                     encoding="utf-8",capture_output=True,timeout=30,check=True)
    return json.loads(r.stdout)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for flag in ("repo","assets","out"):p.add_argument("--"+flag,type=Path,required=True)
    p.add_argument("--url",help="Only an already running loopback Web server; default is portable HTML")
    p.add_argument("--channel",help="Installed browser channel, e.g. chrome or msedge")
    p.add_argument("--headless",action="store_true")
    p.add_argument("--mobile",action="store_true",help="Touch/viewport emulation, not an actual phone")
    a=p.parse_args();repo,assets,out=[x.resolve() for x in (a.repo,a.assets,a.out)]
    if out==repo or repo in out.parents or out.exists():p.error("Choose a new output directory outside the repo")
    if not assets.is_file():p.error("Missing original game ZIP")
    version=json.loads((repo/"package.json").read_text(encoding="utf-8"))["version"]
    url=a.url or (repo/"release"/f"WinFish-Web-{version}-portable.html").as_uri()
    if a.url and (urlparse(url).scheme not in ("http","https") or urlparse(url).hostname not in ("127.0.0.1","localhost","::1")):
        p.error("Only a local loopback URL is allowed")
    out.mkdir(parents=True)
    report={"schema":1,"version":version,"target":url,"status":"incomplete",
            "mobileEmulation":a.mobile,"headless":a.headless,"steps":[],"pageErrors":[],"console":[],
            "audioAudibility":"manual-only","nativeParity":"not-tested"}
    def step(name,data=None):
        report["steps"].append({"name":name,"status":"pass","evidence":data})
        print("PASS",name,flush=True)
    try:
        from playwright.sync_api import sync_playwright,expect
        with tempfile.TemporaryDirectory(prefix="winfish-browser-fixtures-") as tmp:
            tmp=Path(tmp)
            subprocess.run(["node","tools/create-qa-fixtures.mjs",str(tmp)],cwd=repo,check=True,timeout=60)
            fixture=tmp/"QA-Resume.json";raw=json.loads(fixture.read_text(encoding="utf-8"))
            raw["profile"]["settings"]["language"]="en"
            fixture.write_text(json.dumps(raw),encoding="utf-8")
            initial=parse_checkpoint(repo,fixture)
            if initial["ticks"]!=250:raise ValueError("Unexpected QA fixture")
            with sync_playwright() as pw:
                browser=pw.chromium.launch(headless=a.headless,**({"channel":a.channel} if a.channel else {}))
                context=browser.new_context(locale="en-US",accept_downloads=True,
                    viewport={"width":390,"height":844} if a.mobile else {"width":1280,"height":900},
                    has_touch=a.mobile,is_mobile=a.mobile)
                def route(request):
                    target=urlparse(request.request.url)
                    if target.scheme in ("http","https") and target.hostname not in ("127.0.0.1","localhost","::1"):
                        request.abort()
                    else:request.continue_()
                context.route("**/*",route)
                page=context.new_page();page.set_default_timeout(120000)
                page.on("pageerror",lambda e:report["pageErrors"].append(str(e)))
                page.on("console",lambda m:report["console"].append({"type":m.type,"text":m.text}) if m.type in ("error","warning") else None)
                page.goto(url,wait_until="domcontentloaded")
                expect(page.locator("#project-version")).to_have_text("v"+version)
                def open_data():
                    if not page.locator("#data-tools").evaluate("(el)=>el.open"):
                        page.locator("#data-tools > summary").click()
                def click_game(x,y):
                    canvas=page.locator("#game canvas:not(.game-effect)").first
                    canvas.scroll_into_view_if_needed()
                    box=canvas.bounding_box()
                    if not box or box["width"]<=0 or box["height"]<=0:raise RuntimeError("No game input canvas")
                    px=box["x"]+box["width"]*x/640;py=box["y"]+box["height"]*y/480
                    if a.mobile:page.touchscreen.tap(px,py)
                    else:page.mouse.click(px,py)
                def boot_resume(label):
                    page.locator("#zip-file").set_input_files(str(assets))
                    expect(page.locator("#status")).to_contain_text("Game ZIP ready.")
                    expect(page.locator("#boot")).to_be_enabled()
                    page.locator("#boot").click()
                    expect(page.locator("#status")).to_contain_text("Classic resources loaded. Select Play.",timeout=180000)
                    expect(page.locator("#setup")).to_be_hidden()
                    page.screenshot(path=str(out/(label+"-title.png")))
                    # Title progress can finish moving after resources load.
                    for _ in range(24):
                        click_game(320,428)
                        if "Classic mode selector" in page.locator("#status").inner_text():break
                        page.wait_for_timeout(300)
                    expect(page.locator("#status")).to_contain_text("Classic mode selector")
                    click_game(465,80);click_game(249,330)
                    expect(page.locator("#status")).to_have_text(re.compile(r"Restored .*Tank 1-1 at update \d+\.",re.I))
                    text=page.locator("#status").inner_text()
                    page.screenshot(path=str(out/(label+"-restored.png")))
                    return {"status":text,"audioStatus":page.locator("#audio-status").inner_text()}
                open_data()
                page.locator("#import-save").set_input_files(str(fixture))
                expect(page.locator("#apply-save")).to_be_enabled()
                page.locator("#apply-save").click()
                expect(page.locator("#name")).to_have_value("QA-Resume")
                step("import-synthetic-checkpoint",initial)
                step("boot-and-resume",boot_resume("first"))
                click_game(300,230);page.wait_for_timeout(1500)
                page.locator("#back-setup").click();expect(page.locator("#setup")).to_be_visible()
                open_data()
                with page.expect_download() as info:page.locator("#export-save").click()
                saved=out/"exported-QA-Resume.json";info.value.save_as(str(saved))
                result=parse_checkpoint(repo,saved)
                if result["name"]!="QA-Resume" or result["tank"]!=1 or result["level"]!=1 or result["ticks"]<=250:
                    raise RuntimeError("Export did not preserve advancing checkpoint")
                step("real-export-and-codec-validation",result)
                page.reload(wait_until="domcontentloaded")
                expect(page.locator("#name")).to_have_value("QA-Resume")
                data=boot_resume("reload")
                restored=int(re.search(r"at update (\d+)",data["status"]).group(1))
                if restored<result["ticks"]:raise RuntimeError("Reload resumed older checkpoint")
                step("reload-and-resume",data)
                if report["pageErrors"]:raise RuntimeError("Uncaught browser errors; inspect report")
                report["status"]="passed-limited-smoke"
                context.close();browser.close()
    except Exception as e:
        report["error"]=str(e)
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("STATUS:",report["status"],"REPORT:",out/"report.json")
    return 0 if report["status"]=="passed-limited-smoke" else 2

if __name__=="__main__":sys.exit(main())
