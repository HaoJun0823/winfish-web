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
test('Both ordinary fish adapters can consume a fading pellet before it is removed',()=>{
 for(const Species of [Fish,Breeder]){
  const m=new Tank1Model(makeRunRandom(17),3,[],4),f=new Species(200,372,()=>0);
  Object.assign(f,{hunger:200,vx:0,vy:0,specialTimer:0});
  m.fish=Species===Fish?[f]:[];m.breeders=Species===Breeder?[f]:[];
  const p=new Food(220,411,0,3);p.fade=1;m.food=[p];
  const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
  m.tick();copy.tick();
  assert.equal(f.timesFed,1);assert.ok(p.removed);
  assert.equal(m.food.length,0);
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
test('Actual above-policy first drop and corrected reference agree without changing the player',async()=>{
 const t=await traceFirstMeal(repo,408,{seed:2026,feedingPolicy:'above'});
 assert.equal(t.firstMealTick,9);
 assert.equal(t.drops[0].referenceWidget,'board');
 assert.deepEqual(t.drops[0].nativeReference,{...t.drops[0].actual,allowed:true});
});
