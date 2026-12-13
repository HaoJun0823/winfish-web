// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Breeder,Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {classicBreederGrowthOffset,classicBreederRow} from '../dist/gameplay/ClassicFishPose.js';
import {drawClassicBreeder} from '../dist/screens/ClassicEffectDrawing.js';
import {traceFirstMeal} from '../tools/trace-breeder-first-meal.mjs';
import {runLevelMatrix} from '../tools/compare-level-matrix.mjs';
import {Graphics,Image,Color} from 'poplib-web';
const repo=fileURLToPath(new URL('..',import.meta.url));
const board=()=>new Tank1Model(makeRunRandom(17),3,[],4);
test('Native Breeder growth uses the 80px signed offset, preserving centre',()=>{
 assert.equal(classicBreederGrowthOffset(10),-24);
 assert.equal(classicBreederGrowthOffset(6),-1);
 assert.equal(classicBreederGrowthOffset(3),15);
 assert.equal(classicBreederGrowthOffset(0),0);
 for(let i=1;i<=10;i++)assert.ok(80+2*classicBreederGrowthOffset(i)>0);
});
test('Breeder atlas keeps separate hungry eating rows and turn priority for every size',()=>{
 for(let size=0;size<3;size++){
  assert.equal(classicBreederRow(size,0,0,false),size*3);
  assert.equal(classicBreederRow(size,0,0,true),size*3);
  assert.equal(classicBreederRow(size,0,8,false),size*3+2);
  assert.equal(classicBreederRow(size,0,8,true),size+9);
  for(const hungry of [false,true])assert.equal(classicBreederRow(size,-19,8,hungry),size*3+1);
 }
});
test('Actual Breeder grows and fades from hungry after a pellet with native hunger floor',()=>{
 const m=board(),f=new Breeder(200,150,()=>0);
 Object.assign(f,{hunger:200,hungerWasVisible:true,vx:0,vy:0,foodAte:f.foodNeeded-1});
 m.breeders=[f];m.fish=[];m.food=[new Food(220,170,0,3)];m.aliens=[];
 const birthInterval=f.birthInterval;
 m.tick();
 // Unk02(false) runs before the +500 nutrition (37c46e0).
 assert.equal(f.size,1);assert.equal(f.hunger,800);assert.equal(f.hungerFade,5);
 assert.equal(f.hungerWasVisible,false);assert.equal(f.birthTicks,901);assert.equal(f.birthInterval,birthInterval);
 assert.equal(f.growth,9);assert.equal(f.timesFed,1);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=4;i>=0;i--){m.tick();copy.tick();assert.equal(f.hungerFade,i);assert.deepEqual(captureRun(copy),captureRun(m));}
});
test('Breeder hungry transition rises in five stages without changing hunger decay',()=>{
 const m=board(),f=new Breeder(200,150,()=>0);m.breeders=[f];m.fish=[];m.food=[];
 Object.assign(f,{hunger:305,hungerFade:0,hungerWasVisible:false});
 for(const [hunger,fade] of [[304,1],[303,2],[302,3],[301,4],[300,5],[299,0]]){
  m.tick();assert.equal(f.hunger,hunger);assert.equal(f.hungerFade,fade);
 }
 assert.ok(f.hungryVisible);
});
test('Breeder renderer uses distinct hungry source row with identical geometry and mirror',()=>{
 const normal=new Image(800,720),hungry=new Image(800,960);
 const res={GetImageThrow:id=>id==='IMAGE_BREEDER'?normal:hungry};
 const g=new Graphics(640,480);g.SetColor(new Color(1,2,3,99));
 const f={x:200.9,y:150.8,frame:3,size:1,turn:0,eat:8,mirror:true,growth:10,hungryVisible:false,hungerFade:3};
 drawClassicBreeder(g,res,f);
 const [a,b]=g.commands;assert.equal(g.commands.length,2);
 assert.equal(a.image,normal);assert.equal(b.image,hungry);
 assert.equal(a.src.mY,400);assert.equal(b.src.mY,800);
 assert.equal(a.dest.mWidth,32);assert.equal(a.dest.mX,224);assert.equal(a.dest.mY,174);
 assert.deepEqual(a.dest,b.dest);assert.equal(b.mirror,true);assert.equal(b.color.mAlpha,153);
 assert.equal(g.GetColorizeImages(),false);assert.equal(g.GetColor().mAlpha,99);
});
test('Web first-meal prefixes are reproducible, and ordinary above-fish feeding succeeds across seeds',async()=>{
 for(const seed of [17,101,2026,65537])for(const feedingPolicy of ['legacy','above']){
  const options={seed,feedingPolicy},a=await traceFirstMeal(repo,408,options);
  assert.deepEqual(a,await traceFirstMeal(repo,408,options));
  assert.ok(a.drops.length>0);
  for(const drop of a.drops)assert.deepEqual(drop.nativeReference,{...drop.actual,allowed:true});
  if(feedingPolicy==='above'){
   assert.ok(Number.isInteger(a.firstMealTick)&&a.firstMealTick>0&&a.firstMealTick<=a.lastTick);
   assert.equal(a.survivingBreeders,1);
   assert.equal(a.drops[0].actual.delay,0);
   const before=a.rows.find(r=>r.tick===a.firstMealTick-1),after=a.rows.find(r=>r.tick===a.firstMealTick);
   assert.ok(before&&after);
   assert.ok(after.breeders[0].timesFed>before.breeders[0].timesFed);
   assert.ok(after.breeders[0].hunger>before.breeders[0].hunger);
   assert.ok(after.food.length<before.food.length,'meal did not remove its pellet');
  }
 }
});
test('Diagnostic rejects unknown policies and invalid seeds or limits',async()=>{
 await assert.rejects(traceFirstMeal(repo,408,{seed:-1}),/uint32/);
 await assert.rejects(traceFirstMeal(repo,408,{feedingPolicy:'constructor'}),/policy/);
 await assert.rejects(traceFirstMeal(repo,10001),/limit/);
 await assert.rejects(runLevelMatrix(repo,[],[],{feedingPolicy:'constructor'}),/policy/);
});
