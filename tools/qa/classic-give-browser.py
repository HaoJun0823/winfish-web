#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Portable give shortcut, shared modal controls and retirement; synthetic art/storage."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__giveQA=(()=>{
 const {ClassicGame,GameSelector,NoticeDialog,ProfileManager,newProfile,saveProfile,loadProfile,captureRun,Tank1Model,makeRunRandom,exportBackup}=require('/dist/index.js');
 const {CanvasReferenceRenderer,ResourceManager,Font,Image}=require('poplib-web');
 let app,beforeA,beforeB;
 function install(eligible){
  const pm=new ProfileManager(appStorage);pm.create('Alice');pm.create('Bob');pm.select('Alice');
  const p={...newProfile('Alice'),...(eligible?{tank:2,level:1,unlockedPets:[0,1,2,3,4]}:{}),shells:1200};
  p.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(21),1,[],p.tank,0,false,p.unlockedPets))};
  const other=newProfile('Bob');other.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(43)))};
  saveProfile(p,appStorage);saveProfile(other,appStorage);
  const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
  res.GetFontThrow=()=>font;res.GetSound=()=>-1;
  const sizes={SMALLDIE:[800,400,10,5],BUBBLES:[100,20,5,1],SMALLSWIM:[800,400,10,5],HUNGRYSWIM:[800,400,10,5],DIALOGBUTTON:[330,29,3,1],DIALOG:[240,240,1,1],SELECTORSCREEN:[640,480,1,1],
   BLANK:[107,34,1,1],OPTIONSBUTTON:[101,29,1,1],OPTIONSBUTTOND:[101,29,1,1],
   LEFTBUTTON:[276,29,3,1],CENTERBUTTON:[279,29,3,1],RIGHTBUTTON:[267,29,3,1],MAINBUTTON:[381,29,3,1],
   WAVE:[160,80,1,1],WAVESIDE:[160,80,1,1],TANKLIGHTING:[640,115,1,1],
   MENUBAR:[640,69,1,1],MENUBTNU:[58,60,1,1],MENUBTNO:[58,60,1,1],MENUBTND2:[58,60,1,1]};
  const images=new Map();
  res.GetImageThrow=id=>{
   if(!images.has(id)){
    const name=id.replace(/^IMAGE_/,'');const [width,height,cols,rows]=sizes[name]??(/^AQUARIUM[1-6]$/.test(name)?[640,480,1,1]:/^TANKMASK[1-6]$/.test(name)?[640,115,1,1]:[160,160,10,10]);
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const ctx=c.getContext('2d');ctx.fillStyle=name.startsWith('AQUARIUM')?'#13465a':name==='SMALLDIE'?'#925020':'#d8b567';ctx.fillRect(0,0,width,height);
    const im=new Image(width,height,c);im.mNumCols=cols;im.mNumRows=rows;images.set(id,im);
   }return images.get(id);
  };
  res.GetImage=id=>res.GetImageThrow(id);
  renderer=new CanvasReferenceRenderer(640,480);
  $('game').appendChild(renderer.canvas);$('game').hidden=false;gameShell.hidden=false;setup.hidden=true;
  const session={};clientSession=session;resources=res;
  const store={getItem:key=>appStorage.getItem(key),setItem(key,value){
   if(clientSession!==session||retirement.blocked||saveBlocked())throw Error('Game save owner retired or blocked');
   appStorage.setItem(key,value);
  }};
  app=new ClassicGame(renderer,res,{playerName:p.name,storage:store,persistRuns:true,random:makeRunRandom(17),
   requestShellTransfer:ownedCallback(session,openGiveDialog),onScreen:ownedCallback(session,screenChanged)});
  game=app;busy=false;app.booted=true;app.showSelector();bindClassicInput(renderer.canvas,app);app.DrawFrame();
  refreshProfiles('Alice');beforeA=exportBackup('Alice',appStorage);beforeB=exportBackup('Bob',appStorage);
  return state();
 }
 function state(){
  const a=exportBackup('Alice',appStorage),b=exportBackup('Bob',appStorage),x=a.profile.shells,y=b.profile.shells;
  a.profile.shells=beforeA.profile.shells;b.profile.shells=beforeB.profile.shells;
  return {open:giveDialog.open,home:$('shell-transfer').parentElement.id,selector:game?.current instanceof GameSelector,
   notice:game?.modal instanceof NoticeDialog,paused:!!game?.hostSettingsOpen,game:!!game,alice:x,bob:y,
   onlyBalanceChanges:JSON.stringify(a)===JSON.stringify(beforeA)&&JSON.stringify(b)===JSON.stringify(beforeB),
   selected:profiles.selected,transient:transientStorage,source:$('transfer-source').textContent,
   status:$('transfer-status').textContent};
 }
 return {install,state,idle:()=>retirement.whenIdle(),nativeBack:()=>window.__winfishHandleBack(),staleSave:()=>app.SaveCurrentCheckpoint()};
})();
"""


async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique host anchor')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for case in ['locked','cancel-and-back','confirm','invalid-and-dismiss','suspend']:
    ctx=await b.new_context(viewport={'width':1000,'height':800})
    page=await ctx.new_page();errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     initial=await page.evaluate('eligible=>__giveQA.install(eligible)',case!='locked')
     async def state():return await page.evaluate('()=>__giveQA.state()')
     async def word():
      await page.evaluate('()=>document.activeElement?.blur()')
      for ch in 'GiVe':await page.keyboard.press(ch)
     await word();opened=await state()
     if case=='locked':
      assert opened['notice'] and not opened['open'] and opened['selector'],opened
     else:
      assert opened['open'] and opened['home']=='give-panel' and opened['paused'] and opened['selector'],opened
      if case=='cancel-and-back':
       await page.locator('#give-close').click();s=await state();assert s['game'] and not s['open'] and s['home']=='transfer-home' and not s['paused'],s
       await word();assert (await state())['open'];assert await page.evaluate('()=>__giveQA.nativeBack()')
      elif case in ('confirm','invalid-and-dismiss'):
       await page.locator('#transfer-to').select_option('Bob')
       await page.locator('#transfer-amount').fill('350' if case=='confirm' else '1201')
       async def confirm(d):await d.accept()
       page.on('dialog',confirm);await page.locator('#transfer-confirm').click()
       if case=='confirm':
        await page.evaluate('()=>__giveQA.idle()');assert not await page.evaluate('()=>__giveQA.staleSave()')
       else:
        s=await state();assert s['open'] and s['alice']==1200 and s['bob']==200 and s['status'],s
        await page.keyboard.press('Escape')
      else:
       await page.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
       await page.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
     final=await state()
     assert final['onlyBalanceChanges'] and final['selected']=='Alice',final
     assert [final['alice'],final['bob']]==([850,550] if case=='confirm' else [1200,200]),final
     assert not final['open'] and final['home']=='transfer-home',final
     assert final['game']==(case!='confirm'),final
     result={'case':case,'status':'passed','initial':initial,'opened':opened,'final':final}
    except Exception as e:result={'case':case,'status':'failed','reason':str(e)}
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='failed'
    cases.append(result);await ctx.close()
   report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'cases':cases,
    'scope':'Actual compiled host, ClassicGame, CanvasReferenceRenderer, native DOM dialog and browser key/click/confirm events. Synthetic assets; browser transient storage; durable journal faults separately exercised in Node tests. Synthetic pagehide/pageshow.'}
  finally:await b.close()
 report['status']='passed' if all(c['status']=='passed' for c in cases) else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=70)))
