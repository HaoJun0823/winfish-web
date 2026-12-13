// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeUltraRandom,makeNativeOscarRandom,NativeMTRand} from '../dist/gameplay/NativeRandom.js';
import {Gus} from '../dist/gameplay/Level2Entities.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(seed=17,order='rtl')=>new Tank1Model(makeNativeUltraRandom(seed,seed,order),4,[],4);
const ultra=(m,x=200,y=200)=>{const f=m.createNativeUltra(x,y);m.ultras.push(f);return f;};
const oscar=(m,x=240,y=250)=>{const f=m.createNativeOscar(x,y);m.oscars.push(f);return f;};
const guppy=(m,x=240,y=250)=>{const f=m.createOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const idle=f=>Object.assign(f,{vx:0,vy:0,prevVX:1,state:0,specialTimer:0,stateTimer:0});
test('actual Ultra purchases retain native constructor ranges and draw order',()=>{
 for(const order of ['rtl','ltr'])for(const seed of [0,1,17,101,2026,65537,4294967295]){
  const m=make(seed,order),r=m.random.native,a=new NativeMTRand(r.seed.snapshot()),b=new NativeMTRand(r.global.snapshot());
  let x;if(order==='rtl'){a.pick(265);x=a.pick(520)+20;}else{x=a.pick(520)+20;a.pick(265);}
  const negative=b.pick(2)!==0,speed=[2,1.8,1.6][b.pick(3)];b.pick(200);const needed=b.pick(3)+4,state=b.pick(10);b.pick(200);
  const hunger=a.pick(200)+600,interval=a.pick(250)+200,vy=a.pick(5)+25,bought=a.pick(10)+45;a.pick(5);
  m.money=m.slotPrice(9);m.ultraUnlocked=true;m.drainEvents();assert.equal(m.buyUltra(),true);
  const f=m.ultras[0];
  assert.deepEqual([f.x,f.y,f.vx,f.prevVX,f.vy,f.speedMod,f.foodNeeded,f.state,f.coinInterval,f.hunger,f.bought,f.nativeGuppyRate],[x,40,negative?-.1:0,negative?-1:1,vy,speed,needed,state,interval,hunger,bought,0]);
  assert.equal(f.halfSize,80);assert.equal(m.money,0);assert.equal(m.eggUnlocked,true);assert.equal(m.weaponUnlocked,true);
  assert.deepEqual(r.seed.snapshot(),a.snapshot());assert.deepEqual(r.global.snapshot(),b.snapshot());
  assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['GROW','SPLASHBIG']);
 }
});
test('Ultra inner collision is strict; outer contact starts animation; only Oscar removed',()=>{
 const m=make(),f=ultra(m);idle(f);f.hunger=100;f.speedyTimer=10;
 // Mouth (280,290); x=160 is exactly at prey x+120, excluded.
 const boundary=oscar(m,160,250),outer=oscar(m,140,250),a=oscar(m),b=oscar(m,241,251);
 const g=guppy(m);m.food.push(new Food(220,220,0,4,0));m.updateFish(f);
 assert.equal(f.hunger,1200);assert.equal(f.eat,19);assert.equal(f.hungerFade,5);assert.equal(f.speedyTimer,0);
 assert.equal(f.timesFed,1);assert.deepEqual(m.oscars,[boundary,outer,b]);assert.equal(a.dead,true);
 assert.deepEqual(m.fish,[g]);assert.equal(m.food.length,1);assert.equal(m.deadFish.length,0);
 assert.ok(m.nativeOscarShots.length>=2&&m.nativeOscarShots.length<=4);
});
test('Ultra hunts during invasion without hunger decay or treasure drop',()=>{
 const m=make(),f=ultra(m);idle(f);f.hunger=499;f.coinTicks=f.coinInterval-1;m.aliens.push(new Gus(100,100,1));
 oscar(m);m.updateFish(f);assert.equal(f.hunger,1300);assert.equal(m.oscars.length,0);assert.equal(m.coins.length,0);
 assert.equal(f.coinTicks,f.coinInterval-1);
});
test('Ultra uses its own bounds, vertical correction and turn animation',()=>{
 const m=make(),f=ultra(m,600,330);f.hunger=800;Object.assign(f,{vx:1,vy:0,prevVX:-1,state:0,specialTimer:0,stateTimer:0,eat:15,growth:5});
 const speed=f.speedMod;m.updateFish(f);
 assert.equal(f.x,480+.9/speed);assert.equal(f.y,310+.5/speed);
 assert.equal(f.turn,-19);assert.equal(f.eat,0);assert.equal(f.frame,0);assert.equal(f.growth,5);
 const low=ultra(m,-10,20);idle(low);low.hunger=800;low.speedMod=2;m.updateFish(low);
 assert.equal(low.x,0);assert.equal(low.y,75+.5/2);
});
test('treasure uses pre-integration Widget coordinates; death leaves update tail',()=>{
 const m=make(),f=ultra(m,200.75,200.9);f.hunger=1;f.coinTicks=f.coinInterval-1;f.stateTimer=20;
 m.updateFish(f);assert.equal(f.dead,true);assert.equal(f.stateTimer,0);assert.equal(m.deadFish.length,1);
 assert.equal(m.coins.length,1);assert.deepEqual([m.coins[0].x,m.coins[0].y,m.coins[0].kind,m.coins[0].value],[240,290,'treasure',2000]);
});
test('Ultra emits three purchase bubble requests with cap-aware global consumption',()=>{
 for(const cap of [0,28,29,30])for(const order of ['rtl','ltr']){
  const m=make(17,order),f=ultra(m,200,40);Object.assign(f,{hunger:800,bought:50,vy:25,specialTimer:0,stateTimer:0});
  m.nativeRuntime.bubbles=Array.from({length:cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
  const draws=[];m.random.native.global.trace=d=>draws.push(d);m.updateFish(f);
  assert.equal(m.nativeRuntime.bubbles.length,Math.min(30,cap+3));
  assert.equal(draws.filter(d=>d.site.startsWith('Fish::Update/ultra')).length,6);
 }
});
test('actual live tick: Oscar eats guppy then Ultra eats Oscar, shared cap and chomp cooldown',()=>{
 const m=make();m.nativeRuntime.bubbles=[];const g=guppy(m),o=oscar(m),u=ultra(m);
 idle(g);idle(o);idle(u);g.hunger=800;o.hunger=u.hunger=100;
 m.nativeOscarShots=Array.from({length:17},()=>({x:0,y:0,age:0,alpha:50}));
 const draws=[];m.random.native.seed.trace=d=>draws.push(d);
 m.tick();
 assert.equal(m.fish.length,0);assert.equal(m.oscars.length,0);
 assert.equal(g.dead,true);assert.equal(o.dead,true);assert.equal(u.dead,false);
 assert.equal(o.timesFed,1);assert.equal(u.timesFed,1);assert.equal(u.hunger,1200);
 assert.equal(m.deadFish.length,0);assert.equal(m.nativeOscarShots.length,20);
 assert.ok(m.nativeOscarShots.every(s=>s.age===1));
 assert.equal(draws.filter(d=>d.site==='Board::PlaychompSound').length,1);
 assert.equal(draws.filter(d=>d.site==='Shot::Shot/alpha').length,3);
 for(const name of ['Oscar','Ultra']){
  const prefix=name+'::OnFoodAte/shot',count=draws.filter(d=>d.site===prefix+'Count');
  assert.equal(count.length,1);
  assert.equal(draws.filter(d=>d.site===prefix+'X').length,count[0].raw%3+2);
  assert.equal(draws.filter(d=>d.site===prefix+'Y').length,count[0].raw%3+2);
 }
 for(let i=0;i<10;i++)m.tick();assert.equal(m.nativeOscarShots.length,0);
});
test('Ultra mode snapshots restore both predator rates and shared shots; prior mode unchanged',()=>{
 const m=make(),f=ultra(m);idle(f);f.hunger=100;oscar(m);m.tick();
 assert.ok(m.nativeOscarShots.length>0);const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-ultra-experiment');
 const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<60;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
 const wrong=JSON.parse(JSON.stringify(s));delete wrong.entities.find(e=>e.tag==='Ultra').state.nativeGuppyRate;assert.throws(()=>restoreRun(wrong));
 const bad=JSON.parse(JSON.stringify(s));delete bad.state.nativeOscarShots;assert.throws(()=>restoreRun(bad));
 const old=new Tank1Model(makeNativeOscarRandom(17,17),4,[],4);old.money=100000;old.ultraUnlocked=true;assert.ok(old.buyUltra());
 assert.equal(old.ultras[0].nativeGuppyRate,undefined);assert.equal(captureRun(old).rng.algorithm,'native-mt-tank4-oscar-experiment');
});
