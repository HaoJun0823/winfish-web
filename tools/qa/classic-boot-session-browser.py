#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual bundled Classic boot, local File reads and retired host callbacks.
Synthetic assets and explicit deferred File I/O. No Pixi/GPU/OS unload claim."""
import argparse,ast,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
# Reuse the exact existing synthetic title asset fixture, with no blocked
# image decode. The script is tracked beside this one.
ASSET_SETUP=next(ast.literal_eval(n.value) for n in ast.parse(P(__file__).with_name('classic-boot-close-browser.py').read_text()).body
 if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=='SETUP' for x in n.targets))
HOOK=r"""
window.__bootSessionQA=(()=>{
 const {exportBackup,loadProfile}=require("/dist/index.js");
 const delay=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};};
 async function waitFor(fn){for(let i=0;i<800;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Fixture did not settle');}
 function select(id,files){
  const dt=new DataTransfer();for(const f of files)dt.items.add(f);
  $(id).files=dt.files;$(id).dispatchEvent(new Event('change'));
 }
 const local=(path,parts,type='text/plain')=>{
  const f=new File(parts,path.split('/').at(-1),{type});
  Object.defineProperty(f,'webkitRelativePath',{value:'fixture/'+path});return f;
 };
 const snapshot=()=>({busy,game:!!game,renderer:!!renderer,audio:!!audioSession,
  canvases:$('game').querySelectorAll('canvas').length,status:status.textContent,
  audioStatus:audioStatus.textContent,setupHidden:setup.hidden,preview:!!pendingSave,
  applyDisabled:apply.disabled});
 async function lateSong(){
  const pending=delay(),original=File.prototype.arrayBuffer;
  let requested=false,completed=false,appended=0;
  File.prototype.arrayBuffer=function(){
   if(this.name!=='qa.txt')return original.call(this);
   requested=true;return pending.promise.then(()=>original.call(this)).then(data=>{completed=true;return data;});
  };
  const watch=new MutationObserver(rows=>{for(const row of rows)for(const node of row.addedNodes)if(node.nodeName==='CANVAS')appended++;});
  watch.observe($('game'),{childList:true});
  try{
   select('folder',[local('properties/resources.xml',['<ResourceManifest/>'],'text/xml'),local('fishsongs/qa.txt',['# synthetic empty song\n'])]);
   boot.click();await waitFor(()=>requested);
   const before=snapshot();await dispose(false);message('Retired session');
   pending.resolve();await waitFor(()=>completed&&!busy);await new Promise(r=>setTimeout(r,0));
   const after=snapshot();
   return {kind:'late-song',before,after,appended,requested,completed,
    pass:before.busy&&before.audio&&!before.renderer&&!appended&&!after.game&&!after.renderer&&!after.audio&&after.status==='Retired session'&&!after.setupHidden};
  }finally{watch.disconnect();File.prototype.arrayBuffer=original;}
 }
 async function backupAcrossSuspend(){
  const pending=delay(),original=File.prototype.text;let requested=false,completed=false;
  const b=exportBackup('Player',appStorage);b.profile.shells=999;
  File.prototype.text=function(){if(this.name!=='qa-save.json')return original.call(this);
   requested=true;return pending.promise.then(()=>original.call(this)).then(text=>{completed=true;return text;});
  };
  try{
   select('import-save',[new File([JSON.stringify(b)],'qa-save.json')]);await waitFor(()=>requested);
   window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   pending.resolve();await waitFor(()=>completed);await new Promise(r=>setTimeout(r,0));
   const after=snapshot();window.confirm=()=>true;apply.click();
   const shells=loadProfile('Player',appStorage).shells;
   return {kind:'backup-suspend',after,shells,pass:!after.preview&&after.applyDisabled&&shells!==999};
  }finally{File.prototype.text=original;}
 }
 async function lateCallbacks(){
  boot.click();await waitFor(()=>!busy);
  if(!game||!presenter)throw Error('Synthetic boot failed: '+status.textContent);
  const app=game,effect=presenter,before=snapshot();
  await dispose(false);message('Current status');audioMessage('Current audio');
  // Invoke captured actual callbacks after retirement. This is an
  // explicit injected callback race, not an observed GPU failure.
  app.options.onStatus('Obsolete status');
  app.options.onScreen('virtual-observe');
  app.options.requestFishName('Obsolete',()=>{});
  effect.onFailure(Error('injected retired effect failure'));
  const after=snapshot();
  return {kind:'late-callbacks',before,after,nameOpen:fishDialog.open,observationHidden:observationTools.hidden,
   pass:before.game&&before.renderer&&!after.game&&!after.renderer&&!after.setupHidden&&after.status==='Current status'&&!fishDialog.open&&observationTools.hidden};
 }
 return {run:kind=>kind==='late-song'?lateSong():kind==='backup-suspend'?backupAcrossSuspend():lateCallbacks()};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];errors=[];requests=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['late-song','backup-suspend','late-callbacks']:
    ctx=await b.new_context(viewport={'width':900,'height':700})
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append({'case':kind,'error':str(e)}));page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     if kind=='late-callbacks':
      await page.evaluate(ASSET_SETUP,{'block':'never.png'})
     result=await asyncio.wait_for(page.evaluate('kind=>__bootSessionQA.run(kind)',kind),timeout=12)
     cases.append(result)
    finally:await ctx.close()
   report={'chromium':b.version,'cases':cases,'pageErrors':errors,
    'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),
    'scope':'Actual bundled host, ClassicGame/Canvas2D synthetic boot, actual local File reads/backup parser; injected retirement and late callbacks, synthetic pagehide/pageshow. Not physical Pixi/GPU, commercial assets, real BFCache or OS unload.'}
  finally:await b.close()
 report['status']='passed' if len(cases)==3 and all(c['pass'] for c in cases) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
