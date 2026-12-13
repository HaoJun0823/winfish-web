#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real portable UI, actual AudioContext, synthetic resources.
Close and optional preference failures are explicitly injected."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
HOOK=r"""
window.__retireFaultQA=(()=>{
 const records=[],Real=globalThis.AudioContext;
 let mode='normal';
 globalThis.AudioContext=function(...args){
  const ctx=new Real(...args),close=ctx.close.bind(ctx);
  const r={ctx,close,attempts:0};records.push(r);
  ctx.close=()=>{r.attempts++;
   if(mode==='reject-close')return Promise.reject(Error('injected close rejection before native closure'));
   return close();
  };return ctx;
 };
 const snapshot=()=>({busy,game:!!game,bootDisabled:boot.disabled,setupHidden:setup.hidden,
  canvases:$('game').querySelectorAll('canvas').length,warning:$('session-status').textContent,
  label:$('folder-label-status')?.textContent??null,memory:$('folder-memory-status')?.textContent??null,
  folder:folderStatus.textContent,saveBlocked:saveBlocked(),
  contexts:records.map(r=>({state:r.ctx.state,attempts:r.attempts}))});
 function injectMemoryFailure(){
  // Override the actual browser open entry point so the real host's
  // optional memory failure path runs even in a restricted origin.
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){throw Error('injected directory memory failure');}}});
 }
 function injectLabelFailure(){
  const write=appStorage.setItem;
  appStorage.setItem=(key,value)=>{
   if(key==='winfish-web:last-folder-name:v1')throw Error('injected folder label failure');
   return write(key,value);
  };
 }
 return {snapshot,mode:v=>mode=v,injectMemoryFailure,injectLabelFailure,
  blankFailure:()=>{
   const retire=retirement.retire.bind(retirement);
   retirement.retire=(session,...args)=>{
    const draw=session.renderer.render.bind(session.renderer);
    session.renderer.render=commands=>{if(commands.length===0)throw Error('injected retirement blank frame failure');return draw(commands);};
    return retire(session,...args);
   };
  },
  syntheticBoot:()=>boot.dispatchEvent(new Event('click')),
  idle:async()=>{await retirement.whenIdle();},
  cleanup:async()=>{await dispose(false);for(const r of records)if(r.ctx.state!=='closed')await r.close();}};
})();
"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for mode in ['reject-close','blank-frame','optional-memory-failure']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     external.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     await page.evaluate(SETUP,{'block':'never.png'})
     await page.evaluate('v=>__retireFaultQA.mode(v)',mode)
     if mode=='optional-memory-failure':
      await page.evaluate('()=>{__retireFaultQA.injectMemoryFailure();__retireFaultQA.injectLabelFailure();}')
     await page.locator('#boot').click()
     await page.wait_for_function('!__retireFaultQA.snapshot().busy && __retireFaultQA.snapshot().game',timeout=15000)
     before=await page.evaluate('()=>__retireFaultQA.snapshot()')
     if mode=='blank-frame':await page.evaluate('()=>__retireFaultQA.blankFailure()')
     await page.locator('#back-setup').click()
     await page.evaluate('()=>__retireFaultQA.idle()')
     after=await page.evaluate('()=>__retireFaultQA.snapshot()')
     if mode=='reject-close':
      await page.evaluate('()=>__retireFaultQA.syntheticBoot()')
      await page.wait_for_function('!__retireFaultQA.snapshot().busy',timeout=15000)
      retry=await page.evaluate('()=>__retireFaultQA.snapshot()')
      good=after['bootDisabled'] and after['canvases']==0 and not after['saveBlocked'] and after['contexts'][0]['state']!='closed' and after['contexts'][0]['attempts']==1 and len(retry['contexts'])==1 and not retry['game'] and 'Reload the page before loading another game' in retry['warning']
     elif mode=='blank-frame':
      retry=None;good=not after['bootDisabled'] and after['canvases']==0 and after['contexts'][0]['state']=='closed' and 'Some cleanup operations failed' in after['warning']
     else:
      retry=None;good=before['game'] and before['label'] is not None and 'Could not save the last-loaded folder name' in before['label'] and before['memory'] is not None and 'Could not update remembered folder' in before['memory'] and before['memory']==after['memory'] and before['label']==after['label'] and not after['bootDisabled']
     await page.evaluate('()=>__retireFaultQA.cleanup()')
     result={'mode':mode,'before':before,'after':after,'retry':retry,'pass':good}
    except Exception as error:result={'mode':mode,'pass':False,'error':str(error)}
    result.update(pageErrors=errors,externalRequests=external)
    if errors or external:result['pass']=False
    cases.append(result);await page.close()
  finally:await b.close()
 report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'cases':cases,
 'scope':'Actual bundled Classic UI and real AudioContext; injected rejection before native close, blank frame failure and optional preference API failures, synthetic local title resources. Not native IndexedDB engine or OS permission UI verification.'}
 report['status']='passed' if all(c['pass'] for c in cases) else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=75)))
