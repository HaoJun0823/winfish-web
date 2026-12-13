#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual bundled ClassicGame/ResourceManager and Canvas2D destruction.
Deferred destroy and release failure are injected, not physical GPU faults."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
HOOK=r"""
window.__deepCloseQA=(()=>{
 let oldCanvas,releaseGate,finished=false,started=false,calls=0,expected=0,attempts=[];
 let rendererGate=null,originalDestroy=null;
 const snapshot=()=>({game:!!game,busy,bootDisabled:boot.disabled,pending:retirement.pending,
  warning:$('session-status').textContent,canvasWidth:oldCanvas?.width,started,finished,calls,
  attempts:attempts.length,expected,attached:$('game').querySelectorAll('canvas').length});
 function install(kind){
  oldCanvas=renderer.canvas;
  if(kind==='resource-release'){
   const loader=resources.imageLoader,release=loader.dispose.bind(loader);
   expected=resources.images.size;
   loader.dispose=image=>{
    attempts.push(image);release(image);
    if(attempts.length===1)throw Error('injected release failure after first image release');
   };
  }else{
   const owner=renderer,original=owner.destroy.bind(owner);
   originalDestroy=original;
   rendererGate=new Promise(r=>releaseGate=r);
   owner.destroy=()=>{
    started=true;calls++;
    const completion=rendererGate.then(()=>{
     original();finished=true;
     if(kind==='reject-renderer')throw Error('injected async renderer rejection after real destroy');
    });
    // Observe even when the old host ignores the returned Promise.
    completion.catch(()=>{});
    return completion;
   };
  }
 }
 return {snapshot,install,release:()=>releaseGate?.(),idle:()=>retirement.whenIdle()};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['pending-renderer','reject-renderer','resource-release']:
    page=await b.new_page(viewport={'width':1000,'height':850},locale='en-US');errors=[];external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):external.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     await page.evaluate(SETUP,{'block':'never.png'})
     await page.locator('#boot').click()
     await page.wait_for_function('!__deepCloseQA.snapshot().busy && __deepCloseQA.snapshot().game',timeout=15000)
     await page.evaluate('kind=>__deepCloseQA.install(kind)',kind)
     await page.locator('#back-setup').click()
     if kind=='resource-release':
      await page.evaluate('()=>__deepCloseQA.idle()')
      before=None;after=await page.evaluate('()=>__deepCloseQA.snapshot()')
      good=after['expected']>1 and after['attempts']==after['expected'] and after['bootDisabled'] and after['canvasWidth']==0 and after['attached']==0 and 'Reload the page before loading another game' in after['warning']
     else:
      await page.wait_for_function('__deepCloseQA.snapshot().started',timeout=5000)
      await page.evaluate('async()=>{await new Promise(r=>setTimeout(r,50));}')
      before=await page.evaluate('()=>__deepCloseQA.snapshot()')
      await page.evaluate('()=>__deepCloseQA.release()')
      await page.wait_for_function('__deepCloseQA.snapshot().finished',timeout=5000)
      await page.evaluate('()=>__deepCloseQA.idle()')
      after=await page.evaluate('()=>__deepCloseQA.snapshot()')
      good=before['pending'] and before['bootDisabled'] and before['canvasWidth']>0 and before['attached']==0 and after['canvasWidth']==0 and after['calls']==1 and not after['pending'] and after['bootDisabled']==(kind=='reject-renderer')
     result={'kind':kind,'before':before,'after':after,'pass':good}
    except Exception as e:result={'kind':kind,'pass':False,'error':str(e)}
    result.update(pageErrors=errors,externalRequests=external)
    if errors or external:result['pass']=False
    cases.append(result);await page.close()
  finally:await b.close()
 report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'cases':cases,
 'scope':'Actual compiled ClassicGame, ResourceManager, Canvas2D and synthetic local title assets. Renderer promise and release error injected. No actual Pixi/GPU destruction or original asset claim.'}
 report['status']='passed' if all(c['pass'] for c in cases) else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=75)))
