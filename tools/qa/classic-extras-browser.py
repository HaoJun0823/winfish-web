#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual compiled Classic key routing and Canvas rendering; synthetic art/storage."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__extrasQA=(()=>{
 const {ClassicGame,Board,GameSelector,TankMenu,classicExtras,manualBubbles,CLASSIC_CODES,EXTRA,newProfile,saveProfile,captureRun,makeRunRandom,exportBackup}=require('/dist/index.js');
 const {CanvasReferenceRenderer,ResourceManager,Font,Image}=require('poplib-web');
 let app,store,before,runBefore;
 function install(unlocked){
  const map=new Map();store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const p=newProfile('ExtrasQA');saveProfile(p,store);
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
  renderer.canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483646;touch-action:none';
  document.body.append(renderer.canvas);
  app=new ClassicGame(renderer,res,{playerName:p.name,storage:store,persistRuns:true,random:makeRunRandom(17)});
  game=app;busy=false;app.booted=true;app.showSelector();app.startTank();bindClassicInput(renderer.canvas,app);app.DrawFrame();
  before=JSON.stringify(exportBackup(p.name,store));runBefore=JSON.stringify(captureRun(app.board.model));return state();
 }
 function state(){
  const m=app.board.model;
  const backup=exportBackup('ExtrasQA',store),prior=JSON.parse(before);
  delete backup.profile.settings;delete prior.profile.settings;
  const ctx=renderer.canvas.getContext('2d'),pixel=Array.from(ctx.getImageData(20,140,1,1).data);
  return {flags:classicExtras(m),bubbleCount:manualBubbles(m,m.tickCount).length,paused:m.paused,menu:app.modal instanceof TankMenu,
   runUnchanged:runBefore===JSON.stringify(captureRun(m)),saveUnchanged:JSON.stringify(backup)===JSON.stringify(prior),pixel,
   settings:app.GetSettings().classicExtras??0};
 }
 return {install,state,draw:()=>app.DrawFrame(),clearInput:()=>app.CancelInput()};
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
   for case in ['all-words','guarded-input','bubble-and-backdrop']:
    ctx=await b.new_context(viewport={'width':850,'height':650})
    page=await ctx.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     initial=await page.evaluate('()=>__extrasQA.install(true)')
     async def state():return await page.evaluate('()=>__extrasQA.state()')
     async def word(value):
      for ch in value:await page.keyboard.press(ch)
     samples=[]
     if case=='all-words':
      for code,expected in [('wavy',1),('prego',3),('void',7),('space',11),('zombie',27),('welovebetatesters',59),('supermegaultra',123),('time',251)]:
       await word(code);s=await state();assert s['flags']==expected and s['settings']==expected and s['runUnchanged'] and s['saveUnchanged'],(code,s)
       samples.append({'code':code,'flags':s['flags']})
      await page.evaluate('()=>__extrasQA.draw()')
     elif case=='guarded-input':
      await word('wav');await page.keyboard.press('Space');assert (await state())['menu'];await word('y');await page.keyboard.press('Space');await word('y');assert (await state())['flags']==0
      await page.evaluate("()=>{const i=document.createElement('input');i.id='qa-input';document.body.append(i);i.focus();}")
      await word('space');await word('b');assert (await state())['flags']==0 and (await state())['bubbleCount']==0
      await page.evaluate("()=>{document.getElementById('qa-input').remove();document.activeElement?.blur();}")
      await page.keyboard.press('Control+b');assert (await state())['bubbleCount']==0
      await word('zombie');assert (await state())['flags']==16
     else:
      await word('void');await page.evaluate('()=>__extrasQA.draw()');white=await state()
      assert white['pixel']==[255,255,255,255],white
      await word('space');await page.evaluate('()=>__extrasQA.draw()');space=await state()
      assert space['pixel']==[0,0,0,255],space
      await word('space');await page.evaluate('()=>__extrasQA.draw()');normal=await state()
      assert normal['pixel']==initial['pixel'],(normal,initial)
      await page.keyboard.press('B');await page.evaluate('()=>__extrasQA.draw()')
      assert 2<=(await state())['bubbleCount']<=4
      samples=[{'void':white['pixel'],'space':space['pixel'],'normal':normal['pixel']}]
     final=await state();assert final['runUnchanged'] and final['saveUnchanged']
     result={'case':case,'status':'passed','initial':initial,'final':final,'samples':samples}
    except Exception as e:result={'case':case,'status':'failed','reason':str(e)}
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='failed'
    cases.append(result);await ctx.close()
   report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'cases':cases,
    'scope':'Actual bundled ClassicGame, host keyboard, CanvasReferenceRenderer and canvas pixel readback. Synthetic art/fonts and memory storage, not physical audio or commercial assets.'}
  finally:await b.close()
 report['status']='passed' if all(c['status']=='passed' for c in cases) else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=60)))
