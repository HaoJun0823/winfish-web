// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Oscar,Ultra} from '../dist/gameplay/Tank1Model.js';
import {Destructor,Ulysees,EnergyBall} from '../dist/gameplay/Destructor.js';
import {makeNativeGroundRandom,makeNativeSwimmerRandom} from '../dist/gameplay/NativeRandom.js';
import {findGroundTarget,shootNativeMissile,nativeMissileSteer} from '../dist/gameplay/NativeGround.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(pets=[])=>new Tank1Model(makeNativeGroundRandom(101,101),4,pets,4);
const spawn=(m,kind='destructor',x=200)=>{m.spawnNativeInvader(kind,x,280);return m.aliens.at(-1);};
const active=(m,kind='destructor',x=200)=>{
 const a=spawn(m,kind,x);Object.assign(a,{spawn:0,vx:1,vy:0,prev:1});
 Object.assign(a.nativeGround,{movementState:1,movementChange:0});return a;
};
const tick=(m,a)=>{m.tickCount++;m.tickBoardAlien(a);};
const tickMissile=(m,q)=>{m.tickCount++;m.tickBoardMissile(q);m.clearMissiles();};
const names=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
function shot(m,q,x,y){return shootNativeMissile(q,x,y,(x,y,t)=>m.nativeGusShot(x,y,t),()=>m.removeNativeMissile(q));}
const fish=(m,x,y)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};

test('farthest target uses integer centers, strict tie ordering, protection and one existing attachment',()=>{
 const target=(ref,x,y,halfSize=40,extra={})=>({ref,x,y,halfSize,delay:0,attached:false,eligible:true,...extra});
 const targets=[target('zero',40,40),target('first',-60,40),target('tie',140,40),target('protected',400,40,40,{delay:1}),target('attached',450,40,40,{attached:true}),target('invalid',500,40,40,{eligible:false})];
 assert.equal(findGroundTarget(0,0,targets).ref,'first');
 assert.equal(findGroundTarget(0,0,[targets[0]]),undefined);
});
test('actual Destructor launches three distinct targets at old Widget positions, no launchFlash',()=>{
 const m=make(),a=active(m);m.breeders[0].x=280;m.breeders[0].y=160;
 const f1=fish(m,20,95),f2=fish(m,500,110),protectedFish=fish(m,500,95);protectedFish.nativeMissileProtection=150;
 a.launchTimer=75;m.drainEvents();const draws=[];m.random.native.global.trace=d=>draws.push(d.raw);
 tick(m,a);assert.equal(m.missiles.length,3);
 assert.equal(new Set(m.missiles.map(q=>q.target)).size,3);
 assert.ok(m.missiles.some(q=>q.target===f1));assert.ok(m.missiles.some(q=>q.target===f2));
 assert.ok(!m.missiles.some(q=>q.target===protectedFish));
 assert.deepEqual(m.missiles.map(q=>[q.x,q.y]),[[290,245],[305,250],[320,255]]);
 assert.equal(a.launchFlash,0);assert.equal(a.launchTimer,0);assert.ok(a.reload>=150&&a.reload<=199);
 assert.equal(draws.length,3);assert.equal(names(m).filter(n=>n==='MISSLE').length,1);
 a.launchTimer=a.reload;tick(m,a);assert.equal(m.missiles.length,3);assert.equal(a.launchTimer,0);
});
test('Ulysees charge at reload-15: defer on turn, reset when no eligible target, launch at >reload',()=>{
 const m=make(),a=active(m,'ulysees');m.breeders[0].x=400;m.breeders[0].y=95;
 a.launchTimer=59;a.turn=3;tick(m,a);assert.equal(a.launchTimer,58);assert.equal(a.launchFlash,0);
 a.launchTimer=59;a.turn=0;tick(m,a);assert.equal(a.launchTimer,60);assert.equal(a.launchFlash,39);assert.equal(a.frame,0);
 const b=fish(m,30,100);a.launchTimer=75;tick(m,a);assert.equal(m.missiles.length,2);
 assert.ok(m.missiles.every(q=>q instanceof EnergyBall));assert.ok(m.missiles.some(q=>q.target===b));
 assert.equal(a.launchTimer,0);assert.equal(a.launchFlash,38);
});
test('Ulysees with only already locked target restarts charge without another projectile',()=>{
 const m=make(),a=active(m,'ulysees');m.spawnNativeMissile(200,250,m.breeders[0],true);
 a.launchTimer=59;a.turn=0;tick(m,a);assert.equal(a.launchTimer,0);assert.equal(a.launchFlash,0);
});
test('ground shot uses 2*weapon+2 damage, no vertical impulse, charging prevents horizontal impulse',()=>{
 const m=make(),a=active(m,'ulysees');m.weaponLevel=7;
 const h=m.shootNativeBoardGround(a,210,300);assert.deepEqual(h,{accepted:true,killed:false});
 assert.equal(a.health,204);assert.equal(a.vx,10.5);assert.equal(a.vy,0);assert.equal(a.hitFlash,10);
 a.hitFlash=0;a.launchFlash=20;a.nativeGround.special=20;
 m.shootNativeBoardGround(a,340,300);assert.equal(a.vx,10.5);assert.equal(a.health,188);
 assert.equal(m.nativeGusShots.filter(s=>s.type===2).length,2);
});
test('classic shield rejects shots; unshielded removal precedes impact and releases target',()=>{
 const m=make(),a=active(m),f=m.breeders[0],q=m.spawnNativeMissile(200,250,f,false);
 assert.equal(q.shield,15);assert.equal(shot(m,q,240,290),false);
 q.shield=0;m.drainEvents();assert.equal(shot(m,q,240,290),true);assert.ok(q.removed);
 assert.equal(m.nativeGusShots.at(-1).type,2);assert.ok(names(m).includes('EXPLODE'));
 m.clearMissiles();assert.equal(m.missiles.length,0);assert.equal(f.dead,false);
 a.launchTimer=a.reload;tick(m,a);assert.equal(m.missiles[0].target,f);
});
test('energy shield consumes type2 impact but reflection begins only after protection',()=>{
 const m=make(),f=m.breeders[0],q=m.spawnNativeMissile(200,250,f,true);
 assert.equal(shot(m,q,240,290),true);assert.equal(q.reflected,false);
 assert.equal(m.nativeGusShots[0].type,2);
 q.shield=0;assert.equal(shot(m,q,240,290),true);
 assert.equal(q.reflected,true);assert.equal(q.target,f);assert.equal(q.vx,1);assert.equal(q.vy,1);
 assert.equal(shot(m,q,265,315),true);assert.equal(q.vx,-5);assert.equal(q.vy,-5);
});
test('native missile steering and classic trail use source velocity caps and integer Widget position',()=>{
 assert.equal(nativeMissileSteer(1.8,120,false,false),1.8);
 assert.equal(nativeMissileSteer(0,21,false,false),.2);
 assert.equal(nativeMissileSteer(0,1,true,true),.1);
 const m=make(),f=m.breeders[0];f.x=500;f.y=350;const q=m.spawnNativeMissile(50,95,f,false);
 const draws=[];m.random.native.seed.trace=d=>draws.push(d.site);
 for(let i=0;i<15;i++)tickMissile(m,q);
 assert.equal(q.shield,0);assert.equal(q.nativeMissile.ix,Math.trunc(q.x));assert.equal(q.nativeMissile.iy,Math.trunc(q.y));
 assert.equal(draws.filter(s=>s==='Missle::Update/trailChance').length,15);
 assert.ok(m.nativeGusShots.some(s=>s.type===8));
});
test('Ultra impact uses asymmetric +8/+4 inner bounds, not generic 160-pixel rectangle',()=>{
 const m=make(),u=new Ultra(300,200,()=>0,true);m.ultras=[u];
 const q=m.spawnNativeMissile(268,165,u,false);tickMissile(m,q);
 assert.equal(u.dead,false);q.x=269;q.y=165;tickMissile(m,q);
 assert.ok(u.dead);assert.equal(m.ultras.length,0);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.at(-1).species,'ultra');
});
test('reflected ball deals thirty damage to ordinary enemy and remains linked until removal',()=>{
 const m=make(),a=active(m,'ulysees',200),f=m.breeders[0];f.x=500;f.y=100;
 const q=m.spawnNativeMissile(240,290,f,true);q.reflected=true;q.shield=0;
 tickMissile(m,q);assert.equal(a.health,190);assert.equal(a.hitFlash,10);
 assert.equal(m.missiles.length,0);assert.equal(f.dead,false);assert.ok(names(m).includes('EXPLOSION4'));
});
test('reflected ball can kill one fish per species without removing itself until actual target dies',()=>{
 const m=make(),target=m.breeders[0];target.x=480;target.y=100;
 const q=m.spawnNativeMissile(240,180,target,true);q.reflected=true;q.vx=1;
 const f=fish(m,240,180),second=fish(m,240,180),o=new Oscar(240,180,()=>0,true);m.oscars=[o];
 tickMissile(m,q);assert.equal(f.dead,true);assert.equal(second.dead,false);assert.equal(o.dead,true);
 assert.equal(m.missiles.length,1);assert.equal(target.dead,false);
 target.x=q.x;target.y=q.y;tickMissile(m,q);assert.equal(target.dead,true);assert.equal(m.missiles.length,0);
});
test('actual target death releases attached missile once; surviving missile freezes invasion timer',()=>{
 const m=make(),a=active(m),f=fish(m,400,120),q=m.spawnNativeMissile(200,250,f,true);
 m.removeAlien(a);assert.equal(m.missiles.length,1);m.alienTimer=1234;
 m.tickNativeInvasionBoard();assert.equal(m.alienTimer,1234);m.drainEvents();
 m.nativeMissileKill(f);m.clearMissiles();assert.equal(m.missiles.length,0);
 assert.equal(m.feedDelay,36);assert.ok(q.removed);assert.equal(names(m).filter(n=>n==='EXPLOSION4').length,1);
 m.removeNativeMissile(q);assert.equal(names(m).length,0);
});
test('newborn Prego target protection is persisted and decremented by actual fish update',()=>{
 const m=make([3]),p=m.prego;p.birthTicks=p.birthInterval-1;
 m.tickPrego(p);const baby=m.fish.at(-1);assert.equal(baby.nativeMissileProtection,40);
 m.updateFish(baby);assert.equal(baby.nativeMissileProtection,39);
 assert.equal(restoreRun(captureRun(m)).fish.at(-1).nativeMissileProtection,39);
});
test('actual Board live scheduler updates launched projectile in its spawn frame',()=>{
 const m=make(),a=active(m);m.breeders[0].x=450;m.breeders[0].y=105;
 a.launchTimer=75;m.tick();
 assert.equal(m.missiles.length,1);assert.equal(m.missiles[0].age,1);assert.equal(m.missiles[0].shield,14);
});
test('ground snapshot restores state and target identity; rejects invalid ground fields and duplicate target',()=>{
 const m=make(),a=active(m,'ulysees'),f=m.breeders[0];f.x=500;f.y=100;
 const q=m.spawnNativeMissile(50,100,f,true);q.reflected=true;q.vx=1;q.vy=0;
 const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-ground-experiment');
 const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.equal(restored.missiles[0].target,restored.breeders[0]);
 for(let i=0;i<25;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
 for(const mutate of [
  s=>delete s.entities.find(e=>e.tag==='Ulysees').state.nativeGround,
  s=>s.entities.find(e=>e.tag==='EnergyBall').state.nativeMissile.variant=4,
  s=>delete s.state.nativeGroundSoundAt,
  s=>{const i=s.state.missiles[0],copy=JSON.parse(JSON.stringify(s.entities[i]));s.state.missiles.push(s.entities.length);s.entities.push(copy);}
 ]){const b=JSON.parse(JSON.stringify(s));mutate(b);assert.throws(()=>restoreRun(b));}
});
test('old Swimmer mode retains old ground motion and omitted Ulysees swim field',()=>{
 const m=new Tank1Model(makeNativeSwimmerRandom(101,101),4,[],4),a=spawn(m,'ulysees');
 assert.equal(a.nativeGround,undefined);assert.equal(m.nativeGroundSoundAt,undefined);
 const s=captureRun(m);assert.equal(s.entities.find(e=>e.tag==='Ulysees').state.swim,undefined);
 assert.deepEqual(captureRun(restoreRun(s)),s);
});
