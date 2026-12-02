// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {advanceFoodRise,advanceSnotPickup,classicFoodPose} from '../dist/gameplay/FoodMotion.js';
import {nativeWidgetFoodPlacement,traceFirstMeal} from '../tools/trace-breeder-first-meal.mjs';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('..',import.meta.url));
const board=()=>new Tank1Model(makeRunRandom(17),2,[],2);
test('Food rise reproduces the reference branch order and latches below 120 without movement',()=>{
 for(const [y,next,rising] of [[158,150,true],[150,142,true],[149,146.5,true],[135,132.5,true],[130,127.5,true],[125,122.5,true],[120,117.5,true],[119,119,false]]){
  assert.deepEqual(advanceFoodRise(y),{y:next,rising});
 }
 const f=new Food(220,120,2,3);f.bounce(120);
 f.tick();assert.equal(f.y,117.5);assert.equal(f.delay,1);
 f.tick();assert.equal(f.y,117.5);assert.equal(f.delay,0);
 f.tick();assert.equal(f.y,119);assert.equal(f.age,3);
});
test('Ordinary food countdown, 1.5 fall, strict bottom threshold and 15-tick fade remain independent',()=>{
 const f=new Food(220,407,3,3);
 f.tick();assert.equal(f.y,408.5);assert.equal(f.delay,2);
 f.tick();assert.equal(f.y,410);assert.equal(f.fade,0);assert.equal(f.delay,1);
 f.tick();assert.equal(f.y,411.5);assert.equal(f.fade,15);assert.equal(f.delay,0);
 for(let i=0;i<14;i++){f.tick();assert.equal(f.y,411.5);assert.equal(f.removed,false);}
 assert.equal(f.fade,1);f.tick();assert.ok(f.removed);
 const age=f.age;f.tick();assert.equal(f.age,age);
});
test('Picked-up snot decrements counters, credits only after the old display coordinate crosses 40',()=>{
 const f=new Food(100,40.5,3,3);f.snot=true;f.pickedUp=true;
 f.tick();assert.ok(f.y<40);assert.equal(f.removed,false);assert.equal(f.delay,2);assert.equal(f.age,1);
 f.tick();assert.ok(f.removed);assert.equal(f.delay,1);assert.equal(f.age,2);
 const p={x:200,y:40};assert.equal(advanceSnotPickup(p),false);assert.ok(p.y<40);
 assert.equal(advanceSnotPickup(p),true);
});
test('Snot collection credits once and respects the money cap, including restored flight',()=>{
 const m=board(),f=new Food(200,40.5,0,3);f.snot=true;f.pickedUp=true;m.food=[f];m.money=9999999;
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 m.tick();copy.tick();assert.equal(m.food.length,1);
 assert.deepEqual(captureRun(copy),captureRun(m));
 m.tick();copy.tick();assert.equal(m.food.length,0);assert.equal(m.money,9999999);
 assert.deepEqual(captureRun(copy),captureRun(m));
 m.tick();assert.equal(m.money,9999999);
});
test('Star potion emits one bottom explosion event strictly past 400, without adding a new random draw',()=>{
 const m=board(),control=board();m.food=[new Food(550,398.5,10,3,3)];
 control.food=[new Food(550,398.5,10,3,0)];
 m.tick();control.tick();assert.equal(m.food[0].y,400);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='EXPLODE').length,0);
 m.tick();control.tick();assert.equal(m.food.length,0);
 assert.equal(m.random.snapshotState(),control.random.snapshotState());
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='EXPLODE').length,1);
 m.tick();assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='EXPLODE').length,0);
});
test('Native food atlas offsets differ between ordinary pellets, star potion and translucent snot',()=>{
 const f=new Food(220.75,150.9,0,3);
 assert.deepEqual(classicFoodPose(f),{x:215,y:146,row:0,alpha:255});
 f.fade=7;f.type=2;assert.deepEqual(classicFoodPose(f),{x:215,y:146,row:2,alpha:119});
 f.type=3;f.fade=0;assert.deepEqual(classicFoodPose(f),{x:220,y:147,row:3,alpha:255});
 f.snot=true;assert.deepEqual(classicFoodPose(f),{x:220,y:150,row:4,alpha:200});
});
test('Native click diagnostic distinguishes board drop and fish widget-local delay boundaries',()=>{
 const f={x:344.8,y:307.5};
 assert.deepEqual(nativeWidgetFoodPlacement(369.7,325.8),{x:359,y:315,delay:0,allowed:true});
 assert.deepEqual(nativeWidgetFoodPlacement(369.7,325.8,f),{x:369,y:315,delay:26,allowed:true});
 assert.equal(nativeWidgetFoodPlacement(354,317,f).delay,30);
 assert.equal(nativeWidgetFoodPlacement(414,377,f).delay,0);
 assert.equal(nativeWidgetFoodPlacement(353,317,f).delay,0);
 assert.equal(nativeWidgetFoodPlacement(30,100).allowed,false);
});
test('First-meal diagnostic reproduces the initial normal-action placement and is deterministic',async()=>{
 const a=await traceFirstMeal(repo),b=await traceFirstMeal(repo);
 assert.deepEqual(a,b);
 assert.deepEqual(a.drops[0].actual,{x:369,y:315,delay:26});
 assert.deepEqual(a.drops[0].nativeReference,{x:369,y:315,delay:26,allowed:true});
 assert.ok(a.rows.length>60);assert.equal(a.rows[0].breeders[0].hunger,408);
});
