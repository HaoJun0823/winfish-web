// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary actions only. The same strategy can run via model methods or widget clicks.
import {Gus,Psychosquid,Bilaterus,EnergyBall} from '../../dist/index.js';
import {diagnosticFeedingPoint,feedingPolicies} from '../../tools/bonus-adventure-replay.mjs';
export function trialPlayer(m,actions,{feedingPolicy='legacy'}={}){
 if(!Object.hasOwn(feedingPolicies,feedingPolicy))throw new Error('Unknown feeding policy');
 let foodDrops=0,attacks=0,peakMoney=0,peakPets=0;
 const seen=new Set();
 const step=()=>{
  if(m.paused||m.won)return;
  peakMoney=Math.max(peakMoney,m.money);
  peakPets=Math.max(peakPets,m.trialPurchasedPets.length+m.selectedPets.length);
  for(const a of m.aliens)seen.add(a.constructor.name);
  if(m.alien instanceof Gus){
   const a=m.alien;
   if(m.food.length<m.foodLimit){actions.click(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));attacks++;}
  }else{
   for(const b of [...m.missiles])if(!b.shield&&!b.removed){
    if(b instanceof EnergyBall){
      if(b.reflected)continue;
      const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing)),half=a instanceof Bilaterus?40:80;
      const dx=a?a.x+half-b.x-40:0,dy=a?a.y+half-b.y-40:1,len=Math.hypot(dx,dy)||1;
      actions.click(b.x+40-dx/len*25,b.y+40-dy/len*25);
    }else actions.click(b.x+40,b.y+40);
   }
   for(const a of [...m.aliens])if(!a.hitFlash&&!(a instanceof Psychosquid&&a.healing)){
    const half=a instanceof Bilaterus?40:80;
    const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
    const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6),y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
    actions.click(x,y);attacks++;
   }
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed&&!(c.kind==='larva'&&m.gekkos.length)&&!(c.kind==='star'&&m.pentas.length))
    actions.click(c.x+36,c.y+36);
  const buy=(id)=>actions.buy(id);
  if(m.breederUnlocked&&m.breeders.length<5&&m.money>=350)buy(1);
  if(m.guppyUnlocked&&m.money>=200&&m.fish.length<Math.max(5,m.oscars.length*3+m.grubbers.length*3)&&m.fish.filter(f=>f.size===0).length<3)buy(0);
  if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)buy(2);
  if(m.foodQuantityUnlocked&&m.foodLimit<6&&m.money>=600)buy(3);
  if(m.oscarUnlocked&&m.money>=1500&&m.oscars.length<(m.tank===4?2:1)&&m.fish.filter(f=>f.size===0).length>=2)buy(4);
  if(m.tank===2&&m.potionUnlocked&&!m.fish.some(f=>f.size===3)&&!m.potionArmed&&m.money>=650){
   const f=m.fish.find(f=>f.size===2&&f.hunger<490);if(f){buy(5);if(m.potionArmed)actions.click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));}
  }
  if(m.pentaUnlocked&&!m.pentas.length&&m.money>=1200)buy(6);
  if(m.grubberUnlocked&&!m.grubbers.length&&m.money>=1200&&m.fish.filter(f=>f.size===0).length>=2)buy(7);
  if(m.gekkoUnlocked&&!m.gekkos.length&&m.money>=2600)buy(8);
  if(m.ultraUnlocked&&!m.ultras.length&&m.oscars.length>=2&&m.money>=12500)buy(9);
  if(m.weaponUnlocked&&m.weaponLevel<6&&m.money>=m.weaponPrice+1500)buy(10);
  if(m.eggUnlocked&&m.availableTrialPets.length&&m.trialPurchasedPets.length<3&&m.money>=m.eggPrice+400)buy(11);
  if(!m.alien&&!m.missiles.length&&m.food.filter(f=>!f.snot&&!f.removed).length<m.foodLimit){
   const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&
    (f.size>0||(!m.grubbers.length&&!m.oscars.length)||m.fish.filter(g=>g.size>=1).length<3||m.fish.filter(g=>g.size===0).length>5));
   const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
   if(f){const old=m.food.length,{x,y}=diagnosticFeedingPoint(f,feedingPolicy);actions.click(x,y);if(m.food.length>old)foodDrops++;}
  }
 };
 return {step,stats:()=>({ticks:m.tickCount,score:m.money,foodDrops,attacks,peakMoney,peakPets,purchased:[...m.trialPurchasedPets],seen:[...seen]})};
}
export function modelActions(m){
 const buys=['buyGuppy','buyBreeder','buyFoodQuality','buyFoodQuantity','buyOscar','buyPotion','buyPenta','buyGrubber','buyGekko','buyUltra','buyWeapon','buyEgg'];
 return {click(x,y){m.pointerDown(x,y);m.pointerUp();},buy(id){return m[buys[id]]();}};
}
