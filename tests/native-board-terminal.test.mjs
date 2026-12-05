// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeGuppyRandom,makeNativePetRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(pets=[])=>new Tank1Model(makeNativeGuppyRandom(17,17),3,pets,4);
test('last fish removal and Board game-over are distinct active frames',()=>{
 const m=make([3,13,16]);const f=m.breeders[0];f.hunger=1;
 m.tick();assert.equal(m.tickCount,1);assert.equal(f.dead,true);
 assert.equal(m.livestock.length,0);assert.equal(m.paused,false);
 assert.equal(m.drainEvents().some(e=>e.kind==='gameover'),false);
 const petAge=m.prego.age,corpseAge=m.deadFish[0].age,alienTimer=m.alienTimer;
 m.tick();assert.equal(m.tickCount,2);assert.equal(m.paused,true);
 assert.equal(m.prego.age,petAge);assert.equal(m.deadFish[0].age,corpseAge);
 assert.equal(m.alienTimer,alienTimer-1);
 assert.equal(m.drainEvents().filter(e=>e.kind==='gameover').length,1);
 m.tick();assert.equal(m.tickCount,2);assert.equal(m.drainEvents().length,0);
});
test('same-frame Prego birth prevents game-over; next-frame birth cannot bypass Board guard',()=>{
 const a=make([3]);a.breeders[0].hunger=1;a.prego.birthTicks=a.prego.birthInterval-1;
 a.tick();assert.equal(a.breeders.length,0);assert.equal(a.fish.length,1);assert.equal(a.paused,false);
 a.tick();assert.equal(a.paused,false);
 const b=make([3]);b.breeders[0].hunger=1;b.prego.birthTicks=b.prego.birthInterval-2;
 b.tick();assert.equal(b.fish.length,0);assert.equal(b.prego.birthTicks,b.prego.birthInterval-1);
 b.tick();assert.equal(b.fish.length,0);assert.equal(b.paused,true);assert.equal(b.prego.birthTicks,b.prego.birthInterval-1);
});
test('terminal Board credits only collected pending coins and clamps before object updates',()=>{
 const m=make();m.breeders=[];m.money=-5;
 const a=new Coin(200,100,'silver'),b=new Coin(200,100,'gold'),c=new Coin(200,100,'silver');
 a.collected=true;c.collected=true;c.removed=true;m.coins=[a,b,c];
 const food=new Food(220,200,0,4);m.food.push(food);
 m.tick();assert.equal(m.money,10);assert.equal(m.paused,true);assert.equal(a.age,0);assert.equal(food.age,0);
 for(const [money,credit,expected] of [[-200,false,0],[9999998,true,9999999]]){
  const x=make();x.breeders=[];x.money=money;const c=new Coin(200,100,'silver');c.collected=credit;x.coins=[c];
  x.tick();assert.equal(x.money,expected);
 }
});
test('save between starvation and terminal Board frame resumes deterministically',()=>{
 const m=make([3,13,16]);m.breeders[0].hunger=1;m.tick();assert.equal(m.paused,false);
 const snapshot=captureRun(m);const restored=restoreRun(JSON.parse(JSON.stringify(snapshot)));
 m.drainEvents();m.tick();restored.tick();
 assert.equal(restored.tickCount,m.tickCount);assert.equal(restored.money,m.money);
 assert.deepEqual(restored.drainEvents(),m.drainEvents());assert.equal(restored.paused,true);
 assert.throws(()=>captureRun(restored));
});
test('older experiment and ordinary model retain previous terminal behavior',()=>{
 for(const r of [makeNativePetRandom(17,17),()=>.25]){
  const m=new Tank1Model(r,3,[],4);m.breeders[0].hunger=1;m.tick();
  assert.equal(m.paused,true);assert.equal(m.tickCount,1);
 }
});
