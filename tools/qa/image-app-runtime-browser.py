#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual portable Classic UI and Canvas2D with controlled allocation/release faults.
Pixi adapter ownership is covered separately by structural framework tests, not GPU."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
ADAPTER=r"""async mode=>{
 const {CanvasReferenceRenderer,createBrowserImageLoader,ResourceManager,AppBase}=__qaLoad('/framework/index.js');
 const contains=(e,x)=>e===x||Array.from(e?.errors??[]).some(v=>contains(v,x));
 const renderer=new CanvasReferenceRenderer(64,48);
 if(mode==='image-config'){
  const records=[],source={readText:async()=>null,readPixels:async path=>path==='a.png'?{width:4,height:4,data:new Uint8ClampedArray(64).fill(255)}:null};
  const from=renderer.fromCanvas.bind(renderer),release=renderer.releaseImage.bind(renderer);
  const initial=Error('injected sampler configuration'),fault=Error('injected release uncertainty');
  let dirty=false,calls=0;renderer.fromCanvas=c=>{
   const im=from(c);c.source={set scaleMode(v){throw initial;}};
   records.push(c);return im;
  };
  renderer.releaseImage=im=>{calls++;release(im);if(dirty)throw fault;};
  const clean=createBrowserImageLoader(source,renderer);
  let e;try{await clean.load('a.png');}catch(error){e=error;}
  const cleanClose=await new ResourceManager(clean).DisposeAsync().then(()=>true,()=>false);
  const first={initial:e===initial,width:records[0].width,calls,cleanClose,history:clean.releaseErrors.length};
  dirty=true;const loader=createBrowserImageLoader(source,renderer);let notices=[];loader.onReleaseFailure=e=>notices.push(e);
  let err;try{await loader.load('a.png');}catch(error){err=error;}
  const close=await new ResourceManager(loader).DisposeAsync().then(()=>null,e=>e);
  const r={mode,first,second:{initial:contains(err,initial),cleanup:contains(err,fault),width:records[1].width,calls,history:loader.releaseErrors.length,notices:notices.length,close:contains(close,fault)}};
  r.pass=first.initial&&first.width===0&&first.calls===1&&first.cleanClose&&first.history===0&&r.second.initial&&r.second.cleanup&&r.second.width===0&&calls===2&&r.second.history===1&&r.second.notices===1&&r.second.close;
  renderer.destroy();return r;
 }
 const app=new AppBase(renderer),fault=Error('injected font retirement uncertainty'),calls=[];
 const actual=renderer.destroy.bind(renderer);
 renderer.destroy=()=>{calls.push('destroy');actual();};
 app.mWidgetManager.ReleaseOwnedFonts=()=>{calls.push('font');throw fault;};
 let err;try{app.Shutdown();}catch(e){err=e;}
 const sync={contains:contains(err,fault),width:renderer.canvas.width,shutdown:app.mShutdown,calls:[...calls]};
 if(renderer.canvas.width)actual();
 const next=new CanvasReferenceRenderer(64,48),other=new AppBase(next);
 let release,starts=0;const gate=new Promise(r=>release=r),real=next.destroy.bind(next);
 next.destroyAsync=async()=>{starts++;await gate;real();};
 const supported=typeof other.CloseAsync==='function';
 let early,after,reused=false;
 if(supported){
  const close=other.CloseAsync();reused=other.CloseAsync()===close;
  await Promise.resolve();await Promise.resolve();early={width:next.canvas.width,starts,shutdown:other.mShutdown};
  release();await close;after=next.canvas.width;
 }else{other.Shutdown();early={width:next.canvas.width,starts,shutdown:other.mShutdown};release();after=next.canvas.width;}
 return {mode,sync,supported,reused,early,after,pass:sync.contains&&sync.width===0&&sync.shutdown&&sync.calls.join(',')==='font,destroy'&&supported&&reused&&early.width===64&&early.starts===1&&early.shutdown&&after===0};
}"""
HOOK=r"""
window.__runtimeQA=(()=>{
 const {ButtonWidget,Font}=__qaLoad('/framework/index.js');
 const snapshot=()=>({busy,game:!!game,blocked:retirement.blocked,bootDisabled:boot.disabled,canvases:$('game').querySelectorAll('canvas').length,phases:retirement.blockingErrors.map(e=>e.phase)});
 return {snapshot,boot:()=>boot.dispatchEvent(new Event('click')),
  inject:async mode=>{
   const app=game,renderer0=renderer,loader=resources.imageLoader,cache=glyphCache;
   let saves=0,releases=0;const fault=Error('injected runtime resource release uncertainty');
   app.SaveCurrentCheckpoint=()=>{saves++;return true;};
   let subject;
   const release=renderer0.releaseImage.bind(renderer0);
   if(mode==='live-loader'){
    subject=await loader.load('atlas.png',{autoAlpha:false});
    renderer0.releaseImage=im=>{release(im);if(im===subject){releases++;throw fault;}};
    try{loader.dispose(subject);}catch(e){if(e!==fault)throw e;}
   }else if(mode==='live-glyph'){
    subject=cache.glyph('魚',12,false).image;
    renderer0.releaseImage=im=>{release(im);if(im===subject){releases++;throw fault;}};
    try{cache.Dispose();}catch(e){}
   }else{
    class Owned extends Font{
     Duplicate(){return new Owned();}
     Dispose(){releases++;throw fault;}
    }
    const button=new ButtonWidget(999);app.mWidgetManager.AddWidget(button);button.SetFont(new Owned());
    try{button.SetFont(null);}catch(e){}
   }
   const early=snapshot();
   await new Promise(r=>setTimeout(r,120));await retirement.whenIdle();
   const after=snapshot(),r={mode,early,after,saves,releases,width:renderer0.canvas.width};
   const phase={'live-loader':'runtime-images','live-glyph':'runtime-glyphs','live-widget':'runtime-widget-fonts'}[mode];
   r.pass=early.blocked&&early.bootDisabled&&after.blocked&&!after.game&&after.canvases===0&&r.width===0&&saves===0&&releases===1&&after.phases.includes(phase);
   // Parent may still be alive; this explicit fixture cleanup is after
   // the recorded result and not credited as candidate behavior.
   await dispose(false);await retirement.whenIdle();await pageAquarium.dispose();return r;
  }
 };
})();
"""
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
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  version=b.version
  try:
   for mode in ['image-config','app-close','live-loader','live-glyph','live-widget']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     host=mode.startswith('live-')
     await page.set_content(host_html if host else html,wait_until='domcontentloaded',timeout=20000)
     if host:
      await page.evaluate(SETUP,{'block':'never.png'})
      await page.evaluate('()=>__runtimeQA.boot()')
      await page.wait_for_function('!__runtimeQA.snapshot().busy && __runtimeQA.snapshot().game',timeout=15000)
      result=await asyncio.wait_for(page.evaluate('mode=>__runtimeQA.inject(mode)',mode),timeout=15)
     else:result=await asyncio.wait_for(page.evaluate(ADAPTER,mode),timeout=15)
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
