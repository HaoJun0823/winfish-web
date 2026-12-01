import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,trialTankUnlocked,defaultTrialRecords,recordTrialResult,loadTrialRecords,saveTrialRecords,loadProfile,saveProfile,newProfile,completeLevel,completeBonus,completeBoss,Presto} from '../dist/index.js';
import {trialPlayer,modelActions} from './helpers/time-trial-player.mjs';
const all=Array.from({length:24},(_,i)=>i);
function rng(seed=2026){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(tank,pets=[1,3,13],seed=2026,unlocked=all)=>new Tank1Model(rng(seed),5,pets,tank,0,false,unlocked,3,'time-trial');
function finished(){const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,0);}for(let l=1;l<=5;l++)completeLevel(p,l);completeBoss(p,[]);return p;}
test('Time Trial unlocks each tank after the corresponding Adventure aquarium; finished profiles keep all four unlocked',()=>{
 const p=newProfile('Player');
 assert.deepEqual([1,2,3,4].map(t=>trialTankUnlocked(p,t)),[false,false,false,false]);
 for(let t=1;t<=3;t++){
  for(let l=1;l<=5;l++)completeLevel(p,l);
  assert.equal(trialTankUnlocked(p,t),false);completeBonus(p,0);assert.equal(trialTankUnlocked(p,t),true);
 }
 for(let l=1;l<=5;l++)completeLevel(p,l);
 assert.equal(trialTankUnlocked(p,4),true);completeBoss(p,[]);
 p.tank=1;p.level=1;
 assert.ok([1,2,3,4].every(t=>trialTankUnlocked(p,t)));assert.equal(trialTankUnlocked(p,5),false);
});
test('Time Trial uses level-5 economy, 300/600 second clock, no Adventure beginner or boss mode',()=>{
 for(let t=1;t<=4;t++){
  const m=model(t,[]);assert.equal(m.level,5);assert.equal(m.money,200);assert.equal(m.eggPrice,100);
  assert.equal(m.alienTimer,3000);assert.equal(m.trialDuration,t===1?300:600);
  assert.equal(m.secondsRemaining,m.trialDuration);assert.equal(m.beginner,false);
  assert.equal(m.fish.length,t===4?0:2);assert.equal(m.breeders.length,t===4?1:0);
 }
 assert.throws(()=>new Tank1Model(rng(),1,[],1,0,false,all,3,'time-trial'));
 assert.throws(()=>model(5,[]));
});
test('Time Trial clock freezes when paused and uses original integer-seconds strict boundary',()=>{
 const m=model(1,[]);
 m.tickCount=Math.ceil(300000/28)-1;m.setPaused(true);
 for(let i=0;i<50;i++)m.tick();
 assert.equal(m.tickCount,Math.ceil(300000/28)-1);
 m.setPaused(false);m.tick();assert.equal(m.secondsRemaining,0);assert.equal(m.trialFinished,false);
 m.tickCount=10749;m.tick();assert.equal(m.trialFinished,true);assert.equal(m.tickCount,10750);
 assert.equal(m.drainEvents().filter(e=>e.kind==='times-up').length,1);m.tick();
 assert.equal(m.tickCount,10750);assert.equal(m.drainEvents().length,0);
});
test('Final score settles picked-up coins, excludes uncollected coins and clamps negative cash',()=>{
 const m=model(2,[]);
 m.money=-20;
 const c=new Coin(100,100,'gold',20);c.collected=true;
 const d=new Coin(200,200,'diamond',20);
 m.coins.push(c,d);m.tickCount=Math.ceil(601000/28)-1;m.tick();
 assert.equal(m.money,15);assert.ok(c.removed);assert.ok(!d.removed);
 assert.deepEqual(m.drainEvents().find(e=>e.kind==='times-up'),{kind:'times-up',score:15});
 const n=model(1,[]);n.money=-100;n.tickCount=10749;n.tick();assert.equal(n.money,0);
});
test('Random eggs exclude Presto, already-present and locked pets, double price, never complete the level',()=>{
 const m=model(1,[0,19],2026,[0,1,2,3,19]);assert.ok(m.presto instanceof Presto);
 assert.equal(m.buyEgg(),false);m.eggUnlocked=true;m.money=1000;
 assert.deepEqual(m.availableTrialPets,[1,2,3]);
 for(const [price,left] of [[100,2],[200,1],[400,0]]){
  assert.equal(m.eggPrice,price);const before=m.money;assert.ok(m.buyEgg());
  assert.equal(m.money,before-price);assert.equal(m.availableTrialPets.length,left);
  assert.equal(m.eggPieces,0);assert.equal(m.won,false);
 }
 assert.equal(m.money,300);assert.equal(m.eggPrice,800);assert.equal(m.buyEgg(),false);assert.equal(m.money,300);
 assert.deepEqual([...m.trialPurchasedPets].sort((a,b)=>a-b),[1,2,3]);
});
test('Random pet egg handles unaffordable price and excludes current Presto form',()=>{
 const m=model(1,[19],2026,[0,1,19]);m.eggUnlocked=true;m.money=99;
 assert.equal(m.buyEgg(),false);assert.equal(m.money,99);assert.equal(m.trialEggPrice,100);
 assert.ok(m.morphPresto(1));assert.deepEqual(m.availableTrialPets,[0]);
});
test('All fish dying before time expires is a defeat, no timed reward event',()=>{
 const m=model(1,[]);for(const f of m.fish)f.dead=true;m.tick();
 assert.ok(m.paused);assert.equal(m.trialFinished,false);assert.ok(m.drainEvents().some(e=>e.kind==='gameover'));
});
test('Personal records, descending top-five and 5% shell reward persist without Adventure progress changes',()=>{
 const p=finished(),records=defaultTrialRecords(),before={tank:p.tank,level:p.level,pets:[...p.unlockedPets]},shells=p.shells;
 const a=recordTrialResult(p,1,12345,records);assert.deepEqual(a,{tank:1,score:12345,best:12345,reward:617});
 assert.equal(p.shells,shells+617);assert.equal(records[0].length,5);assert.deepEqual(records[0][0],{name:'Player',score:12345});
 assert.deepEqual(recordTrialResult(p,1,999,records),{tank:1,score:999,best:12345,reward:49});
 assert.equal(records[0][2].score,999);assert.equal(records[1][0].name,'Damon');
 recordTrialResult(p,2,0,records);assert.equal(p.timeTrialScores[1],0);
 assert.deepEqual({tank:p.tank,level:p.level,pets:p.unlockedPets},before);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);saveTrialRecords(records,storage);
 assert.deepEqual(loadProfile(p.name,storage),p);assert.deepEqual(loadTrialRecords(storage),records);
 map.set('winfish-web:time-trial-scores:v1','{"invalid":true}');assert.deepEqual(loadTrialRecords(storage),defaultTrialRecords());
});
for(let tank=1;tank<=4;tank++)test(`Time Trial Tank ${tank}: full normal-action timer run`,()=>{
 const m=model(tank,[1,3,13],2026),player=trialPlayer(m,modelActions(m));
 for(let i=0;i<22000&&!m.won&&!m.paused;i++){player.step();m.tick();}
 assert.ok(m.trialFinished,JSON.stringify(player.stats()));
 assert.equal(m.tickCount,Math.ceil((m.trialDuration+1)*1000/28));
 const stats=player.stats();assert.ok(stats.foodDrops&&stats.attacks&&stats.purchased.length);
 assert.ok(m.drainEvents().some(e=>e.kind==='times-up'&&e.score===m.money));console.log(`Tank ${tank}:`,JSON.stringify(stats));
});
