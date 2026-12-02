// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Psychosquid,Fish,Tank1Model,makeRunRandom,captureRun,restoreRun,VirtualTankModel,newProfile,spawnVirtualAlien} from '../dist/index.js';
import {newAlienMotion,psychosquidFormChange,psychosquidLowHealth} from '../dist/gameplay/AlienMotion.js';
import {tickVirtualCombat,virtualShot} from '../dist/gameplay/VirtualCombat.js';
const now=()=>new Date(2026,0,15,12).getTime();
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const actor=()=>Object.assign(new Psychosquid(200,150,1,n=>Math.floor(n*.5)),{spawn:0,age:200,vx:0,vy:0});
function model(){return new Tank1Model(makeRunRandom(2026),5,[],3);}
test('Psychosquid constructor samples initial movement state, and six hidden ticks preserve phase, flash and idle timer',()=>{
 const draws=[],a=new Psychosquid(200,150,1,n=>{draws.push(n);return Math.floor(n*.5);});
 assert.deepEqual(draws,[10]);assert.equal(a.idleMotion.state,5);a.hitFlash=10;
 for(let i=0;i<6;i++){
  a.tick([]);assert.equal(a.switchTicks,200);assert.equal(a.hitFlash,10);assert.equal(a.idleMotion.change,20);
  assert.equal(a.x,200);assert.equal(a.worldX,undefined);
 }
 assert.deepEqual(draws,[10]);
 a.tick([]);assert.equal(a.switchTicks,201);assert.equal(a.hitFlash,9);assert.equal(a.idleMotion.change,0);
 assert.deepEqual(draws,[10,10]);
});
test('Timed healing chooses pursuit in old form and integrates using new speed before animation',()=>{
 const a=actor();a.switchTicks=399;const f=new Fish(480,300,()=>0);
 const victim=a.tick([f]);assert.equal(victim,undefined);assert.equal(a.healing,true);assert.equal(a.hasHealed,true);
 assert.equal(a.speedMod,2);assert.equal(a.switchTicks,50);assert.equal(a.transition,9);
 near(a.vx,.1);near(a.vy,.1);near(a.worldX,200.05);near(a.worldY,150.05);
 assert.deepEqual([a.x,a.y,a.frame],[200,150,1]);
});
test('Healing-to-attack switch does not chase or eat until the next tick and plays exactly one roar',()=>{
 const a=actor();Object.assign(a,{healing:true,hasHealed:true,speedMod:2,switchTicks:399});
 a.idleMotion.change=0;const f=new Fish(240,190,()=>0),sounds=[];
 assert.equal(a.tick([f],s=>sounds.push(s)),undefined);
 assert.equal(a.healing,false);assert.equal(a.speedMod,.5);assert.equal(a.transition,9);
 assert.deepEqual(sounds,['ROAR3']);near(a.worldX,200);near(a.worldY,150);
 assert.equal(a.tick([f],s=>sounds.push(s)),f);assert.deepEqual(sounds,['ROAR3']);
});
test('Shared phase helper distinguishes timed switch and first low-health switch without extra random calls',()=>{
 const calls=[],r=n=>{calls.push(n);return 37;};
 assert.deepEqual(psychosquidFormChange(true,.5,r,false),{healing:true,phase:37,transition:10,speed:.5});
 assert.deepEqual(psychosquidFormChange(true,.5,r,true),{healing:true,phase:37,transition:10,speed:2});
 assert.deepEqual(psychosquidFormChange(false,2,r,true),{healing:false,phase:37,transition:10,speed:.5});
 assert.deepEqual(calls,[100,100,100]);
 assert.ok(psychosquidLowHealth(99,false));assert.equal(psychosquidLowHealth(100,false),false);
 assert.equal(psychosquidLowHealth(99,true),false);assert.equal(psychosquidLowHealth(0,false),false);
});
test('Both Web adapters agree across 800 idle updates and periodic switches with the same initial state and random stream',()=>{
 const a=actor(),m=new VirtualTankModel({...newProfile('PsychoPhase'),shells:900000},()=>{},()=>.5,now);
 const b=m.data.combat.alien=spawnVirtualAlien('psychosquid',1);
 Object.assign(b,{x:200,y:150,age:200,vx:0,vy:0,phase:399});b.motion=newAlienMotion(b,5);a.switchTicks=399;
 // Keep both RNG callbacks in equivalent deterministic streams.
 const ra=makeRunRandom(90125),rb=makeRunRandom(90125);
 a.random=n=>Math.floor(ra()*n);const soundsA=[],soundsB=[];
 const h={random:rb,sound:s=>soundsB.push(s),reward:()=>{},changed:()=>{}};
 let transitions=0,prior=false;
 for(let i=0;i<800;i++){
  a.tick([],s=>soundsA.push(s));tickVirtualCombat(m.data,h,[]);
  for(const k of ['x','y','worldX','worldY','vx','vy'])near(a[k],b[k]);
  assert.equal(a.healing,b.healing);assert.equal(a.hasHealed,b.healed);
  assert.equal(a.switchTicks,b.phase);assert.equal(a.transition,b.motion.transition);assert.equal(a.speedMod,b.motion.speed);
  assert.equal(a.frame,b.motion.frame);assert.equal(a.turn,b.motion.turn);assert.equal(a.swim,b.motion.swim);
  assert.deepEqual(a.idleMotion,{state:b.motion.state,change:b.motion.change,targetVX:b.motion.targetVX,targetVY:b.motion.targetVY});
  assert.equal(ra.snapshotState(),rb.snapshotState());if(prior!==a.healing){transitions++;prior=a.healing;}
 }
 assert.ok(transitions>=2);assert.deepEqual(soundsA,soundsB);assert.ok(soundsA.includes('ROAR3'));
});
test('Adventure shot compatibility still respects strict floating bounds, normal healing and boss no-heal policy',()=>{
 const a=actor();Object.assign(a,{worldX:200.75,worldY:150.25,health:115});
 assert.equal(a.shot(200.5,230,8),false);assert.ok(a.shot(220,170,8));
 assert.equal(a.health,91);assert.equal(a.healing,true);assert.equal(a.speedMod,2);near(a.vx,1.25);
 a.hitFlash=0;assert.ok(a.shot(280,230,8));assert.equal(a.health,115);near(a.vx,1.25);
 a.hitFlash=0;assert.ok(a.bossShot(280,230,10));assert.equal(a.health,115);
});
test('VT low-health switch preserves .5 speed and healing-form hits apply source impulse, unlike compatibility adapter',()=>{
 const m=new VirtualTankModel({...newProfile('PsychoVT'),shells:900000},()=>{},()=>.5,now);
 const a=m.data.combat.alien=spawnVirtualAlien('psychosquid',1);
 Object.assign(a,{x:200,y:150,health:115,age:200,vx:0,vy:0});
 const h={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
 virtualShot(m.data,220,170,h);assert.equal(a.health,91);assert.equal(a.motion.speed,.5);near(a.vx,1.75);
 a.hit=0;virtualShot(m.data,340,170,h);assert.equal(a.health,115);near(a.vx,-1.75);near(a.vy,1.75);
});
test('Actual board healing shots do not produce HIT, and exit roar clears old message lifetime',()=>{
 const m=model(),a=actor();Object.assign(a,{healing:true,hasHealed:true,speedMod:2,switchTicks:399});m.aliens=[a];
 m.drainEvents();assert.ok(m.shoot(a.x+80,a.y+80));
 const events=m.drainEvents();assert.equal(events.filter(e=>e.kind==='sound'&&e.name==='HIT').length,0);
 assert.ok(events.some(e=>e.kind==='sound'&&e.name==='ZAP'));assert.ok(m.messageTicks>0);
 m.tick();assert.equal(a.healing,false);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='ROAR3').length,1);
 assert.equal(m.messageTicks,0);
});
test('Adventure checkpoint preserves idle state, float coordinates, phase and shared RNG through 450 subsequent updates',()=>{
 const m=model(),a=new Psychosquid(200,150,1,n=>m.rand(n));Object.assign(a,{spawn:0,age:200,switchTicks:399});m.aliens=[a];
 for(let i=0;i<17;i++)a.tick([]);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<450;i++){a.tick([]);copy.aliens[0].tick([]);assert.deepEqual(captureRun(copy),captureRun(m));}
 const old=structuredClone(snap),s=old.entities.find(e=>e.tag==='Psychosquid').state;
 delete s.worldX;delete s.worldY;delete s.idleMotion;
 const legacy=restoreRun(old),b=legacy.aliens[0];assert.equal(b.idleMotion,undefined);assert.equal(b.worldX,undefined);
 b.tick([]);assert.ok(Number.isFinite(b.worldX));assert.ok(b.idleMotion);
 for(const change of [s=>delete s.worldY,s=>{s.worldX+=100;},s=>{s.x+=.5;},s=>{s.switchTicks=400;},
  s=>{s.speedMod=1;},s=>{s.transition=11;},s=>{s.idleMotion.state=10;},s=>{s.idleMotion.change=21;},s=>{s.idleMotion.targetVX=2;},s=>delete s.idleMotion.targetVY]){
  const bad=structuredClone(snap);change(bad.entities.find(e=>e.tag==='Psychosquid').state);assert.throws(()=>restoreRun(bad));
 }
});
