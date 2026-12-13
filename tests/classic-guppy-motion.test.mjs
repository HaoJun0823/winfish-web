// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Oscar,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const fixture=(state=0,vx=.25,vy=0,specialTimer=40)=>{
 const m=new Tank1Model(makeRunRandom(2026),4,[],1),f=new Fish(200,200,()=>0);
 Object.assign(f,{state,vx,vy,specialTimer,stateTimer:0,speedMod:2,hunger:800});
 m.fish=[f];m.food=[];m.alienTimer=10000;
 return {m,f};
};
test('Classic Guppy state zero preserves closed velocity dead zone and adjusts only outside it',()=>{
 for(const [vx,expected] of [[-.75,-.25],[-.5,-.5],[-.25,-.25],[0,0],[.25,.25],[.5,.5],[.75,.25]]){
  const {m,f}=fixture(0,vx);
  m.wander(f);assert.equal(f.vx,expected,`vx ${vx}`);assert.equal(f.vy,.5);
  assert.equal(f.y,199.875);assert.equal(f.specialTimer,0);assert.equal(f.nativeGuppyRate,undefined);
 }
});
test('Classic Guppy horizontal state 1/2 uses a whole increment and can pass the target',()=>{
 for(const [state,vx,expected] of [[1,.75,1.75],[1,1.25,.25],[1,1,1],[2,-.75,-1.75],[2,-1.25,-.25],[2,-1,-1]]){
  const {m,f}=fixture(state,vx);m.wander(f);assert.equal(f.vx,expected);
  assert.equal(f.vy,-.5);assert.equal(f.y,199.75);
 }
});
test('Classic Guppy dive 3/4 keeps fractional overshoot on both axes',()=>{
 for(const [state,vx,vy,ex,ey] of [[3,-.75,2.75,-1.75,3.75],[4,.75,3.25,1.75,2.25],[4,1,3,1,3]]){
  const {m,f}=fixture(state,vx,vy);m.wander(f);
  assert.deepEqual([f.vx,f.vy],[ex,ey]);assert.equal(f.state,state);
  f.y=240;f.specialTimer=0;m.wander(f);assert.equal(f.state,state);
  f.y=240.01;m.wander(f);assert.equal(f.state,0);
 }
});
test('Classic movement state 123 damps only above threshold and uses short-circuit recovery draws',()=>{
 for(const [timer,x,expectedVx,expectedVy,expectedDraws,expectedState] of [
  [30,200,4,-4,[],123],[31,200,3.8,-3.8,[],123],[50,200,3.8,-3.8,[],123],
  [51,200,-3.8,-3.8,[9,3],5],[51,521,-3.8,-3.8,[9],5],[51,29,-3.8,-3.8,[9],5]]){
  const {m,f}=fixture(123,4,-4,timer);f.x=x;f.stateTimer=20;const draws=[];
  m.globalRand=n=>{draws.push(n);return n===9?4:0;};m.wander(f);
  assert.deepEqual([f.vx,f.vy,f.state,f.stateTimer],[expectedVx,expectedVy,expectedState,0]);
  assert.deepEqual(draws,expectedDraws);assert.equal(f.specialTimer,timer>50?0:timer);
 }
});
test('Classic sweep states only update horizontal velocity for direction +1 or -1',()=>{
 const {m,f}=fixture(5,.75);f.direction=0;m.wander(f);assert.equal(f.vx,.75);
 f.direction=1;f.x=250;f.specialTimer=40;m.wander(f);assert.equal(f.direction,1);assert.equal(f.vx,1.75);
 f.x=250.01;f.specialTimer=40;m.wander(f);assert.equal(f.direction,-1);assert.equal(f.vx,.75);
 f.x=174.99;f.specialTimer=40;m.wander(f);assert.equal(f.direction,1);assert.equal(f.vx,.75);
});
test('Ordinary motion timer and purchased vertical velocity retain strict boundaries',()=>{
 const {m,f}=fixture(1,.75,7,39);f.bought=4;m.wander(f);
 assert.deepEqual([f.vx,f.vy,f.specialTimer],[.75,7,39]);
 f.specialTimer=40;m.wander(f);assert.deepEqual([f.vx,f.vy,f.specialTimer],[1.75,7,0]);
});
test('Real Classic Board uses the corrected movement; old JSON shape remains deterministic',()=>{
 const {m,f}=fixture(0,.25,0);
 const before=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(before)));
 m.tick();copy.tick();assert.equal(f.vx,.25);assert.equal(f.x,200.125);assert.equal(f.y,200.125);
 assert.equal(f.nativeGuppyRate,undefined);
 assert.deepEqual(captureRun(m),captureRun(copy));
 for(let i=0;i<180;i++){m.tick();copy.tick();assert.deepEqual(captureRun(m),captureRun(copy));}
 assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
test('Food pursuit takes priority over ordinary movement; non-Guppy adapter is unchanged',()=>{
 const {m,f}=fixture(0,.25);f.hunger=400;f.specialTimer=40;
 m.food=[new Food(300,210,0,3)];m.updateFish(f);assert.equal(f.vx,1.25);
 const o=new Oscar(200,200,()=>0);Object.assign(o,{vx:.25,state:0,specialTimer:40});
 m.wander(o);assert.equal(o.vx,0);assert.equal(o.nativeGuppyRate,undefined);
});

test('Challenge, Time Trial and Bonus Adventure retain the parent movement adapter',()=>{
 for(const [mode,bonus] of [['challenge',false],['time-trial',false],['adventure',true]]){
  const m=new Tank1Model(makeRunRandom(2026),5,[],4,0,bonus,undefined,3,mode);
  const f=new Fish(200,200,()=>0);
  Object.assign(f,{state:0,vx:.25,specialTimer:40});
  m.wander(f);assert.equal(f.vx,0,mode);assert.equal(f.nativeGuppyRate,undefined);
 }
});
