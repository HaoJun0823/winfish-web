#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Portable sandbox keyboard/touch integration with synthetic resources."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__sandboxQA=(()=>{
 const {ClassicGame,SandboxModel,GameSelector,Board,SandboxControls,TankMenu,newProfile,saveProfile,captureRun,Tank1Model,makeRunRandom,exportBackup}=require('/dist/index.js');
 const {CanvasReferenceRenderer,ResourceManager,Font,Image}=require('poplib-web');
 let app,store,before;
 function install(unlocked){
  const map=new Map();store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const p={...newProfile('SandboxQA'),finishedGame:true,tank:1,level:1,cyraxWins:1,bonusItemId:unlocked?6:5,unlockedPets:Array.from({length:24},(_,i)=>i),shells:321};
  p.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(12),1,[],1,0,true,p.unlockedPets,4))};saveProfile(p,store);
  before=JSON.stringify(exportBackup(p.name,store));
  const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
  res.GetFontThrow=()=>font;res.GetSound=()=>-1;
  const sizes={DIALOGBUTTON:[330,29,3,1],DIALOG:[240,240,1,1],SELECTORSCREEN:[640,480,1,1],
   BLANK:[107,34,1,1],OPTIONSBUTTON:[101,29,1,1],OPTIONSBUTTOND:[101,29,1,1],
   LEFTBUTTON:[276,29,3,1],CENTERBUTTON:[279,29,3,1],RIGHTBUTTON:[267,29,3,1],MAINBUTTON:[381,29,3,1],
   WAVE:[160,80,1,1],WAVESIDE:[160,80,1,1],TANKLIGHTING:[640,115,1,1],
   MENUBAR:[640,69,1,1],MENUBTNU:[58,60,1,1],MENUBTNO:[58,60,1,1],MENUBTND2:[58,60,1,1]};
  const images=new Map();
  res.GetImageThrow=id=>{
   if(!images.has(id)){
    const name=id.replace(/^IMAGE_/,'');const [width,height,cols,rows]=sizes[name]??(/^AQUARIUM[1-6]$/.test(name)?[640,480,1,1]:/^TANKMASK[1-6]$/.test(name)?[640,115,1,1]:[160,160,10,10]);
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const ctx=c.getContext('2d');ctx.fillStyle=name.startsWith('AQUARIUM')?'#13465a':'#d8b567';ctx.fillRect(0,0,width,height);
    const im=new Image(width,height,c);im.mNumCols=cols;im.mNumRows=rows;images.set(id,im);
   }return images.get(id);
  };
  res.GetImage=id=>res.GetImageThrow(id);
  renderer=new CanvasReferenceRenderer(640,480);
  renderer.canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483646;touch-action:none';
  document.body.append(renderer.canvas);
  app=new ClassicGame(renderer,res,{playerName:p.name,storage:store,persistRuns:true});
  game=app;busy=false;app.booted=true;app.showSelector();bindClassicInput(renderer.canvas,app);app.DrawFrame();
  return state();
 }
 function state(){
  const m=app.board?.model;
  return {selector:app.current instanceof GameSelector,entry:app.current instanceof GameSelector&&app.current.buttons.has(10),
   sandbox:m instanceof SandboxModel,fish:m?.fish.length??0,pets:m?[...Array(24).keys()].filter(i=>!!m[require('/dist/index.js').PET_KEYS[i]]).length:0,aliens:m?.aliens.length??0,
   paused:m?.paused??false,menu:app.modal instanceof TankMenu,palette:app.modal instanceof SandboxControls,
   background:m?.background??null,money:m?.money??null,saveUnchanged:before===JSON.stringify(exportBackup('SandboxQA',store))};
 }
 return {install,state,draw:()=>app.DrawFrame(),checkpoint:()=>app.SaveCurrentCheckpoint(),advance:()=>{app.UpdateFrame();app.DrawFrame();}};
})();
"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique host anchor')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];sequence=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a']
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for case in ['locked','keyboard','touch']:
    ctx=await b.new_context(viewport={'width':850,'height':650},has_touch=case=='touch')
    page=await ctx.new_page();errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     initial=await page.evaluate('unlocked=>__sandboxQA.install(unlocked)',case!='locked')
     async def state():return await page.evaluate('()=>__sandboxQA.state()')
     if case=='locked':
      for key in sequence:await page.keyboard.press(key)
      final=await state();assert final['selector'] and not final['entry'] and final['saveUnchanged']
     elif case=='keyboard':
      for key in sequence:await page.keyboard.press(key)
      entered=await state();assert entered['sandbox'] and entered['money']==999999
      await page.keyboard.press('1');await page.keyboard.press('q');await page.keyboard.press('z');await page.keyboard.press('+')
      spawned=await state();assert [spawned[k] for k in ['fish','pets','aliens','background']]==[3,1,1,2]
      # Repeated keys, text input and control shortcuts must not spawn.
      await page.keyboard.down('1');await page.keyboard.down('1');await page.keyboard.up('1')
      await page.evaluate("()=>{const i=document.createElement('input');i.id='qa-input';document.body.append(i);i.focus();}")
      await page.keyboard.press('1');await page.keyboard.press('Control+1')
      assert (await state())['fish']==4
      await page.evaluate("()=>{document.getElementById('qa-input').remove();document.activeElement?.blur();}")
      await page.keyboard.press('Space');assert (await state())['menu']
      await page.keyboard.press('1');assert (await state())['fish']==4
      await page.keyboard.press('Space');assert not (await state())['paused']
      await page.evaluate('()=>__sandboxQA.advance()')
      assert await page.evaluate('()=>__sandboxQA.checkpoint()')
      await page.keyboard.press('Space');await page.mouse.click(320,320)
      final=await state();assert final['selector'] and final['saveUnchanged']
     else:
      await page.touchscreen.tap(380,457);assert (await state())['sandbox']
      await page.touchscreen.tap(400,15);assert (await state())['palette']
      await page.touchscreen.tap(70,76);await page.touchscreen.tap(70,163);await page.touchscreen.tap(70,310)
      spawned=await state();assert [spawned[k] for k in ['fish','pets','aliens']]==[3,1,1]
      await page.touchscreen.tap(300,392);assert (await state())['background']==2
      await page.touchscreen.tap(500,392);assert not (await state())['paused']
      await page.evaluate('()=>__sandboxQA.advance()')
      assert await page.evaluate('()=>__sandboxQA.checkpoint()')
      await page.touchscreen.tap(560,15);assert (await state())['menu']
      await page.touchscreen.tap(320,320);final=await state();assert final['selector'] and final['saveUnchanged']
     result={'case':case,'status':'passed','initial':initial,'final':final}
     if case!='locked':result['spawned']=spawned
    except Exception as e:result={'case':case,'status':'failed','reason':str(e)}
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='failed'
    cases.append(result);await ctx.close()
   report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'cases':cases,
    'scope':'Actual bundled ClassicGame, host keyboard, CanvasReferenceRenderer and browser pointer/touch input. Synthetic resources and memory storage; no commercial art or physical device claim.'}
  finally:await b.close()
 report['status']='passed' if all(c['status']=='passed' for c in cases) else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=60)))
