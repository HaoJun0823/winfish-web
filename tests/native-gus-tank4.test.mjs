// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {Gus} from '../dist/gameplay/Level2Entities.js';
import {makeNativeGusRandom,makeNativeInvasionRandom} from '../dist/gameplay/NativeRandom.js';
import {initialNativeGus,tickGusShot} from '../dist/gameplay/NativeGus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(seed=17)=>new Tank1Model(makeNativeGusRandom(seed,seed),3,[],4);
function gus(m,x=200,y=200){
 m.spawnNativeInvader('gus',x,y);return m.aliens.at(-1);
}
function active(m){const a=gus(m);Object.assign(a,{spawn:0,vx:0,vy:0,prev:1});a.nativeGus.chaseDelay=0;return a;}
function pellet(m,x,y,type=0,delay=0){const f=new Food(x,y,delay,4,type);m.food.push(f);return f;}
function tick(m,a){m.tickCount++;m.tickBoardAlien(a);}
test('real invasion factory retains Gus constructor state; spawn delay freezes chase clock',()=>{
 const m=make(),a=gus(m);assert.ok(a instanceof Gus);assert.equal(a.nativeGus.chaseDelay,100);
 assert.equal(a.nativeGus.movementChange,20);assert.equal(a.worldX,200);
 for(let i=0;i<6;i++)tick(m,a);
 assert.equal(a.spawn,9);assert.equal(a.nativeGus.chaseDelay,100);
 tick(m,a);assert.equal(a.spawn,8);assert.equal(a.nativeGus.chaseDelay,99);
});
test('Gus idle wander consumes the native movement-state pick; Move precedes extra swim correction',()=>{
 const m=make(),a=active(m);m.breeders=[];a.vx=3;a.nativeGus.movementState=9;
 a.nativeGus.movementChange=20;a.swim=0;
 const draws=[];m.random.native.seed.trace=d=>draws.push(d);
 tick(m,a);assert.equal(a.worldX,201);assert.notEqual(a.x,a.worldX);
 assert.equal(a.nativeGus.movementChange,0);
 assert.equal(draws.filter(d=>d.site==='Alien::Update/wanderChance').length,1);
});
test('Gus may eat a pellet and fish in one tick, then dies only after movement',()=>{
 const m=make(),a=active(m);m.breeders[0].x=240;m.breeders[0].y=240;
 const f=pellet(m,260,260,0);a.health=4;
 tick(m,a);
 assert.equal(a.health,-15);assert.equal(a.age,1);assert.equal(a.hitFlash,9);
 assert.equal(f.removed,true);assert.equal(m.breeders.length,0);assert.equal(m.food.length,0);
 assert.equal(m.aliens.length,0);assert.equal(m.coins.length,1);assert.equal(m.coins[0].x,a.worldX+25);assert.equal(m.deadFish.length,0);
 assert.equal(m.feedDelay,36);assert.ok(m.nativeGusShots.some(s=>s.type===1));
});
test('Gus chase protection still permits feeding but prevents fish removal',()=>{
 const m=make(),a=active(m);m.breeders[0].x=240;m.breeders[0].y=240;
 a.nativeGus.chaseDelay=1;pellet(m,260,260,2);
 tick(m,a);assert.equal(a.health,92);assert.equal(m.breeders.length,1);assert.equal(a.nativeGus.chaseDelay,0);
 tick(m,a);assert.equal(a.health,77);assert.equal(m.breeders.length,0);
});
test('nearest-food priority flag survives selection of a closer fish, as in source',()=>{
 const m=make(),a=active(m);m.breeders[0].x=240;m.breeders[0].y=240;
 pellet(m,450,350);
 tick(m,a);assert.equal(a.nativeGus.foundFood,true);
 assert.equal(a.vx,-.1);assert.equal(a.health,85);
});
test('Gus death respects shared shot capacity and consumes rejected coordinate/type attempts',()=>{
 const m=make(),a=active(m);m.nativeOscarShots=Array.from({length:19},()=>({x:0,y:0,age:0,alpha:100}));
 m.nativeRuntime.bubbles=Array.from({length:29},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 const draws=[];m.random.native.seed.trace=d=>draws.push(d);
 m.removeAlien(a);assert.equal(m.nativeGusShots.length,1);assert.equal(m.nativeOscarShots.length,19);
 assert.equal(m.nativeRuntime.bubbles.length,30);
 assert.equal(draws.filter(d=>d.site==='Shot::Shot/alpha').length,1);
 assert.ok(draws.filter(d=>d.site==='Alien::gusShot/type').length>=12);
 const s=JSON.stringify(m.nativeGusShots);m.removeAlien(a);assert.equal(JSON.stringify(m.nativeGusShots),s);
});
test('explosive food and death share source fixed sample cooldown; smoke/flash particle lifetime',()=>{
 const m=make(),a=active(m);m.breeders[0].x=20;m.breeders[0].y=95;
 a.health=20;pellet(m,260,260,3);m.drainEvents();tick(m,a);
 assert.equal(m.aliens.length,0);const names=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
 assert.equal(names.filter(s=>s==='EXPLODE').length,1);assert.equal(names.filter(s=>s==='EXPLOSION1').length,1);
 const smoke={type:6,x:0,y:0,age:38,alpha:249};assert.equal(tickGusShot(smoke),false);assert.equal(smoke.y,-2);assert.equal(tickGusShot(smoke),true);
 const blast={type:3,x:0,y:0,age:18,alpha:151};assert.equal(tickGusShot(blast),true);assert.equal(blast.age,20);
});
test('actual live Board tick updates Gus particle and coin siblings after removal',()=>{
 const m=make(),a=active(m);a.health=0;m.breeders[0].x=20;m.breeders[0].y=95;
 m.tick();assert.equal(m.aliens.length,0);assert.equal(m.coins.length,1);assert.equal(m.coins[0].age,1);
 assert.ok(m.nativeGusShots.length>0);assert.ok(m.nativeGusShots.every(s=>s.age===1||s.age===2));
 for(let i=0;i<40;i++)m.tick();assert.equal(m.nativeGusShots.length,0);
});
test('snapshot preserves Gus dual coordinates and particle continuation; validates missing fields',()=>{
 const m=make(),a=gus(m);m.breeders[0].x=20;m.breeders[0].y=95;
 for(let i=0;i<12;i++)m.tick();
 const s=captureRun(m),restored=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.equal(s.rng.algorithm,'native-mt-tank4-gus-experiment');
 for(let i=0;i<20;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
 for(const mutate of [s=>delete s.entities.find(e=>e.tag==='Gus').state.nativeGus,s=>delete s.state.nativeGusShots,s=>s.entities.find(e=>e.tag==='Gus').state.nativeGus.chaseDelay=101]){
  const b=JSON.parse(JSON.stringify(s));mutate(b);assert.throws(()=>restoreRun(b));
 }
 m.removeAlien(a);const t=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(t)));
 for(let i=0;i<40;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
});
test('previous invasion mode retains original Gus update and save schema',()=>{
 const m=new Tank1Model(makeNativeInvasionRandom(17,17),3,[],4);
 m.spawnNativeInvader('gus',200,200);assert.equal(m.aliens[0].nativeGus,undefined);
 assert.equal(m.nativeGusShots,undefined);assert.equal(captureRun(m).state.nativeGusShots,undefined);
});
