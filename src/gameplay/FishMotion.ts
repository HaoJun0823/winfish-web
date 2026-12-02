// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp::Update (433-530), Ultra.cpp::Init, FishUpdateAnimation.
export interface SwimmingPosition{x:number;y:number;vx:number;vy:number;speedMod:number;bought:number;}
export interface SwimBounds{left:number;right:number;top:number;bottom:number;}
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
/** Prepare the world position before animation and velocity integration.
 * The reference tests signed velocity, not its absolute value. */
export function prepareSwimmingPosition(f:SwimmingPosition,b:SwimBounds){
 if(f.bought){f.bought--;f.vy*=.9;}
 if(f.vx===0)f.y+=1/f.speedMod;
 else if(f.vx===1)f.y+=.75/f.speedMod;
 else if(f.vx===2)f.y+=.5/f.speedMod;
 else if(f.vx===3)f.y+=.25/f.speedMod;
 if(b.bottom<321)f.y-=.25;
 f.x=clamp(f.x,b.left,b.right);f.y=Math.min(f.y,b.bottom);
 if(!f.bought||f.vy<=0)f.y=Math.max(f.y,b.top);
 if(f.x>b.right-5&&f.vx>.1)f.vx-=.1;
 if(f.x<15&&f.vx<-.1)f.vx+=.1;
}
export function integrateSwimmingPosition(f:SwimmingPosition){
 f.x+=f.vx/f.speedMod;f.y+=f.vy/f.speedMod;
}
/** Native resets rather than subtracting the cycle length. A high-speed
 * step from 19 must return to 0, not 1. */
export function nextOrdinarySwim(swim:number,fast:boolean){
 const next=swim+(fast?2:1);return next>=20?0:next;
}
