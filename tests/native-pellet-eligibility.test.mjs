// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Breeder,Food,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {ordinaryPelletEligible} from '../dist/gameplay/PelletRules.js';
import {singleBreederFoodPlacement,traceFirstMeal} from '../tools/trace-breeder-first-meal.mjs';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('..',import.meta.url));
test('A fading ordinary pellet remains eligible until removed, regardless of alpha',()=>{
 const p=new Food(220,411,0,3);
 for(let fade=15;fade>=0;fade--){p.fade=fade;assert.equal(ordinaryPelletEligible(p,false),true);}
 p.removed=true;assert.equal(ordinaryPelletEligible(p,true),false);
 p.removed=false;p.delay=1;assert.equal(ordinaryPelletEligible(p,true),false);
 p.delay=0;p.pickedUp=true;assert.equal(ordinaryPelletEligible(p,true),false);
 p.pickedUp=false;p.snot=true;
 assert.equal(ordinaryPelletEligible(p,false),false);assert.equal(ordinaryPelletEligible(p,true),true);
});
test('Both ordinary fish adapters eat a still-live fading pellet, not an expired pellet',()=>{
 // Food::Update precedes Fish/Breeder Update: fade=1 expires, fade=2
 // leaves one tick. Place the pellet strictly inside both mouth rectangles.
 for(const Species of [Fish,Breeder])for(const fade of [1,2]){
  const m=new Tank1Model(makeRunRandom(17),3,[],4),f=new Species(200,370,()=>0);
  Object.assign(f,{hunger:200,vx:0,vy:0,specialTimer:0});
  m.fish=Species===Fish?[f]:[];m.breeders=Species===Breeder?[f]:[];
  const p=new Food(220,401,0,3);p.fade=fade;m.food=[p];
  const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
  m.tick();copy.tick();
  assert.equal(f.timesFed,fade===2?1:0,`${Species.name} fade=${fade}`);
  assert.equal(p.removed,true);assert.equal(m.food.length,0);
  assert.deepEqual(captureRun(copy),captureRun(m));
 }
});
test('Delay and removal take precedence over a geometrically intersecting pellet',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[],4),b=new Breeder(200,372,()=>0);
 Object.assign(b,{hunger:200,vx:0,vy:0});
 m.breeders=[b];m.fish=[];
 const delayed=new Food(220,411,1,3);delayed.fade=1;
 const removed=new Food(220,411,0,3);removed.removed=true;
 m.food=[delayed,removed];m.tick();
 assert.equal(b.timesFed,0);assert.equal(m.food.length,0);
});
test('Reference placement selects the board when the above-fish click misses its integer widget',()=>{
 const f={x:344.8,y:307.5};
 assert.deepEqual(singleBreederFoodPlacement(374,302,f),{widget:'board',x:364,y:292,delay:0,allowed:true});
 assert.deepEqual(singleBreederFoodPlacement(369,325,f),{widget:'breeder',x:369,y:315,delay:26,allowed:true});
 assert.equal(singleBreederFoodPlacement(344.1,307.1,f).widget,'breeder');
 assert.equal(singleBreederFoodPlacement(424.1,307.1,f).widget,'board');
});
test('Ordinary above-policy input, placement, pellet consumption and hunger agree within the Web model',async()=>{
 const t=await traceFirstMeal(repo,408,{seed:2026,feedingPolicy:'above'});
 assert.ok(Number.isInteger(t.firstMealTick)&&t.firstMealTick>0);
 const d=t.drops[0];
 assert.equal(d.referenceWidget,'board');
 assert.equal(d.actual.delay,0);
 assert.deepEqual(d.nativeReference,{...d.actual,allowed:true});
 const placed=t.rows.find(r=>r.tick===d.tick+1);
 assert.ok(placed.food.some(p=>p.x===d.actual.x&&p.y===d.actual.y+1.5&&p.delay===0));
 const before=t.rows.find(r=>r.tick===t.firstMealTick-1),after=t.rows.find(r=>r.tick===t.firstMealTick);
 assert.equal(before.breeders[0].timesFed,0);
 assert.equal(after.breeders[0].timesFed,1);
 assert.ok(after.breeders[0].hunger>before.breeders[0].hunger);
 assert.ok(after.food.length<before.food.length);
});
