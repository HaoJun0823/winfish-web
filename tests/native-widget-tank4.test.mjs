// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNativeWidgetRandom,makeNativeRuntimeRandom} from '../dist/gameplay/NativeRandom.js';
import {Tank1Model,Breeder,Fish,Food,Coin} from '../dist/gameplay/Tank1Model.js';
import {NativeTank4WidgetSchedule} from '../dist/gameplay/NativeTank4WidgetSchedule.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(widgets=true,pets=[],seed=2026,order='rtl')=>new Tank1Model((widgets?makeNativeWidgetRandom:makeNativeRuntimeRandom)(seed,seed,order),3,pets,4);
test('actual breeder newborn is eligible for same-tick update; prior runtime defers it',()=>{
 for(const widgets of [false,true]){
  const m=make(widgets),b=m.breeders[0];b.size=1;b.hunger=800;b.birthInterval=100;b.birthTicks=99;
  m.tick();assert.equal(m.fish.length,1);assert.equal(m.fish[0].age,widgets?1:0);
  assert.equal(b.age,1);
  m.tick();assert.equal(m.fish[0].age,widgets?2:1);assert.equal(b.age,2);
 }
});
test('Prego newborn updates once in projected same tick',()=>{
 const m=make(true,[3]);m.prego.birthTicks=m.prego.birthInterval-1;
 m.tick();assert.equal(m.fish.length,1);assert.equal(m.fish[0].age,1);assert.equal(m.prego.age,1);assert.equal(m.breeders[0].age,1);
});
test('repeated full sorts from two breeders do not update any fish twice',()=>{
 const m=make();m.breeders.push(new Breeder(250,190,()=>0));
 for(const b of m.breeders){b.size=1;b.hunger=800;b.birthInterval=100;b.birthTicks=99;}
 m.tick();assert.equal(m.fish.length,2);assert.deepEqual(m.fish.map(f=>f.age),[1,1]);assert.deepEqual(m.breeders.map(f=>f.age),[1,1]);
});
test('Food self-removal does not skip its successor',()=>{
 const m=make();const a=new Food(300,410,0,3,0),b=new Food(320,150,2,3,0);a.fade=1;
 m.food.push(a,b);m.tick();assert.equal(a.removed,true);assert.equal(b.age,1);assert.equal(b.delay,1);
});
test('Crowned guppy updates after breeder in projection',()=>{
 const m=make();const f=new Fish(300,150,()=>0);f.size=4;m.fish.push(f);
 const visits=[],orig=m.updateFish;m.updateFish=function(f){visits.push(f);return orig.call(this,f);};
 m.tick();assert.deepEqual(visits,[m.breeders[0],f]);
});
test('widget experiment snapshot restores mode and deterministic continuation',()=>{
 for(const order of ['rtl','ltr']){
  const m=make(true,[3,13,16],17,order);
  for(let i=0;i<70;i++)m.tick();
  const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-widget-experiment');
  const b=restoreRun(JSON.parse(JSON.stringify(s)));assert.deepEqual(captureRun(b),s);
  for(let i=0;i<220;i++){m.tick();b.tick();assert.deepEqual(captureRun(m),captureRun(b));}
  delete s.state.nativeRuntime;assert.throws(()=>restoreRun(s));
 }
});

test('identity fast path matches full reconciliation for actual model trajectory',()=>{
 const a=make(true,[3,13,16],17),b=make(true,[3,13,16],17);
 const original=NativeTank4WidgetSchedule.prototype.reconcile;
 for(const m of [a,b]){
  const breeder=m.breeders[0];breeder.size=1;breeder.hunger=800;breeder.birthTicks=99;breeder.birthInterval=100;
  m.prego.birthTicks=929;
 }
 for(let tick=0;tick<240;tick++){
  a.tick();
  NativeTank4WidgetSchedule.prototype.reconcile=function(){const match=this.matches;this.matches=undefined;try{return original.call(this);}finally{this.matches=match;}};
  try{b.tick();}finally{NativeTank4WidgetSchedule.prototype.reconcile=original;}
  assert.deepEqual(captureRun(a),captureRun(b));
 }
});
