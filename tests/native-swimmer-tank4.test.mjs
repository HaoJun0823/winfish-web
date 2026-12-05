// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {Psychosquid,Sylv} from '../dist/gameplay/Level2Entities.js';
import {makeNativeSwimmerRandom,makeNativeGusRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {tickGusShot} from '../dist/gameplay/NativeGus.js';
const make=()=>new Tank1Model(makeNativeSwimmerRandom(101,101),3,[],4);
const spawn=(m,kind='psychosquid',x=200,y=200)=>{m.spawnNativeInvader(kind,x,y);return m.aliens.at(-1);};
const active=(m,kind='psychosquid',x=200,y=200)=>{
 const a=spawn(m,kind,x,y);Object.assign(a,{spawn:0,vx:0,vy:0,prev:1});return a;
};
const tick=(m,a)=>{m.tickCount++;m.tickBoardAlien(a);};
const names=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
test('spawn retains two independent native movement states and initial parameters',()=>{
 const m=make(),p=spawn(m),b=spawn(m,'balrog');
 assert.ok(p instanceof Psychosquid);assert.ok(b instanceof Sylv&&b.balrog);
 assert.deepEqual([p.health,p.speedMod,p.switchTicks,p.transition,b.health,b.speedMod],[260,.5,200,0,130,1.2]);
 assert.equal(p.nativeSwimmer.chaseDelay,100);assert.equal(b.nativeSwimmer.chaseDelay,100);
 for(let i=0;i<6;i++)tick(m,p);
 assert.equal(p.spawn,9);assert.equal(p.switchTicks,200);assert.equal(p.nativeSwimmer.chaseDelay,100);
 tick(m,p);assert.equal(p.spawn,8);assert.equal(p.switchTicks,201);assert.equal(p.nativeSwimmer.chaseDelay,99);
});
test('Balrog pursues during protection, then removes one fish only after chase delay ends',()=>{
 const m=make(),a=active(m,'balrog');const f=m.breeders[0];f.x=245;f.y=240;
 a.nativeSwimmer.chaseDelay=1;tick(m,a);assert.equal(a.vx,.1);assert.equal(m.breeders.length,1);
 tick(m,a);assert.equal(m.breeders.length,0);assert.equal(a.health,130);assert.equal(a.hitFlash,0);
 assert.ok(m.nativeGusShots.every(s=>s.type===1));assert.equal(m.deadFish.length,0);
});
test('forced first low-health form preserves speed divisor and uses source knockback',()=>{
 const m=make(),a=active(m);a.health=100;
 const hit=m.shootNativeBoardSwimmer(a,210,210);
 assert.deepEqual(hit,{accepted:true,killed:false});assert.equal(a.health,94);
 assert.equal(a.healing,true);assert.equal(a.hasHealed,true);assert.equal(a.speedMod,.5);
 assert.equal(a.transition,10);assert.equal(a.vx,1.75);assert.equal(a.vy,1.75);
 assert.ok(a.switchTicks>=0&&a.switchTicks<100);assert.equal(a.hitFlash,10);
 assert.equal(m.nativeGusShots[0].type,2);
});
test('healing shots increase health above maximum, repeat warning, and apply impulse',()=>{
 const m=make(),a=active(m);a.healing=true;a.hasHealed=true;a.health=260;a.speedMod=2;m.drainEvents();
 const first=m.shootNativeBoardSwimmer(a,350,350);assert.deepEqual(first,{accepted:true,killed:false});
 assert.equal(a.health,266);assert.equal(a.vx,-7);assert.equal(a.vy,-7);
 assert.equal(m.messageTicks,500);assert.equal(m.nativeGusShots.length,0);assert.equal(names(m).length,0);
 assert.equal(m.shootNativeBoardSwimmer(a,350,350).accepted,false);
 a.hitFlash=0;m.messageTicks=1;m.shootNativeBoardSwimmer(a,280,280);
 assert.equal(a.health,272);assert.equal(m.messageTicks,500);
});
test('periodic form switch happens after pursuit and before Move, then uses new divisor',()=>{
 const m=make(),a=active(m);m.breeders[0].x=450;m.breeders[0].y=260;
 a.switchTicks=399;a.vx=1;a.vy=0;tick(m,a);
 assert.equal(a.healing,true);assert.equal(a.speedMod,2);assert.equal(a.transition,9);
 assert.equal(a.frame,1);assert.equal(a.x,200+1.1/2);
 a.switchTicks=399;a.hitFlash=0;m.message='Stop shooting! Alien regains health!';m.messageTicks=500;
 tick(m,a);assert.equal(a.healing,false);assert.equal(a.speedMod,.5);assert.equal(a.transition,9);
 assert.equal(m.messageTicks,0);assert.ok(names(m).includes('ROAR3'));
});
test('same shot can hit both overlapping enemies; lethal first target stops native loop',()=>{
 const m=make(),p=active(m),b=active(m,'balrog');m.drainEvents();
 assert.equal(m.shoot(280,280),true);assert.equal(p.health,254);assert.equal(b.health,124);
 assert.equal(m.nativeGusShots.filter(s=>s.type===2).length,2);
 assert.equal(names(m).filter(s=>s==='HIT').length,1);assert.equal(m.shots.length,1);
 p.hitFlash=b.hitFlash=0;p.hasHealed=true;p.health=1;
 m.shoot(280,280);assert.equal(m.aliens.includes(p),false);assert.equal(b.health,124);
 assert.equal(m.nativeDeadSwimmers.length,1);assert.equal(m.coins.length,1);
});
test('strict continuous hit bounds and integer click normalization',()=>{
 const m=make(),a=active(m,'balrog',200,40);a.x=200.25;a.y=40.25;a.worldX=200;a.worldY=40;
 assert.equal(m.shoot(250,40.9),false);assert.equal(m.shots.length,0);
 assert.equal(m.shootNativeBoardSwimmer(a,200.9,100).accepted,false);
 assert.equal(m.shootNativeBoardSwimmer(a,201,100).accepted,true);
});
test('type2 particles have original 30-update lifetime and no alpha-based age acceleration',()=>{
 const s={type:2,x:0,y:0,age:0,alpha:249};
 for(let i=0;i<29;i++)assert.equal(tickGusShot(s),false);
 assert.equal(s.age,29);assert.equal(tickGusShot(s),true);assert.equal(s.age,30);
});
test('ordinary removal spawns coin at Widget origin and independent dead-body at continuous origin',()=>{
 const m=make(),a=active(m,'balrog');a.x=202.8;a.y=204.4;a.worldX=200;a.worldY=201;a.vx=1;
 m.removeAlien(a);const d=m.nativeDeadSwimmers[0];assert.deepEqual([m.coins[0].x,m.coins[0].y,d.x,d.y,d.timer,d.right],[225,226,202,204,125,true]);
 assert.equal(m.feedDelay,36);
 for(let i=0;i<125;i++){m.tickCount++;m.tickNativeDeadSwimmer(d);}
 assert.equal(d.timer,0);assert.equal(d.opacity,0);assert.equal(m.nativeDeadSwimmers.length,1);
 m.tickNativeDeadSwimmer(d);assert.equal(m.nativeDeadSwimmers.length,0);
});
test('dead-body emission uses shared shot cap and newest corpse gates explosion sound',()=>{
 const m=make(),a=active(m,'balrog');m.removeAlien(a);const d=m.nativeDeadSwimmers[0];
 const b=active(m);m.removeAlien(b);const newer=m.nativeDeadSwimmers[1];
 d.timer=121;newer.timer=125;m.tickCount=10;m.drainEvents();m.tickNativeDeadSwimmer(d);
 assert.equal(d.timer,120);assert.equal(names(m).includes('EXPLODE'),false);
 m.nativeGusShots=[];m.nativeOscarShots=Array.from({length:20},()=>({x:0,y:0,age:0,alpha:100}));d.timer=120;
 const draws=[];m.random.native.seed.trace=v=>draws.push(v);
 m.tickNativeDeadSwimmer(d);assert.equal(d.timer,119);assert.equal(m.nativeGusShots.length,0);
 assert.equal(draws.filter(x=>x.site==='Alien::gusShot/type').length,4);
});
test('actual live Board tick preserves native laser age and restores swimmer/particle/corpse state',()=>{
 const m=make(),p=active(m),b=active(m,'balrog');m.breeders[0].x=20;m.breeders[0].y=95;
 p.health=130;m.shoot(280,280);m.removeAlien(b);
 const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-swimmer-experiment');
 const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<40;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));if(i===9)assert.equal(m.shots.length,1);if(i===14)assert.equal(m.shots.length,0);}
 for(const mutate of [
  s=>delete s.entities.find(e=>e.tag==='Psychosquid').state.nativeSwimmer,
  s=>s.entities.find(e=>e.tag==='Psychosquid').state.nativeSwimmer.special=11,
  s=>s.state.nativeDeadSwimmers[0].timer=126,
  s=>s.state.shots[0].age=15
 ]){const bad=JSON.parse(JSON.stringify(s));mutate(bad);assert.throws(()=>restoreRun(bad));}
});
test('previous Gus mode retains ordinary enemy state and existing 10-tick generic laser life',()=>{
 const m=new Tank1Model(makeNativeGusRandom(101,101),3,[],4);
 const p=spawn(m);assert.equal(p.nativeSwimmer,undefined);assert.equal(m.nativeDeadSwimmers,undefined);
 assert.equal(captureRun(m).state.nativeDeadSwimmers,undefined);
});
