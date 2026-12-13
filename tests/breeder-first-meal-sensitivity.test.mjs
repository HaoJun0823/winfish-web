// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {tracePhase,attemptedTape,summarizePhase} from '../tools/qa/breeder-phase-audit.mjs';
import {sensitivityCells,pairedEffects,firstContact} from '../tools/qa/breeder-first-meal-sensitivity.mjs';
const repo=fileURLToPath(new URL('..',import.meta.url));
const base={initial:null,rngState:null,order:'food-first',launch:'default'};
test('32 unique factorial cells; one-axis pairing rejects duplicates and missing cells',()=>{
 const cells=sensitivityCells().map(c=>({...c,seed:2026,policy:'legacy',tapeSource:'current',firstMealTick:c.order==='food-first'?7:8}));
 assert.equal(cells.length,32);
 const r=pairedEffects(cells);assert.deepEqual(r.order,[{from:'food-first',to:'breeder-first',pairs:16,changed:16,gained:0,lost:0,timing:16}]);
 assert.equal(r.initial[0].changed,0);assert.throws(()=>pairedEffects([...cells,cells[0]]),/Duplicate/);
 assert.throws(()=>pairedEffects(cells.slice(1)),/Incomplete/);
 assert.throws(()=>pairedEffects(cells.map((c,i)=>i?c:{...c,launch:3})),/Invalid/);
});
test('Probe requires a frozen input and rejects invalid axes, cursor or incomplete initial projection',async()=>{
 for(const probe of [{...base,order:'arbitrary'},{...base,launch:3},{...base,rngState:-1},{...base,initial:{x:1}}])
  await assert.rejects(()=>tracePhase(repo,{seed:2026,limit:12,tape:[{tick:0,x:369,y:325}],probe}),/Invalid sensitivity/);
 await assert.rejects(()=>tracePhase(repo,{seed:2026,probe:base}),/requires a frozen/);
});
test('Default sensitivity cell preserves full frozen trace, explicit zero preserves published trajectory',async()=>{
 for(const policy of ['legacy','above']){
  const a=await tracePhase(repo,{seed:2026,policy}),tape=attemptedTape(a);
  const {sensitivity,...b}=await tracePhase(repo,{seed:2026,policy,tape,probe:base});
  assert.deepEqual(b,a);assert.deepEqual(sensitivity.constructed,a.initial);
  const zero=await tracePhase(repo,{seed:2026,policy,tape,probe:{...base,launch:0}});
  assert.deepEqual(zero.projection,a.projection);
 }
});
test('Intervention records original initialization, independent post-constructor cursor and unchanged attempted clicks',async()=>{
 const a=await tracePhase(repo,{seed:2026,policy:'above',limit:12});
 const tape=attemptedTape(a),initial={...a.initial.breeder,vx:.1,prevVX:1};
 const b=await tracePhase(repo,{seed:2026,policy:'above',limit:12,tape,probe:{...base,initial,rngState:3537657530}});
 assert.deepEqual(b.sensitivity.constructed,a.initial);
 assert.equal(b.initial.breeder.vx,.1);assert.equal(b.initial.rngState,3537657530);
 assert.equal(b.initial.rngCalls,a.initial.rngCalls);
 assert.deepEqual(attemptedTape(b),tape);
 assert.deepEqual(b.raw.slice(0,a.initial.rngCalls),a.raw.slice(0,a.initial.rngCalls));
});
test('Deferred Food update records actual callback order and skips a consumed pellet rather than updating twice',async()=>{
 const a=await tracePhase(repo,{seed:2026,policy:'above',limit:12});
 const b=await tracePhase(repo,{seed:2026,policy:'above',limit:12,tape:attemptedTape(a),probe:{...base,order:'breeder-first'}});
 const p=summarizePhase(b);assert.ok(p.violations.length>0);
 assert.equal(p.duplicateFoodUpdates.length+p.duplicateMeals.length,0);
 assert.equal(b.projection.firstMealTick,8);
 assert.equal(firstContact(b).firstContactTick,b.projection.firstMealTick);
});
test('Integer strict contact observer rejects boundary and delay, and identifies the actual first meal',async()=>{
 const a=await tracePhase(repo,{seed:2026,policy:'legacy'});
 const g=firstContact(a);assert.equal(g.firstContactTick,null);assert.equal(g.first.tick,26);assert.deepEqual([g.first.dx,g.first.dy],[13,-20]);assert.ok(g.closest.gap>0);
 const b=await tracePhase(repo,{seed:2026,policy:'above'});
 assert.equal(firstContact(b).firstContactTick,b.projection.firstMealTick);
 const event={kind:'breeder-begin',tick:1,fish:{x:200,y:200,hunger:300,dead:false},
  food:[{id:1,ix:240,iy:234,delay:0},{id:2,ix:239,iy:235,delay:0},{id:3,ix:239,iy:234,delay:1}]};
 assert.equal(firstContact({events:[event]}).firstContactTick,null);
 assert.equal(firstContact({events:[{...event,food:[{id:4,ix:239,iy:234,delay:0}]}]}).firstContactTick,1);
});
