// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeBoardClockRandom} from '../../dist/gameplay/NativeRandom.js';
import {createNativeRuntime,spawnNativeBubble} from '../../dist/gameplay/NativeTank4Runtime.js';
import {nativePair} from '../../dist/gameplay/NativeTank4Start.js';
import {initialNativeBoardClock,nativeLightingDraw,nativeBubbleDraw} from '../../dist/gameplay/NativeBoardClock.js';
import {nativeInvasionDrawSideEffect} from '../../dist/gameplay/NativeInvasion.js';
const kinds=['none','weak-sylv','strong-sylv','balrog','gus','destructor','ulysees','psychosquid','bilaterus','mixed','psycho-balrog','destructor-ulysees','balrog-bilaterus'];
for(const c of JSON.parse(readFileSync(process.argv[2],'utf8'))){
 const m=new Tank1Model(makeNativeBoardClockRandom(1,1),4,c.blip?[13]:[],4),r=makeNativeBoardClockRandom(c.seed,c.globalSeed,c.order);
 m.random=r;m.nativeRuntime=createNativeRuntime([]);
 m.nativeShadows=[];m.nativeWarps=[];m.aliens=[];m.missiles=[];
 m.tickCount=0;m.feedDelay=36;m.alienTimer=225;m.nextInvader=kinds[c.kind];
 Object.assign(m,{alienSpawnX:200,alienSpawnY:123,alienSpawnX2:300,alienSpawnY2:150});
 m.nativeInvasion.sonarAt=-1000;m.drainEvents();
 // Isolate clock, light, ambient bubble, audio and Draw state only.
 // Do not simulate unrelated alien/fish/coin actions.
 m.tickNativeInvasionBoard=()=>{};m.tickProjectedWidgets=()=>[];
 m.checkNativeBoardGameOver=()=>false;
 let draws=[],sounds=[];
 for(const [stream,k] of ['seed','global'].entries())r.native[k].trace=d=>draws.push([stream,d.before,d.after,d.raw]);
 m.nativeBoardClock=initialNativeBoardClock(Array.from({length:3},()=>r.native.seed.pick(640)));
 for(let i=0;i<c.initial;i++){const [x,y]=nativePair(r.native,22,150,6,400);spawnNativeBubble(m.nativeRuntime,r.native,x,y,50);}
 // Scripted source Draw is explicitly delivered after the sound probes.
 // The production tick() uses a deterministic end-of-tick Draw projection;
 // suppress only that automatic preview for this independent fixture phase.
 const world=m.nativeInvasionWorld.bind(m);
 m.nativeInvasionWorld=()=>({...world(),hasBlip:false});
 function emit(tick){
  const s=m.nativeRuntime;
  sounds=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
  const before=sounds.slice();
  m.nativeInvasionWorld=world;
  nativeInvasionDrawSideEffect(world(),name=>m.sound(name));
  const drawSounds=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
  const paint=[...nativeLightingDraw(m.nativeBoardClock).map(q=>[1,q.x,q.y,0,1,q.alpha,+q.mirror]),[2,0,365,0,0,255,0],
   ...m.nativeCrosshairDraw.map(q=>[4,q.x,q.y,q.frame,1,255,0]),...nativeBubbleDraw(s.bubbles).map(q=>[3,q.x,q.y,q.frame,1,255,0])];
  m.nativeInvasionWorld=()=>({...world(),hasBlip:false});
  console.log(JSON.stringify({id:c.id,tick,bubbles:s.bubbles.map(b=>[b.type,b.x,b.y,b.vy,b.shake]),sounds:before,draws,
   timers:[s.slurpAt,s.chompAt,s.pointsAt,s.zapAt,s.zzamAt,s.ricochetAt,s.bubblesAt],
   clock:[m.nativeBoardClock.updateTick,m.tickCount,m.feedDelay,...m.nativeBoardClock.lighting],
   preview:[m.alienSpawnY,m.alienSpawnY2,m.nativeInvasion.sonarAt],drawSounds,paint}));
  draws=[];sounds=[];
 }
 emit(0);
 for(let tick=1;tick<=c.ticks;tick++){
  m.paused=c.pattern===0?false:c.pattern===1?tick%11<4:c.pattern===2?tick>=3&&tick<70:tick%2===0;
  m.tick();
  if(tick%17===0)spawnNativeBubble(m.nativeRuntime,r.native,200,85);
  if(tick%23===0)spawnNativeBubble(m.nativeRuntime,r.native,220,400);
  for(const [kind,period] of [['slurp',2],['chomp',3],['points',4],['splash',7],['zap',5]])if(tick%period===0){
    m.runtimeSound(kind,kind.toUpperCase());m.runtimeSound(kind,kind.toUpperCase());
  }
  emit(tick);
 }
}
