// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeVisibilityRandom,makeNativeSettlementRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {nativeReceiverAt} from '../dist/gameplay/NativeVisibility.js';
const make=(pets=[],old=false)=>new Tank1Model((old?makeNativeSettlementRandom:makeNativeVisibilityRandom)(101,101),4,pets,4);
const birth=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const coin=(m,x=200,y=200)=>{const c=m.createBoardCoin(x,y,'diamond');m.coins.push(c);return c;};
const move=(f,x,y)=>Object.assign(f,{x,y});
const ampAt=(m,x=200,y=200)=>{move(m.amp,x,y);m.amp.nativeMotion.xd=x;m.amp.nativeMotion.yd=y;return m.amp;};
const ready=(m)=>{m.amp.chargeTicks=m.amp.chargeInterval-1;m.tickAmp(m.amp);return m.amp;};
const hit=(m,x,y)=>m.nativeTankReceiver(x,y);
const click=(m,x,y)=>{m.pointerDown(x,y);m.pointerUp();};
const battle=(m)=>{m.spawnNativeInvader('gus',120,100);return m.aliens[0];};
test('source initial ordinary Board dirty flag and separate Amp finger state',()=>{
 const m=make([16]);assert.deepEqual(m.nativeVisibility,{enabled:true,dirty:true});
 assert.equal(m.breeders[0].nativeMouseVisible,true);assert.equal(m.amp.nativeMouseVisible,false);assert.equal(m.amp.nativeDoFinger,false);
 m.tick();assert.deepEqual(m.nativeVisibility,{enabled:true,dirty:false});
});
test('actual SpawnAlien hides guppies, breeders and charged Amp immediately',()=>{
 const m=make([16]),f=birth(m),a=ready(m);assert.equal(a.nativeMouseVisible,true);
 battle(m);assert.equal(m.nativeVisibility.enabled,false);assert.equal(m.nativeVisibility.dirty,true);
 assert.equal(f.nativeMouseVisible,false);assert.equal(m.breeders[0].nativeMouseVisible,false);assert.equal(a.nativeMouseVisible,false);
 assert.equal(a.nativeDoFinger,true);
});
test('ordinary guppy constructor is visible during invasion until next active Board refresh',()=>{
 const m=make();battle(m);m.refreshNativeVisibility();const f=birth(m,400,200);
 assert.equal(f.nativeMouseVisible,true);assert.equal(m.nativeVisibility.dirty,true);
 assert.equal(hit(m,420,220).ref,f);
 const count=m.nativeShotList.length;click(m,420,220);
 assert.equal(m.nativeShotList.length,count);assert.equal(m.food.length,0);
 m.tick();assert.equal(f.nativeMouseVisible,false);
 assert.equal(hit(m,420,220).kind,'board');
 click(m,420,220);assert.equal(m.food.length,1); // free Gus food
});
test('purchased breeder starts hidden in invasion, unlike ordinary guppy',()=>{
 const m=make();m.revealBlip();m.money=1000;m.setPaused(true);m.setPaused(false);battle(m);
 assert.ok(m.buyBreeder());const f=m.breeders.at(-1);
 assert.equal(f.nativeMouseVisible,false);assert.equal(f.y,30);
});
test('paused Board defers dirty visibility application and resume alone does not apply',()=>{
 const m=make();battle(m);m.refreshNativeVisibility();const f=birth(m,400,200);
 m.setPaused(true);for(let i=0;i<3;i++)m.tick();
 assert.equal(f.nativeMouseVisible,true);assert.equal(m.nativeVisibility.dirty,true);
 m.setPaused(false);assert.equal(f.nativeMouseVisible,true);
 m.tick();assert.equal(f.nativeMouseVisible,false);
});
test('actual coin and food creation set dirty; shots and targeted missiles do not',()=>{
 const m=make();m.refreshNativeVisibility();
 m.spawnUnifiedShot(200,200,2);assert.equal(m.nativeVisibility.dirty,false);
 const target=m.breeders[0],q=m.spawnNativeMissile(200,200,target,false);
 assert.equal(m.nativeVisibility.dirty,false);
 m.removeNativeMissile(q);assert.equal(m.nativeVisibility.dirty,false);
 const c=coin(m);assert.equal(m.nativeVisibility.dirty,true);m.refreshNativeVisibility();
 c.fade=1;m.tickBoardCoin(c);assert.equal(m.nativeVisibility.dirty,true);
 m.refreshNativeVisibility();assert.equal(m.nativeInputDrop(300,200,0),true);assert.equal(m.nativeVisibility.dirty,true);
 m.refreshNativeVisibility();m.food[0].fade=1;m.tickBoardFood(m.food[0]);assert.equal(m.nativeVisibility.dirty,true);
});
test('actual eating and removal trigger deferred visibility refresh',()=>{
 const m=make(),f=birth(m);m.refreshNativeVisibility();m.food.push(new Food(220,220,0,4));
 f.hunger=100;f.specialTimer=0;m.updateFish(f);assert.equal(f.timesFed,1);assert.equal(m.nativeVisibility.dirty,true);
 m.refreshNativeVisibility();m.nativeRemoveFish(f,true,false);assert.equal(m.nativeVisibility.dirty,true);
 m.refreshNativeVisibility();m.removeNativeCorpse(m.deadFish[0]);assert.equal(m.nativeVisibility.dirty,true);
});
test('final enemy removal keeps fish hidden while targeted missile remains, then re-enables immediately',()=>{
 const m=make([16]),f=birth(m),a=ready(m),enemy=battle(m),q=m.spawnNativeMissile(210,200,f,false);
 m.removeAlien(enemy);assert.equal(m.nativeVisibility.enabled,false);assert.equal(f.nativeMouseVisible,false);assert.equal(a.nativeMouseVisible,false);
 m.removeNativeMissile(q);assert.equal(m.feedDelay,36);assert.equal(m.nativeVisibility.enabled,true);assert.equal(f.nativeMouseVisible,true);assert.equal(a.nativeMouseVisible,true);
});
test('actual ready Amp can be re-enabled by its own update in missile-only interval',()=>{
 const m=make([16]),a=ready(m),enemy=battle(m),q=m.spawnNativeMissile(100,100,m.breeders[0],false);
 m.removeAlien(enemy);m.refreshNativeVisibility();assert.equal(a.nativeMouseVisible,false);
 m.tickAmp(a);assert.equal(a.nativeMouseVisible,true);assert.equal(m.nativeVisibility.enabled,false);
 ampAt(m,300,200);assert.equal(hit(m,320,220).ref,a);click(m,320,220);assert.equal(a.clicks,1);
 assert.equal(m.missiles.includes(q),true);
});
test('dirty refresh can hide ready Amp again before next active pet update',()=>{
 const m=make([16]),a=ready(m),enemy=battle(m),q=m.spawnNativeMissile(100,100,m.breeders[0],false);
 m.removeAlien(enemy);m.refreshNativeVisibility();m.tickAmp(a);assert.equal(a.nativeMouseVisible,true);
 coin(m);m.refreshNativeVisibility();assert.equal(a.nativeMouseVisible,false);assert.equal(a.nativeDoFinger,true);
 m.tickAmp(a);assert.equal(a.nativeMouseVisible,true);
});
test('actual Amp third click discharges and clears visible/finger state',()=>{
 const m=make([16]),f=birth(m,400,250),a=ready(m);ampAt(m,300,100);
 click(m,320,120);click(m,320,120);assert.equal(a.clicks,2);
 click(m,320,120);assert.equal(a.clicks,0);assert.equal(a.chargeTicks,-20);assert.equal(a.nativeMouseVisible,false);assert.equal(a.nativeDoFinger,false);
 assert.equal(f.dead,true);assert.equal(hit(m,320,120).kind,'board');
});
test('ordinary reverse sibling order: front coin, Amp, crown, breeder, then guppy',()=>{
 const m=make([16]),a=ready(m);ampAt(m,200,200);const f=birth(m),crown=birth(m),b=m.breeders[0];move(b,200,200);crown.size=4;const c=coin(m);
 assert.equal(hit(m,220,220).ref,c);click(m,220,220);assert.equal(c.collected,true);assert.equal(a.clicks,0);
 assert.equal(hit(m,220,220).ref,a);click(m,220,220);assert.equal(a.clicks,1);
 a.nativeMouseVisible=false;assert.equal(hit(m,220,220).ref,crown);
 crown.nativeMouseVisible=false;assert.equal(hit(m,220,220).ref,b);
 b.nativeMouseVisible=false;assert.equal(hit(m,220,220).ref,f);
});
test('source integer local coordinates and half-open Amp 160x55 inset bounds',()=>{
 const m=make([16]),a=ready(m);ampAt(m,200.9,200.9);
 assert.deepEqual([hit(m,200,200).localX,hit(m,200,200).localY],[0,0]);
 assert.equal(hit(m,359,254).ref,a);assert.notEqual(hit(m,360,254).ref,a);assert.notEqual(hit(m,359,255).ref,a);
 assert.equal(hit(m,640,480),undefined);assert.equal(hit(m,-1,-1),undefined);
});
test('actual peace receiver dispatch changes fish-local vs Board drop origin',()=>{
 const m=make();move(m.breeders[0],200.5,200.5);
 click(m,220,220);assert.deepEqual([m.food[0].x,m.food[0].y,m.food[0].delay],[220,210,25]);
 m.food=[];m.breeders[0].nativeMouseVisible=false;click(m,220,220);assert.deepEqual([m.food[0].x,m.food[0].y,m.food[0].delay],[210,210,0]);
});
test('right click on visible newborn above y40 reaches CheckMouseDown, Board does not',()=>{
 const m=make();move(m.breeders[0],400,200);const f=birth(m,200,30);
 m.drainEvents();m.rightClick(220,35);assert.deepEqual(m.drainEvents().map(e=>e.name),['TAPGLASS']);
 f.nativeMouseVisible=false;m.rightClick(220,35);assert.equal(m.drainEvents().length,0);
 m.rightClick(220,41);assert.deepEqual(m.drainEvents().map(e=>e.name),['TAPGLASS']);
});
test('coin overlap forwards local combat coordinates through existing nativeInputCoin',()=>{
 const m=make(),a=battle(m),c=coin(m,100,100);
 click(m,160,160);assert.equal(c.collected,true);
 // Forwarded local point (60,60), laser origin (20,20), not world point.
 assert.ok(m.food.length===0); // Gus local y=60 is outside feeding area
 assert.equal(m.aliens.includes(a),true);
});
test('active checkpoint retains distinct constructor flags and pending refresh',()=>{
 const m=make([16]);battle(m);m.refreshNativeVisibility();const f=birth(m,400,200);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));assert.deepEqual(captureRun(r),s);
 assert.equal(r.fish[0].nativeMouseVisible,true);assert.equal(r.nativeVisibility.dirty,true);
 m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));assert.equal(f.nativeMouseVisible,false);
});
test('strict snapshot rejects missing mode and required receiver state; old mode isolated',()=>{
 const m=make([16]);birth(m);const s=captureRun(m);
 for(const change of [v=>delete v.state.nativeVisibility,v=>v.state.nativeVisibility.dirty=1,v=>delete v.entities.find(e=>e.tag==='Fish').state.nativeMouseVisible,v=>delete v.entities.find(e=>e.tag==='Amp').state.nativeDoFinger,v=>v.rng.algorithm='native-mt-tank4-settlement-experiment']){
  const v=JSON.parse(JSON.stringify(s));change(v);assert.throws(()=>restoreRun(v));
 }
 const old=make([16],true);assert.equal(old.nativeVisibility,undefined);assert.equal(old.breeders[0].nativeMouseVisible,undefined);
 const q=captureRun(old);assert.deepEqual(captureRun(restoreRun(q)),q);
});
