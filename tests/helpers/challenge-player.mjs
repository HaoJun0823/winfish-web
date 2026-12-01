// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary actions only. The same strategy can run via model methods or widget clicks.
import {Gus,Psychosquid,Bilaterus,EnergyBall} from '../../dist/index.js';
export function challengePlayer(m,actions){
 let foodDrops=0,attacks=0,peakMoney=0,peakPets=0,peakEnemies=0;const eggCosts=[];
 const seen=new Set();
 const step=()=>{
  if(m.paused||m.won)return;
  peakMoney=Math.max(peakMoney,m.money);
  peakPets=Math.max(peakPets,m.selectedPets.length);peakEnemies=Math.max(peakEnemies,m.aliens.length);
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
  const affordable=(id,reserve=300)=>m.money>=m.slotPrice(id)+reserve;
  // Establish a productive aquarium early, prioritize each egg as soon
  // as affordable, and benefit from its non-egg price reset.
  if(m.eggUnlocked&&affordable(11,300)){const price=m.eggPrice,n=m.eggPieces;buy(11);if(m.eggPieces>n)eggCosts.push(price);if(m.won)return;}
  if(m.breederUnlocked&&m.breeders.length<6&&affordable(1,120))buy(1);
  if(m.guppyUnlocked&&m.fish.length<(m.tank===4?8:9)&&affordable(0,180))buy(0);
  if(m.foodQualityUnlocked&&m.foodType<2&&affordable(2,120))buy(2);
  if(m.foodQuantityUnlocked&&m.foodLimit<9&&affordable(3,240))buy(3);
  if(m.weaponUnlocked&&m.weaponLevel<6&&m.challengeWaves>=2&&affordable(10,1500))buy(10);
  // Use existing cash producers, avoid buying predators that would
  // deplete the guppy economy unless Tank 4 has ample breeding reserves.
  if(m.tank===4&&m.oscarUnlocked&&m.oscars.length<Math.min(4,m.ultras.length*2+2)&&m.fish.filter(f=>f.size===0).length>=4&&affordable(4,600))buy(4);
  if(m.tank===4&&m.ultraUnlocked&&m.ultras.length<3&&m.oscars.length>=2&&affordable(9,1500))buy(9);
  if(!m.alien&&!m.missiles.length&&m.food.filter(f=>!f.snot&&!f.removed).length<m.foodLimit){
   const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(m.tank!==4||f.size>0||!m.oscars.length||m.fish.filter(g=>g.size===0).length>6));
   const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
   if(f){const old=m.food.length;actions.click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));if(m.food.length>old)foodDrops++;}
  }
 };
 return {step,stats:()=>({ticks:m.tickCount,score:m.money,foodDrops,attacks,peakMoney,peakPets,eggCosts:[...eggCosts],waves:m.challengeWaves,peakEnemies,seen:[...seen]})};
}
export function modelActions(m){
 const buys=['buyGuppy','buyBreeder','buyFoodQuality','buyFoodQuantity','buyOscar','buyPotion','buyPenta','buyGrubber','buyGekko','buyUltra','buyWeapon','buyEgg'];
 return {click(x,y){m.pointerDown(x,y);m.pointerUp();},buy(id){return m[buys[id]]();}};
}
