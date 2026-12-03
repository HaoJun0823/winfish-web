// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,Fish,Breeder,Ultra,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {selectFinalTankEntry} from '../tools/final-tank-entry.mjs';
import {breederProjection,breederTraceColumns,makeBreederTankObserver,compareBreederTraces} from '../tools/breeder-tank-replay.mjs';
const entry=level=>({tank:4,level,attempt:1,pickerSeed:17,storage:[['Player','test']]});
test('Tank 4-2 and 4-3 replay entries are distinct and old captures remain valid',()=>{
 const a=entry(2),b=entry(3),campaign={schema:1,breederTankEntries:[a],finalTankEntries:[b]};
 assert.equal(selectFinalTankEntry(campaign,1,2),a);
 assert.equal(selectFinalTankEntry(campaign),b);
 assert.equal(selectFinalTankEntry({schema:1,finalTankEntries:[b]}),b);
 assert.throws(()=>selectFinalTankEntry(campaign,1,1));
 assert.throws(()=>selectFinalTankEntry({schema:1,finalTankEntries:[b]},1,2));
});
test('Observer is read-only and detail snapshots distinguish input from step',()=>{
 const rng=makeRunRandom(17),m=new Tank1Model(rng,2,[3,13,15],4);
 const observe=makeBreederTankObserver({captureRun,randomState:()=>rng.snapshotState(),drawCount:()=>0,detailTick:1});
 observe.entry(m);
 const before=captureRun(m);observe.beforeStep(m);
 assert.deepEqual(captureRun(m),before);
 m.tick();const after=captureRun(m);observe.afterStep(m);
 assert.deepEqual(captureRun(m),after);
 const t=observe.finish(m);
 assert.deepEqual(t.columns,breederTraceColumns);
 assert.equal(t.rows[1][1],'input');assert.equal(t.rows[2][1],'step');
 assert.equal(t.details.length,3);
 assert.deepEqual(t.details[1].snapshot,before);assert.deepEqual(t.details[2].snapshot,after);
});
test('Projection preserves array order, timers, hunger, and food contact coordinates',()=>{
 const m=new Tank1Model(makeRunRandom(17),2,[],4);
 m.fish=[new Fish(100,200,()=>0),new Fish(200,200,()=>0)];
 m.food=[new Food(120,200,1,3)];
 const a=breederProjection(m);
 m.fish.reverse();assert.notDeepEqual(a.fish,breederProjection(m).fish);
 m.fish.reverse();m.food[0].delay=0;assert.notDeepEqual(a.food,breederProjection(m).food);
 m.breeders[0].hunger--;assert.notDeepEqual(a.breeders,breederProjection(m).breeders);
});
test('Comparator reports first projected difference and later RNG divergence separately',()=>{
 const row=(tick,phase,rng,draws,hash)=>[tick,phase,rng,draws,hash,0,0,1,0,0,0,0,0,0];
 const trace=rows=>({schema:1,columns:breederTraceColumns,rows});
 const a=trace([row(1,'entry',2,0,'a'),row(2,'input',2,0,'a'),row(2,'step',3,1,'b'),row(3,'input',4,2,'c')]);
 const b=trace([row(1,'entry',2,0,'a'),row(2,'input',2,0,'a'),row(2,'step',3,1,'x'),row(3,'input',5,3,'y')]);
 const result=compareBreederTraces(a,b);
 assert.equal(result.firstProjectionDifference.tick,2);
 assert.equal(result.firstProjectionDifference.phase,'step');
 assert.equal(result.firstRandomDifference.tick,3);
 assert.equal(result.firstRandomDifference.phase,'input');
 assert.equal(compareBreederTraces(a,a).firstProjectionDifference,null);
 assert.throws(()=>compareBreederTraces(a,{...b,columns:[]}));
});
test('Observation handles terminal boundaries without trying to capture a save',()=>{
 const m=new Tank1Model(makeRunRandom(17),2,[],4);
 let saved=0;const o=makeBreederTankObserver({captureRun:m=>{saved++;return captureRun(m);},randomState:()=>17,drawCount:()=>0,detailTick:600});
 o.entry(m);assert.equal(saved,1);
 m.won=true;m.tickCount=600;o.afterStep(m);
 const t=o.finish(m);
 assert.equal(saved,1);assert.equal(t.checkpoints.length,0);assert.equal(t.details[0].snapshot,null);
});

test('Detailed fish update tracing leaves the actual method descriptors and RNG trajectory unchanged',()=>{
 const r=makeRunRandom(17),m=new Tank1Model(r,2,[3,13,15],4),copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 const o=makeBreederTankObserver({captureRun,randomState:()=>r.snapshotState(),drawCount:()=>0,detailTick:1});
 const update=m.updateFish,rand=m.rand;
 o.entry(m);o.beforeStep(m);m.tick();o.afterStep(m);copy.tick();
 assert.equal(m.updateFish,update);assert.equal(m.rand,rand);
 assert.ok(!Object.hasOwn(m,'updateFish')&&!Object.hasOwn(m,'rand'));
 assert.deepEqual(captureRun(copy),captureRun(m));
 const t=o.finish(m);assert.ok(t.fishUpdates.some(x=>x.species==='Breeder'));
});

test('Comparator reports unmatched tail and validates detail windows',()=>{
 const empty={schema:1,columns:breederTraceColumns,rows:[]};
 const row=[0,'entry',17,0,'h'];
 const result=compareBreederTraces(empty,{...empty,rows:[row]});
 assert.equal(result.unpairedRows,1);
 assert.throws(()=>makeBreederTankObserver({detailTicks:[10,10]}));
 assert.throws(()=>makeBreederTankObserver({detailTicks:[0]}));
});
test('Detailed pointer observation invokes each click once and records its actual RNG change',()=>{
 const r=makeRunRandom(17),m=new Tank1Model(r,2,[],4);
 let draws=0,calls=0;
 const o=makeBreederTankObserver({captureRun,randomState:()=>r.snapshotState(),drawCount:()=>draws,detailTicks:[1,50]});
 o.entry(m);
 const before=r.snapshotState();
 const ret=o.pointer(m,100,200,()=>{calls++;r();draws++;return 'click';});
 assert.equal(calls,1);assert.equal(ret,'click');
 const row=o.finish(m).pointerInputs[0];
 assert.equal(row.before.rng,before);assert.equal(row.after.rng,r.snapshotState());assert.equal(row.after.draws,1);
});
