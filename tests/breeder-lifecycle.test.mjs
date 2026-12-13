// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Breeder,Fish,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makeNativeCrownOrderRandom} from '../dist/gameplay/NativeRandom.js';
import {Gus} from '../dist/gameplay/Level2Entities.js';
const classic=(mode='adventure')=>new Tank1Model(makeRunRandom(2026),mode==='adventure'?4:5,[],4,0,false,undefined,3,mode);
const snapshot=x=>JSON.parse(JSON.stringify(captureRun(x)));
test('Sized Breeder constructor uses exactly six seed draws, with size-dependent last bound',()=>{
 for(const size of [0,1,2])for(const facingRight of [false,true]){
  const calls=[];
  const f=new Breeder(200.9,150.8,n=>{calls.push(n);return n-1;},{size,facingRight});
  assert.deepEqual(calls,[2,3,200,2,10,size===2?200:400]);
  assert.deepEqual([f.x,f.y,f.size,f.vx,f.prevVX,f.hunger,f.foodNeeded,f.state,f.birthInterval],
   [200,150,size,facingRight?1:-1,facingRight?1:-1,599,5,9,size===2?999:1399]);
  assert.equal(f.birthTicks,0);assert.equal(f.bought,0);assert.equal(f.swimSpeed,0);
 }
});
test('Actual Board resurrection of a large Breeder does not consume a discarded small interval',()=>{
 const m=classic();m.breeders=[];const calls=[];
 m.rand=n=>{calls.push(n);return n-1;};
 m.resurrect({x:207.9,y:190.75,row:6,mirror:false,age:9,species:'breeder',size:2,remaining:114});
 const f=m.breeders[0];
 assert.deepEqual(calls,[2,3,200,2,10,200]);
 assert.deepEqual([f.x,f.y,f.size,f.vx,f.prevVX,f.birthInterval],[207,190,2,-1,-1,999]);
 assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['HEAL']);
});
test('Breeder corpse captures integer world coordinates and velocity-facing direction before turn',()=>{
 const m=classic(),f=m.breeders[0];
 Object.assign(f,{x:200.9,y:150.8,size:2,vx:-.25,prevVX:1,turn:10});
 assert.equal(f.mirror,true);m.die(f);
 const d=m.deadFish[0];
 assert.deepEqual([d.x,d.y,d.mirror,d.size,d.species],[200,150,false,2,'breeder']);
 assert.equal(f.dead,true);
 m.die(f);assert.equal(m.deadFish.length,1);
});
test('Adventure starving Breeder runs deferred motion, RNG, and animation tail without a meal',()=>{
 const m=classic(),f=m.breeders[0],p=new Food(220,170,0,3);
 Object.assign(f,{x:200,y:150,hunger:1,state:0,vx:.25,vy:0,specialTimer:40,stateTimer:20,growth:3});
 m.food=[p];const calls=[];m.rand=n=>{calls.push(n);return n===10?0:4;};
 m.updateFish(f);
 assert.equal(f.dead,true);assert.equal(f.hunger,0);assert.deepEqual(calls,[10,9]);
 assert.equal(f.state,5);assert.equal(f.stateTimer,0);assert.equal(f.specialTimer,1);
 assert.equal(f.growth,2);assert.notEqual(f.x,200);assert.equal(f.timesFed,0);
 assert.equal(p.removed,false);assert.equal(m.deadFish.length,1);
 assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['DIE']);
});
test('Mature mother can deliver a due newborn during its native deferred death tail',()=>{
 const m=classic(),f=m.breeders[0];
 Object.assign(f,{x:200.9,y:150.8,size:1,hunger:1,birthTicks:999,birthInterval:1000,state:0,specialTimer:0});
 m.updateFish(f);
 assert.equal(f.dead,true);assert.equal(f.birthTicks,0);assert.equal(m.deadFish.length,1);
 assert.equal(m.fish.length,1);assert.deepEqual([m.fish[0].x,m.fish[0].y],[205,160]);
 assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['DIE','BABY']);
});
test('Adventure Board removes dead mother once and continues deterministically across JSON checkpoint',()=>{
 const m=classic(),f=m.breeders[0];
 Object.assign(f,{x:200.9,y:150.8,size:1,hunger:1,birthTicks:999,birthInterval:1000,state:0,specialTimer:0});
 m.alienTimer=10000;const copy=restoreRun(snapshot(m));
 m.tick();copy.tick();
 assert.equal(m.breeders.length,0);assert.equal(m.fish.length,1);assert.equal(m.paused,false);
 assert.equal(m.deadFish.length,1);assert.deepEqual(snapshot(m),snapshot(copy));
 for(let i=0;i<120;i++){m.tick();copy.tick();assert.deepEqual(snapshot(m),snapshot(copy));}
 assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
test('Native crown-order starvation removes the mother membership while preserving the due birth tail',()=>{
 const m=new Tank1Model(makeNativeCrownOrderRandom(17,17,'rtl'),4,[],4),f=m.breeders[0];
 Object.assign(f,{x:200,y:150,size:1,hunger:1,birthTicks:999,birthInterval:1000,state:0,specialTimer:0});
 m.updateFish(f);
 assert.equal(f.dead,true);assert.equal(m.breeders.length,0);assert.equal(m.fish.length,1);
 assert.equal(m.deadFish.length,1);assert.equal(m.fish[0].x,205);assert.equal(m.fish[0].y,160);
});
test('Angie revival continues through a restored snapshot with exact sized constructor semantics',()=>{
 const m=new Tank1Model(makeRunRandom(2026),5,[18],4);
 m.fish.push(new Fish(350,150,()=>0));m.breeders=[];
 m.deadFish=[{x:200.9,y:200.8,row:6,mirror:true,age:2,species:'breeder',size:2,remaining:122,reviveTicks:1}];
 const copy=restoreRun(snapshot(m));m.tick();copy.tick();
 assert.equal(m.deadFish.length,0);assert.equal(m.breeders.length,1);
 const b=m.breeders[0];
 assert.equal(b.size,2);assert.equal(b.vx,1);assert.equal(b.x,200);assert.ok(Number.isInteger(b.y));
 assert.ok(b.birthInterval>=800&&b.birthInterval<1000);
 assert.deepEqual(snapshot(m),snapshot(copy));assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
test('Invasion freezes hunger and birth; non-Adventure death retains previous early-return contract',()=>{
 const m=classic(),f=m.breeders[0];Object.assign(f,{hunger:1,size:1,birthTicks:999,birthInterval:1000});
 m.aliens=[new Gus(400,100,1)];m.updateFish(f);
 assert.equal(f.dead,false);assert.equal(f.hunger,1);assert.equal(f.birthTicks,999);assert.equal(m.fish.length,0);
 for(const mode of ['challenge','time-trial']){
  const n=classic(mode),b=n.breeders[0];Object.assign(b,{hunger:1,size:1,birthTicks:999,birthInterval:1000,stateTimer:20});
  n.updateFish(b);assert.equal(b.dead,true);assert.equal(b.stateTimer,20);assert.equal(n.fish.length,0);
 }
});
