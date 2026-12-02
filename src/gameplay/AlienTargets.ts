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

export function groundLaunchTargets<T>(origin:{x:number;y:number},items:readonly T[],point:(f:T)=>AlienTargetPoint,limit:number){
 return items.map(f=>({f,dist:targetDistance(origin,point(f))})).filter(p=>p.dist>0)
  .sort((a,b)=>b.dist-a.dist).slice(0,limit).map(p=>p.f);
}
export function groundLaunchOffset(energy:boolean,right:boolean,i:number){
 return {x:energy?(right?70+i*8:10-i*8):(right?90+i*15:-10-i*15),
  y:energy?-24+i*8:-35+i*5};
}
export interface GroundLaunchState{timer:number;reload:number;special:number;}
/** Evaluate before Move/animation. An empty eligible target list still
 * resets an expired reload, but Ulysees cancels an empty preparation. */
export function advanceGroundLaunch(s:GroundLaunchState,energy:boolean,hasFish:boolean,turn:number,count:number,rand:(n:number)=>number){
 if(!hasFish)return false;
 if(++s.timer>s.reload){s.timer=0;s.reload=150+rand(50);if(count&&!energy)s.special=10;return count>0;}
 if(energy&&s.timer===s.reload-15){if(turn)s.timer-=2;else if(!count)s.timer=0;else s.special=40;}
 return false;
}
