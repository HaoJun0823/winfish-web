#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Classic portable, Canvas2D, Unicode rasterization and managed font copies.
Controlled constructor and post-release faults; not physical/GPU validation."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('preview-font-release-browser.py')))['SETUP']
HOOK=r"""
window.__constructionQA=(()=>{
 const {CanvasReferenceRenderer}=__qaLoad('/framework/index.js');
 const proto=CanvasReferenceRenderer.prototype;
 const previous=Object.getOwnPropertyDescriptor(proto,'fromNativeFontPixels');
 const records=[];let release;const gate=new Promise(r=>release=r);
 let mode='pending-construction';
 const restore=()=>{if(previous)Object.defineProperty(proto,'fromNativeFontPixels',previous);else delete proto.fromNativeFontPixels;};
 Object.defineProperty(proto,'fromNativeFontPixels',{configurable:true,get(){
  restore();
  const renderer=this,destroy=renderer.destroy.bind(renderer);
  const record={renderer,destroy,closes:0,started:0};records.push(record);
  renderer.destroyAsync=async()=>{
   record.started++;
   if(mode==='pending-construction')await gate;
   record.closes++;destroy();
   if(mode==='construction-fault')throw Error('injected orphan renderer release uncertainty');
  };
  throw Error('injected preview loader construction failure');
 }});
 const snapshot=()=>({busy,game:!!game,gameCanvases:$('game').querySelectorAll('canvas').length,
  blocked:retirement.blocked,bootDisabled:boot.disabled,pending:!!pageAquarium.pending,
  phases:retirement.blockingErrors.map(e=>e.phase),warning:$('session-status').textContent,
  records:records.map(r=>({started:r.started,closes:r.closes,width:r.renderer.canvas.width}))});
 return {snapshot,mode:v=>mode=v,release,boot:()=>boot.dispatchEvent(new Event('click')),
  cleanup:async()=>{restore();release();await pageAquarium.dispose();await dispose(false);await retirement.whenIdle();
   for(const r of records)if(r.renderer.canvas.width)r.destroy();}};
})();
"""
ADAPTER=r"""async mode=>{
 const {CanvasReferenceRenderer,BrowserGlyphCache,ResourceManager,createBrowserImageLoader,ButtonWidget}=__qaLoad('/framework/index.js');
 const {SessionRetirement}=__qaLoad('/examples/classic/session-retirement.mjs');
 const renderer=new CanvasReferenceRenderer(640,480);
 const retirement=new SessionRetirement(),first=Error('injected release uncertainty'),second=Error('injected release uncertainty');
 const contains=(e,x)=>e===x||Array.from(e?.errors??[]).some(v=>contains(v,x));
 if(mode==='glyph-history'){
  const cache=new BrowserGlyphCache(renderer),calls=[],release=renderer.releaseImage.bind(renderer);
  const a=cache.glyph('魚',12,false),b=cache.glyph('水',12,true);
  const widths=[a.image.mWidth,b.image.mWidth];
  renderer.releaseImage=im=>{calls.push(im);release(im);if(im===a.image)throw new AggregateError([first,new AggregateError([first,second])]);};
  let early;try{cache.Dispose();}catch(e){early=e;}
  const result=await retirement.retire({renderer,glyphCache:cache});
  const r={mode,early:contains(early,first)&&contains(early,second),widths,calls:calls.length,blocked:retirement.blocked,
   history:cache.releaseErrors?.length??0,distinct:result.errors.length,
   phases:result.errors.map(e=>e.phase),canvasWidth:renderer.canvas.width};
  r.pass=r.early&&r.widths.every(n=>n>0)&&r.calls===2&&r.blocked&&r.history===2&&r.distinct===2&&r.phases.every(x=>x==='glyph-cache')&&r.canvasWidth===0;return r;
 }
 const {ClassicGame}=__qaLoad('/dist/index.js');
 const desc="SetDefaultPointSize 8; CreateLayer BASE; LayerSetImage BASE 'atlas.png'; LayerSetPointSize BASE 8; LayerSetAscent BASE 5; LayerSetCharWidths BASE ('A') (5); LayerSetImageMap BASE ('A') ((0,0,4,5)); CreateLayerFrom COPY BASE;";
 const loader=createBrowserImageLoader({readText:async()=>desc,readPixels:async()=>({width:8,height:8,data:new Uint8ClampedArray(256).fill(255)})},renderer);
 const resources=new ResourceManager(loader,undefined,true,true);
 resources.ParseResources('<ResourceManifest><Resources id="G"><Font id="F" path="font.txt"/></Resources></ResourceManifest>');
 const base=await resources.LoadFont('F');if(!base)throw Error(resources.GetErrorText());
 const game=new ClassicGame(renderer,resources),button=new ButtonWidget(42),manager=game.mWidgetManager;
 manager.AddWidget(button);button.SetFont(base);
 const original=button.mFont,dispose=original.Dispose.bind(original);let releases=0;
 original.Dispose=()=>{releases++;dispose();throw first;};
 let early;try{button.SetFont(base);}catch(e){early=e;}
 const afterReplace=base.ownershipState.fontDataRefs,unpublished=button.mFont===null;
 manager.RemoveWidget(button);
 const outcome=await retirement.retire({game,renderer,resources});
 const r={mode,early:contains(early,first),afterReplace,unpublished,releases,blocked:retirement.blocked,
  remaining:loader.sharedResourceState.entries.length,history:manager.fontReleaseErrors?.length??0,
  causeCount:outcome.errors.filter(e=>contains(e.error,first)).length,canvasWidth:renderer.canvas.width};
 r.pass=r.early&&afterReplace===1&&unpublished&&releases===1&&r.blocked&&r.remaining===0&&r.history===1&&r.causeCount===1&&r.canvasWidth===0;return r;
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
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  version=b.version
  try:
   for mode in ['pending-construction','construction-fault','glyph-history','button-font-history']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     host=mode in ('pending-construction','construction-fault')
     await page.set_content(host_html if host else html,wait_until='domcontentloaded',timeout=20000)
     if not host:result=await asyncio.wait_for(page.evaluate(ADAPTER,mode),timeout=15)
     else:
      await page.evaluate('mode=>__constructionQA.mode(mode)',mode)
      # The fixture dispatches the selection synchronously. For the new
      # implementation the boot button is intentionally disabled.
      setup=SETUP.replace("check(!document.getElementById('boot').disabled,'boot disabled');","")
      await page.evaluate(setup,{'block':'never.png'})
      await page.wait_for_function('__constructionQA.snapshot().records.length===1',timeout=10000)
      await page.wait_for_timeout(150)
      early=await page.evaluate('()=>__constructionQA.snapshot()')
      if mode=='pending-construction':
       await page.evaluate('()=>__constructionQA.boot()')
       await page.wait_for_timeout(150)
       mid=await page.evaluate('()=>__constructionQA.snapshot()')
       await page.evaluate('()=>__constructionQA.release()')
       await page.wait_for_function('!__constructionQA.snapshot().pending',timeout=10000)
       if not mid['game'] and not mid['busy']:await page.evaluate('()=>__constructionQA.boot()')
       await page.wait_for_function('!__constructionQA.snapshot().busy && __constructionQA.snapshot().game',timeout=15000)
       after=await page.evaluate('()=>__constructionQA.snapshot()')
       good=early['pending'] and early['bootDisabled'] and early['records'][0]['started']==1 and early['records'][0]['closes']==0 and mid['gameCanvases']==0 and after['game'] and not after['blocked'] and after['records'][0]['closes']==1 and after['records'][0]['width']==0
      else:
       mid=None
       await page.evaluate('()=>__constructionQA.boot()')
       await page.wait_for_function('!__constructionQA.snapshot().busy&&!__constructionQA.snapshot().pending',timeout=15000)
       after=await page.evaluate('()=>__constructionQA.snapshot()')
       good=after['blocked'] and after['bootDisabled'] and not after['game'] and after['records'][0]['closes']==1 and after['records'][0]['width']==0 and 'preview-renderer' in after['phases']
      result=dict(mode=mode,early=early,mid=mid,after=after,pass_=bool(good))
      result['pass']=result.pop('pass_')
      await page.evaluate('()=>__constructionQA.cleanup()')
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
