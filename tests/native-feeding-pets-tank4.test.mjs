// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {NativeMTRand,makeNativeRunRandom,makeNativeRuntimeRandom,makeNativeWidgetRandom,
 makeNativePetRandom,makeNativeGuppyRandom,makeNativeCoinRandom,makeNativeDeadFishRandom,makeNativeSettlementRandom,makeNativeHeldDrawRandom,makeNativeCrownOrderRandom} from '../dist/gameplay/NativeRandom.js';
import * as startup from '../dist/gameplay/NativeTank4Start.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
import {Image} from 'poplib-web';

const all=Array.from({length:24},(_,i)=>i);
const mk=(pets=[4,20],seed=17,global=101,order='rtl',level=3,random=makeNativePetRandom(seed,global,order))=>
 new Tank1Model(random,level,pets,4,0,false,all,4);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
function controlled(ready=true){
 const m=mk([20,4]),b=m.breeders[0],z=m.zorf,p=m.brinkley;
 Object.assign(b,{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});
 Object.assign(z,{x:205,y:160,vx:0,vy:0,foodTicks:64});Object.assign(z.nativeMotion,{xd:205,yd:160,state:0});
 Object.assign(p,{x:200,y:150,vx:0,vy:0,chew:ready?0:10,fed:2});Object.assign(p.nativeMotion,{xd:200,yd:150,state:0});
 return m;
}
test('Native feeding pets are admitted only from pet through crown-order experiment layers',()=>{
 for(const id of [4,20]){
  for(const make of [makeNativeRunRandom,makeNativeRuntimeRandom,makeNativeWidgetRandom]){
   const r=make(17,101),before=r.snapshotState();
   assert.throws(()=>mk([id],17,101,'rtl',3,r),/Native RNG experiment/);
   assert.deepEqual(r.snapshotState(),before);
  }
  for(const make of [makeNativePetRandom,makeNativeGuppyRandom,makeNativeCoinRandom,makeNativeDeadFishRandom,makeNativeSettlementRandom,makeNativeHeldDrawRandom,makeNativeCrownOrderRandom])
   assert.ok(mk([id],17,101,'rtl',3,make(17,101)));
 }
 assert.throws(()=>mk([21]),/Native RNG experiment/);
 assert.throws(()=>mk([4],17,101,'rtl',2),/Native RNG experiment/);
});
test('Unsupported or duplicate startup projections fail before either stream is consumed',()=>{
 for(const pets of [[4,4],[21],[20,19],[3,99]]){
  const r=makeNativePetRandom(17,101),before=r.snapshotState();
  assert.throws(()=>startup.nativeTank4Prelude(r.native,pets),/outside/);
  assert.deepEqual(r.snapshotState(),before);
 }
});
test('Actual constructor uses sorted pet startup order and independent streams',()=>{
 for(const level of [3,4])for(const order of ['rtl','ltr'])
 for(const seed of [17,101,2026,65537]){
  const r=makeNativePetRandom(seed,101,order),control=makeNativePetRandom(seed,101,order);
  const prefix=startup.nativeTank4Prelude(control.native,[3,4,20]);
  const m=mk([20,4,3],seed,101,order,level,r);
  assert.deepEqual(prefix.pets.map(p=>p.id),[3,4,20]);
  for(const [p,actual] of prefix.pets.map(p=>[p,p.id===3?m.prego:p.id===4?m.zorf:m.brinkley])){
   assert.deepEqual([actual.x,actual.y,actual.prev,actual.vx,actual.vy,actual.speedMod,actual.nativeMotion.state],
    [p.x,p.y,p.prev,p.vx,-.5,p.speedMod,p.state]);
   assert.deepEqual([actual.nativeMotion.xd,actual.nativeMotion.yd,actual.nativeMotion.specialTimer,actual.nativeMotion.stateTimer,actual.nativeMotion.swim],
    [p.x,p.y,40,0,0]);
  }
  for(const n of [2,3,200,2,10,400,5])control.bounded(n);
  assert.deepEqual(r.snapshotState(),control.snapshotState());
  const b=m.breeders[0];assert.deepEqual([b.x,b.y],[prefix.x,prefix.y]);
 }
});
test('Nostradamus constructor projection consumes one seed interval after six global rolls',()=>{
 for(const seed of [0,17,2026,65537,0xffffffff]){
  const r=makeNativePetRandom(seed,101),g=new NativeMTRand(101),s=new NativeMTRand(seed);
  const fields=startup.nativeFishPetInitialFields(g,21),interval=s.pick(300)+300;
  const calls=[];
  for(const stream of ['seed','global'])r.native[stream].trace=d=>calls.push(stream);
  assert.deepEqual(startup.nativeFishPetConstructorProjection(r.native,21),{...fields,dropInterval:interval});
  assert.deepEqual(calls,['global','global','global','global','global','global','seed']);
  assert.deepEqual(r.native.seed.snapshot(),s.snapshot());assert.deepEqual(r.native.global.snapshot(),g.snapshot());
 }
});
test('Initial actual feeding-pet fields preserve base rolls, Zorf override, and Brinkley variable speed',()=>{
 const speeds=new Set();
 for(let seed=1;seed<=30;seed++){
  const m=mk([4,20],17,seed);
  assert.equal(m.zorf.speedMod,3);speeds.add(m.brinkley.speedMod);
  assert.equal(m.zorf.foodTicks,0);assert.equal(m.brinkley.chew,0);assert.equal(m.brinkley.fed,0);
  assert.deepEqual(snap(restoreRun(snap(m))),snap(m));
 }
 assert.deepEqual([...speeds].sort(),[1.6,1.8,2]);
});
test('Projected widget sort updates fresh Zorf food in the same frame without duplicate breeder or pet update',()=>{
 const m=controlled(false),z=m.zorf,p=m.brinkley,b=m.breeders[0],visits=[];
 const order=m.tickProjectedWidgets((o,fresh)=>visits.push([o,fresh]));
 const f=m.food[0];
 assert.ok(f);assert.equal(f.age,1);assert.deepEqual([f.x,f.y,f.delay,f.type],[223,171.5,0,1]);
 assert.equal(z.age,1);assert.equal(p.age,1);assert.equal(p.chew,9);
 assert.equal(z.foodTicks,-10);assert.equal(f.nativeLaunch,undefined);
 for(const entity of [b,z,p,f])assert.equal(visits.filter(([o,fresh])=>o===entity&&fresh).length,1);
 assert.ok(visits.some(([o,fresh])=>o===b&&!fresh));
 assert.ok(visits.some(([o,fresh])=>o===z&&!fresh));
 assert.ok(order.indexOf(f)<order.indexOf(b));assert.ok(order.indexOf(b)<order.indexOf(z));assert.ok(order.indexOf(z)<order.indexOf(p));
});
test('Ready Brinkley removes fresh food, its third meal creates one reward with a same-frame update',()=>{
 const m=controlled(true),visits=[];
 const prior=m.random.native.global.snapshot();
 const draws=[];m.random.native.seed.trace=d=>draws.push(d.site);
 m.tickProjectedWidgets((o,fresh)=>visits.push([o,fresh]));
 assert.equal(m.food.length,0);assert.equal(m.brinkley.fed,3);assert.equal(m.brinkley.chew,45);
 assert.equal(m.coins.length,1);assert.deepEqual([m.coins[0].kind,m.coins[0].age],['bonus-shell1',1]);
 const created=visits.filter(([o,fresh])=>o instanceof Food&&fresh);
 assert.equal(created.length,1);assert.equal(created[0][0].removed,true);
 assert.equal(created[0][0].age,1);
 assert.equal(draws.filter(s=>s==='Food::Food/frameDelay').length,1);
 assert.ok(draws.includes('Board::PlayslurpSound'));
 assert.deepEqual(m.random.native.global.snapshot(),prior);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&/^SLURP/.test(e.name)).length,1);
});
test('Fixed-order Web path still leaves a fresh uneaten Zorf pellet at age zero',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[4,20],4,0,false,all,4);
 m.alienTimer=100000;
 Object.assign(m.breeders[0],{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});
 Object.assign(m.zorf,{x:205,y:160,vx:0,vy:0,foodTicks:64});
 Object.assign(m.brinkley,{x:200,y:150,vx:0,vy:0,chew:10});
 m.tick();assert.equal(m.food.length,1);
 assert.equal(m.food[0].age,0);assert.equal(m.food[0].x,220);assert.equal(m.food[0].y,170);
 assert.equal(m.food[0].nativeLaunch,undefined);
});
test('Native pet steering draws are seed-only, no constructor draws during update',()=>{
 const m=mk(),r=m.random.native,draws=[];
 const before=r.global.snapshot();
 r.seed.trace=d=>draws.push(d.site);
 for(const p of [m.zorf,m.brinkley])p.nativeMotion.stateTimer=20;
 m.breeders[0].hunger=900;
 m.tickZorf(m.zorf);m.tickBrinkley(m.brinkley);
 assert.equal(draws.filter(d=>d==='FishTypePet::Update/stateChance').length,2);
 assert.deepEqual(r.global.snapshot(),before);
});
test('Native slurp throttling shares the existing Board timer without a new draw in cooldown',()=>{
 const m=controlled(true),p=m.brinkley,r=m.random.native,draws=[];
 // Execute the pet callback alone to isolate the slurp timer from Board RNG.
 m.food=[new Food(220,170,0,3)];m.nativeRuntime.slurpAt=m.nativeSoundTick;
 r.seed.trace=d=>draws.push(d.site);
 m.tickBrinkley(p);
 assert.equal(p.fed,3);assert.equal(p.chew,45);assert.equal(m.food.length,0);
 assert.ok(!draws.some(s=>s==='Board::PlayslurpSound'));
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&/^SLURP/.test(e.name)).length,0);
});
test('Native feeding pets roundtrip without constructors, preserve both MT cursors and future events',()=>{
 const m=mk([4,20],2026,17,'ltr',4);
 m.alienTimer=100000;
 for(let i=0;i<25;i++)m.tick();
 const copy=restoreRun(snap(m));m.drainEvents();copy.drainEvents();
 for(let i=0;i<150&&!m.paused;i++){
  m.tick();copy.tick();
  assert.equal(m.paused,copy.paused);assert.deepEqual(m.drainEvents(),copy.drainEvents());
  if(!m.paused)assert.deepEqual(snap(copy),snap(m));
 }
});
test('Snapshot fails closed for missing native pet state, wrong speed, or out-of-layer identity',()=>{
 const m=mk([4,20]),base=snap(m);
 const change=fn=>{const s=structuredClone(base);fn(s);assert.throws(()=>restoreRun(s));};
 change(s=>{delete s.entities.find(e=>e.tag==='Zorf').state.nativeMotion;});
 change(s=>{delete s.entities.find(e=>e.tag==='Brinkley').state.nativeMotion;});
 change(s=>{s.entities.find(e=>e.tag==='Brinkley').state.speedMod=.5;});
 change(s=>{s.entities.find(e=>e.tag==='Zorf').state.speedMod=1.8;});
 change(s=>{s.entities.find(e=>e.tag==='Zorf').state.brinkleyParity=2;});
 change(s=>{s.entities.find(e=>e.tag==='Zorf').state.foodTicks=-11;});
 change(s=>{s.rng.algorithm='native-mt-tank4-widget-experiment';});
 change(s=>{s.rng.algorithm='native-mt-tank4-held-draw-experiment';});
 change(s=>{s.state.selectedPets.push(21);});
 change(s=>{s.state.selectedPets=s.state.selectedPets.filter(id=>id!==4);});
});
test('Actual AppBase/WidgetManager Board Update and Draw carry both pet sprites without changing RNG on draw',()=>{
 const m=mk([4,20]),res=makeRenderCommandResources(),images=[];
 for(const name of ['ZORF','BRINKLEY']){
  const im=new Image(800,240);im.mFilePath='IMAGE_'+name;im.mNumCols=10;im.mNumRows=3;
  res.loaded.set('Image:IMAGE_'+name,im);images.push(im);
 }
 let commands=[];
 const host=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 try{
  host.tick();assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
  const before=snap(m);host.game.DrawFrame();assert.deepEqual(snap(m),before);
  for(const im of images)assert.equal(commands.filter(c=>c.kind==='image'&&c.image===im).length,1);
 }finally{host.close();}
});
