// SPDX-License-Identifier: AGPL-3.0-only
// Native Alien.cpp: constructor, Update, Shot, UpdateAnimations.
// Raw velocity units, not screen displacement. No renderer or random globals.
export type OrdinaryAlienKind='sylv'|'balrog'|'gus'|'destructor'|'ulysees'|'psychosquid';
export interface AlienMotion{
 state:number;change:number;targetVX:number;targetVY:number;
 turn:number;swim:number;frame:number;right:boolean;
 transition:number;speed:number;
}
export interface MovingAlien extends AlienPosition{vx:number;vy:number;kind:OrdinaryAlienKind;healing:boolean;hit:number;age:number;launchFlash?:number;}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const int=(n:unknown,a:number,b:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=a&&n<=b;
const num=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=-12&&n<=12;
export const groundAlien=(k:OrdinaryAlienKind)=>k==='destructor'||k==='ulysees';
export function ordinaryAlienSpeed(k:OrdinaryAlienKind,healing=false){
 return k==='psychosquid'?(healing?2:.5):k==='ulysees'?3.5:k==='balrog'||k==='destructor'?1.2:1.6;
}
export function newAlienMotion(a:MovingAlien,state=5):AlienMotion{
 return {state,change:20,targetVX:0,targetVY:0,turn:0,swim:0,frame:1,right:a.vx>=0,transition:0,speed:ordinaryAlienSpeed(a.kind,a.healing)};
}
export function validateAlienMotion(raw:unknown,k:OrdinaryAlienKind):AlienMotion{
 const m=raw as AlienMotion;
 if(!m||!int(m.state,0,9)||!int(m.change,0,20)||!num(m.targetVX)||!num(m.targetVY)||
 !int(m.turn,k==='ulysees'?-20:-10,k==='ulysees'?20:10)||!int(m.swim,0,k==='ulysees'?79:50)||!int(m.frame,0,9)||
 typeof m.right!=='boolean'||!int(m.transition,0,k==='psychosquid'?10:0)||
 !(k==='psychosquid'?m.speed===.5||m.speed===2:m.speed===ordinaryAlienSpeed(k)))throw Error('Invalid alien movement state');
 return {state:m.state,change:m.change,targetVX:m.targetVX,targetVY:m.targetVY,turn:m.turn,swim:m.swim,frame:m.frame,right:m.right,transition:m.transition,speed:m.speed};
}
function approach(v:number,target:number){
 // Unlike the follower code, Alien::Update checks the downward branch first.
 if(v>target)v-=.1;if(v<target)v+=.1;return v;
}
export type AlienWanderState=Pick<AlienMotion,'state'|'change'|'targetVX'|'targetVY'>;
export function advanceAlienWander(a:{vx:number;vy:number},kind:OrdinaryAlienKind,m:AlienWanderState,rand:(n:number)=>number,special=0){
 if(groundAlien(kind)){
  if(m.state<=3)m.targetVX=m.state%2===0?-1:1;
 }else{
  if(m.state===0)m.targetVX=-1.5;else if(m.state===1)m.targetVX=1.5;
  else if(m.state===2)m.targetVY=-1.5;else if(m.state===3)m.targetVY=1.5;
  a.vy=approach(a.vy,m.targetVY);
 }
 a.vx=approach(a.vx,m.targetVX);
 if(!special&&++m.change>20){m.change=0;if(rand(10)===0)m.state=rand(4);}
}
export function wanderAlien(a:MovingAlien,m:AlienMotion,random:()=>number){
 advanceAlienWander(a,a.kind,m,n=>Math.floor(random()*n),m.transition||a.launchFlash||0);
}
// Alien::Shot's first low-health switch does not write mSpeedMod.
// The periodic switch does; both reset the counter and special timer.
export function psychosquidFormChange(healing:boolean,speed:number,rand:(n:number)=>number,timed:boolean){
 return {healing,transition:10,phase:rand(100),speed:timed?(healing?2:.5):speed};
}
export const psychosquidLowHealth=(health:number,healed:boolean)=>health>0&&health<100&&!healed;

export function chaseAlien(a:{vx:number;vy:number},dx:number,dy:number,snack=false){
 if(dx>0&&a.vx<1.8)a.vx+=.1;else if(dx<0&&a.vx>-1.8)a.vx-=.1;
 if(dy>0&&a.vy<(snack?3:1.8))a.vy+=snack?.3:.1;else if(dy<0&&a.vy>-1.8)a.vy-=.1;
}
export function applyAlienGravity(a:MovingAlien,m:AlienMotion){
 if(!groundAlien(a.kind))return;
 if((a.worldY??a.y)>=280){
  if(a.worldY!==undefined)a.worldY=280;else a.y=280;
  a.vy=0;
 }else a.vy+=m.speed*.4;
}
export function advanceUlyseesStep(a:{vx:number},frame:number,special:number){
 if(!special){
  const phase=frame%5;
  if(phase===1||phase===2){if(a.vx<0)a.vx-=.55;else if(a.vx>0)a.vx+=.55;}
  else if(phase===0||phase===4){if(a.vx<-.9)a.vx+=.8;else if(a.vx>.9)a.vx-=.8;}
 }else a.vx=clamp(a.vx,-.1,.1);
}
export function integrateAlien(a:MovingAlien,m:AlienMotion,spawnPush=a.age>=7&&a.age<=15?(a.vx<0?-3:3):0){
 if(a.kind==='ulysees')advanceUlyseesStep(a,m.frame,a.launchFlash??0);
 a.vx=clamp(a.vx,-12,12);a.vy=clamp(a.vy,-12,12);
 integrateSwimmerPosition(a,a.vx,a.vy,m.speed,spawnPush);
}
export interface AlienPosition{x:number;y:number;worldX?:number;worldY?:number;}
/** Alien.cpp::Update: clamp the floating position before integrating,
 * publish the integer widget coordinates, then retain the world position. */
export function integrateSwimmerPosition(a:AlienPosition,vx:number,vy:number,speed:number,spawnPush=0){
 const x=clamp(a.worldX??a.x,-10,490)+vx/speed+spawnPush;
 const y=clamp(a.worldY??a.y,85,290)+vy/speed;
 a.worldX=x;a.worldY=y;a.x=Math.trunc(x);a.y=Math.trunc(y);
}
/** Alien.cpp::UpdateAnimations adjusts mXD/mYD after Move. Do not change
 * the just-published widget position: correction affects the next tick. */
export function correctSwimmerPosition(a:AlienPosition,vx:number,vy:number,speed:number,factor:number){
 a.worldX=(a.worldX??a.x)+vx/speed*(factor-1);
 a.worldY=(a.worldY??a.y)+vy/speed*(factor-1);
}
export function swimmerContact(a:{x:number;y:number},f:{x:number;y:number;halfSize:number},mini=false){
 const half=mini?40:80,large=f.halfSize===80;
 return Math.abs(a.x+half-Math.trunc(f.x)-f.halfSize)<(large?70:mini?30:45)&&
 Math.abs(a.y+half-Math.trunc(f.y)-f.halfSize)<(large?85:mini?30:65);
}
export type AlienPoseState=Pick<AlienMotion,'turn'|'swim'|'frame'|'right'>;
/** Pure pose transition: no position, random source or game objects.
 * The returned displacement multiplier belongs to the motion adapter. */
export function advanceAlienPose(kind:OrdinaryAlienKind,vx:number,m:AlienPoseState,special=0,healing=false){
 if(vx!==0&&(vx>0)!==m.right)m.turn=(m.right?1:-1)*(kind==='ulysees'?20:10);
 if(vx!==0)m.right=vx>0;
 if(m.turn)m.turn-=Math.sign(m.turn);
 let factor=1;

 if(special){
  if(kind==='destructor')m.frame=special;
  else if(kind==='ulysees')m.frame=special>20?9-Math.trunc((special-20)/2):Math.trunc((special-1)/2);
  else if(kind==='psychosquid'&&healing)m.frame=10-special;
 }else if(m.turn){
  m.frame=kind==='ulysees'?9-Math.trunc(Math.abs(m.turn)/2):m.turn>0?9-m.turn:10+m.turn;
 }else if(kind==='ulysees'){
  m.swim=(m.swim+(Math.abs(vx)>8?2:1))%80;m.frame=Math.trunc(m.swim/8);
 }else if(kind==='destructor'||kind==='psychosquid'||Math.abs(vx)<=1.6){
  if(++m.swim>19)m.swim=0;m.frame=Math.trunc(m.swim/2);
 }else{
  if(++m.swim<7){factor=.75;m.frame=Math.trunc(m.swim/2);}
  else if(m.swim<11){factor=1.75;m.frame=Math.trunc(m.swim/2);}
  else if(m.swim<40){factor=1.5;m.frame=6;}
  else if(m.swim<=50){factor=1.5;m.frame=Math.trunc(Math.abs(m.swim-50)/2);}
  else{m.swim=0;m.frame=0;}
 }
 m.frame=clamp(m.frame,0,9);
 return factor;
}
export function advanceAlienAnimation(a:MovingAlien,m:AlienMotion){
 if(m.transition&&!--m.transition)m.swim=0;
 if(a.launchFlash&&!--a.launchFlash)m.swim=0;
 const factor=advanceAlienPose(a.kind,a.vx,m,a.kind==='psychosquid'?m.transition:a.launchFlash??0,a.healing);
 // A pose-only caller need not run a movement tick. Once the world
 // position exists, retain the correction there, after publishing Move.
 if(a.worldX!==undefined&&a.worldY!==undefined)
  correctSwimmerPosition(a,a.vx,a.vy,m.speed,factor);
 return factor;
}
export function ordinaryAlienCel(a:MovingAlien,m:AlienMotion){
 let row=m.turn?1:0,frame=m.frame,mirror=m.turn?m.turn>0:a.vx>=0;
 if(a.kind==='psychosquid'){
  if(m.transition){row=4;mirror=a.vx>=0;}else if(a.healing)row=m.turn?3:2;
 }else if(a.kind==='ulysees'&&a.launchFlash){row=2;mirror=a.vx>=0;}
 if(a.kind==='gus'&&a.hit){row=2;frame=Math.min(9,a.hit);mirror=a.vx>=0;}
 return {row,frame,mirror};
}
// Alien::Shot / BilaterusHead::TakeHit. Each mode supplies its own
// current weapon power. Boss reinforcement exceptions are explicit.
export function alienLaserDamage(kind:OrdinaryAlienKind|'bilaterus'|'cyrax',weapon:number,healing=false,boss=false){
 if(kind==='gus'&&!boss)return 0;
 if(kind==='psychosquid'&&healing)return boss?0:-weapon*3;
 return kind==='destructor'||kind==='ulysees'||kind==='bilaterus'?weapon*2+2:weapon*3;
}
export type HitImpulseKind='swimmer'|'psychosquid'|'ground';
// Same nine hit zones as Alien::Shot, with the original strict boundaries.
export function applyAlienHitImpulse(a:{vx:number;vy:number},kind:HitImpulseKind,speed:number,dx:number,dy:number,launching=false){
 if(kind==='ground'){
  if(!launching){if(dx<60)a.vx=speed*3;else if(dx>100)a.vx=-speed*3;}
  return;
 }
 const corner=speed*(kind==='psychosquid'?3.5:2.5),side=speed*(kind==='psychosquid'?4:3);
 if(dx<60){
  if(dy<60){a.vx=corner;a.vy=corner;}
  else if(dy<100)a.vx=side;
  else{a.vx=corner;a.vy=-corner;}
 }else if(dx<100&&dy<60)a.vy=side;
 else if(dx>100){
  if(dy>100){a.vx=-corner;a.vy=-corner;}
  else if(dy<60){a.vx=-corner;a.vy=corner;}
  else a.vx=-side;
 }else if(dy>100)a.vy=-side;
}
export function alienKnockback(a:MovingAlien,m:AlienMotion,dx:number,dy:number){
 applyAlienHitImpulse(a,groundAlien(a.kind)?'ground':a.kind==='psychosquid'?'psychosquid':'swimmer',m.speed,dx,dy,!!a.launchFlash);
}
