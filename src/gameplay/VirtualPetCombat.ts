import {selectStanleyIntercept} from './StanleyMotion.js';
// SPDX-License-Identifier: AGPL-3.0-only
// FishTypePet.cpp::HungryBehavior / CollideWithFood / DamageAlien,
// OtherTypePet.cpp::ChaseEntity / CollideWithObject.
import type {VirtualAlien,VirtualCombatData,VirtualProjectile} from './VirtualCombat.js';
import type {VirtualPetRuntime} from './VirtualPetState.js';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function contactPetDamage(id:number,a:VirtualAlien,x:number,y:number):number{
 if(a.healing||a.age<15)return 0;
 const bil=a.kind==='bilaterus',half=bil?40:80,dx=x+40-a.x-half,dy=y+40-a.y-half;
 if(id===2||id===17){
  if(Math.abs(dx)>=20||Math.abs(dy)>=20)return 0;
  const armor=a.kind==='destructor'||a.kind==='gus';
  return id===2?(armor?.25:1):(armor?.5:3);
 }
 if(id===7){
  if(bil?Math.abs(dx)>=10||Math.abs(dy)>=10:
   !(x+40>a.x+30&&x+40<a.x+140&&y+40>a.y+10&&y+40<a.y+150))return 0;
  return a.kind==='destructor'?.25:a.kind==='ulysees'||a.kind==='gus'?.5:2;
 }
 return 0;
}
// FishTypePet::CollideWithFood, PET_GASH non-battle branch.
// A preparation contact in list order may precede a later actual bite.
// The ordinary temporary-prey protection timer is not a Gash gate.
export function gashPreyContact<T extends {x:number;y:number}>(prey:readonly T[],x:number,y:number,preparing:boolean){
 for(const target of prey){
  const dx=Math.abs(x-target.x),dy=Math.abs(y-target.y);
  if(dx<20&&dy<20)return {target,kind:'bite' as const};
  if(!preparing&&dx<30&&dy<30)return {target,kind:'prepare' as const};
 }
 return undefined;
}
export function moveCombatPet(st:VirtualPetRuntime,id:number,x:number,y:number,right:boolean,tx:number,ty:number,away=false){
 const ground=id===7||id===14,cap=id===2?10:id===17?9:ground?5:8,verticalCap=away?8:4;
 let vx=st.vx??(right?.5:-.5),vy=st.vy??0;
 const dx=tx-x-40,dy=ty-y-40;
 st.chaseTicks=(st.chaseTicks??4)+1;
 if(st.chaseTicks>=5){
  st.chaseTicks=0;
  const sx=away?(tx>290?-1:tx<330?1:0):Math.sign(dx);
  const sy=away?(ty>260?-1:ty<300?1:0):Math.sign(dy);
  if(sx&&sx*vx<cap)vx+=sx*(ground?1.8:away?2:2.5);
  if(!ground&&sy&&sy*vy<verticalCap)vy+=sy*(away?2:1.5);
 }
 // Retain Web speeds and bounds; raw native velocities drive acceleration.
 const scale=ground?.65:away?.4:.65;
 vx=clamp(vx,-cap,cap);vy=ground?0:clamp(vy,-verticalCap,verticalCap);
 const nx=clamp(x+vx*scale,10,550),ny=ground?(id===7?365:355):clamp(y+vy*scale,65,370);
 if(nx!==x+vx*scale)vx=0;if(!ground&&ny!==y+vy*scale)vy=0;
 st.x=nx;st.y=ny;st.right=vx===0?right:vx>0;st.vx=vx;st.vy=vy;
 return [nx,ny] as const;
}
export {chaseShelter} from './WadsworthRules.js';
// Stanley chooses the most threatened target, prioritizing energy balls over
// classic missiles, not simply the first missile in array order.
export function chooseStanleyIntercept(c:VirtualCombatData,food:readonly {preyId?:number;x:number;y:number}[]):VirtualProjectile|undefined{
 return selectStanleyIntercept(c.projectiles,p=>{
  if(p.age<5||p.intercept)return undefined;
  const target=food.find(f=>p.targetId!==undefined&&f.preyId===p.targetId);
  if(!target)return undefined;
  return {rank:p.kind==='energy'?(p.reflected?2:1):0,distance:(p.x-target.x)**2+(p.y-target.y)**2};
 });
}
