// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {validFoodLaunchMode,validFoodLaunch} from '../dist/gameplay/FoodMotion.js';
const unknown=[-2147483648,-858993460,-1,3,4,2147483647];
const invalid=[-2147483649,2147483648,0.5,NaN,Infinity,-Infinity,'3',null,undefined,true,{},[]];
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const make=()=>new Tank1Model(makeRunRandom(17),3,[3,13,16],4);
test('Explicit observed signed int32 modes retain their original value; no direction inference',()=>{
 for(const mode of [0,1,2,...unknown])for(const dir of [0,1,2]){
  assert.equal(validFoodLaunchMode(mode),true);
  const f=new Food(220,150,20,3);f.configureReferenceLaunch(dir,mode);
  assert.deepEqual(f.nativeLaunch,{mode,vy:-2});
  assert.equal(f.vx,dir===2?3:-3);
 }
});
test('Noncanonical nonzero mode uses vertical impulse and horizontal clamp but never changes vx',()=>{
 for(const mode of unknown)for(const dir of [0,1,2])for(const x of [10,20,220,550,580]){
  const f=new Food(x,150,4,3);f.configureReferenceLaunch(dir,mode);
  const vx=f.vx;
  for(const [i,y,vy] of [[1,150,-1.5],[2,150.5,-1],[3,151.5,-.5],[4,153,0],[5,154.5,0]]){
   f.tick();
   assert.deepEqual([f.x,f.y,f.vx,f.nativeLaunch.mode,f.nativeLaunch.vy,f.delay],[Math.max(20,Math.min(550,x)),y,vx,mode,vy,Math.max(0,4-i)]);
  }
 }
});
test('Noncanonical mode keeps rise latch and fade precedence at exact boundaries',()=>{
 for(const mode of unknown){
  const f=new Food(10,120,2,4);f.bounce(120);f.configureReferenceLaunch(2,mode);
  f.tick();assert.deepEqual([f.x,f.y,f.vx,f.nativeLaunch.vy],[20,116,3,-1.5]);
  f.tick();assert.equal(f.y,115);
  f.tick();assert.equal(f.y,116);
  const fade=new Food(580,411,2,4);fade.configureReferenceLaunch(0,mode);fade.fade=2;
  fade.tick();assert.deepEqual([fade.x,fade.y,fade.vx,fade.nativeLaunch.vy,fade.fade,fade.delay],[580,411,-3,-2,1,1]);
  fade.tick();assert.equal(fade.removed,true);assert.equal(fade.nativeLaunch.mode,mode);
 }
});
test('Explicit raw mode checkpoints preserve exact mode, no extra RNG, and full continuation',()=>{
 for(const mode of unknown){
  const m=make(),f=new Food(220,330,20,4);
  const rng=m.random.snapshotState();f.configureReferenceLaunch(2,mode);assert.equal(m.random.snapshotState(),rng);
  m.food=[f];m.alienTimer=100000;m.breeders[0].hunger=900;
  m.tick();const saved=snap(m),copy=restoreRun(saved);
  assert.equal(copy.food[0].nativeLaunch.mode,mode);
  for(let i=0;i<100;i++){m.tick();copy.tick();assert.deepEqual(snap(copy),snap(m));}
 }
});
test('Reject noninteger or out-of-int32 live values before any state mutation',()=>{
 for(const value of invalid){
  assert.equal(validFoodLaunchMode(value),false);assert.equal(validFoodLaunch({mode:value,vy:-2}),false);
  const f=new Food(220,150,20,3);const before=JSON.stringify(f);
  assert.throws(()=>f.configureReferenceLaunch(0,value),/Invalid Food launch initialization/);assert.equal(JSON.stringify(f),before);
  f.configureReferenceLaunch(0,1);f.nativeLaunch.mode=value;
  const bad=JSON.stringify(f);assert.throws(()=>f.tick(),/Invalid Food launch state/);assert.equal(JSON.stringify(f),bad);
 }
});
test('Snapshot rejects values outside signed int32 and malformed velocities',()=>{
 const m=make(),f=new Food(220,150,20,3);f.configureReferenceLaunch(0,-1);m.food=[f];const saved=snap(m);
 for(const value of invalid){
  const c=JSON.parse(JSON.stringify(saved));c.entities.find(e=>e.tag==='Food').state.nativeLaunch.mode=value;
  assert.throws(()=>restoreRun(c),/food launch|snapshot/i);
 }
 const tooFar=JSON.parse(JSON.stringify(saved));tooFar.entities.find(e=>e.tag==='Food').state.x=2147483647;
 assert.throws(()=>restoreRun(tooFar),/Invalid live run: x/);
 for(const [key,value] of [['vy',-2.5],['vy',-.2],['vy',.5]]){
  const c=JSON.parse(JSON.stringify(saved));c.entities.find(e=>e.tag==='Food').state.nativeLaunch[key]=value;
  assert.throws(()=>restoreRun(c),/food launch/);
 }
});
test('Ordinary automatic construction remains on the existing Web path',()=>{
 const m=make();
 assert.equal(m.dropFood(300,200),true);assert.equal(m.food[0].nativeLaunch,undefined);
 const f=new Food(220,150,0,3);f.vx=3;f.tick();assert.equal(f.x,223);assert.equal(f.vx,2.79);
 assert.equal(restoreRun(snap(m)).food[0].nativeLaunch,undefined);
});
