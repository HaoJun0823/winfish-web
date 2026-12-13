// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {NativeMTRand,makeNativeInvasionRandom,makeNativeCoinRandom} from '../dist/gameplay/NativeRandom.js';
import {Gus,Psychosquid} from '../dist/gameplay/Level2Entities.js';
import {Destructor,Ulysees,HomingMissile} from '../dist/gameplay/Destructor.js';
import {Bilaterus} from '../dist/gameplay/Bilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {activeEffects} from '../dist/gameplay/ClassicEffects.js';
const make=(seed=17,level=3,pets=[])=>new Tank1Model(makeNativeInvasionRandom(seed,seed),level,pets,4);
const phase=m=>{m.tickCount++;if(!m.paused)m.tickNativeInvasionBoard();};
const points=m=>[m.alienSpawnX,m.alienSpawnY,m.alienSpawnX2,m.alienSpawnY2];
const names=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);

test('single-invader warning consumes all four Board seed coordinates in source order',()=>{
 for(const level of [3,4])for(const seed of [0,1,17,101,2026,4294967295]){
  const m=make(seed,level);m.alienTimer=276;
  const r=m.random.native,a=new NativeMTRand(r.seed.snapshot()),global=r.global.snapshot();
  const wanted=[a.pick(450)+20,a.pick(195)+105,a.pick(450)+20,a.pick(195)+105];
  phase(m);assert.equal(m.alienTimer,275);assert.deepEqual(points(m),wanted);
  assert.equal(m.messageTicks,274);
  assert.equal(m.message,level===3?'ALIEN SIGNATURE TYPE-G DETECTED':'ALIEN SIGNATURE TYPE-II DETECTED');
  assert.deepEqual(names(m),['AWOOGA']);assert.deepEqual(r.seed.snapshot(),a.snapshot());
  assert.deepEqual(r.global.snapshot(),global);
 }
});
test('Blip source Draw side effect changes actual primary spawn Y, with secondary only for type 11',()=>{
 for(const [level,kind] of [[3,'gus'],[3,'psycho-balrog'],[4,'bilaterus'],[4,'destructor-ulysees']]){
  const m=make(17,level,[13]);m.nextInvader=kind;m.alienTimer=227;
  Object.assign(m,{alienSpawnX:180,alienSpawnY:150,alienSpawnX2:360,alienSpawnY2:170});
  const s=m.random.native.seed.snapshot();phase(m);assert.equal(m.alienSpawnY,150);
  phase(m);assert.equal(m.alienTimer,225);assert.equal(m.alienSpawnY,280);
  assert.equal(m.alienSpawnY2,kind==='destructor-ulysees'?280:170);
  assert.deepEqual(names(m),['SONAR']);assert.deepEqual(m.random.native.seed.snapshot(),s);
  assert.equal(m.blipInvasionPreviews[0].y,280);
  m.aliens=[new Gus(100,100,1)];phase(m);phase(m);assert.deepEqual(names(m),[]);
  phase(m);assert.deepEqual(names(m),['SONAR']);assert.equal(m.alienTimer,225);
 }
});
test('single ordinary alien constructor and shadow draws precede next-invasion choice',()=>{
 for(const seed of [0,1,17,101,2026,4294967295]){
  const m=make(seed),r=m.random.native,a=new NativeMTRand(r.seed.snapshot());
  const dir=a.pick(2)?1:-1;a.pick(10);a.pick(5);const next=a.pick(2)?'gus':'psycho-balrog';
  m.alienTimer=1;Object.assign(m,{alienSpawnX:200,alienSpawnY:160});
  phase(m);const v=m.aliens[0];assert.ok(v instanceof Gus);
  assert.deepEqual([v.x,v.y,v.vx,v.prev,v.health,v.speedMod,v.frame,v.spawn],[200,160,3*dir,dir,100,1.6,1,15]);
  assert.equal(m.nextInvader,next);assert.equal(m.alienTimer,3000);assert.equal(m.nativeInvasion.waves,1);assert.equal(m.nativeInvasion.flash,35);
  assert.deepEqual(r.seed.snapshot(),a.snapshot());assert.deepEqual(names(m),['GUFFAW']);
  assert.deepEqual(activeEffects(m,m.tickCount).warps.map(w=>[w.x,w.y]),[[230,120]]);
 }
});
test('paired invasion recursively spawns Psychosquid then Balrog with independent states and shadows',()=>{
 const m=make(),r=m.random.native,a=new NativeMTRand(r.seed.snapshot());
 const d1=a.pick(2)?1:-1,state=a.pick(10);a.pick(5);const d2=a.pick(2)?1:-1;a.pick(10);a.pick(5);const next=a.pick(2)?'gus':'psycho-balrog';
 m.nextInvader='psycho-balrog';m.alienTimer=1;Object.assign(m,{alienSpawnX:200,alienSpawnY:160,alienSpawnX2:350,alienSpawnY2:190});
 phase(m);const [p,b]=m.aliens;
 assert.ok(p instanceof Psychosquid);assert.equal(p.idleMotion.state,state);assert.equal(p.vx,d1*3);
 assert.equal(b.balrog,true);assert.deepEqual([b.x,b.y,b.vx],[350,190,d2*3]);
 assert.equal(m.nextInvader,next);assert.deepEqual(r.seed.snapshot(),a.snapshot());
 assert.deepEqual(names(m),['ROAR3','ROAR']);
 assert.deepEqual(activeEffects(m,m.tickCount).warps.map(w=>[w.x,w.y]),[[230,120],[380,150]]);
});
test('Bilaterus initializes two independent heads, six bone draws and optional native head swap, no shadow',()=>{
 const seen=new Set();
 for(let seed=0;seed<32;seed++){
  const m=make(seed,4),r=m.random.native,a=new NativeMTRand(r.seed.snapshot());
  const h1=a.pick(2)?0:-.1;a.pick(10);const h2=a.pick(2)?0:-.1;a.pick(10);
  for(let i=0;i<6;i++)a.pick(2);
  const swap=a.pick(2)===0;seen.add(swap);const next=a.pick(2)?'bilaterus':'destructor-ulysees';
  m.alienTimer=1;Object.assign(m,{alienSpawnX:210,alienSpawnY:170});
  phase(m);const b=m.aliens[0];assert.ok(b instanceof Bilaterus);
  assert.deepEqual([b.active.kind,b.active.vx,b.active.vy,b.passive.kind,b.passive.vx,b.passive.vy],[swap?1:0,swap?1.5:h1,-.5,swap?0:1,swap?1.5:h2,-.5]);
  assert.deepEqual(b.bones,Array.from({length:6},()=>({x:210,y:170})));
  assert.equal(b.vx,b.active.vx);assert.equal(b.vy,b.active.vy);assert.equal(m.nextInvader,next);
  assert.deepEqual(r.seed.snapshot(),a.snapshot());assert.deepEqual(names(m),['RATTLE']);
  assert.deepEqual(activeEffects(m,m.tickCount).warps.map(w=>[w.x,w.y]),[[200,100]]);
 }
 assert.equal(seen.size,2);
});
test('ground pair fixes constructor Y=280; original two spawn sounds, timer starts at spawn',()=>{
 const m=make(17,4);m.nextInvader='destructor-ulysees';m.alienTimer=1;
 Object.assign(m,{alienSpawnX:200,alienSpawnY:105,alienSpawnX2:400,alienSpawnY2:299});
 phase(m);const [d,u]=m.aliens;assert.ok(d instanceof Destructor&&!(d instanceof Ulysees));assert.ok(u instanceof Ulysees);
 assert.deepEqual([d.x,d.y,d.health,d.speedMod,u.x,u.y,u.health,u.speedMod],[200,280,150,1.2,400,280,220,3.5]);
 assert.deepEqual(names(m),['INTERFER','ROAR2']);assert.equal(m.alienTimer,3000);
 phase(m);assert.equal(m.alienTimer,3000);assert.equal(m.nativeInvasion.flash,34);
 m.alienTimer=1234;m.removeAlien(d);m.removeAlien(u);assert.equal(m.alienTimer,1234);assert.equal(m.feedDelay,36);
 const missile=new HomingMissile(100,100,m.breeders[0]);m.missiles=[missile];
 phase(m);assert.equal(m.alienTimer,1234);missile.removed=true;m.clearMissiles();phase(m);assert.equal(m.alienTimer,1233);
});
test('Tank4-4 one-time two-alien message and paused phase leave expected state',()=>{
 const m=make(17,4);m.nextInvader='destructor-ulysees';m.alienTimer=101;m.messageTicks=99;
 phase(m);assert.equal(m.message,'JUST KIDDING. ONLY TWO!');assert.equal(m.messageTicks,99);assert.equal(m.nativeInvasion.jokeShown,true);
 m.message='other';m.alienTimer=101;phase(m);assert.equal(m.message,'other');
 const before=m.alienTimer,s=m.random.native.seed.snapshot();m.nativeInvasion.flash=35;m.paused=true;phase(m);
 assert.equal(m.alienTimer,before);assert.equal(m.nativeInvasion.flash,35);assert.deepEqual(m.random.native.seed.snapshot(),s);
});
test('actual Board tick spawns before sibling alien update; existing gameover boundary still applies',()=>{
 const m=make();m.alienTimer=1;m.tick();
 assert.equal(m.nativeInvasion.waves,1);assert.ok(m.aliens[0] instanceof Gus);assert.equal(m.aliens[0].age,1);assert.equal(m.aliens[0].spawn,14);
 const dead=make();dead.alienTimer=1;dead.breeders=[];dead.tick();
 assert.equal(dead.waiting,'gameover');assert.equal(dead.aliens.length,1);assert.equal(dead.aliens[0].age,0);
});
test('snapshots restore preview and spawned objects across warning and battle boundary',()=>{
 for(const [level,kind] of [[3,'psycho-balrog'],[4,'bilaterus'],[4,'destructor-ulysees']]){
  const m=make(17,level,[13]);m.nextInvader=kind;m.alienTimer=276;m.tick();
  const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-invasion-experiment');
  const restored=restoreRun(JSON.parse(JSON.stringify(s)));
  // Compare the actual Board phase across every warning and spawn tick,
  // then real sibling updates, without forcing a long combat run.
  for(let i=0;i<275;i++){phase(m);phase(restored);}
  assert.deepEqual(captureRun(restored),captureRun(m));
  for(let i=0;i<10;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
  for(const mutate of [
   s=>{delete s.state.nativeInvasion;},s=>{s.state.nativeInvasion.flash=36;},s=>{s.state.nativeInvasion.sonarAt=s.state.tickCount+1;}
  ]){const bad=JSON.parse(JSON.stringify(s));mutate(bad);assert.throws(()=>restoreRun(bad));}
 }
});
test('prior Coin experiment retains its existing two-coordinate single warning and save format',()=>{
 const m=new Tank1Model(makeNativeCoinRandom(17,17),3,[],4);m.alienTimer=276;
 const draws=[];m.random.native.seed.trace=d=>draws.push(d);m.tick();
 assert.equal(m.nativeInvasion,undefined);assert.equal(m.alienTimer,275);
 assert.equal(draws.filter(d=>d.site==='model.rand').length,2);
 const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-coin-experiment');assert.equal(s.state.nativeInvasion,undefined);
});
