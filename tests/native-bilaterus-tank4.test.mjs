// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Oscar,Ultra} from '../dist/gameplay/Tank1Model.js';
import {makeNativeBilaterusRandom,makeNativeGroundRandom} from '../dist/gameplay/NativeRandom.js';
import {changeNativeBilHead,syncNativeBilaterus,nativeBilHeadPose,nativeBilDrawSideEffect} from '../dist/gameplay/NativeBilaterus.js';
import {initialPetMotion} from '../dist/gameplay/NativeFishTypePet.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(pets=[],seed=101)=>new Tank1Model(makeNativeBilaterusRandom(seed,seed),4,pets,4);
function spawn(m,x=200,y=200){m.spawnNativeInvader('bilaterus',x,y);return m.aliens.at(-1);}
function active(m,x=200,y=200){const b=spawn(m,x,y);b.spawn=0;return b;}
function tick(m,b){m.tickCount++;m.tickBoardAlien(b);}
function setHead(h,x,y,vx=0,vy=0){Object.assign(h,{x,y,vx,vy});Object.assign(h.native,{ix:Math.trunc(x),iy:Math.trunc(y)});}
function setBone(b,x,y,vx=0,vy=0){Object.assign(b,{x,y});Object.assign(b.native,{ix:Math.trunc(x),iy:Math.trunc(y),vx,vy});}
function fish(m,x,y){const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;}
const sounds=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);

test('actual native constructor consumes 11 Board draws, no global draw, and one RATTLE',()=>{
 const m=make(),seed=[],global=[];m.random.native.seed.trace=d=>seed.push(d.site);m.random.native.global.trace=d=>global.push(d.raw);m.drainEvents();
 const b=spawn(m,200,220);
 assert.equal(seed.length,11);assert.equal(global.length,0);assert.equal(b.bones.length,6);
 assert.deepEqual([b.active.health,b.passive.health,b.spawn,b.nativeBilaterus.ix,b.nativeBilaterus.iy],[100,100,15,0,0]);
 assert.equal(b.active.native.delay,100);assert.ok(b.bones.every(x=>x.native.delay===100&&x.native.sample===12));
 assert.deepEqual(sounds(m),['RATTLE']);
});
test('15 parent spawn updates do not move heads or decrease capture protection',()=>{
 const m=make(),b=spawn(m),start=JSON.stringify([b.active,b.bones,b.passive]);
 for(let i=0;i<15;i++)tick(m,b);
 assert.equal(b.spawn,0);assert.equal(b.age,15);assert.equal(b.switchTicks,0);assert.equal(JSON.stringify([b.active,b.bones,b.passive]),start);
 tick(m,b);assert.equal(b.switchTicks,1);assert.equal(b.active.native.delay,99);
 assert.ok(b.bones.every(x=>x.native.delay===99));
 assert.equal(b.passive.native.delay,99);assert.equal(b.nativeBilaterus.ix,b.active.native.ix);
});
test('independent bone velocity samples every twelve updates and axis-wise clamps before integration',()=>{
 const m=make(),b=active(m);m.breeders[0].x=500;m.breeders[0].y=100;
 setHead(b.active,200,200,0,0);
 const q=b.bones[0];setBone(q,100,100,0,0);q.native.sample=11;
 tick(m,b);const h=b.active;
 assert.equal(q.native.sample,0);
 assert.equal(q.native.followVX,h.vx);assert.equal(q.native.followVY,h.vy);
 assert.equal(q.native.followX,h.x);assert.equal(q.native.followY,h.y);
 assert.equal(q.x,h.x-40+q.native.vx/.8);assert.equal(q.y,h.y-20+q.native.vy/.8);
 const v=q.native.followVX;for(let i=0;i<11;i++)tick(m,b);
 assert.equal(q.native.sample,11);assert.equal(q.native.followVX,v);
 tick(m,b);assert.equal(q.native.sample,0);assert.equal(q.native.followVX,b.active.vx);
});
test('head exchange reverses identities and refreshes only first five bone follow states',()=>{
 const m=make(),b=active(m),oldHead=b.active,oldTail=b.passive,oldBones=[...b.bones];
 b.switchTicks=713;b.nativeBilaterus={ix:111,iy:222};
 oldHead.native.turn=3;oldTail.native.turn=-5;
 oldTail.native.left=true;setHead(oldTail,300,300);
 oldBones.forEach((x,i)=>{setBone(x,200+i*12,200,i+1,.1);x.native.turn=2;});
 changeNativeBilHead(b,()=>m.nativeBilRattle());
 assert.equal(b.active,oldTail);assert.equal(b.passive,oldHead);assert.deepEqual(b.bones,[...oldBones].reverse());
 assert.equal(b.active.vx,-1.5);assert.equal(b.active.native.turn,5);
 assert.equal(b.passive.native.turn,-3);assert.equal(b.switchTicks,713);
 assert.ok(b.bones.slice(0,5).every(x=>x.native.vx===0&&x.native.turn===-2));
 assert.equal(b.bones[5].native.vx,1);assert.equal(b.bones[5].native.turn,2);
 assert.deepEqual(b.nativeBilaterus,{ix:111,iy:222});
});
test('periodic switch happens at 1000 active updates and stops after first-head death',()=>{
 const m=make(),b=active(m),kind=b.active.kind;
 b.switchTicks=999;tick(m,b);
 assert.notEqual(b.active.kind,kind);assert.equal(b.switchTicks,0);
 b.active.health=0;syncNativeBilaterus(b);m.dieNativeBoardBilHead(b);
 const k=b.active.kind;b.switchTicks=999;tick(m,b);assert.equal(b.active.kind,k);assert.equal(b.switchTicks,1000);
});
test('passive DrawHead latch uses bone zero (not bone five), pose rows depend on original kind',()=>{
 const m=make(),b=active(m),h=b.passive;
 setHead(h,195,200);setBone(b.bones[0],200,200);setBone(b.bones[5],100,200);
 nativeBilDrawSideEffect(b);assert.equal(h.native.left,true);
 assert.deepEqual(nativeBilHeadPose(b,h),{row:h.kind===1?0:3,frame:5,mirror:false});
 setHead(h,100,200);nativeBilDrawSideEffect(b);assert.equal(h.native.left,true);
 assert.deepEqual(nativeBilHeadPose(b,h),{row:h.kind===1?2:5,frame:4,mirror:false});
});
test('strict head hit bounds and cooldown preserve directional impulse and 2*weapon+2 damage',()=>{
 const m=make(),b=active(m);setHead(b.active,200.25,200.75);syncNativeBilaterus(b);m.weaponLevel=7;
 assert.equal(m.shootNativeBoardBilaterus(b,200.9,230),false);
 assert.equal(m.shootNativeBoardBilaterus(b,210,210),true);
 assert.equal(b.health,84);assert.equal(b.active.hitFlash,10);
 assert.equal(b.active.vx,.8*3.5);assert.equal(b.active.vy,.8*3.5);
 assert.equal(m.shootNativeBoardBilaterus(b,240,240),false);
 assert.equal(m.nativeGusShots.length,1);assert.equal(m.nativeGusShots[0].type,2);
});
test('head and bones each remove eligible fish in one parent update without corpses',()=>{
 const m=make(),b=active(m);m.breeders[0].x=200;m.breeders[0].y=200;
 setHead(b.active,200,200);setHead(b.passive,200,200);
 b.active.native.delay=0;for(const q of b.bones){setBone(q,200,200);q.native.delay=0;}
 const protectedFish=fish(m,200,200);protectedFish.nativeMissileProtection=40;
 const f=fish(m,200,200),o=new Oscar(200,200,()=>0,true),u=new Ultra(160,160,()=>0,true);m.oscars=[o];m.ultras=[u];
 tick(m,b);assert.ok(f.dead&&o.dead&&u.dead);assert.equal(m.breeders.length,0);
 assert.equal(m.fish.length,1);assert.equal(m.fish[0],protectedFish);assert.equal(m.deadFish.length,0);
 assert.ok(m.nativeGusShots.length>=8);assert.ok(m.nativeGusShots.every(q=>q.type===1));
});
test('bones can eat without active head contact and Ultra uses 70px strict boundary',()=>{
 const m=make(),b=active(m);m.breeders[0].x=530;m.breeders[0].y=95;
 setHead(b.active,200,200);b.active.native.delay=100;
 for(const q of b.bones){setBone(q,200,200);q.native.delay=100;}
 const q=b.bones[0];setBone(q,240,200);q.native.delay=1;
 const u=new Ultra(240,160,()=>0,true);m.ultras=[u];
 tick(m,b);assert.equal(u.dead,true);assert.equal(b.active.native.delay,99);
});
test('first and final head death use source ordering, fragment counts and parent Widget coin origin',()=>{
 const m=make(),b=active(m);b.nativeBilaterus={ix:180,iy:210};const kind=b.active.kind;
 b.active.health=1;syncNativeBilaterus(b);const h=b.active;
 assert.equal(m.shootNativeBoardBilaterus(b,h.x+40,h.y+40),true);
 assert.ok(b.firstHeadDefeated);assert.equal(b.passive,null);assert.equal(b.health,100);
 assert.equal(m.nativeBilFragments.length,1);assert.equal(m.nativeBilFragments[0].kind,kind===0?4:5);
 assert.equal(m.coins.length,0);assert.equal(m.aliens.length,1);
 b.active.health=1;syncNativeBilaterus(b);
 assert.equal(m.shootNativeBoardBilaterus(b,b.active.x+40,b.active.y+40),true);
 assert.equal(m.aliens.length,0);assert.equal(m.nativeBilFragments.length,8);
 assert.equal(m.nativeBilFragments.filter(f=>f.kind===3).length,6);assert.equal(m.coins.length,1);
 assert.deepEqual([m.coins[0].x,m.coins[0].y],[205,235]);assert.equal(m.feedDelay,36);
 assert.equal(m.nativeDeadSwimmers.length,0);
});
test('targetless fragment updates animation and never blocks next invasion or receives shots',()=>{
 const m=make(),f=m.spawnNativeBilFragment(200,220,4);m.alienTimer=1234;
 const x=f.x,y=f.y,vx=f.vx,vy=f.vy;
 m.tickCount++;m.tickBoardBilFragment(f);
 assert.deepEqual([f.x,f.y,f.frame,f.shield],[x+vx/.8,y+vy/.8,2,14]);
 m.tickNativeInvasionBoard();assert.equal(m.alienTimer,1233);
 assert.equal(m.shoot(f.x+40,f.y+40),false);
 f.x=581;m.drainEvents();m.tickBoardBilFragment(f);
 assert.equal(m.nativeBilFragments.length,0);assert.equal(m.missiles.length,0);
 assert.ok(sounds(m).includes('EXPLODE'));assert.equal(m.feedDelay,0);
});
test('reflected ball uses +25 center, damages active head then executes native head death',()=>{
 const m=make(),b=active(m),f=m.breeders[0];f.x=500;f.y=95;
 b.active.health=30;syncNativeBilaterus(b);
 const h=b.active,q=m.spawnNativeMissile(h.native.ix+15,h.native.iy+15,f,true);q.reflected=true;q.shield=0;
 m.tickBoardMissile(q);m.clearMissiles();
 assert.equal(b.firstHeadDefeated,true);assert.equal(b.health,100);assert.equal(m.nativeBilFragments.length,1);
 assert.equal(m.missiles.length,0);assert.equal(f.dead,false);
 const h2=b.active,q2=m.spawnNativeMissile(h2.native.ix+15,h2.native.iy+15,f,true);q2.reflected=true;q2.shield=0;b.active.health=20;syncNativeBilaterus(b);
 m.tickBoardMissile(q2);m.clearMissiles();
 assert.equal(m.aliens.length,0);assert.equal(m.nativeBilFragments.length,8);assert.equal(m.coins.length,1);
});
test('Gash uses parent Widget origin and removes a head without setting hit flash',()=>{
 const m=make([17]),b=active(m),p=m.gash;
 b.nativeBilaterus={ix:120,iy:190};setHead(b.active,300,300);syncNativeBilaterus(b);
 b.active.health=4;syncNativeBilaterus(b);
 p.x=120;p.y=190;p.nativeMotion=initialPetMotion(120,190,0);
 m.tickGash(p);assert.equal(b.health,1);assert.equal(b.active.hitFlash,0);
 m.tickCount++;m.tickGash(p);assert.equal(b.firstHeadDefeated,true);assert.equal(b.health,100);assert.equal(m.nativeBilFragments.length,1);
});
test('native Board click creates one Bilaterus laser and no missile pass when only Bilaterus is active',()=>{
 const m=make(),b=active(m),f=m.breeders[0],q=m.spawnNativeMissile(b.active.x,b.active.y,f,false);q.shield=0;
 assert.equal(m.shoot(b.active.x+40,b.active.y+40),true);
 assert.equal(m.shots.length,1);assert.equal(m.shots[0].nativeLaser,true);
 assert.equal(q.removed,false);assert.equal(b.health,94);
});
test('actual live Widget schedule runs first-head fragment, then persists and restores head/bone/fragment state',()=>{
 const m=make(),b=active(m);m.breeders[0].x=500;m.breeders[0].y=95;
 b.active.health=1;syncNativeBilaterus(b);m.shoot(b.active.x+40,b.active.y+40);
 assert.equal(m.nativeBilFragments.length,1);m.tick();assert.equal(m.nativeBilFragments[0].age,1);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.equal(s.rng.algorithm,'native-mt-tank4-bilaterus-experiment');
 for(let i=0;i<45;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 for(const alter of [
  x=>delete x.entities.find(e=>e.tag==='Bilaterus').state.active.native,
  x=>x.entities.find(e=>e.tag==='Bilaterus').state.bones.pop(),
  x=>x.entities.find(e=>e.tag==='Bilaterus').state.x+=1,
  x=>x.state.nativeBilFragments[0].frame=99,
  x=>delete x.state.nativeBilFragments
 ]){const bad=JSON.parse(JSON.stringify(s));alter(bad);assert.throws(()=>restoreRun(bad));}
});
test('old Ground mode retains approximate Bilaterus and exact old snapshot schema',()=>{
 const m=new Tank1Model(makeNativeGroundRandom(101,101),4,[],4),b=spawn(m);
 assert.equal(b.nativeBilaterus,undefined);assert.equal(m.nativeBilFragments,undefined);
 const s=captureRun(m),x=s.entities.find(e=>e.tag==='Bilaterus');
 assert.equal(x.state.active.native,undefined);assert.equal(x.state.bones[0].native,undefined);
 assert.deepEqual(captureRun(restoreRun(s)),s);
});
