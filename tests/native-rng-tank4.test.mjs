// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeMTRand,makeNativeRunRandom,validMTState,validNativeRunState} from '../dist/gameplay/NativeRandom.js';
import {nativeTank4Prelude} from '../dist/gameplay/NativeTank4Start.js';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {captureRun,restoreRun,makeRunRandom} from '../dist/gameplay/RunSnapshot.js';
import {StoreRandom} from '../dist/gameplay/StoreRandom.js';
const make=(seed=17,order='rtl')=>new Tank1Model(makeNativeRunRandom(seed,seed,order),3,[3,13,16],4);
test('31-bit MT, zero seed, existing store API',()=>{
 const a=new NativeMTRand(5489);
 assert.deepEqual(Array.from({length:5},()=>a.next()),[1351727964,581869302,1742863086,1438850937,545404204]);
 const b=new NativeMTRand(0),c=new NativeMTRand(4357),s=new StoreRandom(0);
 for(let i=0;i<2000;i++){const v=b.next();assert.equal(v,c.next());assert.equal(v,s.next());}
});
test('MT snapshot resumes at every twist boundary',()=>{
 for(const n of [0,1,623,624,625,1248,10000]){
  const a=new NativeMTRand(0xffffffff);for(let i=0;i<n;i++)a.next();
  const s=a.snapshot(),b=new NativeMTRand(JSON.parse(JSON.stringify(s)));
  assert.equal(a.nativeBytes().length,2496);
  for(let i=0;i<2000;i++)assert.equal(a.next(),b.next());
  s.words.fill(0);assert.equal(validMTState(s),false);
 }
});
test('native integer modulo and independent streams',()=>{
 const r=makeNativeRunRandom(17,101),a=new NativeMTRand(17),g=new NativeMTRand(101);
 for(let i=0;i<2000;i++){
  assert.equal(r.bounded(265),a.next()%265);
  if(i%3===0)assert.equal(r.native.global.pick(17),g.next()%17);
 }
 assert.deepEqual(r.native.seed.snapshot(),a.snapshot());assert.deepEqual(r.native.global.snapshot(),g.snapshot());
 assert.throws(()=>r.bounded(0));assert.throws(()=>makeNativeRunRandom(17));
});
test('actual model startup matches projection and keeps separate streams',()=>{
 for(const order of ['rtl','ltr'])for(const seed of [0,17,101,2026,65537,0xffffffff]){
  const r=makeNativeRunRandom(seed,seed,order);
  const prefix=nativeTank4Prelude(r.native,[3,13,16]);
  const m=make(seed,order),b=m.breeders[0];
  assert.deepEqual([b.x,b.y],[prefix.x,prefix.y]);
  const draws=[2,3,200,2,10,400].map(n=>r.bounded(n));r.bounded(5);
  assert.deepEqual([b.vx,b.speedMod,b.hunger,b.foodNeeded,b.state,b.birthInterval],[draws[0]===0?-.1:0,[2,1.8,1.6][draws[1]],400+draws[2],4+draws[3],draws[4],1000+draws[5]]);
  assert.deepEqual(captureRun(m).rng,r.snapshotState());
 }
});
test('native save restores both cursors without running constructors',()=>{
 const m=make(2026);for(let i=0;i<100;i++)m.tick();
 const s=captureRun(m),b=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(b),s);
 for(let i=0;i<100;i++){m.tick();b.tick();assert.deepEqual(captureRun(b),captureRun(m));}
});
test('legacy save keeps numeric LCG state and exact continuation',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[3,13,16],4),s=captureRun(m);
 assert.equal(typeof s.rng,'number');const b=restoreRun(s);
 for(let i=0;i<100;i++){m.tick();b.tick();}
 assert.deepEqual(captureRun(b),captureRun(m));
});
test('invalid, malformed and out-of-scope native saves fail closed',()=>{
 const s=captureRun(make(17));assert.ok(validNativeRunState(s.rng));
 for(const mutate of [
  t=>t.rng.seed.index=625,t=>t.rng.global.words.pop(),t=>t.rng.seed.words[0]=-1,
  t=>t.rng.seed.words[0]=1.25,t=>t.rng.global.words.fill(0),
  t=>t.rng.argumentOrder='unknown',t=>t.state.tank=3,t=>t.state.mode='challenge',
  t=>t.state.selectedPets=[0],t=>t.rng.extra=1]){
   const c=structuredClone(s);mutate(c);assert.throws(()=>restoreRun(c));
  }
 assert.throws(()=>new Tank1Model(makeNativeRunRandom(17,17),2,[],4));
 assert.throws(()=>new Tank1Model(makeNativeRunRandom(17,17),3,[0],4));
});
test('buyBreeder consumes board stream only, including shadow',()=>{
 const r=makeNativeRunRandom(17,101),m=new Tank1Model(r,3,[],4);
 const prior=r.snapshotState(),expected=makeNativeRunRandom(prior);
 m.money=1000;m.breederUnlocked=true;assert.ok(m.buyBreeder());
 // Two coordinates, six constructor draws, velocity, bought timer, shadow.
 for(let i=0;i<11;i++)expected.native.seed.next();
 assert.deepEqual(r.snapshotState(),expected.snapshotState());
});
test('food uses app seed stream only',()=>{
 const r=makeNativeRunRandom(17,101),m=new Tank1Model(r,3,[],4);
 const expected=makeNativeRunRandom(r.snapshotState());const frame=expected.bounded(2)+3;
 assert.ok(m.dropFood(320,110));assert.equal(m.food[0].frameDelay,frame);
 assert.deepEqual(r.snapshotState(),expected.snapshotState());
});
