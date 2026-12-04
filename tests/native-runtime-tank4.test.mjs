// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNativeRunRandom,makeNativeRuntimeRandom} from '../dist/gameplay/NativeRandom.js';
import {Tank1Model,Food,Coin} from '../dist/gameplay/Tank1Model.js';
import {captureRun,restoreRun,makeRunRandom} from '../dist/gameplay/RunSnapshot.js';
import {createNativeRuntime,spawnNativeBubble,updateNativeBubbles,nativeAmbientBubbles,nativeSound} from '../dist/gameplay/NativeTank4Runtime.js';
const make=(seed=2026,order='rtl',pets=[])=>{
 const r=makeNativeRuntimeRandom(seed,seed,order);
 return [new Tank1Model(r,3,pets,4),r];
};
test('first actual active tick consumes initial bubble draws then ambient decision',()=>{
 for(const order of ['rtl','ltr'])for(const seed of [1,17,2026,65537]){
  const [m,r]=make(seed,order),state=captureRun(m);
  const expected=makeNativeRunRandom(state.rng),s=structuredClone(state.state.nativeRuntime);
  const observed=[],want=[];
  for(const k of ['seed','global']){
   r.native[k].trace=d=>observed.push({stream:k,...d});
   expected.native[k].trace=d=>want.push({stream:k,...d});
  }
  updateNativeBubbles(s,expected.native);nativeAmbientBubbles(s,expected.native,1);
  m.tick();
  assert.deepEqual(observed.slice(0,want.length),want);
  assert.deepEqual(captureRun(m).state.nativeRuntime,s);
 }
});
test('explicit purchased bubble cap, ambient cap and removal boundary',()=>{
 const r=makeNativeRuntimeRandom(17,19),s=createNativeRuntime([]);
 for(let i=0;i<30;i++)spawnNativeBubble(s,r.native,100,100);
 const before=r.snapshotState();spawnNativeBubble(s,r.native,100,100);
 assert.equal(s.bubbles.length,30);assert.deepEqual(r.snapshotState(),before);
 for(let i=0;i<40;i++)spawnNativeBubble(s,r.native,100,100,50);
 assert.equal(s.bubbles.length,50);
 s.bubbles=[{type:0,x:100,y:84,vy:2,shake:0}];
 updateNativeBubbles(s,r.native);assert.equal(s.bubbles[0].y,82);
 updateNativeBubbles(s,r.native);assert.equal(s.bubbles.length,0);
});
test('actual meal shares the native three-tick slurp throttle before growth',()=>{
 const [m,r]=make();const f=m.breeders[0];f.foodNeeded=99;
 const expected=makeNativeRunRandom(r.snapshotState()),s=structuredClone(captureRun(m).state.nativeRuntime);
 for(const tick of [1,1,2,3,4,7]){
  m.tickCount=tick;const names=nativeSound(s,expected.native,tick,'slurp');
  m.ate(f,new Food(0,0,0,3,0));
  assert.deepEqual(m.drainEvents().map(e=>e.name),names);
  assert.deepEqual(r.snapshotState(),expected.snapshotState());
 }
});
test('actual pointer coin collection uses the points throttle',()=>{
 const [m,r]=make();const expected=makeNativeRunRandom(r.snapshotState()),s=structuredClone(captureRun(m).state.nativeRuntime);
 for(const tick of [1,1,2,4,7]){
  m.tickCount=tick;
  const names=nativeSound(s,expected.native,tick,'points');
  m.collectPointerCoin(new Coin(100,100,'silver'));
  assert.deepEqual(m.drainEvents().map(e=>e.name),names);
  assert.deepEqual(r.snapshotState(),expected.snapshotState());
 }
});
test('native bought breeder has no random splash; prior experiment retains its events',()=>{
 const [m,r]=make();const expected=makeNativeRunRandom(r.snapshotState());
 m.money=1000;m.breederUnlocked=true;assert.ok(m.buyBreeder());
 for(let i=0;i<11;i++)expected.native.seed.next();
 assert.deepEqual(r.snapshotState(),expected.snapshotState());assert.deepEqual(m.drainEvents(),[]);
 const old=new Tank1Model(makeNativeRunRandom(2026,2026),3,[],4);
 old.money=1000;old.breederUnlocked=true;assert.ok(old.buyBreeder());
 assert.deepEqual(old.drainEvents().map(e=>e.name),['GROW','SPLASH']);
});
test('new runtime save preserves bubbles, throttles and exact continuation; old save stays old',()=>{
 for(const order of ['rtl','ltr']){
  const [m]=make(17,order,[3,13,16]);for(let i=0;i<70;i++)m.tick();
  m.ate(m.breeders[0],new Food(0,0,0,3,0));
  const s=captureRun(m),b=restoreRun(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(captureRun(b),s);
  for(let i=0;i<200;i++){m.tick();b.tick();assert.deepEqual(captureRun(m),captureRun(b));}
 }
 const old=new Tank1Model(makeNativeRunRandom(17,17),3,[],4),s=captureRun(old);
 assert.equal(s.state.nativeRuntime,undefined);assert.deepEqual(captureRun(restoreRun(s)),s);
 const lcg=new Tank1Model(makeRunRandom(17),3,[],4);assert.equal(captureRun(lcg).state.nativeRuntime,undefined);
});
test('runtime snapshot rejects missing, malformed or cross-mode state',()=>{
 const [m]=make(),s=captureRun(m);
 for(const mutate of [
  t=>delete t.state.nativeRuntime,t=>t.rng.algorithm='native-mt-tank4-experiment',
  t=>t.rng=123,t=>t.state.nativeRuntime.bubbles[0].vy=0,t=>t.state.nativeRuntime.bubbles[0].shake=2,
  t=>t.state.nativeRuntime.bubbles[0].type=4,t=>t.state.nativeRuntime.slurpAt=1,
  t=>t.state.nativeRuntime.bubbles[0].x=0.1,
  t=>t.state.nativeRuntime.bubbles=Array.from({length:51},()=>t.state.nativeRuntime.bubbles[0])
 ]){
  const c=structuredClone(s);mutate(c);assert.throws(()=>restoreRun(c));
 }
});
test('paused model freezes scoped active runtime (no claim about native widget clock)',()=>{
 const [m,r]=make();m.paused=true;const state=structuredClone(m.nativeRuntime),rng=r.snapshotState();
 m.tick();assert.deepEqual(m.nativeRuntime,state);assert.deepEqual(r.snapshotState(),rng);
});
