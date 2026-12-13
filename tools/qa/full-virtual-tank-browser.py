#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Full aquarium save plus special-fish pointer/render integration in Chromium."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__fullVTQA=(()=>{
 const {ClassicGame,VirtualTankScreen,VirtualTankModel,GameSelector,loadProfile,importBackup,exportBackup,validateVirtualTank,EXTRA,setClassicExtras}=require('/dist/index.js');
 const {CanvasReferenceRenderer,ResourceManager,Font,Image}=require('poplib-web');
 let app,store,now,name,prior,control,commands=[],images;
 function install(backup){
  const map=new Map();store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  importBackup(JSON.stringify(backup),store);name=backup.profile.name;
  const p=loadProfile(name,store);now=new Date(1970,0,1+p.virtualTank.day,12).getTime();
  const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
  res.GetFontThrow=()=>font;res.GetSound=()=>-1;
  const sizes={SMALLDIE:[800,400,10,5],BUBBLES:[100,20,5,1],SMALLSWIM:[800,400,10,5],HUNGRYSWIM:[800,400,10,5],DIALOGBUTTON:[330,29,3,1],DIALOG:[240,240,1,1],SELECTORSCREEN:[640,480,1,1],
   BLANK:[107,34,1,1],OPTIONSBUTTON:[101,29,1,1],OPTIONSBUTTOND:[101,29,1,1],
   LEFTBUTTON:[276,29,3,1],CENTERBUTTON:[279,29,3,1],RIGHTBUTTON:[267,29,3,1],MAINBUTTON:[381,29,3,1],
   WAVE:[160,80,1,1],WAVESIDE:[160,80,1,1],TANKLIGHTING:[640,115,1,1],
   MENUBAR:[640,69,1,1],MENUBTNU:[58,60,1,1],MENUBTNO:[58,60,1,1],MENUBTND2:[58,60,1,1]};
  images=new Map();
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
  const render=renderer.render.bind(renderer);renderer.render=(cmds,...args)=>{commands=cmds;return render(cmds,...args);};
  renderer.canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483646;touch-action:none';
  document.body.append(renderer.canvas);
  app=new ClassicGame(renderer,res,{playerName:p.name,storage:store,persistRuns:true,now:()=>now});
  game=app;busy=false;app.booted=true;app.showSelector();app.enterVirtual();bindClassicInput(renderer.canvas,app);app.DrawFrame();
  return state();
 }
 const canon=(m,p)=>JSON.stringify(validateVirtualTank(m.data,p));
 function state(){
  const m=app.virtual;
  return {screen:app.current instanceof VirtualTankScreen,observing:app.IsObserving(),tick:m?.data.tick,
   randomState:m?.data.randomState,shells:app.profile.shells,fish:m?.data.fish.length,
   previewRandom:app.IsObserving()?app.current.model.data.randomState:null,
   real: m?canon(m,app.profile):null};
 }
 function step(n,draw=false){for(let i=0;i<n;i++)app.UpdateFrame();if(draw)app.DrawFrame();return state();}
 function reenter(){
  if(!app.SaveCurrentCheckpoint())throw Error('Checkpoint failed');
  const prior=exportBackup(name,store);app.showSelector();app.enterVirtual();app.DrawFrame();
  return {same:JSON.stringify(exportBackup(name,store))===JSON.stringify(prior),state:state()};
 }
 function compareAfterRestore(){
  if(!app.SaveCurrentCheckpoint())throw Error('Checkpoint failed');
  const backup=exportBackup(name,store),map=new Map();
  const target={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  importBackup(JSON.stringify(backup),target);const p=loadProfile(name,target);
  control=new VirtualTankModel(p,()=>{},undefined,()=>now);
  for(let i=0;i<900;i++){app.UpdateFrame();control.tick();}
  app.DrawFrame();
  return {same:canon(app.virtual,app.profile)===canon(control,p)&&app.profile.shells===p.shells,state:state()};
 }
 function observe(){
  if(!app.SaveCurrentCheckpoint())throw Error('Observation baseline checkpoint failed');
  const before=state(),stored=JSON.stringify(exportBackup(name,store));
  if(!app.BeginObservation({rotateBackdrops:false,periodicDim:false,showShells:true,sound:false}))throw Error('Observation failed');
  const atStart=state();step(900,true);const atEnd=state();
  if(!app.EndObservation())throw Error('Observation exit failed');
  app.DrawFrame();const after=state();
  return {same:before.real===after.real&&before.shells===after.shells&&before.randomState===after.randomState,
   saved:JSON.stringify(exportBackup(name,store))===stored,previewAdvanced:atStart.previewRandom!==atEnd.previewRandom,
   startTick:before.tick,endTick:after.tick};
 }
 // Controlled visual/interaction fixtures, separate from the capacity run.
 function isolate(name){
  const m=app.virtual; m.setPets([]);m.setAttractor(false);
  m.data.combat.alien=null;m.data.combat.projectiles=[];delete m.data.combat.stanleyBall;
  m.data.food=[];m.data.shells=[];m.data.corpses=[];
  m.setAllFishShown(false);const f=m.data.fish.find(f=>f.name===name);
  m.setFishShown(f.id,true);Object.assign(f,{x:240,y:200,vx:0,vy:0});
  return f;
 }
 function singer(){
  const f=isolate('1SingingFish'),m=app.virtual;
  f.meals=0;m.feedFish(f);app.DrawFrame();
  return {x:f.x+40,y:f.y+40,songTicks:f.songTicks,food:m.data.food.length};
 }
 function singerResult(){
  const m=app.virtual,f=m.data.fish.find(f=>f.name==='1SingingFish');
  return {songTicks:f.songTicks,food:m.data.food.length,
   saved:exportBackup(name,store).profile.virtualTank.fish.find(g=>g.id===f.id).songTicks===0};
 }
 function invisible(){
  const f=isolate('Invisible'),m=app.virtual;
  setClassicExtras(m,EXTRA.zombie);f.visibleTicks=0;app.DrawFrame();
  const count=()=>commands.filter(c=>c.kind==='image'&&c.image===images.get('IMAGE_SMALLDIE')).map(c=>c.color?.mAlpha??255);
  const hidden=count();f.visibleTicks=4;app.DrawFrame();const partial=count();
  f.visibleTicks=20;app.DrawFrame();const shown=count();
  return {hidden,partial,shown};
 }
 return {install,state,step,reenter,compareAfterRestore,observe,singer,singerResult,invisible};
})();
"""

async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--backup',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique host anchor')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 backup=json.loads(a.backup.read_text());cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   ctx=await b.new_context(viewport={'width':850,'height':650})
   page=await ctx.new_page();errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)))
   async def deny(route):requests.append(route.request.url);await route.abort()
   await page.route('http://**/*',deny);await page.route('https://**/*',deny)
   await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
   initial=await page.evaluate('backup=>__fullVTQA.install(backup)',backup)
   assert initial['screen'] and initial['fish']==20 and isinstance(initial['randomState'],int)
   # Genuine pointer input, actual aquarium WidgetManager and Canvas render.
   await page.mouse.click(320,180)
   await page.evaluate('()=>__fullVTQA.step(300,true)')
   for name,method in [('reentry','reenter'),('backup-continuation','compareAfterRestore'),('observation-isolation','observe')]:
    try:
     result=await page.evaluate('method=>__fullVTQA[method]()',method)
     assert result['same'],result
     if name=='observation-isolation':assert result['saved'] and result['previewAdvanced'],result
     state=result.pop('state',None)
     if state:result['state']={k:v for k,v in state.items() if k!='real'}
     cases.append({'case':name,'status':'passed','result':result})
    except Exception as e:cases.append({'case':name,'status':'failed','reason':str(e)[:2000]})
   # Reuse the full saved inventory but isolate one target in each fixture.
   try:
    singer=await page.evaluate('()=>__fullVTQA.singer()')
    assert singer['songTicks']>0
    await page.mouse.click(singer['x'],singer['y'])
    result=await page.evaluate('()=>__fullVTQA.singerResult()')
    assert result['songTicks']==0 and result['food']==0 and result['saved'],result
    cases.append({'case':'singer-pointer','status':'passed','result':result})
   except Exception as e:cases.append({'case':'singer-pointer','status':'failed','reason':str(e)[:2000]})
   try:
    result=await page.evaluate('()=>__fullVTQA.invisible()')
    assert result['hidden']==[] and result['partial']==[102] and result['shown']==[255],result
    cases.append({'case':'invisible-zombie-render','status':'passed','result':result})
   except Exception as e:cases.append({'case':'invisible-zombie-render','status':'failed','reason':str(e)[:2000]})
   await ctx.close()
   report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'backupSha256':hashlib.sha256(a.backup.read_bytes()).hexdigest(),'cases':cases,'pageErrors':errors,'externalRequests':requests,
    'scope':'Actual compiled ClassicGame with the 20-fish saved inventory; reentry, restore and observation; separate controlled singer and invisible render fixtures, genuine pointer event, CanvasReferenceRenderer with synthetic art/fonts and memory storage.'}
  finally:await b.close()
 report['status']='passed' if all(c['status']=='passed' for c in cases) and not errors and not requests else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=70)))
