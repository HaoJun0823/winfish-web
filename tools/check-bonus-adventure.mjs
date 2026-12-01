// SPDX-License-Identifier: AGPL-3.0-only
// Full repeat-cycle acceptance. A completed-profile fixture is the only
// seeded progression; all subsequent boards and shell rounds use actions.
import assert from 'node:assert/strict';
import {
 Tank1Model,BonusRound,beginBonusAdventure,beginLevelBonus,completeBonus,completeRepeatBoss,
 newProfile,saveProfile,loadProfile,makeRunRandom,captureRun,restoreRun,recordAdventureResult,defaultAdventureRecords,
 Gus,EnergyBall,Bilaterus,Psychosquid,petLimit,purchaseBonus,bonusItem
} from '../dist/index.js';
import {trialPlayer,modelActions} from '../tests/helpers/time-trial-player.mjs';
const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
let p={...newProfile('RepeatAudit'),tank:5,level:2,finishedGame:true,cyraxWins:1,unlockedPets:Array.from({length:20},(_,i)=>i)};
const records=defaultAdventureRecords(),results=[],retries=[];let probes=0,bonusRewards=0;
assert.ok(beginBonusAdventure(p));saveProfile(p,storage);
const probe=m=>{const s=captureRun(m);assert.deepEqual(captureRun(restoreRun(JSON.parse(JSON.stringify(s)))),s);probes++;};
for(let tank=1;tank<=4;tank++)for(let level=1;level<=5;level++){
 assert.equal(p.tank,tank);assert.equal(p.level,level);
 let winner;
 for(let attempt=1;attempt<=5&&!winner;attempt++){
  const rng=makeRunRandom(2026+tank*1000+level*31+attempt);
  // First three slots use existing native pets. Reserve an optional fourth
  // slot for combat if the player has earned the capacity upgrade.
  const pets=tank===4?[1,6,13]:[1,3,6];
  if(petLimit(p)>=4)pets.push(13===pets[2]?18:13);
  const m=new Tank1Model(rng,level,pets,tank,p.bossLosses??0,true,p.unlockedPets,petLimit(p));
  const actions=modelActions(m);
  const player=trialPlayer(m,{...actions,buy(id){if(id!==11)return actions.buy(id);}});
  for(let i=0;i<150000&&!m.won;i++){
   if(m.paused)break;
   // Buy the egg as soon as affordable rather than spend the reserve
   // indefinitely on upgrades. Do not disable any native unlock rule.
   if(m.eggUnlocked&&m.money>=m.eggPrice+300){m.buyEgg();if(m.won)break;}
   // Tank 4's extra capacity makes its large egg cost practical.
   if((tank===1||tank===4)&&m.oscarUnlocked&&!m.eggUnlocked&&m.money>=Math.max(1200,m.slotPrice(4)+300))m.buyOscar();
   if(tank===3&&m.grubberUnlocked&&!m.grubbers.length&&m.money>=m.slotPrice(7)+300)m.buyGrubber();
   if(tank===3&&m.gekkoUnlocked&&!m.eggUnlocked&&m.money>=m.slotPrice(8)+300)m.buyGekko();
   if(tank===4&&m.breederUnlocked&&m.breeders.length<7&&m.money>=450)m.buyBreeder();
   if(tank===4&&m.ultraUnlocked&&m.ultras.length<4&&m.oscars.length>=2&&m.money>=12500)m.buyUltra();
   if(tank===4&&m.oscarUnlocked&&m.oscars.length<m.ultras.length*2+2&&m.fish.filter(f=>f.size===0).length>=3&&m.money>=1600)m.buyOscar();
   if(m.potionArmed&&!m.alien&&!m.missiles.length){
    const f=m.fish.find(f=>f.size===2&&f.hunger<500);if(f)actions.click(Math.max(31,Math.min(586,f.x+30)),Math.max(61,Math.min(399,f.y+40)));
   }
   player.step();m.tick();m.drainEvents();
   if(!m.won&&!m.paused&&m.tickCount%3000===0)probe(m);
  }
  if(m.won)winner=m;
  else {retries.push({tank,level,attempt,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,living:m.livestock.length});console.error('Retry',JSON.stringify(retries.at(-1)));}
 }
 assert.ok(winner,`Repeat Tank ${tank}-${level} did not complete`);
 const m=winner;recordAdventureResult(p,tank,level,m.elapsedSeconds,records);
 beginLevelBonus(p,level);saveProfile(p,storage);p=loadProfile(p.name,storage);assert.equal(p.pendingBonus,true);
 const b=new BonusRound(makeRunRandom(9123+tank*20+level),()=>{},tank,level);b.start();
 for(let i=0;i<2500&&!b.finished;i++){
  const choices=b.shells.filter(s=>!s.collected&&!s.removed),target=choices.find(s=>s.kind===b.lastKind)??choices[0];
  if(target)b.click(target.x+36,target.y+36);b.tick();if(!b.finished&&b.tickCount===300)probe(b);
 }
 assert.ok(b.finished&&b.reward>0);assert.equal(b.seconds,5+5*tank+level-1);
 completeBonus(p,b.reward);bonusRewards+=b.reward;
 const item=bonusItem(p);let bought=null;if(item&&p.shells>=item.price){assert.ok(purchaseBonus(p));bought=item.name;}
 saveProfile(p,storage);p=loadProfile(p.name,storage);
 const result={tank,level,ticks:m.tickCount,seconds:m.elapsedSeconds,bonusTicks:b.tickCount,bonusSeconds:b.seconds,reward:b.reward,shells:p.shells,bought,selectedPets:m.selectedPets};results.push(result);
 console.error('Completed',JSON.stringify(result));
}
assert.equal(p.tank,5);assert.equal(p.level,1);
let final;
for(let attempt=1;attempt<=5&&!final;attempt++){
 const m=new Tank1Model(makeRunRandom(5090+attempt),1,undefined,5,p.bossLosses??0,true,p.unlockedPets,petLimit(p)),actions=modelActions(m);
 for(let i=0;i<18000&&!m.won&&!m.paused;i++){
  if(m.boss){
   for(const a of [...m.miniAliens])if(!a.hitFlash)actions.click(a.x+40,a.y+40);
   for(const b of [...m.missiles])if(!b.shield&&!b.removed){
    if(b instanceof EnergyBall){if(b.reflected)continue;const a=m.boss,dx=a.x+80-b.x-40,dy=a.y+80-b.y-40,len=Math.hypot(dx,dy)||1;actions.click(b.x+40-dx/len*25,b.y+40-dy/len*25);}
    else actions.click(b.x+40,b.y+40);
   }
   for(const a of [...m.aliens])if(!a.hitFlash&&!(a instanceof Psychosquid&&a.healing)){const h=a instanceof Bilaterus?40:80;actions.click(a.x+h,a.y+h);}
   if(m.boss&&!m.boss.hitFlash)actions.click(m.boss.x+80,m.boss.y+80);
  }else if(m.eggUnlocked)m.buyEgg();
  m.tick();m.drainEvents();if(!m.won&&!m.paused&&m.tickCount%3000===0)probe(m);
 }
 if(m.won)final=m;else retries.push({tank:5,level:1,attempt,ticks:m.tickCount,living:m.survivingPets.length});
}
assert.ok(final,'Repeat boss not completed');
recordAdventureResult(p,5,1,final.survivingPets.length,records);
const finalReward=completeRepeatBoss(p,final.lostPets);assert.equal(finalReward,5000);
saveProfile(p,storage);p=loadProfile(p.name,storage);
assert.equal(p.cyraxWins,2);assert.equal(p.tank,5);assert.equal(p.level,2);
assert.ok(p.adventureScores.every(n=>n>=0));assert.equal(p.shells,200+bonusRewards+finalReward-(p.bonusItemId?Array.from({length:p.bonusItemId},(_,i)=>20000+i*5000).reduce((a,b)=>a+b,0):0));
console.log(JSON.stringify({fixture:'completed Adventure with 20 pets and 200 shells; model actions only',results,retries,probes,bonusRewards,finalBoss:{ticks:final.tickCount,survivors:final.survivingPets.length,casualties:final.lostPets,reward:finalReward},checkpoint:{tank:p.tank,level:p.level,cyraxWins:p.cyraxWins,shells:p.shells,bonusItemId:p.bonusItemId??0,unlockedPets:p.unlockedPets.length},totalRegularLevels:results.length,totalBonusRounds:results.length}));
