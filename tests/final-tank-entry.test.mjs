// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectFinalTankEntry,finalTankResult} from '../tools/final-tank-entry.mjs';
import {makeFinalTankObserver} from '../tools/final-tank-replay.mjs';
import {Tank1Model,Fish,Breeder,makeRunRandom,captureRun} from '../dist/index.js';
const entry=attempt=>({tank:4,level:3,attempt,pickerSeed:attempt,storage:[['Player','synthetic']]});
test('Retry selector defaults to first attempt, selects exact retry regardless of array order',()=>{
 const a=entry(1),b=entry(4),c={schema:1,finalTankEntries:[b,a]};
 assert.equal(selectFinalTankEntry(c),a);assert.equal(selectFinalTankEntry(c,4),b);
});
test('Retry selector rejects absent, ambiguous, malformed and invalid entries',()=>{
 const a=entry(1),c={schema:1,finalTankEntries:[a]};
 for(const attempt of [0,6,2,1.5,NaN])assert.throws(()=>selectFinalTankEntry(c,attempt));
 assert.throws(()=>selectFinalTankEntry({...c,finalTankEntries:[a,a]}));
 for(const bad of [{...a,pickerSeed:-1},{...a,storage:[['a',4]]},{...a,storage:[['a','b'],['a','c']]},{...a,level:4}]){
  assert.throws(()=>selectFinalTankEntry({...c,finalTankEntries:[bad]}));
 }
});
test('Result coverage is diagnostic and independent of whether a trial won',()=>{
 const result={m:{won:true,tickCount:123},defeated:false,oscarBought:true,ultraBought:true,treasures:1,heads:0,discharges:0,gashDamage:0,revivals:0,reflections:0,gusFood:1,dual:0,seen:new Set(['gus']),petDrawn:true,abilityDrawn:true,dualDrawn:false,energyDrawn:false};
 assert.equal(finalTankResult(result,3).outcome,'win');assert.equal(finalTankResult(result,3).coverage,false);
 result.discharges=1;assert.equal(finalTankResult(result,3).coverage,true);
 result.m.won=false;result.defeated=true;assert.equal(finalTankResult(result,3).outcome,'gameover');
});
test('Early observer distinguishes first meals, new objects and disappearance, without consuming RNG',()=>{
 const r=makeRunRandom(17),m=new Tank1Model(r,3,[],4);
 const b=new Breeder(400,230,()=>0);
 m.breeders=[b];m.fish=[];
 const o=makeFinalTankObserver(captureRun,()=>r.snapshotState());
 o.entry(m);const seed=r.snapshotState();
 m.tickCount=2;b.timesFed=1;
 o.after(m,0);
 m.tickCount=3;const f=new Fish(300,200,()=>0);m.fish=[f];
 o.after(m,0);
 m.tickCount=4;m.fish=[];
 const before=captureRun(m);o.after(m,0);
 const e=o.finish(m,0).early;
 assert.equal(e.first['meal:Breeder'].tick,2);
 assert.equal(e.first.newLivestock.tick,3);assert.equal(e.first['loss:Fish'].tick,4);
 assert.equal(e.peak.fish,1);assert.deepEqual(captureRun(m),before);assert.equal(r.snapshotState(),seed);
});
