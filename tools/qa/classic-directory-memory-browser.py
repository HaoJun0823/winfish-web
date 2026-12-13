#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real IndexedDB transaction cancellation and late open cleanup.
Uses OPFS handles on an isolated local file origin, not an OS picker."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright,Error as PlaywrightError
P=pathlib.Path
HOOK=r"""
window.__directoryMemoryQA=(()=>{
 const {rememberDirectory,storedDirectory}=require('./local-assets.mjs');
 const dbName='winfish-web-directory';
 const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const observe=p=>{const state={done:false,error:null};state.wait=p.then(v=>{state.done=true;state.value=v;},e=>{state.done=true;state.error=e?.name??String(e);});return state;};
 const task=()=>new Promise(r=>setTimeout(r,0));
 const waitFor=async predicate=>{for(let i=0;i<600;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}throw Error('Fixture did not settle');};
 async function setup(){
  const root=await navigator.storage.getDirectory();
  const previous=await root.getDirectoryHandle('Existing',{create:true});
  const next=await root.getDirectoryHandle('New',{create:true});
  await rememberDirectory(previous);
  return {previous,next};
 }
 async function run(kind){
  const {previous,next}=await setup();
  const originalOpen=IDBFactory.prototype.open,originalClose=IDBDatabase.prototype.close;
  const originalTx=IDBDatabase.prototype.transaction;
  const originalPut=IDBObjectStore.prototype.put;
  const originalAbort=IDBTransaction.prototype.abort;
  const events=[];let closes=0,transactions=0;
  const controller=new AbortController();
  try{
   if(kind==='cancel-write'){
    IDBDatabase.prototype.close=function(){closes++;events.push('close');return originalClose.call(this);};
    IDBDatabase.prototype.transaction=function(...args){
     transactions++;const tx=originalTx.apply(this,args);
     tx.addEventListener('abort',()=>events.push('abort'));tx.addEventListener('complete',()=>events.push('complete'));return tx;
    };
    IDBObjectStore.prototype.put=function(...args){
     const r=originalPut.apply(this,args);
     r.addEventListener('success',()=>{events.push('put-success');controller.abort();});return r;
    };
    const o=observe(rememberDirectory(next,controller.signal));await o.wait;
    const trace=events.slice(),closeCount=closes;
    IDBDatabase.prototype.close=originalClose;IDBDatabase.prototype.transaction=originalTx;IDBObjectStore.prototype.put=originalPut;
    const stored=await storedDirectory();
    return {kind,events:trace,closes:closeCount,transactions,outcome:o.error??'committed',stored:stored?.name,
      sameEntry:stored?await previous.isSameEntry(stored):false,
      pass:o.error==='AbortError'&&trace.join(',')==='put-success,abort,close'&&closeCount===1&&stored?.name==='Existing'&&await previous.isSameEntry(stored)};
   }
   if(kind==='cancel-pending-open'){
    // Native deleteDatabase is blocked by a live v1 connection. The
    // subsequent native open queues behind it; cancel before releasing.
    const blocker=await request(indexedDB.open(dbName,1));
    let blocked=false,terminal=false;const deletion=indexedDB.deleteDatabase(dbName);
    deletion.onblocked=()=>{blocked=true;};
    const deleted=request(deletion);
    await waitFor(()=>blocked);
    IDBFactory.prototype.open=function(...args){
     const r=originalOpen.apply(this,args);
     r.addEventListener('upgradeneeded',()=>events.push('upgrade'));
     r.addEventListener('success',()=>{terminal=true;events.push('open-success');});
     r.addEventListener('error',()=>{terminal=true;events.push('open-error');});return r;
    };
    IDBDatabase.prototype.transaction=function(...args){transactions++;return originalTx.apply(this,args);};
    IDBDatabase.prototype.close=function(){if(this!==blocker)closes++;return originalClose.call(this);};
    const o=observe(rememberDirectory(next,controller.signal));controller.abort();
    await task();await task();const early=o.done;
    blocker.close();await deleted;await o.wait;await waitFor(()=>terminal);
    const count=transactions,closed=closes,trace=events.slice();
    IDBFactory.prototype.open=originalOpen;IDBDatabase.prototype.close=originalClose;IDBDatabase.prototype.transaction=originalTx;
    // A fresh operation must succeed after the abandoned queued open.
    await rememberDirectory(previous);const stored=await storedDirectory();
    return {kind,early,events:trace,transactions:count,closes:closed,outcome:o.error??'committed',stored:stored?.name,
      pass:early&&o.error==='AbortError'&&count===0&&trace.includes('open-error')&&!trace.includes('open-success')&&stored?.name==='Existing'};
   }
   if(kind==='read-commit-boundary'){
    IDBDatabase.prototype.close=function(){events.push('close');return originalClose.call(this);};
    IDBDatabase.prototype.transaction=function(...args){
     const tx=originalTx.apply(this,args);
     tx.addEventListener('complete',()=>events.push('complete'));return tx;
    };
    const stored=await storedDirectory();
    const trace=events.slice();
    return {kind,events:trace,stored:stored?.name,pass:trace.join(',')==='complete,close'&&stored?.name==='Existing'};
   }
   if(kind==='commit-already-won'){
    // Complete is real: aborting during its notification cannot undo
    // the committed handle. The host must not pretend it rolled back.
    IDBDatabase.prototype.transaction=function(...args){
     const tx=originalTx.apply(this,args);
     tx.addEventListener('complete',()=>{events.push('complete');controller.abort();});return tx;
    };
    IDBTransaction.prototype.abort=function(){events.push('abort-attempt');return originalAbort.call(this);};
    const o=observe(rememberDirectory(next,controller.signal));await o.wait;
    IDBDatabase.prototype.transaction=originalTx;IDBTransaction.prototype.abort=originalAbort;
    const stored=await storedDirectory();
    return {kind,events,outcome:o.error??'committed',stored:stored?.name,pass:o.error===null&&stored?.name==='New'&&events.includes('abort-attempt')&&await next.isSameEntry(stored)};
   }
   throw Error('Unknown case');
  }finally{
   IDBFactory.prototype.open=originalOpen;IDBDatabase.prototype.close=originalClose;
   IDBDatabase.prototype.transaction=originalTx;IDBObjectStore.prototype.put=originalPut;IDBTransaction.prototype.abort=originalAbort;
  }
 }
 return {run};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];errors=[];external=[];blocked=None
 fixture=a.out/'fixture.html';fixture.write_text(html,encoding='utf8');origin=fixture.resolve().as_uri()
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['cancel-write','cancel-pending-open','read-commit-boundary','commit-already-won']:
    ctx=await b.new_context()
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append({'case':kind,'error':str(e)}))
    async def route(r):
     external.append(r.request.url);await r.abort()
    await page.route('http://**/*',route);await page.route('https://**/*',route)
    try:
     await page.goto(origin,wait_until='domcontentloaded',timeout=20000)
     cases.append(await asyncio.wait_for(page.evaluate('kind=>__directoryMemoryQA.run(kind)',kind),timeout=12))
    except PlaywrightError as error:
     if 'ERR_BLOCKED_BY_ADMINISTRATOR' in str(error):
      blocked=str(error);break
     raise
    finally:await ctx.close()
   report={'chromium':b.version,'cases':cases,'pageErrors':errors,'externalRequests':external,'htmlSha256':hashlib.sha256(raw).hexdigest(),'blocker':blocked,
    'scope':'Actual Chromium IndexedDB open/delete/upgrade/read/write/abort/complete and actual OPFS FileSystemDirectoryHandle roundtrip. Isolated local file origin, injected abort timing, no native OS directory picker or physical permission UI.'}
  finally:await b.close()
 fixture.unlink()
 report['status']='blocked' if blocked else 'passed' if len(cases)==4 and all(c['pass'] for c in cases) and not errors and not external else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 2 if report['status']=='blocked' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=65)))
