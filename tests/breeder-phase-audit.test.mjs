// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Tank1Model,Breeder,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makeNativeRuntimeRandom,makeNativeWidgetRandom,makeNativeCrownOrderRandom} from '../dist/gameplay/NativeRandom.js';
import {traceFirstMeal} from '../tools/trace-breeder-first-meal.mjs';
import {tracePhase,attemptedTape,validateClickTape,summarizePhase,firstDivergence} from '../tools/qa/breeder-phase-audit.mjs';
const repo=fileURLToPath(new URL('..',import.meta.url));
const copied=x=>JSON.parse(JSON.stringify(x));
const randoms={
 classic:()=>makeRunRandom(2026),
 runtime:()=>makeNativeRuntimeRandom(2026,2026),
 widget:()=>makeNativeWidgetRandom(2026,2026),
 crown:()=>makeNativeCrownOrderRandom(2026,2026)
};
test('Phase observer preserves original adaptive trace and fixed attempted-click self replay',async()=>{
 for(const policy of ['legacy','above']){
  const a=await tracePhase(repo,{seed:2026,policy});
  assert.deepEqual(a.projection,await traceFirstMeal(repo,408,{seed:2026,feedingPolicy:policy}));
  assert.deepEqual(await tracePhase(repo,{seed:2026,policy,tape:attemptedTape(a)}),a);
  const s=summarizePhase(a);
  assert.ok(s.foodUpdates>0&&s.breederUpdates>0);
  for(const field of ['violations','duplicateFoodUpdates','duplicateMeals','missingFoodUpdates','unexpectedFoodUpdates','placementMismatches'])
   assert.deepEqual(s[field],[],field);
 }
});
test('Frozen tape retains refused clicks and rejects invalid or duplicate tick inputs',async()=>{
 const tape=[{tick:0,x:369,y:325},{tick:1,x:369,y:325}];
 const a=await tracePhase(repo,{seed:2026,limit:3,tape});
 assert.deepEqual(attemptedTape(a),tape);
 assert.equal(a.attempts[0].accepted,true);assert.equal(a.attempts[1].accepted,false);
 assert.equal(a.attempts[1].actual,null);assert.equal(a.projection.drops.length,1);
 assert.equal(summarizePhase(a).rejected,1);
 for(const bad of [[tape[1],tape[0]],[tape[0],tape[0]],[{tick:3,x:369,y:325}],
  [{tick:0,x:NaN,y:325}],[{tick:0,x:369,y:400}],[{tick:0.5,x:369,y:325}]])
  assert.throws(()=>validateClickTape(bad,3));
});
test('Phase gate detects missing, duplicate and reordered callbacks rather than accepting vacuous coverage',async()=>{
 const a=await tracePhase(repo,{seed:2026,policy:'above',limit:10});
 const f=a.events.findIndex(e=>e.kind==='food-update'),meal=a.events.findIndex(e=>e.kind==='meal');
 assert.ok(f>=0&&meal>=0);
 const missing=copied(a);missing.events.splice(f,1);
 assert.equal(summarizePhase(missing).missingFoodUpdates.length,1);
 const duplicate=copied(a);duplicate.events.splice(f,0,duplicate.events[f]);
 assert.equal(summarizePhase(duplicate).duplicateFoodUpdates.length,1);
 const reordered=copied(a),[food]=reordered.events.splice(f,1);
 const begin=reordered.events.findIndex(e=>e.kind==='breeder-begin'&&e.tick===food.tick);
 reordered.events.splice(begin+1,0,food);
 assert.equal(summarizePhase(reordered).violations.length,1);
 const doubleMeal=copied(a);doubleMeal.events.splice(meal,0,doubleMeal.events[meal]);
 assert.equal(summarizePhase(doubleMeal).duplicateMeals.length,1);
 const changed=copied(a);changed.initial.breeder.vx=0.1;
 changed.projection.rows[0].breeders[0].vx=0.1;
 assert.equal(firstDivergence(a,changed).rowDiff.tick,0);
 assert.deepEqual(firstDivergence(a,a).initial,[]);
 assert.equal(firstDivergence(a,a).rawDiff,null);
});
for(const [profile,random] of Object.entries(randoms)){
 test(`${profile}: whole Board publishes Food before Breeder; expiry, delay and integer mouth boundary survive JSON restore`,()=>{
  const m=new Tank1Model(random(),3,[],4),b=m.breeders[0];
  // A mouth at integer (240,405). One pellet expires, another becomes
  // edible at exactly this tick; the third lies on strict y==mouth.
  Object.assign(b,{x:200.75,y:370.25,vx:0,vy:0,hunger:200,specialTimer:0,foodNeeded:100});
  const expired=new Food(220,401,0,3),ready=new Food(220.75,400,1,3),edge=new Food(220,404,0,3);
  expired.fade=1;m.food=[expired,ready,edge];
  const s=captureRun(m),copy=restoreRun(copied(s)),order=[];
  const orig=m.updateFish;
  m.updateFish=function(f){if(f===b){
   order.push('breeder');assert.equal(expired.removed,true);
   assert.equal(ready.delay,0);assert.equal(ready.y,401.5);
   assert.equal(edge.y,405.5);
  }return orig.call(this,f);};
  for(const [name,p] of [['expired',expired],['ready',ready],['edge',edge]]){
   const fn=p.tick;p.tick=function(){order.push(name);return fn.call(this);};
  }
  m.tick();copy.tick();
  assert.deepEqual(order,['expired','ready','edge','breeder']);
  assert.equal(b.timesFed,1);assert.ok(ready.removed);assert.equal(edge.removed,false);
  assert.deepEqual(m.food,[edge]);assert.deepEqual(captureRun(m),captureRun(copy));
 });
}
for(const profile of ['classic','widget']){
 test(`${profile}: same-tick removal of a meal cannot leave stale food for the next Breeder`,()=>{
  const m=new Tank1Model(randoms[profile](),3,[],4),a=m.breeders[0],b=new Breeder(200,370,()=>0);
  for(const f of [a,b])Object.assign(f,{x:200,y:370,vx:0,vy:0,hunger:200,specialTimer:0,foodNeeded:100});
  m.breeders=[a,b];
  const p=new Food(220,401,0,3);p.fade=2;m.food=[p];
  const visits=[],orig=m.updateFish;
  m.updateFish=function(f){visits.push({f,food:[...m.food]});return orig.call(this,f);};
  m.tick();assert.deepEqual(visits.map(v=>v.f),[a,b]);
  assert.deepEqual(visits[0].food,[p]);assert.deepEqual(visits[1].food,[]);
  assert.equal(p.age,1);assert.equal(a.timesFed,1);assert.equal(b.timesFed,0);assert.deepEqual(m.food,[]);
 });
}
for(const profile of ['classic','widget']){
 test(`${profile}: birth callback uses pre-integration integer origin, then schedule decides newborn update`,()=>{
  const m=new Tank1Model(randoms[profile](),3,[],4),b=m.breeders[0];
  Object.assign(b,{x:200.9,y:150.9,vx:2,vy:1,hunger:800,size:1,birthTicks:99,birthInterval:100,specialTimer:0});
  const visits=[],spawn=m.spawnOrdinaryGuppy,orig=m.updateFish;
  m.spawnOrdinaryGuppy=function(x,y,...args){visits.push({kind:'spawn',x,y});return spawn.call(this,x,y,...args);};
  m.updateFish=function(f){visits.push({kind:f===b?'breeder':'newborn',age:f.age});return orig.call(this,f);};
  m.tick();assert.equal(m.fish.length,1);assert.equal(b.birthTicks,0);
  assert.deepEqual(visits.slice(0,2),[{kind:'breeder',age:0},{kind:'spawn',x:205,y:160}]);
  assert.equal(m.fish[0].age,profile==='widget'?1:0);
  assert.equal(visits.length,profile==='widget'?3:2);
  assert.notEqual(Math.trunc(b.x),200);
 });
}
test('Actual legacy prefix checkpoints before delay release and first-meal boundary resume with identical RNG and save graph',async()=>{
 for(const policy of ['legacy','above']){
  const a=await tracePhase(repo,{seed:2026,policy});
  const tape=attemptedTape(a),byTick=new Map(tape.map(p=>[p.tick,p]));
  const m=new Tank1Model(makeRunRandom(2026),3,[3,13,16],4);
  let copy=null;
  for(let tick=0;tick<100;tick++){
   // Resume successively at multiple exact published-tick boundaries.
   if([0,1,6,7,25,26,50,66].includes(tick))copy=restoreRun(copied(captureRun(m)));
   assert.ok(copy);m.drainEvents();copy.drainEvents();
   const click=byTick.get(tick);
   if(click)assert.equal(m.dropFood(click.x,click.y),copy.dropFood(click.x,click.y));
   m.tick();copy.tick();assert.deepEqual(captureRun(m),captureRun(copy),`${policy}:${tick+1}`);
   assert.deepEqual(m.drainEvents(),copy.drainEvents());
  }
 }
});
