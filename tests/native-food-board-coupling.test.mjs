// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Breeder,Fish,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {classicFoodPlacement} from '../dist/gameplay/FoodMotion.js';
const board=()=>{const m=new Tank1Model(makeRunRandom(17),3,[],4);m.fish=[];m.breeders=[];m.aliens=[];m.alienTimer=10000;return m;};
const setup=()=>{const m=board(),b=new Breeder(200,150,()=>0);Object.assign(b,{hunger:200,vx:0,vy:0,specialTimer:0});m.breeders=[b];return {m,b};};
test('Food countdown and movement publish before Breeder consumes a newly eligible pellet',()=>{
 const {m,b}=setup();const p=new Food(220,170,1,3);m.food=[p];
 m.tick();assert.equal(p.delay,0);assert.equal(p.y,171.5);assert.equal(p.age,1);
 assert.ok(p.removed);assert.equal(b.timesFed,1);assert.equal(b.hunger,800);assert.equal(m.food.length,0);
});
test('Final fade expires before Breeder can eat, even at its mouth',()=>{
 const {m,b}=setup();b.y=370;const p=new Food(220,401,0,3);p.fade=1;m.food=[p];
 m.tick();assert.equal(p.removed,true);assert.equal(b.timesFed,0);assert.equal(m.food.length,0);
});
test('Food with two fade ticks remains edible after first decrement',()=>{
 const {m,b}=setup();b.y=370;const p=new Food(220,401,0,3);p.fade=2;m.food=[p];
 m.tick();assert.equal(p.fade,1);assert.equal(b.timesFed,1);assert.equal(m.food.length,0);
});
test('Ordinary widget clicks use integer local coordinates and integer native food origins',()=>{
 const m=board(),b=new Breeder(344.8,307.5,()=>0);m.breeders=[b];
 for(const [x,y,expected] of [[369.7,325.8,[369,315,26]],[344.1,307.1,[344,297,0]],[354,317,[354,307,30]],[414,377,[414,367,0]],[300.9,150.9,[290,140,0]]]){
  m.food=[];assert.ok(m.dropFood(x,y));const p=m.food[0];assert.deepEqual([p.x,p.y,p.delay],expected);
 }
 assert.equal(classicFoodPlacement(30.9,100).allowed,false);
 assert.equal(classicFoodPlacement(30,100,{x:30.9,y:90}).allowed,true);
});
test('Crowned guppy has priority over an overlapping breeder in ordinary click projection',()=>{
 const m=board();m.breeders=[new Breeder(220,150,()=>0)];const g=new Fish(200,130,()=>0);g.size=4;m.fish=[g];
 assert.ok(m.dropFood(240,175));assert.equal(m.food[0].delay,12);
});
test('Held food uses Board coordinates and delay20, even over a fish',()=>{
 const {m}=setup();assert.ok(m.dropFood(240.8,180.8,true));const p=m.food[0];assert.deepEqual([p.x,p.y,p.delay],[230,170,20]);
});
test('Ordinary breeder meal first raises low hunger to 300; all three tiers match native caps',()=>{
 for(const h of [1,199,299,300,301,499,800,1000])for(const type of [0,1,2]){
  const {m,b}=setup();b.hunger=h;b.foodNeeded=100;b.speedyTimer=100;m.ate(b,new Food(220,170,0,3,type));
  assert.equal(b.hunger,Math.min([800,1000,1400][type],Math.max(300,h)+[500,700,1100][type]));
  assert.equal(b.speedyTimer,0);assert.equal(b.foodAte,type+1);assert.equal(b.timesFed,1);
 }
});
test('Saved food at delay1 resumes in the same pre-Breeder phase',()=>{
 const {m}=setup();m.food=[new Food(220,170,1,3)];const a=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 m.tick();a.tick();assert.deepEqual(captureRun(m),captureRun(a));assert.equal(a.breeders[0].timesFed,1);
});
