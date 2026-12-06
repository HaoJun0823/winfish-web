// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeInvasionRandom,makeNativeWarpRandom,makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {Gus,Psychosquid,Sylv} from '../../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
import {Destructor,Ulysees,HomingMissile} from '../../dist/gameplay/Destructor.js';
import {activeEffects} from '../../dist/gameplay/ClassicEffects.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8'));
const kinds=['none','weak-sylv','strong-sylv','balrog','gus','destructor','ulysees','psychosquid','bilaterus','mixed','psycho-balrog','destructor-ulysees','balrog-bilaterus'];
function birth(a){
 if(a instanceof Bilaterus){
  const h=a.active,p=a.passive;
  return [8,h.x,h.y,h.kind,h.vx,h.vy,h.health,p.kind,p.vx,p.vy,p.health,a.spawn,...a.bones.flatMap(b=>[b.x,b.y])];
 }
 const k=a instanceof Gus?4:a instanceof Ulysees?6:a instanceof Destructor?5:a instanceof Psychosquid?7:a.balrog?3:a.strong?2:1;
 return [k,a.x,a.y,a.vx,a.vy,a.prev,a.health,a.speedMod,a.frame,a.spawn,a instanceof Psychosquid?a.idleMotion.state:-1];
}
const scheduled=process.argv.includes('--scheduled-draw'),unified=scheduled||process.argv.includes('--warp-queue'),make=scheduled?makeNativeHeldDrawRandom:unified?makeNativeWarpRandom:makeNativeInvasionRandom;
const hostFactory=scheduled?(await import('./native-physical-driver.mjs')).makePhysicalHost:null;
const resourcesFactory=scheduled?(await import('./native-command-resources.mjs')).makeCommandResources:null;
for(const [id,v] of cases.entries()){
 const m=new Tank1Model(make(1,1),v.level,v.blip?[13]:[],4),r=make(v.seed,v.globalSeed);
 if(unified){m.nativeShadows=[];delete m.breeders[0].nativeShadowId;if(m.blip)delete m.blip.nativeShadowId;}
 m.random=r;m.nextInvader=kinds[v.kind];m.alienTimer=v.timer;
 Object.assign(m,{alienSpawnX:v.x,alienSpawnY:v.y,alienSpawnX2:v.x2,alienSpawnY2:v.y2});m.drainEvents();
 const host=scheduled?hostFactory(m,{resources:resourcesFactory(),renderer:{width:640,height:480,render(){}}}):null;
 if(host){m.bindNativeDrawHost(true);m.messageTicks=0;} // same initial message timer as isolated native fixture
 let draws=[];r.native.seed.trace=d=>draws.push(d.raw);r.native.global.trace=d=>{throw Error('unexpected global draw');};
 const blocker=v.blocked===2?new Bilaterus(100,100,1):new Gus(100,100,1);
 for(let t=0;t<v.frames;t++){
  draws=[];m.paused=v.pause&&t%11===0;if(scheduled){m.nativeBoardClock.updateTick=t+1;if(!m.paused)m.tickCount++;}else m.tickCount=t+1;
  if(t===0){if(v.blocked===1||v.blocked===2)m.aliens=[blocker];if(v.blocked===3)m.missiles=[new HomingMissile(100,100,m.breeders[0])];}
  if(t===3){if(v.blocked===1||v.blocked===2)m.aliens=[];if(v.blocked===3)m.missiles=[];}
  const before=m.aliens.length,warpsBefore=m.nativeWarps?.length??0;
  if(!m.paused){if(m.messageTicks>0)m.messageTicks--;m.tickNativeInvasionBoard();}
  if(host&&(v.schedule===0||v.schedule===2||v.schedule===1&&(t+1)%3===0)){
   host.game.DrawFrame();if(v.schedule===2&&m.paused){host.game.DrawFrame();host.game.DrawFrame();}
  }
  const audio=[...(host?host.events.splice(0):[]),...m.drainEvents()].filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  const n=m.nativeInvasion;
  console.log(JSON.stringify({case:id,tick:t+1,state:[m.alienTimer,kinds.indexOf(m.nextInvader),m.alienSpawnX,m.alienSpawnY,m.alienSpawnX2,m.alienSpawnY2,n.waves,n.flash,+n.jokeShown,m.messageTicks],message:m.message,births:m.aliens.slice(before).map(birth),warps:unified?m.nativeWarps.slice(warpsBefore).map(a=>[a.x,a.y]):activeEffects(m,m.tickCount).warps.filter(a=>a.start===m.tickCount).map(a=>[a.x,a.y]),draws,sounds:audio}));
 }
 host?.close();
}
