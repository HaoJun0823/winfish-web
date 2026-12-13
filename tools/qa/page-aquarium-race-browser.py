#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual standalone client + Chromium Canvas2D preview races.
Synthetic local files; controlled delay at createImageBitmap only.
No external game assets or WebGL are involved.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--html",type=P,required=True);p.add_argument("--out",type=P,required=True)
 p.add_argument("--chromium",default="/usr/bin/chromium");a=p.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False)
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
  try:
   page=await b.new_page();errors=[];requests=[];warnings=[]
   page.on("pageerror",lambda e:errors.append(str(e)))
   page.on("request",lambda r:requests.append(r.url))
   page.on("console",lambda m:warnings.append(m.text) if m.type in ("warning","error") else None)
   await page.route("http://**/*",lambda route:route.abort())
   await page.route("https://**/*",lambda route:route.abort())
   await page.set_content(raw.decode("utf-8"),wait_until="domcontentloaded",timeout=20000)
   result=await page.evaluate(r"""async()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(msg);};
    const pause=()=>new Promise(r=>setTimeout(r,5));
    const until=async(fn,msg)=>{for(let n=0;n<600;n++){if(fn())return;await pause();}throw Error(msg);};
    const container=document.querySelector('#page-aquarium'),input=document.querySelector('#folder');
    const toggle=(id,value)=>{const e=document.getElementById(id);e.checked=value;e.dispatchEvent(new Event('change'));};
    toggle('page-background',true);toggle('page-motion',false);
    const ids=['IMAGE_AQUARIUM1','IMAGE_BUBBLES','IMAGE_SIMSWIM1','IMAGE_SIMSWIM2','IMAGE_SIMSWIM3'];
    const files=async(name,color)=>{
     const canvas=document.createElement('canvas');canvas.width=40;canvas.height=40;
     const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,40,40);
     const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
     const make=(bits,path,type)=>{
      const f=new File(bits,path.split('/').pop(),{type});Object.defineProperty(f,'webkitRelativePath',{value:name+'/'+path});return f;};
     const xml='<ResourceManifest><Resources id="G">'+ids.map((id,i)=>'<Image id="'+id+'" path="'+name+'-'+i+'.png" noalpha=""/>').join('')+'</Resources></ResourceManifest>';
     return [make([xml],'properties/resources.xml','text/xml'),...ids.map((_,i)=>make([blob],name+'-'+i+'.png','image/png'))];
    };
    const select=fs=>{const transfer=new DataTransfer();for(const f of fs)transfer.items.add(f);input.files=transfer.files;input.dispatchEvent(new Event('change'));};
    const native=globalThis.createImageBitmap,reads=[],finished=[],gates=new Map();
    function block(name){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});const gate={promise,resolve,reject};gates.set(name,gate);return gate;}
    globalThis.createImageBitmap=async(file,...args)=>{
     reads.push(file.name);const gate=gates.get(file.name);
     if(gate)await gate.promise;
     const bitmap=await native(file,...args);finished.push(file.name);return bitmap;
    };
    const canvas=()=>container.querySelector('canvas');
    const pixel=()=>Array.from(canvas().getContext('2d').getImageData(300,200,1,1).data);
    const snapshot=()=>({canvasCount:container.querySelectorAll('canvas').length,hidden:container.hidden,pixel:canvas()?pixel():null});
    try{
     const old=await files('old','#e02030'),fresh=await files('new','#20d050');
     const first=block('old-1.png');
     select(old);await until(()=>reads.includes('old-1.png'),'old image decode did not start');
     select(fresh);await until(()=>!container.hidden&&!!canvas(),'new preview did not publish');
     const newCanvas=canvas(),before=snapshot();
     check(before.pixel[1]>before.pixel[0]&&before.pixel[1]>before.pixel[2],'wrong preview color');
     first.resolve();await until(()=>finished.includes('old-1.png'),'old decode did not finish');
     // Wait for the actual decoded resource and cooperative cleanup to settle.
     await new Promise(r=>setTimeout(r,80));
     check(canvas()===newCanvas&&JSON.stringify(before)===JSON.stringify(snapshot()),'stale preview replaced new canvas');
     check(reads.filter(n=>n.startsWith('old-')).join(',')==='old-0.png,old-1.png','obsolete preview continued loading');
     const third=await files('dispose','#2040d0'),gate=block('dispose-0.png');
     select(third);await until(()=>reads.includes('dispose-0.png'),'third decode did not start');
     select([]);check(container.hidden&&container.querySelectorAll('canvas').length===0,'clearing selection did not detach preview');
     gate.resolve();await until(()=>finished.includes('dispose-0.png'),'third decode did not settle');
     await new Promise(r=>setTimeout(r,80));
     check(container.hidden&&container.querySelectorAll('canvas').length===0,'disposed preview reappeared');
     check(reads.filter(n=>n.startsWith('dispose-')).join(',')==='dispose-0.png','cleared preview continued loading');
     return {status:'passed',cases:2,reads,finished,publishedNew:before,afterClear:snapshot(),
       oldReads:reads.filter(n=>n.startsWith('old-')).length,clearReads:reads.filter(n=>n.startsWith('dispose-')).length};
    }finally{globalThis.createImageBitmap=native;}
   }""")
   result.update({"chromium":b.version,"htmlSha256":hashlib.sha256(raw).hexdigest(),"pageErrors":errors,
     "networkRequests":[u for u in requests if u.startswith(("http:","https:"))],"consoleWarnings":warnings,
     "scope":"Actual standalone UI folder change events with synthetic local Files; real Canvas2D; delayed decoder promise; no original assets"})
   if result["pageErrors"] or result["networkRequests"]:result["status"]="failed"
   (a.out/"report.json").write_text(json.dumps(result,indent=2)+"\n")
   print(json.dumps(result,indent=2));return 0 if result["status"]=="passed" else 1
  finally:await b.close()
if __name__=="__main__":raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=55)))
