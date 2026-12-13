// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Food,Tank1Model,Nostradamus,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import * as motion from '../dist/gameplay/FoodMotion.js';
const {advanceFoodLaunch}=motion;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const model=(pets=[21],mode='adventure')=>new Tank1Model(makeRunRandom(17),mode==='adventure'?3:5,pets,4,0,false,Array.from({length:24},(_,i)=>i),4,mode);
const snapshot=m=>JSON.parse(JSON.stringify(captureRun(m)));
test('Explicit direction and launch mode are independent, with constructor speeds',()=>{
 for(const d of [0,1,2])for(const mode of [0,1,2]){
  const f=new Food(220,150,20,3);f.configureReferenceLaunch(d,mode);
  assert.deepEqual(f.nativeLaunch,{mode,vy:-2});
  assert.equal(f.vx,d===2?3:-3);assert.equal(f.age,0);assert.equal(f.delay,20);
 }
});
test('Explicit zero mode leaves horizontal velocity unused and falls normally',()=>{
 const f=new Food(10,150,0,4);f.configureReferenceLaunch(2,0);
 for(let i=1;i<=12;i++){f.tick();assert.equal(f.x,10);assert.equal(f.y,150+1.5*i);}
 assert.equal(f.vx,3);assert.equal(f.nativeLaunch.vy,-2);
});
test('Active launch accelerates before integration, then stops vertical impulse',()=>{
 for(const d of [1,2]){
  const f=new Food(220,150,4,3);f.configureReferenceLaunch(d,d);
  const sign=d===2?1:-1;
  for(const [n,y,vy,offset] of [[1,150,-1.5,2.95],[2,150.5,-1,5.85],[3,151.5,-.5,8.7],[4,153,0,11.5],[5,154.5,0,14.25]]){
   f.tick();close(f.x,220+sign*offset);close(f.y,y);assert.equal(f.nativeLaunch.vy,vy);assert.equal(f.delay,Math.max(0,4-n));
  }
 }
});
test('Direction-mode mismatch still applies vertical impulse and active bounds',()=>{
 for(const [d,mode] of [[2,1],[1,2]]){
  const f=new Food(10,150,0,3);f.configureReferenceLaunch(d,mode);f.tick();
  assert.deepEqual([f.x,f.y,f.vx,f.nativeLaunch.vy],[20,150,d===2?3:-3,-1.5]);
  f.tick();assert.equal(f.x,20);
 }
});
test('Active horizontal branch crosses zero without hard clipping and clamps position',()=>{
 for(const mode of [1,2]){
  const sign=mode===2?1:-1,f={x:300,y:150,vx:sign*.02},launch={mode,vy:0};
  advanceFoodLaunch(f,launch);close(f.vx,sign*-.03);close(f.x,300-sign*.03);
  const after={...f};advanceFoodLaunch(f,launch);assert.deepEqual(f,after);
 }
 for(const [d,x,bound] of [[1,20,20],[2,550,550]]){
  const f=new Food(x,150,0,3);f.configureReferenceLaunch(d,d);f.tick();assert.equal(f.x,bound);close(Math.abs(f.vx),2.95);
 }
});
test('Fade freezes launch and keeps countdown order',()=>{
 const f=new Food(200,411,2,3);f.configureReferenceLaunch(2,2);f.fade=2;
 f.tick();assert.deepEqual([f.x,f.y,f.vx,f.nativeLaunch.vy,f.delay,f.fade],[200,411,3,-2,1,1]);
 f.tick();assert.equal(f.removed,true);assert.equal(f.delay,0);assert.equal(f.age,2);
});
test('Explicit rising branch latches before falling, then applies launch',()=>{
 const f=new Food(200,120,0,3);f.bounce(120);f.configureReferenceLaunch(1,1);
 f.tick();assert.equal(f.y,116);
 f.tick();assert.equal(f.y,115); // latch, vertical impulse only
 f.tick();assert.equal(f.y,116);
});
test('Explicit picked-up snot checks old position before launch and credits once',()=>{
 const m=model([]),f=new Food(200,40.5,20,3);f.snot=true;f.pickedUp=true;f.configureReferenceLaunch(2,2);
 m.food=[f];m.alienTimer=100000;m.breeders[0].hunger=900;const cash=m.money;
 m.tick();assert.equal(f.removed,false);assert.ok(f.y<40);assert.equal(m.money,cash);
 m.tick();assert.equal(m.food.length,0);assert.equal(m.money,cash+1);
 m.tick();assert.equal(m.money,cash+1);
});
test('Legacy horizontal decay and old snapshots do not infer reference launch',()=>{
 const f=new Food(220,150,0,3);f.vx=3;f.tick();
 close(f.x,223);close(f.vx,2.79);assert.equal(f.nativeLaunch,undefined);
 const m=model([]);m.food=[f];const copy=restoreRun(snapshot(m));
 assert.equal(copy.food[0].nativeLaunch,undefined);m.tick();copy.tick();assert.deepEqual(snapshot(copy),snapshot(m));
});
test('Reference launch survives JSON roundtrip and rejects invalid state',()=>{
 const m=model([]),f=new Food(220,150,20,4);f.configureReferenceLaunch(2,2);m.food=[f];m.alienTimer=100000;m.breeders[0].hunger=900;
 m.tick();const saved=snapshot(m),copy=restoreRun(saved);
 for(let i=0;i<100;i++){m.tick();copy.tick();assert.deepEqual(snapshot(copy),snapshot(m));}
 for(const [key,value] of [['mode',2147483648],['mode',-2147483649],['mode',.5],['vy',-.2],['vy',-2.5],['vy',.5]]){
  const s=JSON.parse(JSON.stringify(saved));s.entities.find(e=>e.tag==='Food').state.nativeLaunch[key]=value;
  assert.throws(()=>restoreRun(s),/food launch/);
 }
});
test('Launch reinitialization and malformed live state fail before update mutation',()=>{
 const f=new Food(220,150,20,3);assert.throws(()=>f.configureReferenceLaunch(3,0));
 f.configureReferenceLaunch(2,2);assert.throws(()=>f.configureReferenceLaunch(2,1));
 f.nativeLaunch.vy=-.2;const before=JSON.stringify(f);assert.throws(()=>f.tick(),/launch state/);assert.equal(JSON.stringify(f),before);
});
test('Nostradamus constructor drop callback publishes pre-movement integer origin',()=>{
 const n=new Nostradamus(200.9,150.9,300),drops=[];n.dropTicks=299;n.vx=1.5;
 n.tick(()=>1,false,(...a)=>drops.push(a));
 assert.deepEqual(drops,[[215,160]]);assert.equal(n.dropTicks,0);assert.notEqual(n.x,200.9);
 n.dropTicks=299;n.tick(()=>1,true,(...a)=>drops.push(a));assert.equal(n.dropTicks,299);assert.equal(drops.length,1);
});
test('Board spawns falling snot with constructor delay and exactly one frame-delay draw',()=>{
 for(const mode of ['adventure','challenge','time-trial'])for(const roll of [0,1]){
  const m=model([21],mode);m.alienTimer=100000;m.breeders[0].hunger=900;
  const n=m.nostradamus;Object.assign(n,{x:210.9,y:151.8,dropTicks:n.interval-1,vx:1.5,age:0});
  // Observe just the existing pet callback boundary; no gameplay RNG
  // replacement outside this controlled construction test.
  const calls=[],old=n.tick;
  n.tick=function(rand,battle,drop){return old.call(this,k=>rand(k),battle,(...args)=>{
    const real=m.rand;m.rand=k=>{calls.push(k);return roll;};try{drop(...args);}finally{m.rand=real;}
  });};
  m.tick();const f=m.food[0];assert.deepEqual(calls,[2]);assert.ok(f.snot);
  assert.deepEqual([f.x,f.y,f.delay,f.frameDelay,f.age,f.bounced],[225,161,20,3+roll,0,false]);
  m.tick();assert.equal(f.y,162.5);assert.equal(f.delay,19);
  assert.equal(f.nativeLaunch,undefined);
 }
});
test('Presto Nostradamus and converted copies use the same constructor contract',()=>{
 const m=model([19]);assert.equal(m.morphPresto(21),true);m.alienTimer=100000;m.breeders[0].hunger=900;
 m.convertedNoses.push(new Nostradamus(400.8,240.9,300));
 for(const n of m.petCopies('nostradamus'))n.dropTicks=n.interval-1;
 m.tick();assert.equal(m.food.length,2);assert.ok(m.food.every(f=>f.snot&&f.delay===20&&!f.bounced&&f.age===0));
});

test('Feeding pet constructor projection consumes six global rolls before species speed override',async()=>{
 const {nativeFishPetInitialFields,nativeTank4Prelude}=await import('../dist/gameplay/NativeTank4Start.js');
 const {NativeMTRand,makeNativeRunRandom}=await import('../dist/gameplay/NativeRandom.js');
 for(const seed of [17,101,2026,65537])for(const id of [4,20,21]){
  const g=new NativeMTRand(seed),control=new NativeMTRand(seed);
  const rolls=[2,3,200,3,10,200].map(n=>control.next()%n);
  const p=nativeFishPetInitialFields(g,id);
  assert.deepEqual(p,{speedMod:id===4?3:[2,1.8,1.6][rolls[1]],prev:rolls[0]?-1:1,vx:rolls[0]?-.1:0,state:rolls[4]});
  assert.deepEqual(g.snapshot(),control.snapshot());
 }
 for(const id of [4,20,21])assert.throws(()=>nativeTank4Prelude(makeNativeRunRandom(17,101).native,[id]),/outside/);
});
