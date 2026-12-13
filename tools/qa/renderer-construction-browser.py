#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Chromium Canvas2D, DOM, Classic startup and retirement.
The FramePresenter test uses real DOM and a structural WebGL endpoint."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
DIRECT=r"""async mode=>{
 const {CanvasReferenceRenderer,NativePixelReferenceRenderer,NativeSoftwareReferenceRenderer}=__qaLoad('/framework/index.js');
 const has=(e,x)=>e===x||Array.from(e?.errors??[]).some(v=>has(v,x));
 const create=document.createElement.bind(document),initial=Error('injected construction fault'),cleanup=Error('injected rollback uncertainty');
 const rows=[];
 try{
  if(mode==='constructors'){
   for(const Renderer of [CanvasReferenceRenderer,NativePixelReferenceRenderer,NativeSoftwareReferenceRenderer])for(const dirty of [false,true]){
    let canvas,actual=false,removed=0;
    document.createElement=(tag,...args)=>{
     const c=create(tag,...args);if(tag!=='canvas')return c;
     canvas=c;const get=c.getContext.bind(c),remove=c.remove.bind(c);
     c.getContext=(...a)=>{actual=get(...a) instanceof CanvasRenderingContext2D;throw initial;};
     c.remove=()=>{removed++;remove();if(dirty)throw cleanup;};return c;
    };
    let error;try{new Renderer(64,48);}catch(e){error=e;}
    rows.push({renderer:Renderer.name,dirty,actual,removed,width:canvas.width,height:canvas.height,original:has(error,initial),cleanup:has(error,cleanup),typed:error?.name==='RendererInitializationCleanupError'});
    canvas.width=canvas.height=0;
   }
   const pass=rows.every(r=>r.actual&&r.removed===1&&r.width===0&&r.height===0&&r.original&&r.cleanup===r.dirty&&r.typed===r.dirty);
   return {mode,rows,pass};
  }
  let canvas,actual=false,frames=0,removes=[],callbacks=[];
  document.createElement=(tag,...args)=>{
   const c=create(tag,...args);if(tag!=='canvas')return c;
   canvas=c;
   const get=c.getContext.bind(c),add=c.addEventListener.bind(c),remove=c.removeEventListener.bind(c);
   c.getContext=(...a)=>{const ctx=get(...a);actual=ctx instanceof CanvasRenderingContext2D;const put=ctx.putImageData.bind(ctx);ctx.putImageData=(...args)=>{frames++;return put(...args);};return ctx;};
   c.addEventListener=(name,fn,...a)=>{add(name,fn,...a);callbacks.push(fn);if(name==='contextrestored')throw initial;};
   c.removeEventListener=(name,fn,...a)=>{removes.push(name);remove(name,fn,...a);if(name==='contextlost')throw cleanup;};
   return c;
  };
  let error;try{new NativeSoftwareReferenceRenderer(64,48);}catch(e){error=e;}
  for(const fn of callbacks)fn();
  const result={mode,actual,frames,removes,width:canvas.width,height:canvas.height,original:has(error,initial),cleanup:has(error,cleanup),typed:error?.name==='RendererInitializationCleanupError'};
  canvas.width=canvas.height=0;
  result.pass=actual&&frames===0&&removes.join(',')==='contextlost,contextrestored'&&result.width===0&&result.height===0&&result.original&&result.cleanup&&result.typed;
  return result;
 }finally{document.createElement=create;}
}"""
HOOK=r"""
window.__rendererQA=(()=>{
 const {AppBase}=__qaLoad('/framework/index.js');
 const snapshot=()=>({busy,game:!!game,blocked:retirement.blocked,disabled:boot.disabled,pending:retirement.pending,previewPending:pageAquarium.pending,canvases:$('game').querySelectorAll('canvas').length,phases:retirement.blockingErrors.map(e=>e.phase)});
 return {snapshot,boot:()=>boot.dispatchEvent(new Event('click')),
  bootFault:async mode=>{
   const initial=Error('injected setup failure'),cleanup=Error('injected cleanup failure');
   const create=document.createElement.bind(document),bind=AppBase.prototype.BindInput;
   let target,removes=0,actual=false;
   if(mode==='host-renderer'){
    document.createElement=(tag,...args)=>{
     const c=create(tag,...args);if(tag!=='canvas'||target)return c;
     const get=c.getContext.bind(c),remove=c.remove.bind(c);
     c.getContext=(kind,options)=>{
      const context=get(kind,options);
      if(kind==='2d'&&options?.alpha===false&&c.width===640&&c.height===480){target=c;actual=context instanceof CanvasRenderingContext2D;throw initial;}
      return context;
     };
     c.remove=()=>{remove();if(c===target){removes++;throw cleanup;}};return c;
    };
   }else{
    AppBase.prototype.BindInput=function(canvas){
     target=canvas;actual=canvas instanceof HTMLCanvasElement;
     const add=canvas.addEventListener.bind(canvas),remove=canvas.removeEventListener.bind(canvas);
     canvas.addEventListener=(name,fn,...args)=>{add(name,fn,...args);if(name==='pointerup')throw initial;};
     canvas.removeEventListener=(name,fn,...args)=>{remove(name,fn,...args);removes++;if(name==='pointerdown')throw cleanup;};
     try{return bind.call(this,canvas);}finally{canvas.addEventListener=add;canvas.removeEventListener=remove;}
    };
   }
   try{
    await boot.dispatchEvent(new Event('click'));
    for(let i=0;i<500&&(busy||retirement.pending);i++)await new Promise(r=>setTimeout(r,10));
    const after=snapshot(),result={mode,actual,removes,width:target?.width??null,after};
    result.pass=actual&&removes>0&&after.blocked&&after.disabled&&!after.game&&!after.pending&&after.canvases===0&&result.width===0&&after.phases.includes(mode==='host-renderer'?'renderer-init-cleanup':'input-init-cleanup');
    return result;
   }finally{document.createElement=create;AppBase.prototype.BindInput=bind;await dispose(false);await retirement.whenIdle();if(target)target.width=target.height=0;}
  },
  presenterFault:async()=>{
   const p=presenter,app=game,original=renderer.canvas,create=document.createElement.bind(document);
   let canvas,removed=[],prevents=0,notices=0;
   const add=p.parent.appendChild.bind(p.parent);
   const fault=Error('injected listener rollback uncertainty');
   document.createElement=(tag,...args)=>{
    const c=create(tag,...args);if(tag!=='canvas')return c;
    canvas=c;const get=c.getContext.bind(c),remove=c.removeEventListener.bind(c),listen=c.addEventListener.bind(c);
    // Structural WebGL context: actual attachment/removal uses DOM.
    c.getContext=(type,...a)=>type==='webgl2'?{isContextLost:()=>false}:get(type,...a);
    c.addEventListener=(name,fn,...a)=>listen(name,fn,...a);
    c.removeEventListener=(name,fn,...a)=>{remove(name,fn,...a);removed.push(name);if(name==='webglcontextlost')throw fault;};
    return c;
   };
   p.parent.appendChild=c=>{const node=add(c);if(c===canvas)throw Error('injected append failure after attachment');return node;};
   app.SaveCurrentCheckpoint=()=>{notices++;return true;};
   try{
    p.set({filter:'sharp',strength:.5});
    const early=snapshot();await new Promise(r=>setTimeout(r,100));await retirement.whenIdle();
    const after=snapshot();
    const e=new Event('webglcontextlost',{cancelable:true});canvas?.dispatchEvent(e);prevents=+e.defaultPrevented;
    const result={mode:'presenter',early,after,removed,prevents,checkpointCalls:notices,effectAttached:!!canvas?.isConnected,effectWidth:canvas?.width,gameWidth:original.width};
    result.pass=early.blocked&&after.blocked&&!after.game&&after.canvases===0&&removed.join(',')==='webglcontextlost,webglcontextrestored'&&prevents===0&&!result.effectAttached&&result.effectWidth===0&&result.gameWidth===0&&notices===0&&after.phases.includes('runtime-presenter');
    return result;
   }finally{document.createElement=create;p.parent.appendChild=add;await dispose(false);await retirement.whenIdle();canvas?.remove();}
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
   for mode in ['constructors','native-listeners','host-renderer','host-input','presenter']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     if mode in ['constructors','native-listeners']:
      await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
      result=await page.evaluate(DIRECT,mode)
     else:
      await page.set_content(host_html,wait_until='domcontentloaded',timeout=20000)
      await page.evaluate(SETUP,{'block':'never.png'})
      await page.wait_for_function('!__rendererQA.snapshot().previewPending',timeout=10000)
      if mode=='presenter':
       await page.evaluate('()=>__rendererQA.boot()')
       await page.wait_for_function('!__rendererQA.snapshot().busy && __rendererQA.snapshot().game',timeout=15000)
       result=await asyncio.wait_for(page.evaluate('()=>__rendererQA.presenterFault()'),timeout=15)
      else:result=await asyncio.wait_for(page.evaluate('mode=>__rendererQA.bootFault(mode)',mode),timeout=15)
     result['status']='passed' if result['pass'] else 'failed'
    except Exception as e:result=dict(mode=mode,status='error',reason=str(e))
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='error'
    cases.append(result);await page.close()
  finally:await b.close()
 report=dict(chromium=version,cases=cases,htmlSha256=hashlib.sha256(raw).hexdigest(),scope=__doc__,expectedParent=a.expect_parent)
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if all(c['status']==('failed' if a.expect_parent else 'passed') for c in cases) else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=120)))
