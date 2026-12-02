// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Ultra,Oscar,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {fishDisplayPosition,ultraPreyDistance,ultraPursuitDelta,ultraFeedingContact} from '../dist/gameplay/FishMotion.js';
import {steerFeedingFish} from '../dist/gameplay/FishSteering.js';
import {feedingBounds,steerVirtualFeeding} from '../dist/gameplay/VirtualFishMotion.js';
import {advanceOwnedFishAnimation} from '../dist/gameplay/VirtualFishAnimation.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const model=()=>new Tank1Model(makeRunRandom(2026),2,[3,13,15],4);
test('Ultra source steering uses three strict horizontal bands and two normal-hunger vertical bands',()=>{
 for(const hunger of [300,301]){
  const very=hunger<=300;
  for(const sign of [-1,1])for(const dx of [0,1,2,3,4,5]){
   const a={vx:0,vy:0,hunger};steerFeedingFish(a,'ultra',sign*dx,0);
   close(a.vx,sign*(dx===0?0:dx>4?1.5:dx>2?.2:very?.05:.1));
  }
  for(const dy of [-4,-3,-1,0,1,3,4]){
   const a={vx:0,vy:0,hunger};steerFeedingFish(a,'ultra',0,dy);
   close(a.vy,dy===0?0:dy<0?-(very?1.3:dy< -3?.8:.3):(very||dy>3?1.3:.5));
  }
  const a={vx:very?5:4,vy:4,hunger};steerFeedingFish(a,'ultra',10,10);
  assert.equal(a.vx,very?5:4);assert.equal(a.vy,4);
 }
});
test('Ultra nearest prey distance truncates the world difference, pursuit truncates its own mouth separately',()=>{
 const f={x:200.9,y:150.8},a={x:240.01,y:190.01},b={x:241.99,y:191.99};
 assert.deepEqual(fishDisplayPosition(b),{x:241,y:191});
 assert.equal(ultraPreyDistance(f,a),0);assert.equal(ultraPreyDistance(f,b),0);
 assert.deepEqual(ultraPursuitDelta(f,a),{dx:0,dy:-20});
 assert.deepEqual(ultraPursuitDelta(f,b),{dx:1,dy:-19});
 assert.deepEqual(fishDisplayPosition({x:-.75,y:10.99}),{x:-0,y:10});
});
test('Shared Ultra contact uses strict eating and preparation rectangles',()=>{
 for(const [dx,dy,hit] of [[0,0,1],[-80,0,2],[80,0,2],[0,-30,2],[0,50,2],[0,-50,0],[0,70,0],[110,0,0],[-110,0,0],[79.99,49.99,1],[-109.99,-49.99,2]]){
  assert.equal(ultraFeedingContact(dx,dy),hit);
  assert.equal(feedingBounds('ultra',{diet:'oscar'},dx,dy),hit);
 }
});
test('Adventure Ultra uses fractional mouth versus published Oscar position and begins preparation before the actual meal',()=>{
 const m=model(),a=new Ultra(200.25,150.25,()=>0),b=new Oscar(160.6,190.8,()=>0);
 Object.assign(a,{hunger:400,eat:0,specialTimer:3,vx:0,vy:0});m.ultras=[a];m.oscars=[b];
 assert.ok(m.chaseUltra(a));assert.equal(b.dead,false);assert.equal(a.eat,20);assert.equal(a.timesFed,0);
 b.x=161.1;assert.ok(m.chaseUltra(a));assert.equal(b.dead,true);assert.equal(a.eat,20);
 assert.equal(a.timesFed,1);assert.equal(a.hunger,1300);
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='CHOMP'));
});
test('Ultra scans the prey list for contact even if a different prey is the nearest steering target',()=>{
 const m=model(),a=new Ultra(200,150,()=>0),near=new Oscar(240,159,()=>0),edible=new Oscar(310,190,()=>0);
 a.hunger=400;a.eat=0;m.oscars=[near,edible];
 // Near prey at dy=-31 is only in preparation; second prey can be eaten.
 assert.ok(m.chaseUltra(a));assert.equal(near.dead,false);assert.ok(edible.dead);assert.equal(a.timesFed,1);assert.equal(a.eat,20);
});
test('Both Ultra pose adapters cancel an eating pose while a turn is active',()=>{
 const m=model(),a=new Ultra(200,150,()=>0);
 Object.assign(a,{hunger:900,prevVX:1,vx:-1,vy:0,eat:8});m.ultras=[a];m.wander=()=>{};
 m.updateFish(a);assert.equal(a.turn,19);assert.equal(a.eat,0);assert.equal(a.row,2);
 const f={species:'ultra',vx:-1,frame:0,animation:{turn:0,eat:8,grow:0,swim:0,right:true,biFlip:false,hungerFade:0,hungerShowing:false}};
 advanceOwnedFishAnimation(f);assert.equal(f.animation.turn,19);assert.equal(f.animation.eat,0);assert.equal(f.frame,a.frame);
});
test('VT Ultra uses the shared small-offset steering in its existing half-velocity scale',()=>{
 const f={vx:0,vy:0,hunger:400,motion:{state:5,change:0,steer:3,right:true}};
 steerVirtualFeeding(f,'ultra',1,21,{diet:'oscar'});
 close(f.vx,.05);close(f.vy,.25);assert.equal(f.motion.steer,0);
});
test('Ultra fractional coordinates and preparation pose survive snapshot restore without duplicate coordinate fields',()=>{
 const m=model(),a=new Ultra(200.25,150.25,()=>0),b=new Oscar(160.6,190.8,()=>0);
 a.hunger=400;m.ultras=[a];m.oscars=[b];m.chaseUltra(a);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.equal(copy.ultras[0].x,200.25);assert.equal(copy.ultras[0].eat,20);
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
