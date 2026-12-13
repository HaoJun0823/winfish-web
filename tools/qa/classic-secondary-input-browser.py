#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual bundled Classic host input and real Chromium CDP touch events.
Only expose a fixture in a test copy of the portable HTML. The game
adapter uses the actual framework AppBase; RightClick is a counting sink.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__secondaryQA=(()=>{
 const {AppBase,Widget}=require('poplib-web');
 const {logicalPoint,isTouchPointer}=require('./display.mjs');
 const {isBackgrounded}=require('./local-assets.mjs');
 let fixture;
 function install(){
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
  canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483646;touch-action:none';
  document.body.append(canvas);
  const events=[],raw=[],ordinary=[];
  const app=new AppBase({width:640,height:480,render(){}});
  const widget=new class extends Widget{
   MouseDown(x,y,c){events.push(['down',x,y,c]);}
   MouseUp(x,y,c){events.push(['up',x,y,c]);}
   MouseMove(x,y){events.push(['move',x,y]);}
   MouseDrag(x,y){events.push(['drag',x,y]);}
  }();widget.Resize(0,0,640,480);app.mWidgetManager.AddWidget(widget);app.mWidgetManager.EnableNativeCapture(true);
  app.RightClick=(...p)=>events.push(['right',...p]);app.SetBackgrounded=v=>{events.push(['background',v]);app.CancelInput();};
  app.SetHostSettingsOpen=v=>{events.push(['settings',v]);app.CancelInput();};
  app.GetSettings=()=>({musicVolume:.5,sfxVolume:.5,customCursors:false,pauseOnBlur:true});
  app.IsObserving=()=>false;app.SaveCurrentCheckpoint=()=>true;
  app.CloseAsync=async clean=>{app.Shutdown();await clean?.();};
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])
   canvas.addEventListener(type,e=>raw.push({type,id:e.pointerId,trusted:e.isTrusted}),{capture:true});
  game=app;renderer={canvas,render(){}};touchMode=true;busy=false;
  BIND_HERE
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])
   canvas.addEventListener(type,e=>ordinary.push({type,id:e.pointerId}));
  fixture={canvas,app,events,raw,ordinary,detach:hostInput};
  return state();
 }
 function state(){
  const {canvas,events,raw,ordinary,app}=fixture;
  return {armed:secondaryArmed,owner:OWNER_HERE,held:[...new Set(raw.map(x=>x.id))].filter(id=>canvas.hasPointerCapture(id)),
   events:events.slice(),raw:raw.slice(),ordinary:ordinary.slice(),actual:app.mWidgetManager.mNativeCapture.actual};
 }
 return {install,state,arm:()=>armSecondary(true),settings:()=>openDisplaySettings(),closeSettings:()=>closeDisplaySettings(),
  background:()=>window.dispatchEvent(new Event('winfish-native-background')),
  foreground:()=>window.dispatchEvent(new Event('winfish-native-foreground')),
  hide:()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})),
  show:()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})),
  detach:()=>dispose(false)};
})();
"""
async def main():
 ap=argparse.ArgumentParser();ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--legacy-block',type=P,help='Exact parent host listener block for negative control only')
 ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique bundled host anchor')
 # Parent block is extracted verbatim from its committed main.mjs.
 hook=HOOK.replace('BIND_HERE',a.legacy_block.read_text() if a.legacy_block else 'bindClassicInput(canvas,app);').replace('OWNER_HERE','secondaryPointer' if a.legacy_block else 'secondaryInput?.owner??null')
 html=html.replace(anchor,anchor+'\n'+hook,1);a.out.mkdir()
 results=[];errors=[];requests=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['isolated-two-fingers','display-settings','persisted-pagehide','session-detach']:
    ctx=await browser.new_context(viewport={'width':800,'height':600},has_touch=True)
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     await page.evaluate('()=>__secondaryQA.install()')
     await page.evaluate('()=>__secondaryQA.arm()')
     cdp=await ctx.new_cdp_session(page)
     async def touch(typ,points):
      await cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':x,'y':y,'id':id} for x,y,id in points]})
     async def state():return await page.evaluate('()=>__secondaryQA.state()')
     await touch('touchStart',[(100,120,1)]);before=await state()
     if kind=='isolated-two-fingers':
      await touch('touchStart',[(100,120,1),(200,160,2)])
      await touch('touchMove',[(140,140,1),(220,180,2)])
      await touch('touchEnd',[(140,140,1)])
      await touch('touchEnd',[]);middle=await state()
      good=not middle['ordinary'] and not middle['held'] and middle['owner'] is None
     elif kind=='display-settings':
      await page.evaluate('()=>__secondaryQA.settings()');middle=await state()
      good=not middle['held'] and middle['owner'] is None and not middle['armed']
      await page.evaluate('()=>__secondaryQA.closeSettings()');await touch('touchEnd',[])
     elif kind=='persisted-pagehide':
      await page.evaluate('()=>__secondaryQA.hide()');middle=await state()
      await page.evaluate('()=>__secondaryQA.arm()');blocked=await state()
      good=not middle['held'] and middle['owner'] is None and not blocked['armed']
      await touch('touchEnd',[]);await page.evaluate('()=>__secondaryQA.show()')
     else:
      await page.evaluate('()=>__secondaryQA.detach()');middle=await state()
      good=not middle['held'] and middle['owner'] is None
      await touch('touchEnd',[])
     final=await state()
     good=good and len(before['held'])==1 and sum(x[0]=='right' for x in final['events'])==1 and any(x['type']=='pointerdown' and x['trusted'] for x in before['raw'])
     results.append({'kind':kind,'pass':good,'before':before,'middle':middle,'final':final})
    finally:await ctx.close()
   report={'chromium':browser.version,'cases':results,'pageErrors':errors,'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),'legacyBlockSha256':hashlib.sha256(a.legacy_block.read_bytes()).hexdigest() if a.legacy_block else None,
    'scope':'Actual bundled Classic host boundary functions, actual AppBase and trusted CDP touch PointerEvents. Synthetic pagehide and counting RightClick adapter, no commercial assets, GPU or physical touch hardware.'}
  finally:await browser.close()
 report['status']='passed' if len(results)==4 and all(c['pass'] for c in results) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps({'status':report['status'],'cases':[{'kind':c['kind'],'pass':c['pass'],'beforeHeld':c['before']['held'],'middleHeld':c['middle']['held'],'ordinary':len(c['middle']['ordinary']),'middleOwner':c['middle']['owner']} for c in results],'pageErrors':errors},indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
