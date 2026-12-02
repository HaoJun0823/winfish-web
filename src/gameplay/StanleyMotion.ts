// SPDX-License-Identifier: AGPL-3.0-only
// Missle.cpp::ChaseTarget, CheckCollision, Update, UpdateAnimations;
// FishTypePet.cpp::StanleyFunction. No board references or random globals.
import {missileSteer} from './CombatGeometry.js';
export interface StanleyFlight{
 x:number;y:number;vx:number;vy:number;age:number;variant:number;bounced?:true;spin?:number;
}
export interface StanleyTarget{x:number;y:number;size:80|160;}
export interface StanleyInterceptPose{x:number;y:number;age:number;duration:number;variant:number;}
export function advanceStanleyFlight(b:StanleyFlight,target?:StanleyTarget){
 let hit=false;
 if(++b.age>=600||!target&&!b.bounced)return {alive:false,hit};
 if(!b.bounced&&target){
  const {x,y,size:w}=target,large=w===160,inset=large?20:10,offset=large?0:15;
  b.vx=missileSteer(b.vx,x+w/2-b.x-offset,false,large);
  b.vy=missileSteer(b.vy,y+w/2-b.y-offset,true,large);
  if(b.x>x+inset&&b.x<x+w-inset&&b.y>y+inset&&b.y<y+w-inset){
   b.bounced=true;b.vx=-b.vx;b.vy=-b.vy;hit=true;
  }
 }
 if(b.bounced)b.vy+=.2;
 const speed=b.bounced?1.5:.4;
 b.x+=b.vx/speed;b.y+=b.vy/speed;
 const step=b.bounced?1:2;
 b.spin=((b.spin??((b.age-1)%20))+(b.vx<0?step:-step)+20)%20;
 // Preserve the bounded Web version of the native top-left removal area.
 return {alive:b.x>=5&&b.x<=605&&b.y>=70&&b.y<=405,hit};
}
export function stanleyFrame(b:{age:number;spin?:number}){
 return Math.floor((b.spin??b.age%20)/2);
}
export function interceptionDuration(x:number,y:number,tx:number,ty:number){
 return Math.max(1,Math.min(60,Math.floor(Math.hypot(tx-x,ty-y)/16)));
}
export function interceptBallPosition(t:StanleyInterceptPose,x:number,y:number){
 const q=Math.min(1,t.age/t.duration),ix=t.x+(x-t.x)*q,iy=t.y+(y-t.y)*q;
 const dx=x-ix,dy=y-iy,len=Math.hypot(dx,dy);
 if(len<=50)return {x,y};
 return {x:ix+dx/len*50-Math.trunc(dy/len*3),y:iy+dy/len*50};
}
/** Reflected energy > incoming energy > classic missile, then nearest
 * to the missile's threatened target. Keep list order on exact ties. */
export function selectStanleyIntercept<T>(items:readonly T[],describe:(item:T)=>{rank:number;distance:number}|undefined):T|undefined{
 let best:T|undefined,rank=-1,distance=Infinity;
 for(const item of items){
  const p=describe(item);
  if(!p)continue;
  if(p.rank>rank||p.rank===rank&&p.distance<distance){best=item;rank=p.rank;distance=p.distance;}
 }
 return best;
}
