// SPDX-License-Identifier: AGPL-3.0-only
// Alien.cpp::FindNearestFood, ChaseBehavior and CheckCollision.
export interface AlienTargetPoint{x:number;y:number;halfSize:number;}
export function targetDistance(a:{x:number;y:number},p:AlienTargetPoint){
 const dx=Math.trunc(a.x)+80-(Math.trunc(p.x)+p.halfSize);
 const dy=Math.trunc(a.y)+80-(Math.trunc(p.y)+p.halfSize);
 return dx*dx+dy*dy;
}
export function selectAlienTarget<T>(a:{x:number;y:number},snacks:readonly T[],prey:readonly T[],point:(p:T)=>AlienTargetPoint){
 let target:T|undefined,score=100000000,foodFlag=false;
 for(const f of snacks){
  const d=targetDistance(a,point(f));
  if(d<score){score=d-2500;target=f;foodFlag=true;}
 }
 for(const f of prey){
  const d=targetDistance(a,point(f));
  // Preserve the reference mGusFoundFood behavior: the flag reflects
  // selection in the food-list pass, even if a closer fish replaces it.
  if(d<score){score=d;target=f;}
 }
 return {target,foodFlag,score};
}
export function gusFoodContact(a:{x:number;y:number;worldX?:number;worldY?:number},p:AlienTargetPoint){
 const x=(a.worldX??a.x)+80-Math.trunc(p.x),y=(a.worldY??a.y)+80-Math.trunc(p.y);
 return x> -25&&x<65&&y> -25&&y<65;
}
