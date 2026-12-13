// SPDX-License-Identifier: AGPL-3.0-only
// Usage: node tools/check-bonus-adventure.mjs --fresh --resume > first.json
//        node tools/check-full-collection.mjs first.json
// Start from that actual Adventure backup, never grant free shells or stories.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Tank1Model,makeRunRandom,captureRun,restoreRun,loadProfile,saveProfile,exportBackup,importBackup,
 loadChallengeRecords,saveChallengeRecords,recordChallengeResult,unlockChallengeStory,challengeTankUnlocked,
 STORY_GROUPS,bonusItem,purchaseBonus,petLimit,earnedTrophy,trophyPreview,sandboxUnlocked,
 validateLiveRuns,CHALLENGE_REWARDS} from '../dist/index.js';
import {challengePlayer,modelActions} from '../tests/helpers/challenge-player.mjs';
assert.equal(process.argv.length,3,'Pass the actual --fresh --resume Adventure report JSON.');
const first=JSON.parse(readFileSync(process.argv[2],'utf8'));
assert.equal(first.fixture,'new profile, no pre-unlocked pets, model actions only');
assert.equal(first.resumed,true);assert.equal(first.totalRegularLevels,20);assert.equal(first.totalBonusRounds,3);
assert.equal(first.results.length,20);assert.equal(first.finalBoss.reward,5000);
const initial=first.finalBackup.profile;
assert.equal(initial.finishedGame,true);assert.deepEqual([initial.tank,initial.level],[5,2]);
assert.equal(initial.unlockedPets.length,20);assert.equal(initial.bonusItemId??0,0);
assert.equal(initial.stories,undefined);assert.equal(initial.challengeCleared,undefined);
assert.equal(initial.shells,200+first.bonusRewards+first.finalBoss.reward);
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
let s=storage();importBackup(JSON.stringify(first.finalBackup),s);
let p=loadProfile(initial.name,s),records=loadChallengeRecords(s);
let rewardTotal=0,purchaseTotal=0,roundTrips=0,liveRestores=0;
const completions=[],purchases=[],trophies=[],restoredTanks=new Set();
const persist=()=>{
 saveProfile(p,s);saveChallengeRecords(records,s);
 const backup=exportBackup(p.name,s),target=storage();
 importBackup(JSON.stringify(backup),target);
 assert.deepEqual(exportBackup(p.name,target),backup);s=target;
 p=loadProfile(p.name,s);records=loadChallengeRecords(s);roundTrips++;
 assert.equal(p.shells,initial.shells+rewardTotal-purchaseTotal);
};
const restoreBoard=m=>{
 const snap=captureRun(m);
 p.liveRuns={challenge:snap};persist();const loaded=p.liveRuns.challenge;
 const resumed=restoreRun(loaded);assert.deepEqual(captureRun(resumed),snap);
 delete p.liveRuns;liveRestores++;return resumed;
};
let lastTrophy=earnedTrophy(p);
const checkTrophy=(round,phase)=>{
 const trophy=earnedTrophy(p);
 if(trophy!==lastTrophy){trophies.push({round,phase,trophy,stories:p.stories?.length??0,items:p.bonusItemId??0});lastTrophy=trophy;}
};
assert.equal(sandboxUnlocked(p),false);assert.equal(lastTrophy,null);
for(let round=1;round<=48&&earnedTrophy(p)!=='gold';round++){
 // Open the four tanks in sequence; subsequently revisit the tank whose
 // next eligible story is missing. No score, cash or unlock is fabricated.
 let tank=[1,2,3,4].find(t=>challengeTankUnlocked(p,t)&&!p.challengeCleared?.[t-1]);
 if(!tank){
  const seen=p.stories??[];
  tank=[1,2,3,4].find(t=>STORY_GROUPS[t-1].some(i=>!seen.includes(i)&&(i>23||p.unlockedPets.includes(i))))??4;
 }
 assert.ok(challengeTankUnlocked(p,tank));
 let m=new Tank1Model(makeRunRandom(2026),5,[1,3,13],tank,0,false,p.unlockedPets,petLimit(p),'challenge');
 let player=challengePlayer(m,modelActions(m));
 for(let i=0;i<180000&&!m.won&&!m.paused;i++){
  player.step();m.tick();m.drainEvents();
  if(!m.won&&!m.paused&&m.tickCount===3000&&!restoredTanks.has(tank)){
   m=restoreBoard(m);restoredTanks.add(tank);player=challengePlayer(m,modelActions(m));
  }
 }
 assert.ok(m.won,`Challenge ${tank} round ${round} failed: ${JSON.stringify(player.stats())}`);
 assert.equal(m.eggPieces,3);
 delete p.liveRuns;
 const result=recordChallengeResult(p,tank,m.elapsedSeconds,records);
 assert.equal(result.reward,CHALLENGE_REWARDS[tank-1]);rewardTotal+=result.reward;
 assert.equal(p.pendingChallengeStory,tank);persist();
 // The result screen supports successive bonus purchases before opening
 // the awarded story. Exercise the same public operations in that order.
 let item=bonusItem(p);
 while(item&&p.shells>=item.price){
  const id=p.bonusItemId??0,before=p.shells;
  assert.ok(purchaseBonus(p,id));purchaseTotal+=item.price;
  purchases.push({round,id,name:item.name,price:item.price,before,after:p.shells,pets:p.unlockedPets.length});
  persist();assert.equal(p.bonusItemId,id+1);checkTrophy(round,'purchase');
  if(id===5){assert.ok(sandboxUnlocked(p));assert.equal(petLimit(p),4);assert.equal(petLimit(p,true),7);}
  item=bonusItem(p);
 }
 const prior=p.stories?.length??0,preview=trophyPreview(p);
 const story=unlockChallengeStory(p,tank,()=>0);
 assert.equal(p.pendingChallengeStory,undefined);persist();checkTrophy(round,'story');
 completions.push({round,tank,ticks:m.tickCount,seconds:m.elapsedSeconds,reward:result.reward,
  story,newStory:(p.stories?.length??0)>prior,stories:p.stories.length,purchases:p.bonusItemId??0,
  shells:p.shells,preview,trophy:earnedTrophy(p)});
 console.error('Completed',JSON.stringify(completions.at(-1)));
}
assert.deepEqual(p.challengeCleared,[true,true,true,true]);
assert.deepEqual(p.stories,Array.from({length:33},(_,i)=>i));assert.equal(p.bonusItemId,6);
assert.deepEqual(p.unlockedPets,Array.from({length:24},(_,i)=>i));assert.equal(earnedTrophy(p),'gold');
assert.ok(sandboxUnlocked(p));assert.equal(petLimit(p),4);assert.equal(petLimit(p,true),7);
assert.equal(purchaseTotal,195000);assert.equal(p.liveRuns,undefined);assert.equal(p.pendingChallengeStory,undefined);
assert.deepEqual(p.adventureScores,initial.adventureScores);
assert.equal(liveRestores,4);assert.deepEqual(trophies.map(t=>t.trophy),['silver','gold']);
const finalBackup=exportBackup(p.name,s);
console.log(JSON.stringify({status:'passed',scope:'Actual new-profile Adventure backup followed by normal model-action Challenge wins. Fixed seed 2026 per challenge; backup/import at every settlement and four mid-level resumes. Not a graphical or all-seed acceptance.',
 initialAdventureSha256:digest(first),initialBackupSha256:digest(first.finalBackup),initialShells:initial.shells,
 completions,purchases,trophies,rewardTotal,purchaseTotal,roundTrips,liveRestores,
 final:{shells:p.shells,stories:p.stories.length,bonusItems:p.bonusItemId,pets:p.unlockedPets.length,
  trophy:earnedTrophy(p),sandbox:sandboxUnlocked(p),petLimit:petLimit(p),virtualPetLimit:petLimit(p,true)},
 finalBackup,finalBackupSha256:digest(finalBackup)}));
