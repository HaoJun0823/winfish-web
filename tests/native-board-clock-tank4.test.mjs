// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeBoardClockRandom,makeNativeWarpRandom} from '../dist/gameplay/NativeRandom.js';
import {initialNativeBoardClock,advanceNativeLighting,nativeLightingDraw,nativeBubbleDraw,drawNativeBubbleOverlay} from '../dist/gameplay/NativeBoardClock.js';
import {nativeBilParts} from '../dist/gameplay/NativeBilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Graphics} from '../node_modules/poplib-web/dist/graphics.js';
import {Image} from '../node_modules/poplib-web/dist/image.js';
const make=(pets=[],seed=101,old=false)=>new Tank1Model((old?makeNativeWarpRandom:makeNativeBoardClockRandom)(seed,seed),4,pets,4);
test('real constructor retains first three Board seed draws without additional RNG consumption',()=>{
 for(const seed of [0,101,2026,0xffffffff])for(const pets of [[],[3,13,16],[13,16,17]]){
  const m=make(pets,seed),o=make(pets,seed,true),r=makeNativeBoardClockRandom(seed,seed);
  assert.deepEqual(m.nativeBoardClock,{updateTick:0,lighting:Array.from({length:3},()=>r.native.seed.pick(640))});
  assert.deepEqual(m.random.snapshotState().seed,o.random.snapshotState().seed);
  assert.deepEqual(m.random.snapshotState().global,o.random.snapshotState().global);
  assert.equal(o.nativeBoardClock,undefined);
 }
});
test('Board clock and feed delay advance during delivered paused updates; simulation and random streams freeze',()=>{
 const m=make(),a=m.breeders[0];m.feedDelay=36;m.tick();m.setPaused(true);
 const before=structuredClone(m.nativeBoardClock.lighting),bubbles=structuredClone(m.nativeBubbleOverlay),state=m.random.snapshotState(),fish=JSON.stringify(a),t=m.tickCount;
 for(let i=0;i<40;i++)m.tick();
 assert.equal(m.tickCount,t);assert.equal(m.nativeSoundTick,t+40);assert.equal(m.feedDelay,0);
 assert.deepEqual(m.nativeBoardClock.lighting,before);assert.deepEqual(m.nativeBubbleOverlay,bubbles);
 assert.deepEqual(m.random.snapshotState(),state);assert.equal(JSON.stringify(a),fish);
 m.setPaused(false);m.tick();assert.equal(m.tickCount,t+1);assert.equal(m.nativeSoundTick,t+41);
});
test('strict float32 light boundaries wrap only after crossing zero or 640',()=>{
 const q=initialNativeBoardClock([Math.fround(1.6),Math.fround(638.2),Math.fround(637.8)]);
 advanceNativeLighting(q);
 assert.equal(q.lighting[0],Math.fround(Math.fround(1.6)-1.6));
 assert.deepEqual(q.lighting.slice(1),[640,640]);
 advanceNativeLighting(q);assert.deepEqual(q.lighting,[640,0,0]);
 advanceNativeLighting(q);assert.deepEqual(q.lighting,[Math.fround(638.4),Math.fround(1.8),Math.fround(2.2)]);
});
test('lighting descriptors independently truncate the wrapped tile position',()=>{
 const q=initialNativeBoardClock([.5,100.75,640]);
 const d=nativeLightingDraw(q);
 assert.deepEqual(d.map(x=>x.x),[0,-639,100,-539,640,0]);
 assert.deepEqual(d.map(x=>x.alpha),[40,40,100,100,70,70]);
 assert.deepEqual(d.map(x=>x.mirror),[false,false,false,false,true,true]);
});
test('Board sound cooldown expires on independent update clock, including pause',()=>{
 const m=make();m.drainEvents();m.runtimeSound('slurp','SLURP');
 const first=m.drainEvents();assert.equal(first.length,1);
 const state=m.random.snapshotState();m.runtimeSound('slurp','SLURP');assert.deepEqual(m.drainEvents(),[]);assert.deepEqual(m.random.snapshotState(),state);
 m.setPaused(true);m.tick();m.tick();
 m.runtimeSound('slurp','SLURP');assert.deepEqual(m.drainEvents(),[]);
 m.tick();m.runtimeSound('slurp','SLURP');assert.equal(m.drainEvents().length,1);
 assert.equal(m.nativeRuntime.slurpAt,3);assert.equal(m.tickCount,0);
});
test('other mapped sound throttles use Board clock but hold timing retains active game ticks',()=>{
 const m=make();m.drainEvents();m.nativeGroundSample('DIE');m.nativeGusSample('EXPLODE');m.nativeSwimmerSample('HIT');m.economySample('DIAMOND');m.nativeBilRattle();m.drainEvents();
 m.setPaused(true);m.tick();m.tick();m.tick();
 m.nativeGroundSample('DIE');m.nativeGusSample('EXPLODE');m.nativeSwimmerSample('HIT');m.economySample('DIAMOND');m.nativeBilRattle();
 assert.deepEqual(m.drainEvents().map(x=>x.name),['DIE','EXPLODE','HIT','DIAMOND','RATTLE']);
 assert.equal(m.nativeInputWorld().tick,0);
});
test('paused Bilaterus sibling base counters advance without parent or Warp motion',()=>{
 const m=make();m.spawnNativeInvader('bilaterus',200,150);const b=m.aliens[0],w=m.nativeWarps[0];
 m.setPaused(true);const before=b.age;
 m.tick();m.tick();
 assert.equal(b.age,before);assert.equal(w.remaining,36);assert.ok(nativeBilParts(b).every(p=>p.widgetTicks===2));
});
test('Blip Draw state survives pause, uses Board cooldown and exact native preview coordinates',()=>{
 const m=make([13]);m.alienTimer=225;m.nextInvader='destructor-ulysees';
 Object.assign(m,{alienSpawnX:120,alienSpawnY:123,alienSpawnX2:320,alienSpawnY2:150});
 m.setPaused(true);m.drainEvents();m.tick();
 assert.equal(m.alienTimer,225);assert.equal(m.alienSpawnY,280);assert.equal(m.alienSpawnY2,280);
 assert.deepEqual(m.nativeCrosshairDraw,[{x:160,y:320,frame:0},{x:360,y:320,frame:2}]);
 assert.deepEqual(m.drainEvents().map(x=>x.name),['SONAR']);
 m.tick();m.tick();assert.deepEqual(m.drainEvents(),[]);
 m.tick();assert.deepEqual(m.drainEvents().map(x=>x.name),['SONAR']);assert.equal(m.tickCount,0);
});
test('source preview draw for Bilaterus and non-ground pairs uses +40, not sprite midpoint',()=>{
 const m=make([13]);m.alienTimer=220;m.nextInvader='balrog-bilaterus';
 Object.assign(m,{alienSpawnX:120,alienSpawnY:123,alienSpawnX2:320,alienSpawnY2:150});
 assert.deepEqual(m.nativeCrosshairDraw,[{x:160,y:320,frame:0},{x:360,y:190,frame:2}]);
 m.nextInvader='bilaterus';assert.deepEqual(m.nativeCrosshairDraw,[{x:160,y:320,frame:0}]);
 m.alienTimer=226;assert.deepEqual(m.nativeCrosshairDraw,[]);
});
test('real model draws after native invasion phase, not as part of invasion timer update',()=>{
 const m=make([13]);m.alienTimer=226;m.nextInvader='bilaterus';m.alienSpawnY=123;
 m.tickNativeInvasionBoard();assert.equal(m.alienTimer,225);assert.equal(m.alienSpawnY,123);
 m.alienTimer=226;let before;
 m.tickProjectedWidgets=()=>{before=m.alienSpawnY;return [];};m.tick();
 assert.equal(before,123);assert.equal(m.alienSpawnY,280);
});
test('real bubble list is rendered without unrelated cosmetic random reconstruction',()=>{
 const m=make();m.nativeRuntime.bubbles=[{type:2,x:100.75,y:90.75,vy:2,shake:1},{type:0,x:210,y:401,vy:2,shake:0}];
 assert.deepEqual(nativeBubbleDraw(m.nativeBubbleOverlay),[{x:101,y:90,frame:2},{x:210,y:401,frame:0}]);
 const g=new Graphics(640,480),im=new Image(80,20);im.mNumCols=4;im.mNumRows=1;
 g.SetDrawMode(Graphics.DRAWMODE_NORMAL);drawNativeBubbleOverlay(g,m.nativeBubbleOverlay,im,Graphics.DRAWMODE_ADDITIVE);
 assert.equal(g.commands.length,2);assert.deepEqual(g.commands.map(c=>c.mode),[1,1]);assert.ok(g.commands.every(c=>c.image===im));
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);
});
test('snapshot persists independent clock, light, real bubbles and future sound timestamps',()=>{
 const m=make([13]);m.tick();m.setPaused(true);for(let i=0;i<12;i++)m.tick();
 m.runtimeSound('slurp','SLURP');m.nativeGroundSample('DIE');m.setPaused(false);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.equal(r.nativeSoundTick,13);assert.equal(r.tickCount,1);assert.equal(r.nativeRuntime.slurpAt,13);
 assert.deepEqual(captureRun(r),s);
 for(let i=0;i<50;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
});
test('clock snapshots reject invalid domains, float32 state, missing mode and future sound stamps',()=>{
 const m=make();m.tick();const s=captureRun(m);
 for(const change of [
  v=>delete v.state.nativeBoardClock,v=>v.state.nativeBoardClock.updateTick=0,v=>v.state.nativeBoardClock.updateTick=1.5,
  v=>v.state.nativeBoardClock.lighting.pop(),v=>v.state.nativeBoardClock.lighting[0]=641,
  v=>v.state.nativeBoardClock.lighting[0]=.1,v=>v.state.nativeRuntime.slurpAt=2,
  v=>v.rng.algorithm='native-mt-tank4-warp-experiment'
 ]){const b=JSON.parse(JSON.stringify(s));change(b);assert.throws(()=>restoreRun(b));}
});
test('older Warp experiment retains legacy paused clock and save behavior',()=>{
 const m=make([],101,true);m.feedDelay=36;m.setPaused(true);m.tick();
 assert.equal(m.tickCount,0);assert.equal(m.nativeSoundTick,0);assert.equal(m.feedDelay,36);assert.equal(m.nativeBoardClock,undefined);
 const s=captureRun(m);assert.deepEqual(captureRun(restoreRun(s)),s);
});
