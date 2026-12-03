// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {snapshotDigest} from './campaign-random-trace.mjs';
// Same normal-action loop as the complete audit. The caller retains
// the original assertions and retries.
export function playFinalTank({game,manager,renderer,Board,PetsScreen,Bilaterus,Destructor,Ulysees,Gus,Psychosquid,EnergyBall,level,attempt,click,mark,observe}) {
 const wm=game.mWidgetManager;
   const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
   click(70,329);click(470,329);click(564,163+(level-3)*83);
   click(318,264);game.Step(28);
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);const m=board.model;
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   observe?.entry(m);
   const input=(source,x,y)=>observe?.pointer?observe.pointer(m,source,x,y,()=>click(x,y)):click(x,y);
   assert.equal(m.tank,4);assert.equal(m.level,level);
   assert.ok(level===3?m.amp:level===4?m.gash:m.angie);
   let oscarBought=false,ultraBought=false,treasures=0,heads=0,discharges=0,gashDamage=0,revivals=0,reflections=0,gusFood=0,dual=0,defeated=false;
   let petDrawn=false,abilityDrawn=false,dualDrawn=false,energyDrawn=false;
   const seen=new Set();
   console.error(`Tank 4-${level}: attempt ${attempt}`);
   for(let i=0;i<180000&&!m.won;i++){
    if(process.env.WINFISH_AUDIT_VERBOSE&&i%10000===0)console.error(JSON.stringify({level,attempt,tick:m.tickCount,money:m.money,egg:m.eggPieces,fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,discharges,treasures,foodType:m.foodType,foodLimit:m.foodLimit,alien:m.alien?.constructor.name}));
    if(m.paused){if(!m.livestock.length){defeated=true;break;}throw Error('Unexpected Tank 4 pause');}
    for(const a of m.aliens)seen.add(a instanceof Ulysees?'ulysees':a instanceof Destructor?'destructor':a instanceof Bilaterus?'bilaterus':a instanceof Gus?'gus':a instanceof Psychosquid?'psychosquid':a.balrog?'balrog':'sylv');
    if(m.aliens.length>1)dual++;
    observe?.before(m,discharges);
    if(m.amp?.ready&&!m.alien&&m.fish.length>=12&&m.breeders.length>=5&&m.foodType===2&&m.oscars.length>=2&&m.ultras.length>=1&&discharges<1){
     const p=m.amp;
     for(let j=0;j<3;j++)input('amp',p.x+60,p.y+30);
     if(!p.ready)discharges++;
    }
    if(m.alien instanceof Gus){
     const a=m.alien;if(m.food.length<m.foodLimit){const before=m.food.length;input('gus-food',Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>before)gusFood++;}
    }else{
     for(const b of [...m.missiles])if(!b.shield&&!b.removed){
      if(b instanceof EnergyBall){
       if(b.reflected)continue;
       const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
       const half=a instanceof Bilaterus?40:80,dx=a?a.x+half-b.x-40:0,dy=a?a.y+half-b.y-40:1,len=Math.hypot(dx,dy)||1;
       input('missile',b.x+40-dx/len*25,b.y+40-dy/len*25);if(b.reflected)reflections++;
      }else input('missile',b.x+40,b.y+40);
     }
     for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing)continue;
      const half=a instanceof Bilaterus?40:80;
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
      const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6),y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
      const was=a instanceof Bilaterus&&a.firstHeadDefeated;
      input('alien',x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
     }
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){input('coin',c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;}
    if(m.breederUnlocked&&m.breeders.length<7&&m.money>=350)input('shop',45,32);
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)input('shop',115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<9&&m.money>=600)input('shop',170,32);
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<m.ultras.length*2+2&&m.fish.filter(f=>f.size===0).length>=2){input('shop',245,32);oscarBought||=m.oscars.length>0;}
    if(m.ultraUnlocked&&m.money>=12500&&m.ultras.length<4&&m.oscars.length>=2){input('shop',318,32);ultraBought||=m.ultras.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<10&&m.money>=6500)input('shop',390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&ultraBought&&treasures&&(level!==3||discharges))input('shop',465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
     const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
     const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
     if(f&&f.hunger<490)input('feeding',Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
    }
    const hp=m.aliens.map(a=>[a,a.health]);const readyCorpses=m.deadFish.filter(d=>d.reviveTicks===1);
    game.Step(28);
    observe?.after(m,discharges);
    if(m.gash)gashDamage+=hp.filter(([a,h])=>h-a.health===3||h-a.health===.5).length;
    revivals+=readyCorpses.filter(d=>d.remaining===0).length;
    const drawn=renderer.commands.filter(c=>c.kind==='image').map(c=>c.image);
    petDrawn||=drawn.includes(manager.GetImage('IMAGE_'+['AMP','GASH','ANGIE'][level-3]));
    abilityDrawn||=level===3?drawn.includes(manager.GetImage('IMAGE_AMPCHARGE')):level===4?!!m.gash?.eatTicks:drawn.includes(manager.GetImage('IMAGE_HALO'));
    dualDrawn||=drawn.includes(manager.GetImage('IMAGE_PSYCHOSQUID'))&&drawn.includes(manager.GetImage('IMAGE_BALROG'))||drawn.includes(manager.GetImage('IMAGE_DESTRUCTOR'))&&drawn.includes(manager.GetImage('IMAGE_ULYSSES'));
    energyDrawn||=drawn.includes(manager.GetImage('IMAGE_ENERGYBALL'));
   }
 return {m,defeated,oscarBought,ultraBought,treasures,heads,discharges,gashDamage,revivals,reflections,gusFood,dual,seen,petDrawn,abilityDrawn,dualDrawn,energyDrawn};
}

export function makeFinalTankObserver(captureRun,randomState){
 const gates={ready:0,noAlien:0,fish12:0,breeders5:0,food2:0,oscars2:0,ultra1:0,all:0,allExceptFish:0,maxFishWhenOthers:0};
 const samples=[],activations=[],ampClicks=[],ampActivations=[];
 let initial=null,oldInterval=null;
 const early={first:{},peak:{fish:0,breeders:0,oscars:0,ultras:0},ticks:0};
 const seenFish=new Set(),seenMeals=new Map(),seenAliens=new Set();
 const note=(key,row)=>{if(!Object.hasOwn(early.first,key))early.first[key]=row;};
 const population=m=>({fish:m.fish.filter(f=>!f.dead).length,breeders:m.breeders.filter(f=>!f.dead).length,oscars:m.oscars.filter(f=>!f.dead).length,ultras:m.ultras.filter(f=>!f.dead).length});
 const observeEarly=m=>{
  if(m.tickCount>10000)return;
  early.ticks=m.tickCount;
  const pop=population(m);
  for(const key of Object.keys(pop))early.peak[key]=Math.max(early.peak[key],pop[key]);
  const current=new Set(m.livestock.filter(f=>!f.dead));
  for(const f of current){
   if(!seenFish.has(f))note('newLivestock',{tick:m.tickCount,species:f.constructor.name,...pop});
   if(f.timesFed>(seenMeals.get(f)??0))note('meal:'+f.constructor.name,{tick:m.tickCount,hunger:f.hunger,meals:f.timesFed,...pop});
   seenMeals.set(f,f.timesFed);
  }
  for(const f of seenFish)if(!current.has(f)){note('loss:'+f.constructor.name,{tick:m.tickCount,hunger:f.hunger,...pop,alien:m.alien?.constructor.name??null});seenMeals.delete(f);}
  seenFish.clear();for(const f of current)seenFish.add(f);
  for(const a of m.aliens)if(!seenAliens.has(a)){note('invasion',{tick:m.tickCount,species:a.constructor.name,...pop});seenAliens.add(a);}
  if(!pop.fish&&!pop.breeders&&!pop.oscars&&!pop.ultras)note('empty',{tick:m.tickCount,...pop});
 };
 const digest=m=>m.won||m.trialFinished||m.waiting==='gameover'?null:snapshotDigest(captureRun(m));
 const summary=m=>({tick:m.tickCount,seed:randomState(),money:m.money,eggs:m.eggPieces,fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,foodType:m.foodType,foodLimit:m.foodLimit,chargeInterval:m.amp?.chargeInterval??null,chargeTicks:m.amp?.chargeTicks??null,aliens:m.aliens.map(a=>a.constructor.name)});
 return {
  entry(m){
   initial={...summary(m),snapshot:digest(m)};
   oldInterval=m.amp?.chargeInterval??null;
   for(const f of m.livestock)if(!f.dead){seenFish.add(f);seenMeals.set(f,f.timesFed);}
   observeEarly(m);
  },
  before(m,discharges){
   if(!m.amp)return;
   const checks={ready:m.amp.ready,noAlien:!m.alien,fish12:m.fish.length>=12,breeders5:m.breeders.length>=5,food2:m.foodType===2,oscars2:m.oscars.length>=2,ultra1:m.ultras.length>=1};
   for(const [key,ok] of Object.entries(checks))if(ok)gates[key]++;
   if(Object.entries(checks).every(([key,ok])=>key==='fish12'||ok)){
    gates.allExceptFish++;
    gates.maxFishWhenOthers=Math.max(gates.maxFishWhenOthers,m.fish.length);
   }
   if(Object.values(checks).every(Boolean)&&discharges<1)gates.all++;
  },
  pointer(m,source,x,y,invoke){
   const p=m.amp;
   if(!p?.ready)return invoke();
   const before={clicks:p.clicks,interval:p.chargeInterval,liveGuppies:m.fish.filter(f=>!f.dead).length};
   const overlaps=m.coins.filter(c=>c.hit(x,y)).map(c=>c.kind);
   const result=invoke();
   if(p.clicks!==before.clicks||p.chargeInterval!==before.interval){
    const row={tick:m.tickCount,source,x,y,overlaps,before,after:{clicks:p.clicks,interval:p.chargeInterval,liveGuppies:m.fish.filter(f=>!f.dead).length}};
    ampClicks.push(row);
    if(row.before.interval!==row.after.interval)ampActivations.push(row);
   }
   return result;
  },
  after(m,discharges){
   observeEarly(m);
   if(m.amp&&m.amp.chargeInterval!==oldInterval){
    activations.push({...summary(m),discharges,previousInterval:oldInterval});
    oldInterval=m.amp.chargeInterval;
   }
   if(m.tickCount%600===0)samples.push({...summary(m),discharges,snapshot:digest(m)});
  },
  finish(m,discharges){return {initial,gates,activations,samples,ampClicks,ampActivations,early,final:{...summary(m),discharges,snapshot:digest(m)}};}
 };
}
