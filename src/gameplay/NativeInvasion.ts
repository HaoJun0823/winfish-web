// SPDX-License-Identifier: AGPL-3.0-only
// Board.cpp::Update (ordinary Adventure Tank4), SpawnAlien, Draw
// preview side effect. Alien movement/damage/removal remain the previous
// Web projection. Board::Draw is represented once per active Board tick.
import type {Invader} from './AdventureConfig.js';
import type {NativeRunRandom} from './NativeRandom.js';
export interface NativeInvasionState {waves:number;flash:number;jokeShown:boolean;awoogaAt:number;sonarAt:number;rattleAt:number}
export type SpawnKind='weak-sylv'|'strong-sylv'|'balrog'|'gus'|'destructor'|'ulysees'|'psychosquid'|'bilaterus';
const pairs:Partial<Record<Invader,[SpawnKind,SpawnKind]>>={
 mixed:['weak-sylv','balrog'],'psycho-balrog':['psychosquid','balrog'],
 'destructor-ulysees':['destructor','ulysees'],'balrog-bilaterus':['balrog','bilaterus']
};
export interface InvasionBoard {
 level:number;paused:boolean;hasBlip:boolean;nextInvader:Invader;alienTimer:number;tickCount:number;soundTick?:number;
 alienSpawnX:number;alienSpawnY:number;alienSpawnX2:number;alienSpawnY2:number;
 nativeInvasion:NativeInvasionState;
 message:string;messageTicks:number;warnMessage?:(text:string)=>void;jokeMessage?:()=>void;
}
export function nativeInvasionSample(s:NativeInvasionState,tick:number,name:'AWOOGA'|'SONAR'|'RATTLE',sound:(name:string)=>void){
 const key=name==='AWOOGA'?'awoogaAt':name==='SONAR'?'sonarAt':'rattleAt';
 if(tick-s[key]<3)return;
 s[key]=tick;sound(name);
}
export function tickNativeInvasion(b:InvasionBoard,blocked:boolean,r:NativeRunRandom['native'],
 spawn:(k:SpawnKind,x:number,y:number)=>void,sound:(name:string)=>void,projectDraw=true):void{
 if(b.paused)return;
 const s=b.nativeInvasion;
 if(s.flash>0)s.flash--;
 if(!blocked&&b.nextInvader!=='none'){
 --b.alienTimer;
 if(b.alienTimer===275){
  const messages:Partial<Record<Invader,string>>={gus:'ALIEN SIGNATURE TYPE-G DETECTED',destructor:'ALIEN SIGNATURE TYPE-D DETECTED',ulysees:'ALIEN SIGNATURE TYPE-U DETECTED',psychosquid:'ALIEN SIGNATURE TYPE-P DETECTED',bilaterus:'ALIEN SIGNATURE TYPE-II DETECTED'};
  const text=messages[b.nextInvader]??(pairs[b.nextInvader]?'MULTIPLE ALIEN SIGNATURES DETECTED':'ENEMY APPROACHING');
  if(b.warnMessage)b.warnMessage(text);else{b.message=text;b.messageTicks=274;}nativeInvasionSample(s,b.soundTick??b.tickCount,'AWOOGA',sound);
  // Source unconditionally draws both pairs, including single invaders.
  b.alienSpawnX=r.seed.pick(450,'Board::Update/crosshair1X')+20;
  b.alienSpawnY=r.seed.pick(195,'Board::Update/crosshair1Y')+105;
  b.alienSpawnX2=r.seed.pick(450,'Board::Update/crosshair2X')+20;
  b.alienSpawnY2=r.seed.pick(195,'Board::Update/crosshair2Y')+105;
 }else if(b.alienTimer<1){
  s.flash=35;
  const pair=pairs[b.nextInvader];
  if(pair){spawn(pair[0],b.alienSpawnX,b.alienSpawnY);spawn(pair[1],b.alienSpawnX2,b.alienSpawnY2);}
  else if(b.nextInvader!=='cyrax')spawn(b.nextInvader as SpawnKind,b.alienSpawnX,b.alienSpawnY);
  // SpawnAlien, including all ctor and shadow draws, precedes this pick.
  const single=r.seed.pick(2,'Board::Update/nextInvasion')!==0;
  b.nextInvader=b.level===3?(single?'gus':'psycho-balrog'):(single?'bilaterus':'destructor-ulysees');
  s.waves++;b.alienTimer=3000;
 }else if(b.alienTimer===100&&b.level===4&&pairs[b.nextInvader]&&!s.jokeShown){
  if(b.jokeMessage)b.jokeMessage();else b.message='JUST KIDDING. ONLY TWO!';s.jokeShown=true;
 }
 }
 if(projectDraw)nativeInvasionDrawSideEffect(b,sound);
}
// Board::Draw has no mPause guard. The caller chooses the actual
// delivered draw projection, independent from invasion timer decrement.
export function nativeInvasionDrawSideEffect(b:InvasionBoard,sound:(name:string)=>void):void{
 if(b.hasBlip&&b.alienTimer>=1&&b.alienTimer<=225){
  b.alienSpawnY=280;
  if(b.nextInvader==='destructor-ulysees')b.alienSpawnY2=280;
  if(b.alienTimer===225)nativeInvasionSample(b.nativeInvasion,b.soundTick??b.tickCount,'SONAR',sound);
 }
}
export function nativeAlienInitialDraws(r:NativeRunRandom['native']){
 return {dir:r.seed.pick(2,'Alien::Alien/direction')===0?-1:1,
  state:r.seed.pick(10,'Alien::Alien/state')};
}
export function nativeBilaterusInitialDraws(r:NativeRunRandom['native']){
 const heads=[0,1].map(i=>({
  vx:r.seed.pick(2,`BilaterusHead::BilaterusHead/${i}/direction`)===0?-.1:0,
  state:r.seed.pick(10,`BilaterusHead::BilaterusHead/${i}/state`)
 }));
 // Current body follower has no velocity field for individual bones.
 // Consume the actual constructor draws but do not claim full bone motion.
 const bones=Array.from({length:6},(_,i)=>r.seed.pick(2,`BilaterusBone::BilaterusBone/${i}/direction`)===0?-.1:0);
 const swap=r.seed.pick(2,'Bilaterus::Bilaterus/changeHead')===0;
 return {heads,bones,swap};
}
