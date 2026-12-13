#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Cancel/retry the actual portable host during shared WASM preparation.
Synthetic local title/music files; no commercial MO3 or playback assertion."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-audio-owner-browser.py')))['SETUP']
HOOK=r"""
window.__runtimeCancelQA=(()=>{
 const {OpenmptMusicPlayer}=require('poplib-web');
 const records=[],players=[],Real=globalThis.AudioContext;
 let frameCount=0,held=null,release=null;
 const nativeAppend=document.body.appendChild.bind(document.body);
 globalThis.AudioContext=function(...args){
  const ctx=new Real(...args),entry={ctx,closes:0};records.push(entry);
  const close=ctx.close.bind(ctx);
  ctx.close=()=>{entry.closes++;return close();};return ctx;
 };
 const prepare=OpenmptMusicPlayer.prototype.Prepare;
 OpenmptMusicPlayer.prototype.Prepare=function(...args){
  if(!players.includes(this))players.push(this);
  return prepare.apply(this,args);
 };
 document.body.appendChild=function(node){
  const result=nativeAppend(node);
  if(node.tagName==='IFRAME'&&++frameCount===1){
   const head=node.contentDocument.head,append=head.appendChild.bind(head);
   head.appendChild=function(script){held=script;release=()=>append(script);return script;};
  }
  return result;
 };
 const snapshot=()=>({busy,game:!!game,renderer:!!renderer,audio:!!audioSession,bootDisabled:boot.disabled,
  frameCount,held:!!held,players:players.map(p=>({disposed:p.disposed,adopted:!!p.runtime})),
  contexts:records.map(r=>({state:r.ctx.state,closes:r.closes}))});
 const ready=()=>{const p=players.at(-1);return !!p?.runtime?.memory;};
 function finish(){
  const p=players.at(-1);if(!p?.runtime)return {mallocFree:false};
  const ptr=p.runtime.api._malloc(64);if(!ptr)return {mallocFree:false};
  p.runtime.api._free(ptr);return {mallocFree:true};
 }
 return {snapshot,ready,release:()=>release(),finish,dispose:()=>dispose(false)};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 errors=[];external=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   page=await b.new_page(viewport={'width':1000,'height':800})
   page.on('pageerror',lambda e:errors.append(str(e)))
   async def deny(route):
    external.append(route.request.url);await route.abort()
   await page.route('http://**/*',deny);await page.route('https://**/*',deny)
   await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
   await page.evaluate(SETUP,{'block':'never.png','native':True})
   await page.locator('#boot').click()
   await page.wait_for_function('__runtimeCancelQA.snapshot().held',timeout=5000)
   before=await page.evaluate('()=>__runtimeCancelQA.snapshot()')
   await page.locator('#cancel-load').click()
   await page.wait_for_function("__runtimeCancelQA.snapshot().contexts[0].state==='closed'",timeout=5000)
   await page.evaluate('async()=>{await new Promise(r=>setTimeout(r,80));}')
   cancelled=await page.evaluate('()=>__runtimeCancelQA.snapshot()')
   # Retry BEFORE the first shared runtime is ready. It must join the
   # same in-flight page resource, not allocate a second realm.
   await page.evaluate("()=>document.getElementById('boot').click()")
   if not cancelled['busy']:await page.wait_for_function('__runtimeCancelQA.snapshot().players.length===2',timeout=5000)
   retry=await page.evaluate('()=>__runtimeCancelQA.snapshot()')
   await page.evaluate('()=>__runtimeCancelQA.release()')
   await page.wait_for_function('!__runtimeCancelQA.snapshot().busy',timeout=12000)
   final=await page.evaluate('()=>__runtimeCancelQA.snapshot()')
   proof=await page.evaluate('()=>__runtimeCancelQA.finish()')
   await page.evaluate('()=>__runtimeCancelQA.dispose()')
   retired=await page.evaluate('()=>__runtimeCancelQA.snapshot()')
   good=before['busy'] and not cancelled['busy'] and not cancelled['audio'] and not cancelled['bootDisabled'] and retry['frameCount']==1 and len(retry['players'])==2 and final['game'] and final['frameCount']==1 and final['players'][0]=={'disposed':True,'adopted':False} and final['players'][1]['adopted'] and proof['mallocFree'] and all(c=={'state':'closed','closes':1} for c in retired['contexts'])
   report={'chromium':b.version,'before':before,'cancelled':cancelled,'retry':retry,'final':final,'retired':retired,'runtimeProof':proof,
    'pageErrors':errors,'externalRequests':external,'htmlSha256':hashlib.sha256(raw).hexdigest(),
    'scope':'Actual bundled host, real browser AudioContext and vendored OpenMPT WASM initialization/malloc/free; controlled script append delay and synthetic local music markers; no original MO3 decode, audio fidelity or GPU claim.',
    'status':'passed' if good and not errors and not external else 'failed'}
  finally:await b.close()
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
