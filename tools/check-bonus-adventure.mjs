// SPDX-License-Identifier: AGPL-3.0-only
// Full first/repeat Adventure acceptance through public model actions.
// --fresh starts with newProfile; default uses the completed-profile fixture.
// --resume continues from the actual exported/imported JSON checkpoint.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
 Tank1Model,BonusRound,beginBonusAdventure,beginLevelBonus,completeBonus,completeRepeatBoss,completeLevel,completeBoss,
 newProfile,saveProfile,loadProfile,makeRunRandom,captureRun,restoreRun,recordAdventureResult,defaultAdventureRecords,
 saveAdventureRecords,loadAdventureRecords,exportBackup,importBackup,prepareBackupImport,
 Gus,EnergyBall,Bilaterus,Psychosquid,petLimit,purchaseBonus,bonusItem
} from '../dist/index.js';
import {trialPlayer,modelActions} from '../tests/helpers/time-trial-player.mjs';
const args=process.argv.slice(2);
assert.ok(args.every(x=>['--fresh','--resume'].includes(x))&&new Set(args).size===args.length,'Usage: node tools/check-bonus-adventure.mjs [--fresh] [--resume]');
const fresh=args.includes('--fresh'),resume=args.includes('--resume');
const newStorage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const storage=newStorage();
let p=fresh?newProfile('AdventureAudit'):{...newProfile('RepeatAudit'),tank:5,level:2,finishedGame:true,cyraxWins:1,unlockedPets:Array.from({length:20},(_,i)=>i)};
const records=defaultAdventureRecords(),results=[],retries=[],checkpoints=[];let probes=0,bonusRewards=0;
if(!fresh)assert.ok(beginBonusAdventure(p));saveProfile(p,storage);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const persist=()=>{
 delete p.liveRuns;
 saveProfile(p,storage);saveAdventureRecords(records,storage);
 p=loadProfile(p.name,storage);assert.deepEqual(loadAdventureRecords(storage),records);
};
const probe=m=>{
 const snap=captureRun(m);
 // Use an isolated storage destination and real import preview/commit.
 // This checks the profile's active-run constraints, not just the codec.
 const profile={...p,liveRuns:{adventure:snap}};
 saveProfile(profile,storage);saveAdventureRecords(records,storage);
 const backup=exportBackup(p.name,storage),text=JSON.stringify(backup);
 const target=newStorage(),preview=prepareBackupImport(text,target);
 assert.equal(preview.targetStatus,'new');
 importBackup(text,target,preview);
 const loaded=loadProfile(p.name,target);
 assert.deepEqual(loaded,backup.profile);assert.deepEqual(exportBackup(p.name,target),backup);
 const copy=restoreRun(loaded.liveRuns.adventure);
 assert.deepEqual(captureRun(copy),snap);probes++;
 checkpoints.push({tank:p.tank,level:p.level,kind:m instanceof BonusRound?'bonus':'board',
  tick:m.tickCount,sha256:digest(backup),battle:m instanceof Tank1Model&&!!(m.alien||m.boss||m.missiles.length),food:m instanceof Tank1Model&&m.food.length>0});
 return resume?copy:m;
};
const handleEvents=m=>{
 for(const event of m.drainEvents()){
  if(event.kind==='warning')m.acceptWarning();
  if(event.kind==='loan')m.acceptLoan();
  if(event.kind==='rescue')m.acceptRescue();
 }
};
for(let tank=1;tank<=4;tank++)for(let level=1;level<=5;level++){
 assert.equal(p.tank,tank);assert.equal(p.level,level);
 let winner;
 for(let attempt=1;attempt<=5&&!winner;attempt++){
  const rng=makeRunRandom(2026+tank*1000+level*31+attempt);
  // First three slots use existing native pets. Reserve an optional fourth
  // slot for combat if the player has earned the capacity upgrade.
  const pets=(tank===4?[1,6,13,3,0,2]:[1,3,6,0,2,4]).filter(id=>p.unlockedPets.includes(id)).slice(0,Math.min(3,petLimit(p)));
  if(petLimit(p)>=4)pets.push(13===pets[2]?18:13);
  let m=new Tank1Model(rng,level,pets,tank,p.bossLosses??0,!fresh,p.unlockedPets,petLimit(p));
  const playerFor=board=>{
   const actions=modelActions(board);
   return {actions,player:trialPlayer(board,{...actions,buy(id){if(id!==11)return actions.buy(id);}},{feedingPolicy:tank===4?'above':'legacy'})};
  };
  m=probe(m);let {actions,player}=playerFor(m);
  for(let i=0;i<150000&&!m.won;i++){
   handleEvents(m);if(m.paused)break;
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
   player.step();m.tick();handleEvents(m);
   if(!m.won&&!m.paused&&m.tickCount%3000===0){m=probe(m);({actions,player}=playerFor(m));}
  }
  if(m.won)winner=m;
  else {retries.push({tank,level,attempt,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,living:m.livestock.length});console.error('Retry',JSON.stringify(retries.at(-1)));}
 }
 assert.ok(winner,`${fresh?'First':'Repeat'} Tank ${tank}-${level} did not complete`);
 const m=winner;recordAdventureResult(p,tank,level,m.elapsedSeconds,records);
 if(fresh){
  const pet=completeLevel(p,level);
  assert.equal(pet,tank===4&&level===5?999:(tank-1)*5+level-1);
 }else beginLevelBonus(p,level);
 persist();
 if(!fresh)assert.equal(p.pendingBonus,true);
 let bonusTicks=0,bonusSeconds=0,reward=0,bought=null;
 if(!fresh||tank<=3&&level===5){
  let b=new BonusRound(makeRunRandom(9123+tank*20+level),()=>{},tank,fresh?6:level);b.start();b=probe(b);
  for(let i=0;i<2500&&!b.finished;i++){
   const choices=b.shells.filter(s=>!s.collected&&!s.removed),target=choices.find(s=>s.kind===b.lastKind)??choices[0];
   if(target)b.click(target.x+36,target.y+36);b.tick();if(!b.finished&&b.tickCount===300)b=probe(b);
  }
  assert.ok(b.finished&&b.reward>0);assert.equal(b.seconds,fresh?10+5*tank:5+5*tank+level-1);
  bonusTicks=b.tickCount;bonusSeconds=b.seconds;reward=b.reward;
  completeBonus(p,reward);bonusRewards+=reward;
  const item=bonusItem(p);if(item&&p.shells>=item.price){assert.ok(purchaseBonus(p));bought=item.name;}
  persist();
 }
 const result={tank,level,ticks:m.tickCount,seconds:m.elapsedSeconds,bonusTicks,bonusSeconds,reward,shells:p.shells,bought,selectedPets:m.selectedPets};results.push(result);
 console.error('Completed',JSON.stringify(result));
}
assert.equal(p.tank,5);assert.equal(p.level,1);
let final;
for(let attempt=1;attempt<=5&&!final;attempt++){
 let m=new Tank1Model(makeRunRandom(5090+attempt),1,undefined,5,p.bossLosses??0,!fresh,p.unlockedPets,petLimit(p));m=probe(m);let actions=modelActions(m);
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
  m.tick();m.drainEvents();if(!m.won&&!m.paused&&m.tickCount%500===0){m=probe(m);actions=modelActions(m);}
 }
 if(m.won)final=m;else retries.push({tank:5,level:1,attempt,ticks:m.tickCount,living:m.survivingPets.length});
}
assert.ok(final,'Boss not completed');
recordAdventureResult(p,5,1,final.survivingPets.length,records);
const finalReward=fresh?(assert.equal(completeBoss(p,final.lostPets),19),5000):completeRepeatBoss(p,final.lostPets);assert.equal(finalReward,5000);
persist();
assert.equal(p.cyraxWins??1,fresh?1:2);assert.equal(p.finishedGame,true);assert.equal(p.unlockedPets.length,20+Math.min(4,p.bonusItemId??0));assert.equal(p.tank,5);assert.equal(p.level,2);
assert.ok(p.adventureScores.every(n=>n>=0));assert.equal(p.shells,200+bonusRewards+finalReward-(p.bonusItemId?Array.from({length:p.bonusItemId},(_,i)=>20000+i*5000).reduce((a,b)=>a+b,0):0));
const finalBackup=exportBackup(p.name,storage),finalStorage=newStorage();importBackup(JSON.stringify(finalBackup),finalStorage);assert.deepEqual(exportBackup(p.name,finalStorage),finalBackup);assert.equal(p.liveRuns,undefined);
console.log(JSON.stringify({fixture:fresh?'new profile, no pre-unlocked pets, model actions only':'completed Adventure with 20 pets and 200 shells; model actions only',resumed:resume,results,retries,probes,checkpoints,finalBackup,bonusRewards,finalBoss:{ticks:final.tickCount,survivors:final.survivingPets.length,casualties:final.lostPets,reward:finalReward},checkpoint:{tank:p.tank,level:p.level,cyraxWins:p.cyraxWins??1,shells:p.shells,bonusItemId:p.bonusItemId??0,unlockedPets:p.unlockedPets.length},totalRegularLevels:results.length,totalBonusRounds:results.filter(r=>r.bonusTicks>0).length}));
