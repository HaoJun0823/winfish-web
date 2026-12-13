// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const model=(tank=1,level=4)=>{
 const m=new Tank1Model(makeRunRandom(2026),level,[],tank);
 const f=new Fish(200.9,150.8,()=>0);
 Object.assign(f,{hunger:400,vx:0,vy:0,specialTimer:3,foodNeeded:100});
 m.fish=[f];m.breeders=[];m.aliens=[];m.alienTimer=10000;
 return {m,f};
};
test('Classic Guppy reads a published integer pellet origin for steering, not the fractional world position',()=>{
 const {m,f}=model(),p=new Food(220.99,170.99,0,3);
 m.food=[p];
 assert.ok(m.chase(f));assert.equal(f.vx,0);assert.equal(f.vy,0);
 assert.equal(f.timesFed,1);assert.equal(p.removed,true);assert.deepEqual(m.food,[]);
});
test('Guppy strict contact excludes all four integer boundaries and admits interior fractions',()=>{
 // Consumer centre = (240,190), target origin is truncated first.
 for(const [x,y,expected] of [[205.99,170,false],[206.01,170,true],[234.99,170,true],[235.01,170,false],
  [220,155.99,false],[220,156.01,true],[220,189.99,true],[220,190.01,false],
  [220,155,false],[220,156,true],[205,170,false],[235,170,false]]){
  const {m,f}=model(),p=new Food(x,y,0,3);f.specialTimer=0;
  m.food=[p];assert.ok(m.chase(f));assert.equal(p.removed,expected,`${x},${y}`);
  assert.equal(f.timesFed,Number(expected));assert.equal(m.food.length,expected?0:1);
  assert.equal(f.eat,expected?8:20);
 }
});
test('Nearest Guppy pellet tie keeps first active-list entry and uses integer distance threshold',()=>{
 const {m,f}=model(),a=new Food(210.99,170.99,0,3),b=new Food(230.01,170.01,0,3);
 m.food=[a,b];assert.ok(m.chase(f));assert.equal(f.vx,-1);assert.equal(f.vy,0);
 assert.equal(a.removed,true);assert.equal(b.removed,false);assert.deepEqual(m.food,[b]);
 const c=model();c.m.food=[new Food(320.99,170.99,0,3)];
 c.f.specialTimer=0;assert.ok(c.m.chase(c.f));assert.equal(c.f.speedyTimer,0);
 const d=model();d.m.food=[new Food(319.99,170.99,0,3)];
 d.f.specialTimer=0;assert.ok(d.m.chase(d.f));assert.equal(d.f.speedyTimer,100);
});
test('Guppy skips delayed, picked-up and removed pellets and eats at most one eligible pellet',()=>{
 const {m,f}=model(),p=new Food(220,170,1,3),q=new Food(220,170,0,3),r=new Food(220,170,0,3),
  a=new Food(220,170,0,3),b=new Food(220,170,0,3);
 q.pickedUp=true;r.removed=true;m.food=[p,q,r,a,b];
 assert.ok(m.chase(f));assert.equal(f.timesFed,1);
 assert.equal(a.removed,true);assert.equal(b.removed,false);assert.deepEqual(m.food,[p,q,r,b]);
});
test('Whole Board releases delay and publishes food before the first Guppy; no stale meal for second Guppy',()=>{
 const {m,f}=model(),g=new Fish(f.x,f.y,()=>0);
 for(const a of [f,g])Object.assign(a,{hunger:200,vx:0,vy:0,specialTimer:0,foodNeeded:100});
 m.fish=[f,g];const p=new Food(220.75,169,1,3),q=new Food(220,155,0,3);q.fade=1;m.food=[p,q];
 const visits=[],fn=m.updateFish;
 m.updateFish=function(a){visits.push({a,available:this.food.filter(p=>!p.removed)});return fn.call(this,a);};
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 m.tick();copy.tick();
 assert.equal(p.delay,0);assert.equal(p.age,1);assert.equal(p.y,170.5);assert.equal(q.removed,true);
 assert.deepEqual(visits,[{a:f,available:[p]},{a:g,available:[]}]);
 assert.equal(f.hunger,800);assert.equal(f.timesFed,1);assert.equal(g.timesFed,0);assert.deepEqual(m.food,[]);
 assert.deepEqual(captureRun(m),captureRun(copy));assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
test('Ordinary Guppy food applies the pre-meal hunger floor for all three tiers',()=>{
 for(const [tank,level] of [[1,4],[2,1],[3,2],[4,3]]){
  for(const h of [1,199,299,300,301,499])for(const type of [0,1,2]){
   const {m,f}=model(tank,level);f.hunger=h;f.speedyTimer=100;
   const p=new Food(220,170,0,3,type);m.ate(f,p);
   assert.equal(f.hunger,Math.min([800,1000,1400][type],Math.max(300,h)+[500,700,1100][type]));
   assert.equal(f.foodAte,type+1);assert.equal(f.timesFed,1);assert.equal(f.speedyTimer,0);assert.equal(p.removed,true);
  }
 }
});
test('Beginner level retains its additional 200 nutrition and caps',()=>{
 const {m,f}=model(1,1);assert.equal(m.beginner,true);
 f.hunger=-500;m.ate(f,new Food(220,170,0,3));
 assert.equal(f.hunger,800);assert.equal(f.foodAte,1);
});
test('Star potion still converts large guppy, uses floor and clears speedy state without incrementing growth',()=>{
 const {m,f}=model(2,1);
 Object.assign(f,{size:2,hunger:100,speedyTimer:100,foodAte:3});
 const p=new Food(220,170,0,3,3);m.food=[p];assert.ok(m.chase(f));
 assert.equal(f.size,3);assert.equal(f.hunger,1400);assert.equal(f.speedyTimer,0);
 assert.equal(f.eat,8);assert.equal(f.foodAte,3);assert.equal(f.timesFed,1);assert.deepEqual(m.food,[]);
});
test('Snot remains ineligible at hunger 108; ordinary snot conversion path is not given nutritional credit',()=>{
 const {m,f}=model(1,4);f.hunger=108;
 const p=new Food(220,170,0,3);p.snot=true;m.food=[p];assert.equal(m.chase(f),false);
 // Avoid the last-fish spawn branch while checking conversion itself.
 m.fish.push(new Fish(400,150,()=>0));f.hunger=107;assert.ok(m.chase(f));
 assert.equal(f.dead,true);assert.equal(f.hunger,107);assert.equal(f.timesFed,1);
 assert.equal(m.convertedNoses.length,1);assert.deepEqual(m.food,[]);
});
