#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Chromium AudioContext, Classic portable startup and Canvas2D.
Deferred native closure and post-release faults are controlled injections;
synthetic local title images; no audible playback or GPU claim."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
HOOK=r"""
window.__contextQA=(()=>{
 const Real=globalThis.AudioContext,records=[];let mode='normal',release;
 const gate=new Promise(r=>release=r);
 globalThis.AudioContext=function(...args){
  const ctx=new Real(...args),create=ctx.createGain.bind(ctx),close=ctx.close.bind(ctx);
  const record={ctx,close,closes:0,disconnects:0};records.push(record);
  ctx.createGain=()=>{
   const gain=create(),connect=gain.connect.bind(gain),disconnect=gain.disconnect.bind(gain);
   gain.connect=(...args)=>{connect(...args);throw Error('injected master connect failure');};
   gain.disconnect=(...args)=>{record.disconnects++;disconnect(...args);
    if(mode==='fallback-fault')throw Error('injected master disconnect uncertainty');};
   return gain;
  };
  ctx.close=()=>{record.closes++;return gate.then(close);};return ctx;
 };
 const snapshot=()=>({busy,game:!!game,bootDisabled:boot.disabled,blocked:retirement.blocked,
  pending:retirement.pending,canvases:$('game').querySelectorAll('canvas').length,
  contexts:records.map(r=>({state:r.ctx.state,closes:r.closes,disconnects:r.disconnects})),
  warning:$('session-status').textContent});
 return {snapshot,mode:v=>mode=v,release,
  cleanup:async()=>{release();await dispose(false);for(const r of records)if(r.ctx.state!=='closed')await r.close();globalThis.AudioContext=Real;}};
})();
"""
# Preserve the original AudioContext for adapter-only tests by installing
# the host hook only in the two UI cases.
JS=r"""async mode=>{
 const {WebAudioSoundManager,CanvasReferenceRenderer,createBrowserImageLoader,ResourceManager}=__qaLoad('/framework/index.js');
 const {SessionRetirement}=__qaLoad('/examples/classic/session-retirement.mjs');
 const contains=(e,needle)=>String(e?.message??e).includes(needle)||Array.from(e?.errors??[]).some(x=>contains(x,needle));
 const tick=()=>new Promise(r=>setTimeout(r,20));
 const source={getFile:()=>null};
 if(mode==='loader-history'){
  const r=new CanvasReferenceRenderer(64,48);
  const loader=createBrowserImageLoader({readText:async()=>null,readPixels:async()=>({width:8,height:8,data:new Uint8ClampedArray(256).fill(255)})},r);
  const a=new ResourceManager(loader,undefined,false,true),b=new ResourceManager(loader,undefined,false,true);
  const xml='<ResourceManifest><Resources id="G"><Image id="I" path="a.png" noalpha=""/></Resources></ResourceManifest>';
  a.ParseResources(xml);b.ParseResources(xml);
  if(!await a.LoadResources('G')||!await b.LoadResources('G'))throw Error('resource load failed');
  const image=a.GetImage('I'),canvas=document.createElement('canvas');canvas.width=4;canvas.height=4;
  const atlas=r.fromCanvas(canvas),release=r.releaseImage.bind(r),calls=[];
  r.releaseImage=im=>{calls.push(im===atlas?'atlas':'shared');release(im);if(im===atlas)throw Error('injected atlas release uncertainty');};
  loader.retireFontAtlas(atlas);
  let early;try{loader.cleanRetiredFontAtlases();}catch(e){early=e;}
  const first=await a.DisposeAsync().then(()=>null,e=>e),keep=b.GetImage('I')===image;
  const retirement=new SessionRetirement();
  await retirement.retire({resources:b,renderer:r});
  const result={mode,early:contains(early,'atlas release uncertainty'),firstPreserved:contains(first,'atlas release uncertainty'),keep,
   blocked:retirement.blocked,remaining:loader.sharedResourceState.entries.length,calls};
  result.pass=result.early&&result.firstPreserved&&keep&&result.blocked&&result.remaining===0&&calls.join(',')==='atlas,shared';
  return result;
 }
 const context=new AudioContext(),nativeClose=context.close.bind(context),make=context.createGain.bind(context);
 let release,closePromise,closeCalls=0,disconnects=0;
 const gate=new Promise(r=>release=r);
 context.close=()=>{closeCalls++;closePromise=gate.then(nativeClose);return closePromise;};
 const errors=[],initial=Error('injected gain connection failure'),fault=Error('injected gain release uncertainty');
 context.createGain=()=>{
  const gain=make(),disconnect=gain.disconnect.bind(gain),connect=gain.connect.bind(gain);
  gain.disconnect=(...args)=>{disconnects++;disconnect(...args);if(mode==='owned-constructor')throw fault;};
  if(mode==='owned-constructor')gain.connect=(...args)=>{connect(...args);throw initial;};
  return gain;
 };
 try{
  let failure,m,completion,done=false,same=false;
  if(mode==='owned-close'){
   m=new WebAudioSoundManager(source,e=>errors.push(String(e)),context);
   if(typeof m.DisposeAsync==='function'){
    completion=m.DisposeAsync();same=m.DisposeAsync()===completion;m.Dispose();
   }else{m.Dispose();completion=Promise.resolve();}
  }else{
   try{new WebAudioSoundManager(source,e=>errors.push(String(e)),context);}catch(e){failure=e;}
   completion=failure?.cleanup??Promise.resolve();
  }
  const observed=completion.then(()=>{done=true;return null;},e=>{done=true;return e;});
  await tick();
  const early={done,state:context.state,closeCalls,disconnects};
  release();const terminal=await observed;await closePromise;
  const result={mode,early,same,closed:context.state==='closed',closeCalls,disconnects,
   initial:contains(failure,initial.message),releasePreserved:contains(failure,fault.message)&&contains(terminal,fault.message),errors};
  result.pass=!early.done&&early.state!=='closed'&&early.closeCalls===1&&result.closed&&closeCalls===1&&disconnects===1&&
   (mode==='owned-close'?same&&!terminal:result.initial&&result.releasePreserved);
  return result;
 }finally{release();if(context.state!=='closed')await (closePromise??nativeClose());}
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--html',type=P,required=True);p.add_argument('--out',type=P,required=True)
 p.add_argument('--chromium',default='/usr/bin/chromium');p.add_argument('--expect-parent',action='store_true');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor="load('/examples/classic/main.mjs');"
 assert html.count(anchor)==1
 html=html.replace(anchor,"globalThis.__qaLoad=load;"+anchor,1)
 host_anchor='saveCoordinationChanged();\nsaves.start();'
 assert html.count(host_anchor)==1
 host_html=html.replace(host_anchor,host_anchor+'\n'+HOOK,1)
 a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
  version=b.version
  try:
   for mode in ['owned-close','owned-constructor','fallback-safe','fallback-fault','loader-history']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     host=mode.startswith('fallback-')
     await page.set_content(host_html if host else html,wait_until='domcontentloaded',timeout=20000)
     if host:
      await page.evaluate(SETUP,{'block':'never.png'})
      await page.evaluate('mode=>__contextQA.mode(mode)',mode)
      await page.locator('#boot').click()
      await page.wait_for_function('__contextQA.snapshot().contexts.length===1',timeout=10000)
      await page.wait_for_timeout(250)
      early=await page.evaluate('()=>__contextQA.snapshot()')
      await page.evaluate('()=>__contextQA.release()')
      await page.wait_for_function('!__contextQA.snapshot().busy&&!__contextQA.snapshot().pending',timeout=15000)
      await page.wait_for_function("__contextQA.snapshot().contexts[0].state==='closed'",timeout=10000)
      after=await page.evaluate('()=>__contextQA.snapshot()')
      good=early['busy'] and not early['game'] and early['canvases']==0 and early['contexts'][0]['state']!='closed' and after['contexts'][0]['closes']==1 and after['contexts'][0]['disconnects']==1
      good=good and (after['game'] and not after['blocked'] if mode=='fallback-safe' else not after['game'] and after['blocked'] and after['bootDisabled'] and 'Reload the page before loading another game' in after['warning'])
      result={'mode':mode,'early':early,'after':after,'pass':bool(good)}
      await page.evaluate('()=>__contextQA.cleanup()')
     else:result=await asyncio.wait_for(page.evaluate(JS,mode),timeout=15)
     result['status']='passed' if result['pass'] else 'failed'
    except Exception as e:result=dict(mode=mode,status='error',reason=str(e))
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='error'
    cases.append(result);await page.close()
  finally:await b.close()
 report=dict(chromium=version,cases=cases,htmlSha256=hashlib.sha256(raw).hexdigest(),scope=__doc__,expectedParent=a.expect_parent)
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if all(c['status']==('failed' if a.expect_parent else 'passed') for c in cases) else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=110)))
