// SPDX-License-Identifier: AGPL-3.0-only
// BilaterusBone::UpdateBone, BilaterusHead::UpdateHead, ChangeHead.
// Native raw velocities are retained for the entire virtual encounter.
import type {CombatPoint} from './CombatGeometry.js';
export interface BilaterusFollower {
 vx:number;vy:number;targetVX:number;targetVY:number;sample:number;
}
export interface BilaterusLeader {
 state:number;change:number;targetVX:number;targetVY:number;
 turn:number;swim:number;right:boolean;
}
type MovingPoint=CombatPoint&{vx:number;vy:number};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const num=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=-12&&x<=12;
const int=(x:unknown,lo:number,hi:number)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=lo&&x<=hi;
export function validateFollower(v:unknown):BilaterusFollower{
 const f=v as BilaterusFollower;
 if(!f||!num(f.vx)||!num(f.vy)||!num(f.targetVX)||!num(f.targetVY)||!int(f.sample,0,12))throw Error('Invalid Bilaterus follower');
 return {vx:f.vx,vy:f.vy,targetVX:f.targetVX,targetVY:f.targetVY,sample:f.sample};
}
export function validateLeader(v:unknown):BilaterusLeader{
 const a=v as BilaterusLeader;
 if(!a||!int(a.state,0,9)||!int(a.change,0,20)||!num(a.targetVX)||!num(a.targetVY)||
 !int(a.turn,-20,20)||!int(a.swim,0,19)||typeof a.right!=='boolean')throw Error('Invalid Bilaterus leader');
 return {state:a.state,change:a.change,targetVX:a.targetVX,targetVY:a.targetVY,turn:a.turn,swim:a.swim,right:a.right};
}
export const newFollower=(vx=0,vy=-.5):BilaterusFollower=>({vx,vy,targetVX:0,targetVY:0,sample:12});
export const newLeader=(vx:number):BilaterusLeader=>({state:vx<0?0:1,change:0,targetVX:0,targetVY:0,turn:0,swim:0,right:vx>=0});
// Two sequential comparisons match the C++ source, including its tiny
// overshoot/stall behavior for differences smaller than one increment.
function nativeApproach(v:number,target:number,step:number){
 if(v<target)v+=step;if(v>target)v-=step;return v;
}
export function advanceFollower(part:CombatPoint,f:BilaterusFollower,previous:MovingPoint,maxX:number){
 if(++f.sample>=12){f.sample=0;f.targetVX=previous.vx;f.targetVY=previous.vy;}
 f.vx=nativeApproach(f.vx,f.targetVX,.02);f.vy=nativeApproach(f.vy,f.targetVY,.02);
 part.x=clamp(part.x,previous.x-maxX,previous.x+maxX);
 part.y=clamp(part.y,previous.y-20,previous.y+20);
 // Native clamps before integrating. The Web save ranges are tighter;
 // clamp once more afterward rather than persisting an off-tank segment.
 part.x=clamp(clamp(part.x,10,540)+f.vx/.8,10,540);
 part.y=clamp(clamp(part.y,95,370)+f.vy/.8,95,370);
}
export function reverseFollowers(followers:BilaterusFollower[],leader:MovingPoint){
 followers.reverse();
 for(let i=0;i<followers.length;i++){
  const f=followers[i],previous=i?followers[i-1]:leader;
  // ChangeHead explicitly resets the first five horizontal velocities.
  if(i<5){f.targetVX=previous.vx;f.targetVY=previous.vy;f.vx=0;}
 }
}
export function wanderBilaterus(a:MovingPoint,l:BilaterusLeader,random:()=>number){
 if(l.state===0)l.targetVX=-1.5;
 else if(l.state===1)l.targetVX=1.5;
 else if(l.state===2)l.targetVY=-1.5;
 else if(l.state===3)l.targetVY=1.5;
 a.vx=nativeApproach(a.vx,l.targetVX,.1);a.vy=nativeApproach(a.vy,l.targetVY,.1);
 if(++l.change>20){l.change=0;if(random()<.2)l.state=Math.floor(random()*4);}
}
export function advanceLeaderAnimation(a:MovingPoint,l:BilaterusLeader){
 const right=a.vx===0?l.right:a.vx>0;
 if(right!==l.right&&!l.turn)l.turn=l.right?20:-20;
 l.right=right;
 if(l.turn)l.turn-=Math.sign(l.turn);
 if(!l.turn)l.swim=(l.swim+1)%20;
}
export function leaderCel(l:BilaterusLeader,kind:0|1){
 return l.turn?{row:kind===0?4:1,frame:9-Math.trunc(Math.abs(l.turn)/2),mirror:l.turn>0}:
 {row:kind===0?5:2,frame:kind===0?Math.floor(l.swim/2):Math.abs(l.swim-(l.swim<10?9:10)),mirror:l.right};
}
