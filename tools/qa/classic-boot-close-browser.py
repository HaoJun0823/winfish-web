#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual portable client startup/exit boundary using synthetic local assets.
PageTransitionEvent is synthetic; this does not assert completion on real unload.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=r"""async ({block})=>{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const init={TITLEPAGE:[640,480],TITLEPAGEMASK:[100,92],LOADERBAR:[250,31],LOADERBAROVER:[250,31],LOADERBARLOADING:[155,28],LOADERPLAY:[250,31],BLANK:[107,34]};
 const register={DIALOG:[240,240],DIALOGBUTTON:[90,29]};
 const loading={STINKY:[800,240]};
 const desc="CreateLayer Main; LayerSetImage Main 'atlas.png'; LayerSetAscent Main 8; LayerSetCharWidths Main ('A',' ') (6,3); LayerSetImageMap Main ('A') ((0,0,5,8)); LayerSetPointSize Main 8; SetDefaultPointSize 8;";
 const files=[];
 const file=(parts,path,type)=>{const f=new File(parts,path.split('/').pop(),{type});Object.defineProperty(f,'webkitRelativePath',{value:'fixture/'+path});files.push(f);};
 for(const [name,[width,height]] of Object.entries({...init,...register,...loading,atlas:[5,8]})){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const ctx=c.getContext('2d');ctx.fillStyle=name==='TITLEPAGE'?'#183850':'#f0e080';ctx.fillRect(0,0,width,height);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));file([blob],name+'.png','image/png');
 }
 for(const name of ['JUNGLEFEVER10OUTLINE','JUNGLEFEVER17OUTLINE'])file([desc],name+'.txt','text/plain');
 const img=o=>Object.keys(o).map(id=>'<Image id="IMAGE_'+id+'" path="'+id+'.png" noalpha=""/>').join('');
 const font=['JUNGLEFEVER10OUTLINE','JUNGLEFEVER17OUTLINE'].map(id=>'<Font id="FONT_'+id+'" path="'+id+'.txt"/>').join('');
 const xml='<ResourceManifest><Resources id="Init">'+img(init)+font+'</Resources><Resources id="Register">'+img(register)+'</Resources><Resources id="LoadingThread">'+img(loading)+'</Resources></ResourceManifest>';
 file([xml],'properties/resources.xml','text/xml');
 const native=globalThis.createImageBitmap,reads=[],finished=[];
 let release;const gate=new Promise(r=>release=r);
 globalThis.createImageBitmap=async(f,...args)=>{
  reads.push(f.name);if(f.name===block)await gate;
  const bitmap=await native(f,...args);finished.push(f.name);return bitmap;
 };
 globalThis.__bootCloseTest={reads,finished,release,block,restore:()=>globalThis.createImageBitmap=native};
 const data=new DataTransfer();for(const f of files)data.items.add(f);
 const input=document.getElementById('folder');input.files=data.files;input.dispatchEvent(new Event('change'));
 check(!document.getElementById('boot').disabled,'boot disabled');
}"""
VERIFY=r"""async ()=>{
 const t=globalThis.__bootCloseTest,container=document.getElementById('game');
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const count=()=>container.querySelectorAll('canvas').length;
 const before=count(),readsBefore=t.reads.slice();
 // A persisted pagehide is a suspension, not destruction.
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
 check(count()===before,'persisted pagehide detached game');
 window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
 window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));
 const detached=count()===0;
 t.release();
 // Allow the actual image decode and the async resource close to drain.
 for(let i=0;i<500&&!t.finished.includes(t.block);i++)await new Promise(r=>setTimeout(r,10));
 await new Promise(r=>setTimeout(r,120));
 const after=count(),noFurtherReads=JSON.stringify(readsBefore)===JSON.stringify(t.reads);
 const result={before,after,detached,noFurtherReads,readsBefore,readsAfter:t.reads,finished:t.finished,
  block:t.block,syntheticPagehide:true,decodeFinished:t.finished.includes(t.block)};
 t.restore();
 check(before>0&&detached&&after===0,'terminal pagehide failed to detach game');
 check(result.decodeFinished&&noFurtherReads,'startup continued after exit');
 return result;
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  try:
   for block in ["TITLEPAGE.png","DIALOG.png"]:
    page=await b.new_page();errors=[];requests=[];warnings=[]
    page.on("pageerror",lambda e:errors.append(str(e)));page.on("request",lambda r:requests.append(r.url))
    page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
    await page.route("http://**/*",lambda route:route.abort());await page.route("https://**/*",lambda route:route.abort())
    try:
     await page.set_content(raw.decode("utf-8"),wait_until="domcontentloaded",timeout=20000)
     await page.evaluate(SETUP,{"block":block});await page.locator("#boot").click()
     await page.wait_for_function("window.__bootCloseTest.reads.includes(window.__bootCloseTest.block)",timeout=15000)
     result=await page.evaluate(VERIFY);result["status"]="passed"
    except Exception as error:result={"block":block,"status":"failed","reason":str(error)}
    result.update({"pageErrors":errors,"networkRequests":[u for u in requests if u.startswith(("http:","https:"))],"consoleWarnings":warnings})
    if errors or result["networkRequests"]:result["status"]="failed"
    cases.append(result);await page.close()
  finally:await b.close()
 report={"cases":cases,"htmlSha256":hashlib.sha256(raw).hexdigest(),"scope":"Actual Chromium portable client and local PNG files; synthetic pagehide; no commercial assets or GPU"}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 print(json.dumps(report,indent=2));return 0 if all(c["status"]=="passed" for c in cases) else 1
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=65)))
