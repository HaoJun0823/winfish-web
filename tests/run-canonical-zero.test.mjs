// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Sylv,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {integrateSwimmerPosition} from '../dist/gameplay/AlienMotion.js';
const fixture=()=>{
 const m=new Tank1Model(makeRunRandom(101),3,[0],4);
 const a=new Sylv(-0.25,150,1);
 integrateSwimmerPosition(a,0,0,2);
 assert.ok(Object.is(a.x,-0));
 m.aliens=[a];m.shots=[{x:-0,y:150,age:0,hit:true}];
 return {m,a};
};
test('Run snapshot publishes canonical zero while preserving fractional world position and live objects',()=>{
 const {m,a}=fixture();
 const snap=captureRun(m),node=snap.entities.find(n=>n.tag==='Sylv');
 assert.equal(node.state.x,0);assert.equal(node.state.worldX,-0.25);
 assert.equal(snap.state.shots[0].x,0);
 assert.ok(Object.is(a.x,-0));assert.ok(Object.is(m.shots[0].x,-0));
 const copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 assert.equal(copy.aliens[0].x,0);assert.equal(copy.aliens[0].worldX,-0.25);
});
test('Signed-zero legacy inputs normalize on restore, including pet IDs and board fields',()=>{
 const {m}=fixture(),snap=captureRun(m);
 snap.state.money=-0;snap.state.selectedPets[0]=-0;
 snap.entities.find(n=>n.tag==='Sylv').state.x=-0;
 const copy=restoreRun(snap),canonical=captureRun(copy);
 assert.equal(copy.money,0);assert.equal(copy.selectedPets[0],0);assert.equal(copy.aliens[0].x,0);
 assert.deepEqual(canonical,JSON.parse(JSON.stringify(canonical)));
});
test('Canonicalized alien snapshot continues deterministically after a JSON round trip',()=>{
 const {m}=fixture(),copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
test('Canonical zero does not accept nonfinite coordinates or zero divisors',()=>{
 const {m}=fixture(),snap=captureRun(m);
 for(const value of [Infinity,-Infinity,NaN]){
  const bad=structuredClone(snap);bad.entities.find(n=>n.tag==='Sylv').state.x=value;
  assert.throws(()=>restoreRun(bad),/Invalid live run/);
 }
 const bad=structuredClone(snap);bad.entities.find(n=>n.tag==='Sylv').state.speedMod=-0;
 assert.throws(()=>restoreRun(bad),/Invalid live run/);
});
