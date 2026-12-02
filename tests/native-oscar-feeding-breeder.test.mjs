// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Fish,Oscar,Breeder,Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {oscarPreyDistance,oscarPursuitDelta,oscarFeedingContact,advanceBreederBirth} from '../dist/gameplay/FishMotion.js';
import {steerFeedingFish} from '../dist/gameplay/FishSteering.js';
import {feedingBounds,steerVirtualFeeding} from '../dist/gameplay/VirtualFishMotion.js';
const model=()=>new Tank1Model(makeRunRandom(2026),2,[3,13,15],4);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('Oscar distance truncates the difference and steering truncates the mouth before subtraction',()=>{
 const f={x:200.9,y:150.8},a={x:200.01,y:150.01},b={x:201.99,y:151.99};
 assert.equal(oscarPreyDistance(f,a),0);assert.equal(oscarPreyDistance(f,b),0);
 assert.deepEqual(oscarPursuitDelta(f,a),{dx:0,dy:-10});
 assert.deepEqual(oscarPursuitDelta(f,b),{dx:1,dy:-9});
 assert.equal(oscarPreyDistance(f,{x:301.9,y:150}),10000);
});
test('Oscar shared contact has strict bite and preparation edges',()=>{
 for(const [dx,dy,expected] of [[0,0,1],[-30,0,2],[30,0,2],[0,-13,2],[0,23,2],[0,-25,0],[0,35,0],[-47,0,0],[47,0,0],[29.99,22.99,1],[-46.99,-24.99,2]]){
  assert.equal(oscarFeedingContact(dx,dy),expected);
  assert.equal(feedingBounds('oscar',{diet:'guppy'},dx,dy),expected);
 }
});
test('Oscar pursues only small live fish; preparation uses the published integer prey origin',()=>{
 const m=model(),a=new Oscar(200.25,150.25,()=>0),b=new Fish(170.9,150.8,()=>0);
 const large=new Fish(200,150,()=>0),dead=new Fish(200,150,()=>0);large.size=1;dead.dead=true;
 Object.assign(a,{hunger:400,eat:0,specialTimer:3,vx:0,vy:0});m.oscars=[a];m.fish=[large,dead,b];
 assert.ok(m.chaseOscar(a));assert.equal(b.dead,false);assert.equal(a.eat,20);assert.equal(a.timesFed,0);
 assert.equal(large.dead,false);assert.equal(a.speedyTimer,100);
 b.x=171.1;assert.ok(m.chaseOscar(a));assert.equal(b.dead,true);assert.equal(a.eat,20);
 assert.equal(a.hunger,1300);assert.equal(a.timesFed,1);assert.equal(large.dead,false);
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='CHOMP'));
});
test('Oscar preserves list order on equal integer distances and scans other prey for actual contact',()=>{
 const m=model(),a=new Oscar(200,150,()=>0),left=new Fish(199.5,180.9,()=>0),right=new Fish(201.9,180.9,()=>0),edible=new Fish(225,170,()=>0);
 Object.assign(a,{hunger:400,vx:0,vy:0,specialTimer:3});m.oscars=[a];m.fish=[left,right];
 assert.equal(oscarPreyDistance(a,left),oscarPreyDistance(a,right));
 m.chaseOscar(a);close(a.vx,-.1);close(a.vy,1.3);assert.equal(a.eat,20);
 m.fish.push(edible);assert.ok(m.chaseOscar(a));assert.equal(edible.dead,true);
 assert.equal(left.dead,false);assert.equal(right.dead,false);assert.equal(a.eat,20);
});
test('Ordinary Oscar atlas ignores the Speedy countdown and preserves the turn/eat priority',()=>{
 const a=new Oscar(200,150,()=>0);a.speedyTimer=100;
 assert.equal(a.sheet,'SWIM');a.eat=8;assert.equal(a.sheet,'EAT');a.turn=-19;assert.equal(a.sheet,'TURN');
 a.turn=0;a.eat=0;assert.equal(a.sheet,'SWIM');assert.equal(a.row,4);
});
test('Oscar steering retains source strict acceleration bands in both modes',()=>{
 for(const hunger of [300,301]){
  const very=hunger===300;
  for(const sign of [-1,1])for(const dx of [0,1,4,5,8,9]){
   const a={vx:0,vy:0,hunger};steerFeedingFish(a,'oscar',sign*dx,0);
   const expected=sign*(dx===0?0:dx>8?1.5:dx>4?.2:very?.05:.1);
   close(a.vx,expected);
   const b={vx:0,vy:0,hunger,motion:{state:5,change:0,steer:3,right:true}};
   steerVirtualFeeding(b,'oscar',sign*dx,10,{diet:'guppy'});
   close(b.vx,expected/2);close(b.vy,0);
  }
 }
});
test('Breeder clock freezes for immature fish or an invasion, fires at the threshold and resets first',()=>{
 const f={size:0,birthTicks:999,birthInterval:1000};
 assert.equal(advanceBreederBirth(f,false),false);assert.equal(f.birthTicks,999);
 f.size=1;assert.equal(advanceBreederBirth(f,true),false);assert.equal(f.birthTicks,999);
 assert.equal(advanceBreederBirth(f,false),true);assert.equal(f.birthTicks,0);
 assert.equal(advanceBreederBirth(f,false),false);assert.equal(f.birthTicks,1);
 f.size=2;f.birthTicks=700;f.birthInterval=599;assert.equal(advanceBreederBirth(f,false),true);assert.equal(f.birthTicks,0);
});
test('Actual Adventure Breeder medium/large growth timing and subsequent birth survive checkpoint restore',()=>{
 const m=model(),a=new Breeder(200.25,150.75,()=>0);
 m.fish=[];m.breeders=[a];m.oscars=[];m.ultras=[];m.aliens=[];m.alienTimer=10000;
 a.foodAte=a.foodNeeded-1;m.ate(a,new Food(200,150,0,3));assert.equal(a.size,1);assert.equal(a.birthTicks,900);
 a.foodAte=a.foodNeeded-1;m.ate(a,new Food(200,150,0,3));assert.equal(a.size,2);assert.ok(a.birthInterval>=500&&a.birthInterval<=699);
 // Native growth preserves the accumulated timer in normal Adventure.
 assert.equal(a.birthTicks,900);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 m.tick();copy.tick();
 assert.equal(m.breeders[0].birthTicks,0);assert.equal(m.fish.length,1);
 assert.deepEqual(captureRun(copy),captureRun(m));
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='BABY'));
});
