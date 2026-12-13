#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real Chromium PointerEvents and DOM capture, with a test-only bundled entry.
Playwright/CDP sends browser input; blur/focus and unsupported/invalid cases
are explicit synthetic tests elsewhere. No commercial assets or GPU.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=r"""()=>{
 const {AppBase,Widget}=window.__inputFixture;
 document.body.replaceChildren();document.body.style.cssText='margin:0;overflow:hidden';
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;canvas.style.cssText='display:block;width:640px;height:480px;touch-action:none';document.body.append(canvas);
 const app=new AppBase({width:640,height:480,render(){}}),wm=app.mWidgetManager,events=[],raw=[];
 const widget=new class extends Widget{
  MouseDown(x,y,c){events.push(['down',x,y,c]);}
  MouseUp(x,y,c){events.push(['up',x,y,c]);}
  MouseDrag(x,y){events.push(['drag',x,y]);}
  MouseLeave(){events.push(['leave']);}
 }();widget.Resize(0,0,640,480);wm.AddWidget(widget);wm.EnableNativeModal(true);wm.SetFocus(widget);
 for(const type of ['pointerdown','pointerup','pointermove','pointercancel','gotpointercapture','lostpointercapture'])
  canvas.addEventListener(type,e=>raw.push({type,id:e.pointerId,buttons:e.buttons,pointerType:e.pointerType,trusted:e.isTrusted}));
 app.BindInput(canvas);
 window.testInput={app,wm,canvas,widget,events,raw};
}"""
STATE=r"""()=>{
 const {wm,canvas,events,raw,widget}=window.testInput;
 const ids=[...new Set(raw.map(r=>r.id))];
 return {actual:wm.mNativeCapture.actual,buttons:wm.mNativeCapture.buttons,focus:wm.mHasFocus,
  captured:!!wm.mNativeCapture.captured,over:widget.mIsOver,held:ids.filter(id=>canvas.hasPointerCapture(id)),
  events:events.slice(),raw:raw.slice()};
}"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf-8');anchor="load('/examples/classic/main.mjs');"
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,"window.__inputFixture={...load('/framework/app.js'),...load('/framework/widgets.js')};",1)
 a.out.mkdir(parents=True,exist_ok=False)
 errors=[];requests=[];results=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['mouse-host-cancel','touch-host-cancel','touch-secondary-cancel','focus-roundtrip']:
    context=await b.new_context(viewport={'width':800,'height':600},has_touch=True)
    page=await context.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000);await page.evaluate(SETUP)
     if kind=='mouse-host-cancel' or kind=='focus-roundtrip':
      await page.mouse.move(100,120);await page.mouse.down()
      before=await page.evaluate(STATE)
      if kind=='focus-roundtrip':
       await page.evaluate("()=>{testInput.wm.KeyDown(65);window.dispatchEvent(new Event('blur'));}")
      else:
       await page.evaluate("()=>{const {app,wm}=testInput;if(app.CancelInput)app.CancelInput();else wm.CancelPointer();}")
      cancelled=await page.evaluate(STATE)
      await page.mouse.move(110,120);await page.mouse.up()
      if kind=='focus-roundtrip':
       await page.evaluate("()=>window.dispatchEvent(new Event('focus'))")
      await page.mouse.click(200,160);final=await page.evaluate(STATE)
      good=(before['actual']==1 and len(before['held'])==1 and cancelled['actual']==0 and not cancelled['held'] and
       not final['held'] and final['actual']==0 and sum(r[0]=='down' for r in final['events'])==2 and
       sum(r[0]=='up' for r in final['events'])==2 and (kind!='focus-roundtrip' or not cancelled['focus'] and final['focus']))
     else:
      cdp=await context.new_cdp_session(page)
      async def touch(typ,points):
       await cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':x,'y':y,'id':id} for x,y,id in points]})
      await touch('touchStart',[(100,120,1)])
      before=await page.evaluate(STATE)
      if kind=='touch-host-cancel':
       # Keep original touch physically down. A new finger must be able to
       # start after the host explicitly cancelled the first gesture.
       await page.evaluate("()=>{const {app,wm}=testInput;if(app.CancelInput)app.CancelInput();else wm.CancelPointer();}")
       cancelled=await page.evaluate(STATE)
       await touch('touchStart',[(100,120,1),(200,160,2)])
       middle=await page.evaluate(STATE)
       await touch('touchEnd',[(200,160,2)])
       await touch('touchEnd',[])
       final=await page.evaluate(STATE)
       good=(before['actual']==1 and len(before['held'])==1 and cancelled['actual']==0 and not cancelled['held']
        and middle['actual']==1 and sum(r[0]=='down' for r in middle['events'])==2 and
        not final['held'] and final['actual']==0 and sum(r[0]=='up' for r in final['events'])==2)
      else:
       await touch('touchStart',[(100,120,1),(200,160,2)])
       middle=await page.evaluate(STATE)
       await touch('touchCancel',[])
       cancelled=await page.evaluate(STATE)
       await touch('touchStart',[(300,200,3)]);await touch('touchEnd',[])
       final=await page.evaluate(STATE)
       good=(before['actual']==1 and middle['actual']==1 and sum(r[0]=='down' for r in middle['events'])==1
        and cancelled['actual']==0 and not cancelled['held'] and not final['held'] and final['actual']==0
        and sum(r[0]=='down' for r in final['events'])==2 and sum(r[0]=='up' for r in final['events'])==2)
     result={'kind':kind,'before':before,'cancelled':cancelled,'final':final,'pass':good,
      'syntheticFocusEvents':kind=='focus-roundtrip'}
     if kind.startswith('touch'):result['middle']=middle
     # Pointer events themselves are actually delivered by Chromium.
     result['trustedDowns']=sum(r['type']=='pointerdown' and r['trusted'] for r in final['raw'])
     result['pass']=result['pass'] and result['trustedDowns']>=2
     results.append(result)
    finally:await context.close()
   report={'chromium':b.version,'cases':results,'pageErrors':errors,'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),'scope':'Actual Chromium mouse/CDP touch events and DOM capture; test-only portable entry, explicit synthetic blur/focus; not physical touch hardware or commercial assets.'}
  finally:await b.close()
 report['status']='passed' if len(results)==4 and all(c['pass'] for c in results) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps({'status':report['status'],'cases':[{'kind':c['kind'],'pass':c['pass'],'trustedDowns':c['trustedDowns'],'beforeHeld':c['before']['held'],'cancelledHeld':c['cancelled']['held'],'finalHeld':c['final']['held']} for c in results],'pageErrors':errors,'externalRequests':report['externalRequests']},indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
