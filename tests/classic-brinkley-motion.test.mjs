// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Brinkley,Food,Gus,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {initialPetMotion} from '../dist/gameplay/NativeFishTypePet.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const model=(pets=[20],mode='adventure')=>new Tank1Model(makeRunRandom(2026),mode==='adventure'?3:5,pets,4,0,false,Array.from({length:24},(_,i)=>i),4,mode);
function fixture(x=200,y=150,fields={}){
 const p=new Brinkley(Math.trunc(x),Math.trunc(y));
 p.nativeMotion=initialPetMotion(x,y,0);
 Object.assign(p,{vx:0,vy:0},fields);return p;
}
const tick=(p,food=[],battle=false,rand=()=>1,drop=()=>{},sound=()=>{})=>p.tick(food,battle,rand,drop,sound);
const pellet=(x=220,y=170,delay=0,type=0)=>new Food(x,y,delay,3,type);

test('Brinkley eats once, immediately removes the list entry, and waits 45 updates',()=>{
 const p=fixture(),a=pellet(),b=pellet(),food=[a,b],sounds=[];
 tick(p,food,false,()=>1,()=>{},s=>sounds.push(s));
 assert.equal(a.removed,true);assert.equal(b.removed,false);
 assert.deepEqual(food,[b]);assert.equal(p.fed,1);assert.equal(p.chew,45);
 for(let i=1;i<=44;i++){
  b.x=p.nativeMotion.xd+20;b.y=p.nativeMotion.yd+20;
  tick(p,food);assert.equal(b.removed,false);assert.equal(p.chew,45-i);
 }
 b.x=p.nativeMotion.xd+20;b.y=p.nativeMotion.yd+20;
 tick(p,food,false,()=>1,()=>{},s=>sounds.push(s));
 assert.equal(b.removed,true);assert.deepEqual(food,[]);assert.equal(p.chew,45);
 assert.equal(p.fed,2);assert.deepEqual(sounds,['SLURP','SLURP']);
});
test('Invasion decrements cooldown and advances movement but never eats',()=>{
 const p=fixture(200,150,{chew:2}),f=pellet(),food=[f];
 tick(p,food,true);assert.equal(p.chew,1);
 tick(p,food,true);assert.equal(p.chew,0);
 f.x=p.nativeMotion.xd+20;f.y=p.nativeMotion.yd+20;tick(p,food,true);
 assert.equal(f.removed,false);assert.equal(p.fed,0);assert.equal(p.age,3);
 f.x=p.nativeMotion.xd+20;f.y=p.nativeMotion.yd+20;tick(p,food);
 assert.equal(f.removed,true);assert.equal(p.chew,45);
});
test('Food steering checks at 5-tick boundary with strict speed/position bands',()=>{
 // Distances from pellet left edge: x, y. No contact for these fixtures.
 for(const [dx,dy,vx,vy,ex,ey] of [
  [29,60,0,0,-1,-.6],[11,-1,0,0,1,1],
  [28,60,0,0,-.1,-.6],[12,-1,0,0,.1,1],
  [24,60,0,0,-.05,-.6],[16,-1,0,0,.05,1],
  [29,60,-3,-2,-3,-2],[11,-1,3,3,3,3],
  [29,60,-2.9,-1.9,-3.9,-2.5],
 ]){
  const f=pellet(200,150),p=fixture(200+dx-40,150+dy-40,{vx,vy});
  p.nativeMotion.specialTimer=4;
  tick(p,[f]);assert.deepEqual([p.vx,p.vy,p.nativeMotion.specialTimer],[vx,vy,5]);
  // Reset the controlled published/continuous origin for the exact next check.
  Object.assign(p.nativeMotion,{xd:200+dx-40,yd:150+dy-40});
  p.x=Math.trunc(p.nativeMotion.xd);p.y=Math.trunc(p.nativeMotion.yd);
  tick(p,[f]);close(p.vx,ex);close(p.vy,ey);assert.equal(p.nativeMotion.specialTimer,1);
  assert.equal(f.removed,false);assert.equal(p.nativeMotion.vxAbs,1);
 }
});
test('Vertical chase bands apply at the exact strict boundaries',()=>{
 for(const [dy,expected] of [[27,-.6],[26,-.3],[21,-.3],[20,0],[19,.5],[14,.5],[13,1]]){
  const p=fixture(200+50-40,150+dy-40);tick(p,[pellet(200,150)]);
  close(p.vy,expected);assert.equal(p.fed,0);
 }
});
test('Nearest steering uses truncated Euclidean distance and first list tie',()=>{
 const p=fixture(200.9,150.9),a=pellet(210,210),b=pellet(230,210);
 // Centers differ by <1 distance after integer projection. Place the
 // first target on the left; squared floating distance favors the right.
 tick(p,[a,b]);close(p.vx,-1);assert.equal(p.fed,0);
 const q=fixture(200.9,150.9);tick(q,[b,a]);close(q.vx,1);
});
test('Collision consumes first intersecting food, not nearest steering target',()=>{
 const p=fixture(),first=pellet(207,170),near=pellet(220,170),food=[first,near];
 tick(p,food);assert.equal(first.removed,true);assert.equal(near.removed,false);
 assert.deepEqual(food,[near]);assert.equal(p.fed,1);assert.equal(p.vx,0);
});
test('Collision rectangle is strict and reads integer published food positions',()=>{
 for(const [dx,dy,hit] of [[5,20,false],[5.01,20,true],[35,20,false],[34.99,20,true],[20,0,false],[20,.01,true],[20,35,false],[20,34.99,true]]){
  const f=pellet(200.9,150.9),p=fixture(200+dx-40,150+dy-40);
  tick(p,[f]);assert.equal(f.removed,hit,`${dx},${dy}`);
 }
});
test('Brinkley live food list does not inherit fish diet, delay, pickup or fade predicates',()=>{
 for(const flags of [{delay:20},{type:3},{snot:true},{snot:true,pickedUp:true},{fade:1}]){
  const p=fixture(),f=Object.assign(pellet(),flags),food=[f];tick(p,food);
  assert.equal(f.removed,true,JSON.stringify(flags));assert.equal(p.fed,1);assert.equal(food.length,0);
 }
 const p=fixture(),dead=Object.assign(pellet(),{removed:true}),live=pellet(),food=[dead,live];
 tick(p,food);assert.equal(live.removed,true);assert.deepEqual(food,[dead]);assert.equal(p.fed,1);
});
test('Brinkley has its extra signed-independent sinking and 40-step swim cycle',()=>{
 for(const [vx,extra] of [[0,1],[-.5,.75],[-1,.75],[-3,.5],[-3.1,0],[1,.75],[2,.5],[3,.5]]){
  const p=fixture(200,150,{vx,vy:0,prev:vx<0?-1:1});
  p.nativeMotion.specialTimer=0;p.nativeMotion.state=3;p.nativeMotion.vxAbs=1;p.nativeMotion.swim=39;
  tick(p);const base=vx===0?1:vx===1?.75:vx===2?.5:vx===3?.25:0;
  close(p.nativeMotion.yd,150+base/p.speedMod+extra);
  assert.equal(p.nativeMotion.swim,0);assert.equal(p.frame,0);
 }
 const p=fixture();Object.assign(p.nativeMotion,{specialTimer:0,vxAbs:2,swim:6,state:3});
 tick(p);assert.equal(p.nativeMotion.swim,8);assert.equal(p.frame,2);
});
test('Brinkley neutral migration and old checkpoint keep fed/cooldown without extra RNG',()=>{
 const p=new Brinkley(200.9,150.9),calls=[];
 p.fed=4;p.chew=3;tick(p,[],false,n=>{calls.push(n);return 0;});
 assert.deepEqual(calls,[]);assert.equal(p.fed,4);assert.equal(p.chew,2);
 assert.equal(p.x,Math.trunc(p.nativeMotion.xd));assert.equal(p.y,Math.trunc(p.nativeMotion.yd));
 const m=model();m.alienTimer=100000;m.breeders[0].hunger=900;
 m.brinkley.fed=7;m.brinkley.chew=30;
 for(let i=0;i<12;i++)m.tick();
 const copy=restoreRun(snap(m));assert.deepEqual(snap(copy),snap(m));
 for(let i=0;i<100;i++){m.tick();copy.tick();assert.deepEqual(snap(copy),snap(m));}
 const old=snap(m);delete old.entities.find(e=>e.tag==='Brinkley').state.nativeMotion;
 const a=restoreRun(old),b=restoreRun(old);assert.equal(a.brinkley.nativeMotion,undefined);
 a.tick();b.tick();assert.ok(a.brinkley.nativeMotion);assert.deepEqual(snap(a),snap(b));
});
test('New motion checkpoints reject inconsistent counters and coordinates',()=>{
 const m=model();m.tick();
 for(const [key,value] of [['swim',40],['stateTimer',21],['state',10],['xd',9000]]){
  const s=snap(m);s.entities.find(e=>e.tag==='Brinkley').state.nativeMotion[key]=value;
  assert.throws(()=>restoreRun(s),/Brinkley motion/);
 }
 for(const [key,value] of [['chew',46],['chew',-1],['fed',.5]]){
  const s=snap(m);s.entities.find(e=>e.tag==='Brinkley').state[key]=value;
  assert.throws(()=>restoreRun(s),/Brinkley motion/);
  delete s.entities.find(e=>e.tag==='Brinkley').state.nativeMotion;
  assert.throws(()=>restoreRun(s),/Brinkley motion/);
 }
});
test('Board lets livestock eat first, but a new Zorf pellet is visible to ready Brinkley in same tick',()=>{
 for(const mode of ['adventure','challenge','time-trial']){
  const m=model([4,20],mode);m.alienTimer=100000;m.coins=[];
  const b=m.breeders[0],p=m.brinkley,z=m.zorf;
  Object.assign(b,{x:200,y:150,vx:0,vy:0,hunger:200,specialTimer:0,state:0});
  Object.assign(p,{x:200,y:150,vx:0,vy:0});z.foodTicks=0;
  const f=pellet(220,170,1);m.food=[f];m.tick();
  assert.equal(b.timesFed,1,mode);assert.equal(p.fed,0);assert.equal(m.food.length,0);
 }
 const m=model([4,20]);m.alienTimer=100000;m.coins=[];
 Object.assign(m.breeders[0],{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});
 Object.assign(m.zorf,{x:205,y:160,vx:0,vy:0,foodTicks:64});
 Object.assign(m.brinkley,{x:200,y:150,vx:0,vy:0});
 m.tick();assert.equal(m.zorf.foodTicks,-10);assert.equal(m.brinkley.fed,1);
 assert.equal(m.food.length,0);assert.equal(m.brinkley.chew,45);
});
test('Two Brinkley copies cannot consume one food or mint duplicate rewards',()=>{
 const m=model([19,20]);assert.equal(m.morphPresto(20),true);m.alienTimer=100000;
 m.breeders[0].hunger=900;m.coins=[];
 for(const p of m.petCopies('brinkley'))Object.assign(p,{x:200,y:150,vx:0,vy:0,fed:2});
 m.food=[pellet()];m.tick();
 assert.equal(m.food.length,0);assert.deepEqual(m.petCopies('brinkley').map(p=>p.fed),[3,2]);
 assert.equal(m.coins.filter(c=>c.kind==='bonus-shell1').length,1);
});

test('Reward uses previous integer pet position and exactly one removal before drop',()=>{
 const p=fixture(200.9,150.9,{fed:2,chew:1}),f=pellet(),food=[f],events=[];
 tick(p,food,false,()=>1,(tier,x,y)=>{
  assert.equal(f.removed,true);assert.equal(food.length,0);assert.equal(p.fed,3);
  events.push(['reward',tier,x,y]);
 },s=>{assert.equal(f.removed,false);events.push(['sound',s]);});
 assert.deepEqual(events,[['sound','SLURP'],['reward',1,205,140]]);
 assert.equal(p.chew,45);
});
