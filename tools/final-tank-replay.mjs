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
     for(let j=0;j<3;j++)click(p.x+60,p.y+30);
     if(!p.ready)discharges++;
    }
    if(m.alien instanceof Gus){
     const a=m.alien;if(m.food.length<m.foodLimit){const before=m.food.length;click(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>before)gusFood++;}
    }else{
     for(const b of [...m.missiles])if(!b.shield&&!b.removed){
      if(b instanceof EnergyBall){
       if(b.reflected)continue;
       const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
       const half=a instanceof Bilaterus?40:80,dx=a?a.x+half-b.x-40:0,dy=a?a.y+half-b.y-40:1,len=Math.hypot(dx,dy)||1;
       click(b.x+40-dx/len*25,b.y+40-dy/len*25);if(b.reflected)reflections++;
      }else click(b.x+40,b.y+40);
     }
     for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing)continue;
      const half=a instanceof Bilaterus?40:80;
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
      const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6),y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
      const was=a instanceof Bilaterus&&a.firstHeadDefeated;
      click(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
     }
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){click(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;}
    if(m.breederUnlocked&&m.breeders.length<7&&m.money>=350)click(45,32);
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)click(115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<9&&m.money>=600)click(170,32);
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<m.ultras.length*2+2&&m.fish.filter(f=>f.size===0).length>=2){click(245,32);oscarBought||=m.oscars.length>0;}
    if(m.ultraUnlocked&&m.money>=12500&&m.ultras.length<4&&m.oscars.length>=2){click(318,32);ultraBought||=m.ultras.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<10&&m.money>=6500)click(390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&ultraBought&&treasures&&(level!==3||discharges))click(465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
     const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
     const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
     if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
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
 const samples=[],activations=[];
 let initial=null,oldInterval=null;
 const digest=m=>m.won||m.trialFinished||m.waiting==='gameover'?null:snapshotDigest(captureRun(m));
 const summary=m=>({tick:m.tickCount,seed:randomState(),money:m.money,eggs:m.eggPieces,fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,foodType:m.foodType,foodLimit:m.foodLimit,chargeInterval:m.amp?.chargeInterval??null,chargeTicks:m.amp?.chargeTicks??null,aliens:m.aliens.map(a=>a.constructor.name)});
 return {
  entry(m){initial={...summary(m),snapshot:digest(m)};oldInterval=m.amp?.chargeInterval??null;},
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
  after(m,discharges){
   if(m.amp&&m.amp.chargeInterval!==oldInterval){
    activations.push({...summary(m),discharges,previousInterval:oldInterval});
    oldInterval=m.amp.chargeInterval;
   }
   if(m.tickCount%600===0)samples.push({...summary(m),discharges,snapshot:digest(m)});
  },
  finish(m,discharges){return {initial,gates,activations,samples,final:{...summary(m),discharges,snapshot:digest(m)}};}
 };
}
