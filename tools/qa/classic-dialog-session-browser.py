#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Exercise actual bundled ClassicGame pause and native HTML dialog events.
No commercial assets. Fullscreen rejection and persisted pagehide are
explicit injected controls; not a physical fullscreen/BFCache test.
"""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__dialogQA=(()=>{
 const {CanvasReferenceRenderer,ResourceManager,Widget}=require('poplib-web');
 const {ClassicGame}=require('/dist/index.js');
 let app;
 const calls=[],names=[];
 function install(){
  const r=new CanvasReferenceRenderer(640,480,'legacy');
  const rm=new ResourceManager({},async()=>0);
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  app=new ClassicGame(r,rm,{storage,playerName:'DialogQA',persistRuns:false});
  const pause=app.SetHostSettingsOpen.bind(app);
  app.SetHostSettingsOpen=v=>{calls.push(v);pause(v);};
  const widget=new Widget();widget.Resize(0,0,640,480);app.mWidgetManager.AddWidget(widget);
  game=app;renderer=r;resources=rm;busy=false;
  $('game').appendChild(r.canvas);bindClassicInput(r.canvas,app);
  app.SetBackgrounded(false);
 }
 const state=()=>({open:displayDialog.open,nameOpen:fishDialog.open,paused:app.hostSettingsOpen,
  backgrounded:app.backgrounded,updates:app.mUpdateCount,calls:calls.slice(),names:names.slice(),expanded});
 async function run(kind){
  install();
  if(kind==='queued-display-close'){
   openDisplaySettings();
   const delivered=new Promise(resolve=>displayDialog.addEventListener('close',resolve,{once:true}));
   closeDisplaySettings();openDisplaySettings();
   const before=state();await delivered;
   app.SetBackgrounded(false);app.UpdateFrame();
   const after=state();
   closeDisplaySettings();app.UpdateFrame();
   const resumed=state();
   return {kind,before,after,resumed,pass:before.open&&before.paused&&after.open&&after.paused&&after.updates===before.updates&&resumed.updates===before.updates+1&&!resumed.paused};
  }
  if(kind==='native-name-close'){
   requestFishName('First',v=>names.push(v));
   const delivered=new Promise(resolve=>fishDialog.addEventListener('close',resolve,{once:true}));
   fishDialog.close();await delivered;
   const after=state();
   requestFishName('Second',v=>names.push(v));
   const reopened=state();
   if(fishDialog.open)finishFishName('Second');
   return {kind,after,reopened,final:state(),pass:after.names.length===1&&after.names[0]===null&&reopened.nameOpen&&names.length===2&&names[1]==='Second'};
  }
  if(kind==='stale-fullscreen-rejection'){
   let reject;gameShell.requestFullscreen=()=>new Promise((_,r)=>reject=r);
   toggleFullscreen();
   window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   reject(Error('injected obsolete rejection'));
   await new Promise(resolve=>setTimeout(resolve,0));
   const after=state();
   return {kind,after,pass:!after.expanded};
  }
  if(kind==='checkpoint-failure-suspend'){
   const suspended=[],set=pageAquarium.setSuspended.bind(pageAquarium);
   pageAquarium.setSuspended=v=>{suspended.push(v);set(v);};
   app.SaveCurrentCheckpoint=()=>{throw Error('injected checkpoint failure');};
   window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   const after=state();
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   app.SetBackgrounded(false);
   const resumed=state();
   return {kind,after,resumed,suspended,pass:after.backgrounded&&suspended[0]===true&&!resumed.backgrounded&&suspended.at(-1)===false};
  }
  throw Error('Unknown case');
 }
 return {run};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique bundled host anchor')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];errors=[];requests=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['queued-display-close','native-name-close','stale-fullscreen-rejection','checkpoint-failure-suspend']:
    ctx=await b.new_context(viewport={'width':900,'height':700})
    page=await ctx.new_page()
    page.on('pageerror',lambda e:errors.append({'case':kind,'error':str(e)}))
    page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     cases.append(await asyncio.wait_for(page.evaluate('kind=>__dialogQA.run(kind)',kind),timeout=8))
    finally:await ctx.close()
   report={'chromium':b.version,'cases':cases,'pageErrors':errors,
    'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),
    'scope':'Actual bundled ClassicGame with Canvas2D and synthetic empty resources; actual native HTML dialog close events; injected rejection/checkpoint failure and synthetic pagehide/pageshow; no commercial assets, physical fullscreen or BFCache claim.'}
  finally:await b.close()
 report['status']='passed' if len(cases)==4 and all(c['pass'] for c in cases) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
