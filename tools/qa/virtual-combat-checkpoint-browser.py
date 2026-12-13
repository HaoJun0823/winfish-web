#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real Chromium: a fatal reflected shot saves the completed aquarium frame."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=runpy.run_path(str(P(__file__).with_name('full-virtual-tank-browser.py')))['HOOK']
HOOK=HOOK.replace('__fullVTQA','__combatCheckpointQA').replace('EXTRA,setClassicExtras}=','EXTRA,setClassicExtras,spawnVirtualAlien}=')
anchor=' return {install,state,step,reenter,compareAfterRestore,observe,singer,singerResult,invisible};'
assert HOOK.count(anchor)==1
HOOK=HOOK.replace(anchor,r"""
 function fatalCheckpoint(){
  const m=app.virtual,d=m.data;
  m.setPets([1,9,10,14,19,22,23]);m.morphPresto(15);
  d.food=[];d.shells=[];d.corpses=[];
  d.attractor=true;d.attractorOn=true;
  const enemy=d.combat.alien=spawnVirtualAlien('ulysees',d.background);
  Object.assign(enemy,{x:200,y:200,health:20,age:50});
  const prey=(x,y,id)=>({x,y,diet:'oscar',age:100,preyId:id,prey:{vx:0,vy:0,hunger:700,delay:0,entry:0}});
  d.food=[prey(560,150,1),prey(540,180,2)];
  d.combat.projectiles=[{kind:'energy',x:280,y:270,vx:0,vy:1,age:20,reflected:true,targetId:1},
   {kind:'missile',x:100,y:300,vx:0,vy:0,age:30,reflected:false,targetId:2}];
  d.combat.stanleyBall={x:110,y:190,vx:1,vy:-1,age:20,variant:0,bounced:true};
  const wins=d.combat.wins;
  if(!app.SaveCurrentCheckpoint())throw Error('Baseline save failed');
  app.UpdateFrame();app.DrawFrame();
  const saved=exportBackup(name,store),live=validateVirtualTank(d,app.profile);
  const exact=JSON.stringify(saved.profile.virtualTank)===JSON.stringify(live)&&saved.profile.shells===app.profile.shells;
  const recorded={exact,won:d.combat.wins-wins,liveMissileAge:d.combat.projectiles[0]?.age,savedMissileAge:saved.profile.virtualTank.combat.projectiles[0]?.age,
   liveBallAge:d.combat.stanleyBall?.age,savedBallAge:saved.profile.virtualTank.combat.stanleyBall?.age,fish:d.fish.length};
  const map=new Map(),target={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  importBackup(JSON.stringify(saved),target);
  const p=loadProfile(name,target),copy=new VirtualTankModel(p,()=>{},undefined,()=>now);
  for(let i=0;i<120;i++){app.UpdateFrame();copy.tick();}
  app.DrawFrame();
  return {...recorded,continued:canon(m,app.profile)===canon(copy,p)&&app.profile.shells===p.shells,continuationTicks:120};
 }
 return {install,fatalCheckpoint};
""")
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--backup',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();marker='saveCoordinationChanged();\nsaves.start();'
 if html.count(marker)!=1:raise ValueError('Expected unique host marker')
 html=html.replace(marker,marker+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 errors=[];requests=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   page=await b.new_page(viewport={'width':850,'height':650})
   page.on('pageerror',lambda e:errors.append(str(e)))
   async def deny(route):requests.append(route.request.url);await route.abort()
   await page.route('http://**/*',deny);await page.route('https://**/*',deny)
   await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
   start=await page.evaluate('b=>__combatCheckpointQA.install(b)',json.loads(a.backup.read_text()))
   assert start['fish']==20
   result=await page.evaluate('()=>__combatCheckpointQA.fatalCheckpoint()')
   passed=result['exact'] and result['continued'] and result['won']==1 and result['liveMissileAge']==result['savedMissileAge']==31 and result['liveBallAge']==result['savedBallAge']==21 and not errors and not requests
   report={'status':'passed' if passed else 'failed','chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'backupSha256':hashlib.sha256(a.backup.read_bytes()).hexdigest(),'result':result,'pageErrors':errors,'externalRequests':requests,
    'scope':'Actual compiled ClassicGame and Canvas renderer, real model save callback. Controlled battle pose and synthetic art/font, memory storage. Not a durable physical-disk/browser-origin test.'}
  finally:await b.close()
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if passed else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=60)))
