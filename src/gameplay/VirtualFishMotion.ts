import {ultraFeedingContact} from './FishMotion.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Native feeding rectangles and movement-state subsets from WinFish C++.
// Web velocities remain pixel displacements, not C++ raw velocity units.
import {steerFeedingFish} from './FishSteering.js';
import type {VirtualSpecies,VirtualFood,VirtualFish} from './VirtualTank.js';
export interface SwimState{state:number;change:number;steer:number;right:boolean;lift?:number;}
export interface MovingFish{vx:number;vy:number;hunger:number;motion?:SwimState;}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const approach=(x:number,to:number,step:number)=>x<to?Math.min(to,x+step):Math.max(to,x-step);
export function validateSwimState(v:unknown):SwimState{
 const a=v as SwimState,int=(n:unknown,hi:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=hi;
 if(!a||typeof a!=='object'||Array.isArray(a)||!int(a.state,9)||!int(a.change,21)||!int(a.steer,40)||typeof a.right!=='boolean'||a.lift!==undefined&&!int(a.lift,50))throw Error('Invalid fish movement state');
 return {state:a.state,change:a.change,steer:a.steer,right:a.right,...(a.lift!==undefined?{lift:a.lift}:{})};
}
export function motionState(f:MovingFish):SwimState{
 return f.motion??={state:f.vx<0?2:1,change:0,steer:0,right:f.vx>=0};
}
export function advanceSwimState(f:MovingFish,random:()=>number,bottom=false,grubber=false){
 const m=motionState(f);m.steer=Math.min(40,m.steer+1);
 if(++m.change>=21){
  m.change=0;
  if(random()<.1)m.state=bottom?Math.floor(random()*(grubber?8:9)):1+Math.floor(random()*9);
 }
 return m;
}
export function feedingBounds(species:VirtualSpecies,food:VirtualFood,dx:number,dy:number,exotic=false,size=0):0|1|2{
 const within=(l:number,r:number,t:number,b:number)=>dx>l&&dx<r&&dy>t&&dy<b;
 // Source ExoticFoodCollision has missing lower bounds in two snack
 // comparisons. Retain finite two-sided bounds instead of remote eating.
 if(exotic){
  const offset=['guppy','oscar','ultra'].includes(species)||species==='gekko'&&food.diet!=='pellet'?20:0;
  const live=['guppy','oscar','ultra'].includes(food.diet),half=food.diet==='ultra'?80:40;
  const x=live?half:15,y=live?half:20;
  const yy=dy-offset;
  return Math.abs(dx)<x&&Math.abs(yy)<y?1:Math.abs(dx)<x+20&&Math.abs(yy)<y+20?2:0;
 }
 switch(species){
  case 'guppy':return within(-15,15,-15,20)?1:within(-30,30,-20,25)?2:0;
  case 'breeder':return within(-20,20,-20,15)?1:within(-35,35,-25,20)?2:0;
  case 'oscar':return within(-30,30,-13,23)?1:within(-47,47,-25,35)?2:0;
  case 'ultra':return ultraFeedingContact(dx,dy);
  case 'penta':return within(-20,20,-30,20)?1:0;
  case 'grubber':return within(-40,40,-30,30)?1:within(-40,40,-120,60)?2:0;
  case 'gekko':return within(-18,18,-18,18)?1:within(-40,40,-30,42)?2:0;
  case 'sylvester':{const r=food.diet==='ultra'?70:30,offset=size>=2?-30:0;return Math.abs(dx)<r&&Math.abs(dy-offset)<r?1:0;}
  default:return within(-30,30,-30,30)?1:0;
 }
}
export function steerVirtualFeeding(f:MovingFish,species:VirtualSpecies,dx:number,dy:number,food?:VirtualFood,size=0){
 const m=motionState(f),bottom=species==='penta'||species==='grubber';
 if(m.steer<(bottom?5:3))return;
 m.steer=0;
 // C++ speed divisors differ by species; using the shared raw formulas
 // in the Web's existing roughly 2:1 velocity space avoids save migration.
 const v={vx:f.vx*2,vy:f.vy*2,hunger:f.hunger},very=f.hunger<=300;
 if(bottom){
  const far=Math.abs(dx)>(species==='penta'?10:12),sign=Math.sign(dx);
  const cap=species==='penta'?(far?(very?6:4.5):(very?2.5:1.5)):(far?(very?4:2.5):(very?2.5:1.5));
  const inc=species==='penta'?(far?(very?2.5:1.8):(very?1.2:1)):(far?(very?1.5:.8):(very?.8:.6));
  if(sign*v.vx<cap)v.vx+=sign*inc;
 }else if(species==='guppy'||species==='breeder'||species==='oscar'||species==='ultra'){
  steerFeedingFish(v,species==='breeder'?'guppy':species,dx,dy-(species==='breeder'?5:species==='oscar'?10:species==='ultra'?20:0));
 }else{
  // BallFish/SylvesterFish share the short horizontal thresholds, but
  // Sylvester targets the native prey top-left +36, and a large Sylvester
  // uses a mouth center 30px above its sprite center.
  if(species==='sylvester'){
   const half=food?.diet==='ultra'?80:food&&['guppy','oscar'].includes(food.diet)?40:20;
   dx+=36-half;dy+=36-half+(size>=2?30:0);
  }
  const x=Math.sign(dx),y=Math.sign(dy),cap=very?4:3;
  if(x*v.vx<cap)v.vx+=x*(Math.abs(dx)>4?(very?1.3:1):Math.abs(dx)>2?(very?.2:.1):.05);
  if(y*v.vy<cap)v.vy+=y*(very?1.3:1);
 }
 f.vx=clamp(v.vx/2,-6,6);if(!bottom)f.vy=clamp(v.vy/2,-6,6);
}
export function wanderVirtualFish(f:MovingFish,species:VirtualSpecies,x:number,y:number){
 const m=motionState(f),bottom=species==='penta'||species==='grubber';
 if(bottom){
  const targets=species==='penta'?[0,-.5,.5,-1,1,0,0,-2.5,2.5]:[-.5,.5,-1,1,0,0,-2.5,2.5];
  f.vx=approach(f.vx,targets[m.state%targets.length]/2,.05);return;
 }
 // Native guppy state family (hover, left/right, descend, surface patrol).
 // Other swimming species currently share this subset rather than claiming
 // to duplicate their complete specialized C++ movement classes.
 if(m.state<=2){
  f.vy=m.state===0?0:-.5;
  if(m.steer>=40){m.steer=0;f.vx=approach(f.vx,m.state===0?0:m.state===1?.5:-.5,m.state===0?.25:.5);}
 }else if(m.state<=4){
  if(y>240){m.state=0;f.vy=0;}
  else if(m.steer>=40){m.steer=0;f.vx=approach(f.vx,m.state===3?-.5:.5,.5);f.vy=approach(f.vy,1.5,.5);}
 }else{
  f.vy=y>=115?-.25:-.05;
  if(m.steer>=40){
   m.steer=0;if(x>250)m.right=false;else if(x<175)m.right=true;
   f.vx=approach(f.vx,m.right?1.5:-1.5,.5);
  }
 }
}
export function integrateBottomFish(f:MovingFish&{x:number;y:number},species:'penta'|'grubber',speed=1){
 const floor=species==='penta'?359:355,max=species==='penta'?550:560;
 f.x=clamp(f.x+f.vx*speed,10,max);
 if(f.x===10&&f.vx<0||f.x===max&&f.vx>0)f.vx=0;
 if(f.y<floor||f.vy<0)f.vy=Math.min(6,f.vy+.16);else f.vy=0;
 f.y=clamp(f.y+f.vy*speed,95,floor);
 if(f.y===floor&&f.vy>0||f.y===95&&f.vy<0)f.vy=0;
}

export function beginFishLift(f:MovingFish,vy:number){
 motionState(f).lift=50;f.vy=vy;
}
export function finishFishLift(f:MovingFish,previousYVelocity:number){
 const m=f.motion;if(!m?.lift)return;
 f.vy=previousYVelocity*.9;
 if(--m.lift===0)delete m.lift;
}

/** Keep the legacy 80px cell origin for Ball Fish; its real sprite is
 * centered at +15,+15. A native 160px Sylvester has separate bounds. */
export function ownedFishBounds(f:Pick<VirtualFish,'species'|'size'>){
 if(f.species==='ball')return {left:0,right:525,top:90,bottom:345};
 if(f.species==='sylvester')return f.size>=2?{left:0,right:480,top:75,bottom:310}:{left:10,right:540,top:105,bottom:360};
 const size=f.species==='ultra'?160:80;
 return {left:10,right:630-size,top:90,bottom:450-size};
}
