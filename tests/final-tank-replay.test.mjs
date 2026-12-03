// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeFinalTankObserver} from '../tools/final-tank-replay.mjs';
import {Tank1Model,Fish,Breeder,Oscar,Ultra,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
const fixture=()=>{
 const random=makeRunRandom(17),m=new Tank1Model(random,3,[3,13,16],4);
 m.fish=Array.from({length:11},()=>new Fish(400,220,()=>0));
 m.breeders=Array.from({length:5},()=>new Breeder(400,230,()=>0));
 m.oscars=Array.from({length:2},()=>new Oscar(400,240,()=>0));
 m.ultras=[new Ultra(400,180,()=>0)];m.foodType=2;
 Object.assign(m.amp,{x:200,y:150,chargeTicks:m.amp.chargeInterval,clicks:0});
 const observer=makeFinalTankObserver(captureRun,()=>random.snapshotState());
 return {m,random,observer};
};
test('Final tank observer records exact conjunction and leaves the run and RNG unchanged',()=>{
 const {m,random,observer}=fixture(),before=captureRun(m),seed=random.snapshotState();
 observer.entry(m);observer.before(m,0);observer.after(m,0);
 const observation=observer.finish(m,0);
 assert.deepEqual(captureRun(m),before);assert.equal(random.snapshotState(),seed);
 assert.equal(observation.gates.all,0);assert.equal(observation.gates.allExceptFish,1);
 assert.equal(observation.gates.maxFishWhenOthers,11);
 assert.equal(observation.initial.snapshot,observation.final.snapshot);
 m.fish.push(new Fish(400,220,()=>0));
 observer.before(m,0);observer.before(m,1);
 const gates=observer.finish(m,1).gates;
 assert.equal(gates.all,1);assert.equal(gates.allExceptFish,3);assert.equal(gates.maxFishWhenOthers,12);
});
test('Final tank observer distinguishes actual Amp activation from a caller coverage flag',()=>{
 const {m,observer}=fixture();observer.entry(m);
 observer.before(m,0);
 for(let i=0;i<3;i++)m.pointerDown(260,180);
 observer.after(m,0);
 const r=observer.finish(m,0);
 assert.equal(r.activations.length,1);assert.equal(r.activations[0].previousInterval,3000);
 assert.equal(r.activations[0].chargeInterval,3200);assert.equal(r.activations[0].discharges,0);
 assert.equal(r.final.discharges,0);
});
test('Final tank observation is identical across an ordinary stateful checkpoint restore',()=>{
 const {m,random,observer}=fixture();
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 // Supply the original saved RNG explicitly to compare observation only.
 const o3=makeFinalTankObserver(captureRun,()=>random.snapshotState());
 observer.entry(m);o3.entry(copy);
 observer.before(m,0);o3.before(copy,0);
 assert.deepEqual(observer.finish(m,0),o3.finish(copy,0));
});

test('Final tank observer never attempts to save a terminal game',()=>{
 const {m,random}=fixture();let calls=0;
 const o=makeFinalTankObserver(model=>{calls++;return captureRun(model);},()=>random.snapshotState());
 o.entry(m);assert.equal(calls,1);
 m.won=true;m.tickCount=600;
 o.after(m,1);const r=o.finish(m,1);
 assert.equal(calls,1);assert.equal(r.samples[0].snapshot,null);assert.equal(r.final.snapshot,null);
 assert.equal(r.final.tick,600);assert.equal(r.final.discharges,1);
});

test('Click observer records each actual Amp partial click and the final input source',()=>{
 const {m,random}=fixture(),o=makeFinalTankObserver(captureRun,()=>random.snapshotState());
 o.entry(m);const before=captureRun(m);
 let calls=0;
 o.pointer(m,'feeding',0,0,()=>{calls++;});
 assert.equal(calls,1);assert.deepEqual(captureRun(m),before);
 for(const source of ['feeding','alien','gus-food'])o.pointer(m,source,260,180,()=>m.pointerDown(260,180));
 o.after(m,0);const r=o.finish(m,0);
 assert.equal(r.ampClicks.length,3);assert.equal(r.ampActivations.length,1);
 assert.deepEqual(r.ampClicks.map(x=>x.source),['feeding','alien','gus-food']);
 assert.equal(r.ampActivations[0].source,'gus-food');
 assert.equal(r.ampActivations[0].before.interval,3000);
 assert.equal(r.ampActivations[0].after.interval,3200);
 assert.equal(r.ampActivations[0].before.liveGuppies,11);
 assert.equal(r.ampActivations[0].after.liveGuppies,0);
 assert.equal(r.activations.length,1);
});
