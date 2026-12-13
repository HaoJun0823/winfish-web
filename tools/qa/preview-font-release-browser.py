#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Chromium Classic UI, local synthetic PNGs, Canvas2D and font leases.
Native cleanup calls are followed by explicitly injected exceptions.
No commercial assets, audible output or GPU claim."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
SETUP=SETUP.replace('const loading={STINKY:[800,240]};',
 'const loading={STINKY:[800,240]},preview={AQUARIUM1:[640,480],BUBBLES:[100,20],SIMSWIM1:[800,240],SIMSWIM2:[800,240],SIMSWIM3:[800,240]};')
SETUP=SETUP.replace('...loading,atlas:', '...loading,...preview,atlas:')
SETUP=SETUP.replace("+img(loading)+'</Resources></ResourceManifest>'", "+img(loading)+'</Resources><Resources id=\"Preview\">'+img(preview)+'</Resources></ResourceManifest>'")
HOOK=r"""
window.__previewQA=(()=>{
 const owners=[],gates=[];
 const make=pageAquarium.makeResources.bind(pageAquarium);
 pageAquarium.makeResources=(source,own)=>{
  const pair=make(source,own),record={pair,releases:0,destroys:0,asyncDestroys:0};
  owners.push(record);
  const release=pair.renderer.releaseImage.bind(pair.renderer),destroy=pair.renderer.destroy.bind(pair.renderer);
  pair.renderer.releaseImage=im=>{record.releases++;const value=release(im);if(record.releaseFault&&record.releases===1)throw Error('injected preview image release uncertainty');return value;};
  pair.renderer.destroy=()=>{record.destroys++;const value=destroy();if(record.destroyFault)throw Error('injected preview renderer release uncertainty');return value;};
  return pair;
 };
 const snapshot=()=>({busy,game:!!game,bootDisabled:boot.disabled,blocked:retirement.blocked,
  pending:!!pageAquarium.pending,preview:!!pageAquarium.renderer,previewChildren:$('page-aquarium').querySelectorAll('canvas').length,
  gameChildren:$('game').querySelectorAll('canvas').length,
  phases:retirement.blockingErrors.map(e=>e.phase),
  owners:owners.map(r=>({releases:r.releases,destroys:r.destroys,asyncDestroys:r.asyncDestroys,width:r.pair.renderer.canvas.width})),
  warning:$('session-status').textContent});
 const selectAgain=()=>folder.dispatchEvent(new Event('change'));
 return {snapshot,selectAgain,syntheticBoot:()=>boot.dispatchEvent(new Event('click')),
  delayDestroy:()=>{
   const r=owners[0];let release;const gate=new Promise(resolve=>release=resolve);gates.push(release);
   r.pair.renderer.destroyAsync=async()=>{r.asyncDestroys++;await gate;r.pair.renderer.destroy();};
  },
  fault:(both=false)=>{owners[0].releaseFault=true;owners[0].destroyFault=both;},
  release:()=>{for(const fn of gates.splice(0))fn();},
  cleanup:async()=>{for(const fn of gates.splice(0))fn();await pageAquarium.dispose();await dispose(false);await retirement.whenIdle();}
 };
})();
"""
FONT=r"""async ()=>{
 const {CanvasReferenceRenderer,createBrowserImageLoader,ResourceManager}=__qaLoad('/framework/index.js');
 const {SessionRetirement}=__qaLoad('/examples/classic/session-retirement.mjs');
 const descriptor="SetDefaultPointSize 8; CreateLayer BASE; LayerSetImage BASE 'atlas.png'; LayerSetPointSize BASE 8; LayerSetAscent BASE 5; LayerSetCharWidths BASE ('A') (5); LayerSetImageMap BASE ('A') ((0,0,4,5)); CreateLayerFrom COPY BASE;";
 const renderer=new CanvasReferenceRenderer(64,48);
 const loader=createBrowserImageLoader({readText:async()=>descriptor,readPixels:async()=>({width:8,height:8,data:new Uint8ClampedArray(256).fill(255)})},renderer);
 const a=new ResourceManager(loader,undefined,true,true),b=new ResourceManager(loader,undefined,true,true);
 const xml='<ResourceManifest><Resources id="G"><Font id="F" path="font.txt"/></Resources></ResourceManifest>';
 a.ParseResources(xml);b.ParseResources(xml);
 const f=await a.LoadFont('F'),g=await b.LoadFont('F');
 if(!f||!g)throw Error(a.GetErrorText()+' / '+b.GetErrorText());
 const image=g.GetActiveImage(0),refs=f.owner.leases,calls=[],fault=Error('injected font lease release uncertainty');
 const contains=(e,needle)=>String(e?.message??e).includes(needle)||Array.from(e?.errors??[]).some(x=>contains(x,needle));
 for(const ref of refs){const release=ref.release.bind(ref);ref.release=()=>{calls.push(ref);release();if(calls.length===1)throw fault;};}
 let early;try{f.Dispose();}catch(e){early=e;}
 const afterFont=loader.sharedResourceState.entries[0].refs;
 const first=await a.DisposeAsync().then(()=>null,e=>e),keep=g.GetActiveImage(0)===image;
 const retirement=new SessionRetirement();await retirement.retire({resources:b,renderer});
 const result={mode:'font-leases',early:contains(early,fault.message),firstPreserved:contains(first,fault.message),calls:calls.length,afterFont,keep,
  blocked:retirement.blocked,remaining:loader.sharedResourceState.entries.length,canvasWidth:renderer.canvas.width};
 result.pass=result.early&&result.firstPreserved&&result.calls===2&&afterFont===2&&keep&&result.blocked&&result.remaining===0&&result.canvasWidth===0;
 return result;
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
   for mode in ['pending-preview','preview-dual-fault','late-preview-fault','font-leases']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html if mode=='font-leases' else host_html,wait_until='domcontentloaded',timeout=20000)
     if mode=='font-leases':result=await asyncio.wait_for(page.evaluate(FONT),timeout=15)
     else:
      late=mode=='late-preview-fault'
      await page.evaluate(SETUP,{'block':'AQUARIUM1.png' if late else 'never.png'})
      if late:
       await page.wait_for_function("__bootCloseTest.reads.includes('AQUARIUM1.png')",timeout=10000)
       await page.evaluate('()=>{__previewQA.fault();__bootCloseTest.restore();__previewQA.selectAgain();}')
       await page.wait_for_function('__previewQA.snapshot().preview && __previewQA.snapshot().owners.length===2',timeout=10000)
       early=await page.evaluate('()=>__previewQA.snapshot()')
       await page.evaluate('()=>__bootCloseTest.release()')
       await page.wait_for_function('__previewQA.snapshot().owners[0].destroys===1',timeout=10000)
       await page.wait_for_timeout(120)
       after=await page.evaluate('()=>__previewQA.snapshot()')
       good=early['pending'] and early['bootDisabled'] and after['blocked'] and not after['preview'] and after['previewChildren']==0 and after['owners'][0]['releases']==1 and after['owners'][1]['destroys']==1
      else:
       await page.wait_for_function('__previewQA.snapshot().preview',timeout=10000)
       if mode=='pending-preview':await page.evaluate('()=>__previewQA.delayDestroy()')
       else:await page.evaluate('()=>__previewQA.fault(true)')
       await page.evaluate('()=>__previewQA.selectAgain()')
       await page.wait_for_timeout(150)
       early=await page.evaluate('()=>__previewQA.snapshot()')
       if mode=='pending-preview':
        # A synthetic click exercises the handler even when the DOM control is disabled.
        await page.evaluate('()=>__previewQA.syntheticBoot()')
        await page.wait_for_timeout(150)
        mid=await page.evaluate('()=>__previewQA.snapshot()')
        await page.evaluate('()=>__previewQA.release()')
        await page.wait_for_function('!__previewQA.snapshot().pending',timeout=10000)
        if not mid['game'] and not mid['busy']:
         await page.evaluate('()=>__previewQA.syntheticBoot()')
        await page.wait_for_function('!__previewQA.snapshot().busy && __previewQA.snapshot().game',timeout=15000)
        after=await page.evaluate('()=>__previewQA.snapshot()')
        good=early['pending'] and early['bootDisabled'] and early['owners'][0]['asyncDestroys']==1 and early['owners'][0]['destroys']==0 and not mid['game'] and mid['gameChildren']==0 and after['game'] and not after['blocked'] and after['owners'][0]['destroys']==1
       else:
        mid=None
        after=await page.evaluate('()=>__previewQA.snapshot()')
        good=after['blocked'] and after['bootDisabled'] and not after['preview'] and len(after['owners'])==1 and after['owners'][0]['releases']==5 and after['owners'][0]['destroys']==1 and {'preview-resources','preview-renderer'}.issubset(after['phases'])
      result={'mode':mode,'early':early,'after':after,'pass':bool(good)}
      if mode=='pending-preview':result['mid']=mid
      await page.evaluate('()=>__previewQA.cleanup()')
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
