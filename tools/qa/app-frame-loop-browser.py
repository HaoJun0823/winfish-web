#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real Chromium RAF + actual built AppBase/Canvas2D, no commercial assets."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
JS=r"""async()=>{
 const {AppBase,CanvasReferenceRenderer}=window.__rafFixture;
 const nativeRequest=window.requestAnimationFrame.bind(window),nativeCancel=window.cancelAnimationFrame.bind(window);
 async function run(kind){
  const pending=new Set(),frames=[];let peak=0,changed=false,changeFrame=null;
  const renderer=new CanvasReferenceRenderer(64,48);document.body.append(renderer.canvas);
  const app=new AppBase(renderer);app.mFrameTime=5;
  window.requestAnimationFrame=cb=>{
   const id=nativeRequest(t=>{pending.delete(id);cb(t);});
   pending.add(id);peak=Math.max(peak,pending.size);return id;
  };
  window.cancelAnimationFrame=id=>{pending.delete(id);nativeCancel(id);};
  let resolve,reject;const done=new Promise((a,b)=>{resolve=a;reject=b;});
  const timeout=setTimeout(()=>reject(Error('RAF did not deliver the test frames')),3000);
  const change=()=>{
   if(changed)return;changed=true;changeFrame=frames.length;
   if(kind.startsWith('restart')){app.Stop();app.Start();}
   else app.ResetTiming();
  };
  const update=app.UpdateFrame.bind(app),draw=app.DrawFrame.bind(app),step=app.Step.bind(app);
  app.UpdateFrame=()=>{update();if(kind.endsWith('update'))change();};
  app.DrawFrame=()=>{draw();if(kind.endsWith('draw'))change();};
  app.Step=delta=>{
   const n=step(delta);frames.push({delta,updates:n,total:app.mUpdateCount});
   if(changed&&frames.length>=changeFrame+3)queueMicrotask(resolve);
   return n;
  };
  try{
   app.Start();await done;
   const next=frames[changeFrame+1],beforeStop=pending.size;
   const result={kind,peakPending:peak,pendingBeforeStop:beforeStop,changeFrame,
    nextDelta:next?.delta??null,nextUpdates:next?.updates??null,frames};
   app.Stop();result.pendingAfterStop=pending.size;
   result.pass=peak===1&&beforeStop===1&&next?.delta===0&&next?.updates===0&&pending.size===0;
   return result;
  }finally{
   clearTimeout(timeout);
   try{app.Stop();}finally{for(const id of pending)nativeCancel(id);pending.clear();window.requestAnimationFrame=nativeRequest;window.cancelAnimationFrame=nativeCancel;renderer.destroy();renderer.canvas.remove();}
  }
 }
 const cases=[];
 for(const kind of ['restart-draw','restart-update','reset-draw','reset-update'])cases.push(await run(kind));
 return cases;
}"""
async def main():
 ap=argparse.ArgumentParser();ap.add_argument('--html',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();a.out.mkdir(parents=True,exist_ok=False)
 # Use the actual compiled modules in the standalone registry, without
 # running the full host boot. Test-only replacement; no network or
 # modifications to the delivered portable HTML.
 html=raw.decode('utf-8');anchor="load('/examples/classic/main.mjs');"
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,"window.__rafFixture={...load('/framework/app.js'),...load('/framework/canvas-reference.js')};",1)
 errors=[];requests=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   page=await browser.new_page()
   page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
   await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
   await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
   cases=await page.evaluate(JS)
   report={'chromium':browser.version,'cases':cases,'pageErrors':errors,
    'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),
    'scope':'Actual Chromium requestAnimationFrame and bundled AppBase/Canvas2D; test-only registry entry and reentrant calls; no native assets or GPU.'}
  finally:await browser.close()
 report['status']='passed' if len(cases)==4 and all(c['pass'] for c in cases) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
