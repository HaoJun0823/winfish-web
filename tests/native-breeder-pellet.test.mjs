// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Fish,Breeder,Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {pelletPursuitDelta,pelletFeedingContact} from '../dist/gameplay/FishMotion.js';
import {feedingBounds,steerVirtualFeeding} from '../dist/gameplay/VirtualFishMotion.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const board=()=>new Tank1Model(makeRunRandom(2026),3,[3,13,16],4);
test('Breeder pursuit reads integer food coordinates and uses a mouth five pixels below ordinary Guppy',()=>{
 const f={x:200.9,y:150.8},p={x:220.99,y:170.99};
 assert.deepEqual(pelletPursuitDelta(f,p),{dx:0,dy:0});
 assert.deepEqual(pelletPursuitDelta(f,p,true),{dx:0,dy:-5});
 assert.deepEqual(pelletPursuitDelta(f,{x:221.99,y:176.99},true),{dx:1,dy:1});
});
test('Shared Guppy and Breeder pellet rectangles preserve separate strict native boundaries',()=>{
 const points=[[0,0,1,1],[15,0,2,1],[-15,0,2,1],[20,0,2,2],[0,15,1,2],[0,20,2,0],[0,-15,2,1],[0,-20,0,2],[0,-25,0,0],[30,0,0,2],[35,0,0,0],[19.99,14.99,2,1]];
 for(const [dx,dy,g,b] of points){
  assert.equal(pelletFeedingContact(dx,dy),g);assert.equal(pelletFeedingContact(dx,dy,true),b);
  assert.equal(feedingBounds('guppy',{diet:'pellet'},dx,dy),g);
  assert.equal(feedingBounds('breeder',{diet:'pellet'},dx,dy),b);
 }
});
test('Adventure Breeder and ordinary Guppy use integer pursuit origins with species-specific mouth offsets',()=>{
 const m=board(),f=new Breeder(200.9,150.8,()=>0),g=new Fish(200.9,150.8,()=>0);
 for(const a of [f,g])Object.assign(a,{vx:0,vy:0,hunger:400,specialTimer:3});
 // Breeder.cpp: trunc(x+40) equals trunc(food.x)+20 here; no horizontal nudge.
 const p=new Food(220.99,170.99,0,3);m.food=[p];assert.ok(m.chase(f));close(f.vx,0);close(f.vy,-.3);
 assert.equal(f.specialTimer,0);assert.equal(f.timesFed,1);assert.equal(p.removed,true);assert.deepEqual(m.food,[]);
 // Use a distinct food object, not a resurrected removed Breeder pellet.
 const q=new Food(220.99,170.99,0,3);m.food=[q];assert.ok(m.chase(g));close(g.vx,0);close(g.vy,0);
 assert.equal(g.timesFed,1);assert.equal(q.removed,true);assert.deepEqual(m.food,[]);
});
test('VT Breeder keeps its independent half-velocity scale',()=>{
 const v={vx:0,vy:0,hunger:400,motion:{state:5,change:0,steer:3,right:true}};
 steerVirtualFeeding(v,'breeder',0,0,{diet:'pellet'});close(v.vx,0);close(v.vy,-.15);
 assert.equal(v.motion.steer,0);
});
test('Adventure Breeder prepares outside the strict meal rectangle and eats inside it',()=>{
 const m=board(),a=new Breeder(200.25,150.25,()=>0);
 a.hunger=400;a.eat=0;m.breeders=[a];m.fish=[];
 const q=new Food(220,188,0,3);m.food=[q];
 assert.ok(m.chase(a));assert.equal(q.removed,false);assert.deepEqual(m.food,[q]);
 assert.equal(a.timesFed,0);assert.equal(a.hunger,400);assert.equal(a.eat,20);
 const p=new Food(220,184,0,3);m.food=[p];assert.ok(m.chase(a));
 assert.equal(p.removed,true);assert.equal(a.timesFed,1);assert.equal(a.hunger,800);assert.deepEqual(m.food,[]);
});
test('Adventure publishes the pre-integration integer newborn origin across a save boundary',()=>{
 const m=board(),a=new Breeder(200.25,150.25,()=>0);m.breeders=[a];m.fish=[];m.food=[];m.aliens=[];
 Object.assign(a,{size:1,birthTicks:a.birthInterval-1,hunger:900,vx:2,vy:1,specialTimer:0});
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 m.updateFish(a);copy.updateFish(copy.breeders[0]);
 assert.equal(m.fish.length,1);close(m.fish[0].x,205);close(m.fish[0].y,160);
 assert.notEqual(a.x,200.25);assert.equal(a.birthTicks,0);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='BABY').length,1);
 copy.drainEvents();assert.deepEqual(captureRun(copy),captureRun(m));
});
test('Actual Breeder contact excludes all four edges and truncates fractional food coordinates',()=>{
 // Published mouth contact center is (240,185). Native strict contact:
 // 0 < 240-foodX < 40, 0 < 185-foodY < 35.
 for(const [x,y,expected] of [[200,170,false],[201,170,true],[239,170,true],[240,170,false],
   [220,150,false],[220,151,true],[220,184,true],[220,185,false],
   [200.99,170,false],[201.01,170,true],[220,184.99,true],[220,185.01,false]]){
  const m=board(),a=new Breeder(200.9,150.8,()=>0),p=new Food(x,y,0,3);
  Object.assign(a,{hunger:400,specialTimer:0});m.food=[p];m.breeders=[a];m.fish=[];
  assert.ok(m.chase(a));assert.equal(p.removed,expected,`contact ${x},${y}`);
  assert.equal(a.timesFed,Number(expected));assert.equal(m.food.length,expected?0:1);
  assert.equal(a.hunger,expected?800:400);
 }
});
test('Breeder pursuit ignores delayed or picked-up food and preserves preparation state on save restore',()=>{
 const m=board(),a=new Breeder(200.9,150.8,()=>0);
 Object.assign(a,{vx:0,vy:0,hunger:400,specialTimer:3});m.breeders=[a];
 const delayed=new Food(220,170,2,3),picked=new Food(220,170,0,3);picked.pickedUp=true;
 m.food=[delayed,picked];assert.equal(m.chase(a),false);assert.equal(a.specialTimer,3);
 const p=new Food(249,170,0,3);m.food.push(p);
 assert.ok(m.chase(a));assert.equal(a.eat,20);assert.ok(!p.removed);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
