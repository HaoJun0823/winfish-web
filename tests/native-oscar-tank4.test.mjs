// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeOscarRandom,makeNativeGuppyRandom,NativeMTRand} from '../dist/gameplay/NativeRandom.js';
import {Gus} from '../dist/gameplay/Level2Entities.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(seed=17,order='rtl')=>new Tank1Model(makeNativeOscarRandom(seed,seed,order),4,[],4);
const oscar=(m,x=200,y=200)=>{const f=m.createNativeOscar(x,y);m.oscars.push(f);return f;};
const guppy=(m,x=200,y=200,size=0)=>{const f=m.createOrdinaryGuppy(x,y);f.size=size;m.fish.push(f);return f;};
test('Oscar purchase follows native two-stream ctor, bought state, shadow and splash draws',()=>{
 for(const order of ['rtl','ltr'])for(const seed of [0,1,17,101,2026,65537,4294967295]){
  const m=make(seed,order),r=m.random.native;
  const a=new NativeMTRand(r.seed.snapshot()),b=new NativeMTRand(r.global.snapshot());
  let x,y;if(order==='rtl'){y=a.pick(265)+105;x=a.pick(520)+20;}else{x=a.pick(520)+20;y=a.pick(265)+105;}
  const negative=b.pick(2)!==0,speed=[2,1.8,1.6][b.pick(3)];
  b.pick(200);const needed=b.pick(3)+4,state=b.pick(10),interval=b.pick(200)+150;
  const hunger=a.pick(200)+600,vy=a.pick(5)+23,bought=a.pick(10)+45;a.pick(5);a.pick(3);
  m.money=1000;m.oscarUnlocked=true;assert.equal(m.buyOscar(),true);
  const f=m.oscars[0];assert.deepEqual([f.x,f.y,f.vx,f.prevVX,f.vy,f.speedMod,f.foodNeeded,f.state,f.coinInterval,f.hunger,f.bought,f.nativeGuppyRate],[x,40,negative?-.1:0,negative?-1:1,vy,speed,needed,state,interval,hunger,bought,0]);
  assert.equal(m.money,0);assert.equal(m.eggUnlocked,true);assert.equal(m.ultraUnlocked,true);assert.equal(m.weaponUnlocked,true);
  assert.deepEqual(r.seed.snapshot(),a.snapshot());assert.deepEqual(r.global.snapshot(),b.snapshot());
 }
});
test('strict inner collision, outer animation, active list order, hunger floor and immediate prey removal',()=>{
 const m=make(),f=oscar(m);f.hunger=100;f.specialTimer=0;f.speedyTimer=10;
 const outer=guppy(m,235,200),adult=guppy(m,200,200,1),a=guppy(m,200,200),b=guppy(m,201,200);
 m.food.push(new Food(220,220,0,4,0));m.updateFish(f);
 assert.equal(f.hunger,1200);assert.equal(f.eat,19);assert.equal(f.hungerFade,5);assert.equal(f.speedyTimer,0);
 assert.equal(f.timesFed,1);assert.deepEqual(m.fish,[outer,adult,b]);assert.equal(a.dead,true);
 assert.equal(m.deadFish.length,0);assert.equal(m.food.length,1);
 assert.ok(m.nativeOscarShots.length>=2&&m.nativeOscarShots.length<=4);
});
test('during Gus invasion Oscar still hunts without hunger decay or diamond drop',()=>{
 const m=make(),f=oscar(m);f.hunger=499;f.coinTicks=f.coinInterval-1;m.aliens.push(new Gus(100,100,1));
 guppy(m);m.updateFish(f);assert.equal(f.hunger,1300);assert.equal(m.fish.length,0);assert.equal(m.coins.length,0);
 assert.equal(f.coinTicks,f.coinInterval-1);
});
test('native Shot cap still consumes attempted position draws and clamps active count',()=>{
 for(const cap of [17,19,20]){
  const m=make(),f=oscar(m);f.hunger=100;f.specialTimer=0;guppy(m);
  m.nativeOscarShots=Array.from({length:cap},()=>({x:1,y:1,age:0,alpha:50}));
  const a=new NativeMTRand(m.random.native.seed.snapshot());a.pick(3);const count=a.pick(3)+2;
  for(let i=0;i<count;i++){a.pick(20);a.pick(20);if(cap+i<20)a.pick(200);}
  m.updateFish(f);assert.equal(m.nativeOscarShots.length,Math.min(20,cap+count));assert.deepEqual(m.random.native.seed.snapshot(),a.snapshot());
 }
});
test('diamond uses prior Widget coordinate; death preserves Fish::Update tail',()=>{
 const m=make(),f=oscar(m,200.75,200.9);f.hunger=1;f.coinTicks=f.coinInterval-1;f.stateTimer=20;
 m.updateFish(f);assert.equal(f.dead,true);assert.equal(f.stateTimer,0);
 assert.equal(m.deadFish.length,1);assert.equal(m.coins.length,1);assert.deepEqual([m.coins[0].x,m.coins[0].y,m.coins[0].kind],[205,210,'diamond']);
});
test('actual live scheduler updates newly created chomp shots and expires them',()=>{
 const m=make(),f=oscar(m);f.hunger=100;f.specialTimer=0;f.vx=f.vy=0;const p=guppy(m);p.hunger=800;p.state=0;p.vx=p.vy=0;
 m.tick();assert.equal(m.fish.length,0);assert.ok(m.nativeOscarShots.length>=2);assert.ok(m.nativeOscarShots.every(s=>s.age===1));
 for(let i=0;i<10;i++)m.tick();assert.equal(m.nativeOscarShots.length,0);
});
test('new experiment snapshot round trip includes Oscar rate and shot lifetime, old modes remain isolated',()=>{
 const m=make(),f=oscar(m);f.hunger=100;guppy(m);m.tick();
 const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-oscar-experiment');
 const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<60;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
 const wrong=JSON.parse(JSON.stringify(s));delete wrong.entities.find(e=>e.tag==='Oscar').state.nativeGuppyRate;assert.throws(()=>restoreRun(wrong));
 const wrongShots=JSON.parse(JSON.stringify(s));wrongShots.state.nativeOscarShots[0].age=11;assert.throws(()=>restoreRun(wrongShots));
 const old=new Tank1Model(makeNativeGuppyRandom(17,17),4,[],4);old.money=1000;old.oscarUnlocked=true;old.buyOscar();
 assert.equal(old.nativeOscarShots,undefined);assert.equal(old.oscars[0].nativeGuppyRate,undefined);assert.equal(captureRun(old).rng.algorithm,'native-mt-tank4-guppy-experiment');
});
