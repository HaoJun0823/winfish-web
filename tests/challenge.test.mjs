import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,challengeTankUnlocked,recordChallengeResult,defaultChallengeRecords,unlockChallengeStory,loadChallengeRecords,saveChallengeRecords,newProfile,completeLevel,completeBonus,completeBoss,purchaseBonus,loadProfile,saveProfile,Bilaterus} from '../dist/index.js';
import {challengePlayer,modelActions} from './helpers/challenge-player.mjs';
const all=Array.from({length:24},(_,i)=>i);
function rng(seed=2026){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(tank,pets=[1,3,13],seed=2026)=>new Tank1Model(rng(seed),5,pets,tank,0,false,all,3,'challenge');
function finished(){const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,0);}for(let l=1;l<=5;l++)completeLevel(p,l);completeBoss(p,[]);return p;}
test('Challenge level-5 slots and native base prices and intervals',()=>{
 for(let t=1;t<=4;t++){
  const m=model(t,[]);assert.equal(m.challenge,true);assert.equal(m.timeTrial,false);assert.equal(m.level,5);
  assert.equal(m.money,200);assert.equal(m.eggPrice,[5000,5000,10000,25000][t-1]);
  assert.equal(m.challengePriceInterval,[150,150,175,200][t-1]);
  assert.equal(m.challengeWaveInterval,[4,5,5,6][t-1]);
 }
});
test('Only unlocked slots inflate by 1% of base, integer truncated; no pause inflation',()=>{
 const m=model(2,[]);m.guppyUnlocked=true;m.pentaUnlocked=true;
 m.tickCount=149;m.tick();assert.equal(m.slotPrice(0),101);assert.equal(m.slotPrice(6),757);assert.equal(m.eggPrice,5000);
 m.setPaused(true);for(let i=0;i<200;i++)m.tick();assert.equal(m.slotPrice(0),101);m.setPaused(false);
 m.eggUnlocked=true;m.challengePrices[11]=99998;m.tickCount=299;m.tick();assert.equal(m.eggPrice,99999);
});
test('Egg purchase resets other prices, not its own; 500-update grace and three pieces',()=>{
 const m=model(1,[]);m.eggUnlocked=true;m.guppyUnlocked=true;m.money=20000;
 m.challengePrices[0]=300;m.challengePrices[11]=6000;
 assert.ok(m.buyEgg());assert.equal(m.money,14000);assert.equal(m.slotPrice(0),100);assert.equal(m.eggPrice,6000);assert.equal(m.challengePriceGrace,500);
 m.tickCount=149;m.tick();assert.equal(m.slotPrice(0),100);assert.equal(m.challengePriceGrace,499);
 assert.ok(m.buyEgg());assert.ok(m.buyEgg());assert.ok(m.won);assert.equal(m.money,2000);
});
test('Dynamic guppy and upgrade purchases debit actual displayed prices',()=>{
 const m=model(1,[]);m.guppyUnlocked=m.foodQualityUnlocked=true;m.money=1000;
 m.challengePrices[0]=300;m.challengePrices[2]=450;assert.ok(m.buyGuppy());assert.equal(m.money,700);
 assert.ok(m.buyFoodQuality());assert.equal(m.money,250);assert.equal(m.foodType,1);assert.equal(m.buyFoodQuality(),false);
});
test('Native forced shop unlock after update 10800',()=>{
 for(let t=1;t<=4;t++){const m=model(t,[]);m.tickCount=10800;m.tick();
 for(const id of Object.keys(m.config.slotX))assert.ok(m.slotUnlocked(Number(id)),`tank ${t} slot ${id}`);}
});
test('Additional groups follow completed-wave thresholds and special Balrog/Bilaterus pair',()=>{
 for(let t=1;t<=4;t++){
  const m=model(t,[]);m.challengeWaves=m.challengeWaveInterval;m.alienTimer=1;m.nextInvader='balrog';m.tick();
  assert.equal(m.aliens.length,2);assert.equal(m.challengeWaves,m.challengeWaveInterval+1);
 }
 const m=model(4,[]);m.challengeWaves=6;m.nextInvader='balrog-bilaterus';m.alienTimer=1;m.tick();
 assert.equal(m.aliens.length,2);assert.ok(m.aliens.some(a=>a instanceof Bilaterus));
});
test('Sequential tank locks, lower-is-better records, fixed repeat rewards, and story progression',()=>{
 const p=finished(),r=defaultChallengeRecords();assert.ok(!challengeTankUnlocked(newProfile('Player'),1));assert.ok(challengeTankUnlocked(p,1));assert.ok(!challengeTankUnlocked(p,2));
 const cash=p.shells,old=[p.tank,p.level,...p.unlockedPets];
 for(let t=1;t<=4;t++){
  const result=recordChallengeResult(p,t,600+t,r);assert.equal(result.reward,[2000,5000,10000,20000][t-1]);
  assert.equal(p.pendingChallengeStory,t);assert.equal(unlockChallengeStory(p,t),[0,5,10,15][t-1]);assert.equal(p.pendingChallengeStory,undefined);assert.equal(r[t-1][0].score,600+t);
 }
 assert.equal(p.shells,cash+37000);assert.deepEqual(p.challengeCleared,[true,true,true,true]);
 assert.deepEqual([p.tank,p.level,...p.unlockedPets],old);
 recordChallengeResult(p,1,900,r);assert.equal(p.challengeScores[0],601);recordChallengeResult(p,1,500,r);assert.equal(p.challengeScores[0],500);
 assert.equal(unlockChallengeStory(p,1),1);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);saveChallengeRecords(r,storage);assert.deepEqual(loadProfile(p.name,storage),p);assert.deepEqual(loadChallengeRecords(storage),r);
});
test('Story groups skip locked bonus pets and unlock final story only with every story and six purchases',()=>{
 const p=finished(),r=defaultChallengeRecords();for(let t=1;t<=4;t++)recordChallengeResult(p,t,100,r);
 for(let i=0;i<5;i++)assert.equal(unlockChallengeStory(p,1),i);
 assert.equal(unlockChallengeStory(p,1),24);assert.equal(unlockChallengeStory(p,1),25);
 assert.ok(!p.stories.includes(20));p.shells=195000;for(let i=0;i<6;i++)assert.ok(purchaseBonus(p));
 assert.equal(unlockChallengeStory(p,1),20);p.stories=Array.from({length:32},(_,i)=>i);assert.equal(unlockChallengeStory(p,1),32);
});
for(let t=1;t<=4;t++)test(`Challenge Tank ${t}: normal-action completion`,()=>{
 const m=model(t,[1,3,13]),player=challengePlayer(m,modelActions(m));
 for(let i=0;i<180000&&!m.won&&!m.paused;i++){player.step();m.tick();}
 assert.ok(m.won,JSON.stringify({...player.stats(),money:m.money,egg:m.eggPieces,eggPrice:m.eggPrice,fish:m.fish.length}));
 assert.equal(m.eggPieces,3);assert.equal(player.stats().eggCosts.length,3);
 console.log(`Challenge ${t}:`,JSON.stringify(player.stats()));
});
