// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Destructor/Ulysees and targeted Missle (classic/energy).
// Caller projects native pointer-set order onto a fixed Web fish order.
import type {NativeRunRandom} from './NativeRandom.js';
import {missileFrame} from './CombatGeometry.js';
import type {NativeGusMotion,GusState} from './NativeGus.js';
export interface GroundState extends GusState{
 nativeGround?:NativeGusMotion;launchTimer:number;reload:number;launchFlash:number;
}
export interface GroundTarget<T>{ref:T;x:number;y:number;halfSize:number;delay:number;attached:boolean;eligible:boolean}
export interface GroundWorld<T>{
 paused:boolean;seed:(n:number,site:string)=>number;hasFish:()=>boolean;targets:()=>GroundTarget<T>[];
 launch:(x:number,y:number,target:T,energy:boolean)=>void;sample:(name:'MISSLE'|'UNLEASH')=>void;die:()=>void;
}
export function findGroundTarget<T>(x:number,y:number,targets:GroundTarget<T>[]):GroundTarget<T>|undefined{
 let best=0,result:GroundTarget<T>|undefined;
 for(const f of targets){
  if(!f.eligible||f.delay>0||f.attached)continue;
  const dx=x+80-Math.trunc(f.x)-f.halfSize,dy=y+80-Math.trunc(f.y)-f.halfSize,d=dx*dx+dy*dy;
  if(d>best){best=d;result=f;}
 }
 return result;
}
export function tickNativeGround<T>(a:GroundState,uly:boolean,w:GroundWorld<T>){
 if(w.paused)return;
 const n=a.nativeGround!;a.age++;a.swim??=0;a.worldX??=Math.trunc(a.x);a.worldY??=Math.trunc(a.y);
 let push=0;
 if(a.spawn!==0){
  if(a.spawn<=10)push=a.vx>=0?3:-3;
  if(--a.spawn>8)return;
 }
 if(n.movementState===0||n.movementState===2)n.targetVX=-1;
 else if(n.movementState===1||n.movementState===3)n.targetVX=1;
 if(a.vx>n.targetVX)a.vx-=.1;if(a.vx<n.targetVX)a.vx+=.1;
 n.steerCounter++;
 if(a.launchFlash===0&&++n.movementChange>20){
  n.movementChange=0;
  if(w.seed(10,'Alien::Update/wanderChance')===0)n.movementState=w.seed(4,'Alien::Update/wanderState');
 }
 a.x=Math.max(-10,Math.min(490,a.x));a.y=Math.max(85,Math.min(290,a.y));
 if(uly){
  if(a.launchFlash<1){
   const phase=a.frame%5;
   if(phase===1||phase===2){if(a.vx<0)a.vx-=.55;else if(a.vx>0)a.vx+=.55;}
   else if(phase===0||phase>=4){if(a.vx<-.9)a.vx+=.8;else if(a.vx>.9)a.vx-=.8;}
  }else if(a.vx<-.1)a.vx=-.1;else if(a.vx>.1)a.vx=.1;
 }
 a.x+=a.vx/a.speedMod+push;a.y+=a.vy/a.speedMod;
 if(a.hitFlash>0)a.hitFlash--;if(n.chaseDelay>0)n.chaseDelay--;
 const find=()=>{n.foundFood=false;return findGroundTarget(a.worldX!,a.worldY!,w.targets());};
 if(w.hasFish()){
  a.launchTimer++;
  if(uly&&a.launchTimer<=a.reload){
   if(a.reload-15===a.launchTimer){
    if(a.turn===0){if(!find())a.launchTimer=0;else a.launchFlash=40;}
    else a.launchTimer-=2;
   }
  }else if(a.launchTimer>a.reload){
   const right=a.vx>=0;
   const offsets=uly?(right?[[70,-24],[78,-16]]:[[10,-24],[2,-16]]):
      right?[[90,-35],[105,-30],[120,-25]]:[[-10,-35],[-25,-30],[-40,-25]];
   for(let i=0;i<offsets.length;i++){
    const target=find();if(!target)break;
    w.launch(a.worldX+offsets[i][0],a.worldY+offsets[i][1],target.ref,uly);
    if(i===0)w.sample(uly?'UNLEASH':'MISSLE');
   }
   a.launchTimer=0;a.reload=w.seed(50,'Alien::Update/reload')+150;
   // Source shadows missleLaunched in both inner branches; outer stays false.
 }
 }
 a.worldX=Math.trunc(a.x);a.worldY=Math.trunc(a.y);
 if(a.prev<0&&a.vx>0)a.turn=uly?-20:-10;
 else if(a.prev>0&&a.vx<0)a.turn=uly?20:10;
 if(a.turn>0)a.turn--;else if(a.turn<0)a.turn++;
 if(a.launchFlash>0&&--a.launchFlash===0)a.swim=0;
 if(a.launchFlash>0){
  a.frame=uly?(a.launchFlash>20?9-Math.trunc((a.launchFlash-20)/2):Math.trunc((a.launchFlash-1)/2)):a.launchFlash;
 }else if(a.turn===0){
  if(uly){a.swim=(a.swim+(a.vx< -8||a.vx>8?2:1))%80;a.frame=Math.trunc(a.swim/8);}
  else {a.swim++;if(a.swim>19)a.swim=0;a.frame=Math.trunc(a.swim/2);}
 }else a.frame=uly?(a.turn>0?9-Math.trunc(a.turn/2):Math.trunc(a.turn/2)+9):(a.turn>0?9-a.turn:a.turn+10);
 if(a.vx!==a.prev&&a.vx!==0&&a.prev!==0)a.prev=a.vx;
 n.special=a.launchFlash;
 if(a.health<=0)w.die();
}
export function shootNativeGround(a:GroundState,x:number,y:number,weapon:number,impact:(x:number,y:number)=>void,sound:()=>void,die:()=>void){
 x=Math.trunc(x);y=Math.trunc(y);
 if(x<=a.x||x>=a.x+160||y<=a.y||y>=a.y+160||a.hitFlash>0)return {accepted:false,killed:false};
 a.health-=weapon*2+2;impact(x-40,y-40);sound();
 if(a.launchFlash===0){if(x<a.x+60)a.vx=a.speedMod*3;else if(x>a.x+100)a.vx=a.speedMod*-3;}
 if(a.health<=0){die();return {accepted:true,killed:true};}
 a.hitFlash=10;return {accepted:true,killed:false};
}
export interface NativeMissileMotion {ix:number;iy:number;variant:number;drawRank?:number}
export function initialNativeMissile(x:number,y:number,r:NativeRunRandom['native']):NativeMissileMotion{
 return {ix:Math.trunc(x),iy:Math.trunc(y),variant:r.global.pick(4,'Missle::Missle/variant')};
}
export interface MissileState {x:number;y:number;vx:number;vy:number;age:number;shield:number;frame:number;removed:boolean;reflected?:boolean;nativeMissile?:NativeMissileMotion}
export interface MissileTarget{ x:number;y:number;halfSize:number;valid:boolean }
export interface MissileWorld {
 paused:boolean;r:NativeRunRandom['native'];target:()=>MissileTarget;
 contactTarget:()=>void;contactReflected:()=>boolean;
 shot:(x:number,y:number,type:number)=>void;remove:()=>void;
}
// Keep source else-if region ordering even if a velocity cap blocks a change.
export function nativeMissileSteer(v:number,delta:number,vertical:boolean,large:boolean){
 const far=large?120:40,mid=large?30:20;
 if(delta< -far){if(v> -1.8)v-=.2;}
 else if(delta>far){if(v<1.8)v+=.2;}
 else if(delta< -mid){if(v> -1.4)v-=.2;}
 else if(delta>mid){if(v<1.4)v+=.2;}
 else if(delta>0){if(v<(vertical?.2:.6))v+=vertical?.1:.2;}
 else if(delta<0){if(v>-(vertical?.2:.6))v-=vertical?.1:.2;}
 return v;
}
export function tickNativeMissile(m:MissileState,w:MissileWorld){
 if(w.paused||m.removed)return;
 m.age++;
 const target=w.target(),energy=m.reflected!==undefined,n=m.nativeMissile!;
 if(!target.valid){w.remove();return;}
 if(m.reflected){if(w.contactReflected())return;}
 else{
  const x=Math.trunc(target.x),y=Math.trunc(target.y),cx=m.x+40,cy=m.y+40,large=target.halfSize===80;
  m.vx=nativeMissileSteer(m.vx,x+target.halfSize-cx,false,large);
  m.vy=nativeMissileSteer(m.vy,y+target.halfSize-cy,true,large);
  if(cx<x+(large?140:70)&&cx>x+(large?8:10)&&cy<y+(large?140:70)&&cy>y+(large?4:10)){w.contactTarget();return;}
 }
 if(!m.reflected){m.x=Math.max(10,Math.min(550,m.x));m.y=Math.max(95,Math.min(370,m.y));}
 else if(m.x>580||m.x< -20||m.y>380||m.y<45){w.remove();return;}
 m.x+=m.vx/.8;m.y+=m.vy/.8;
 if(m.shield>0)m.shield--;
 n.ix=Math.trunc(m.x);n.iy=Math.trunc(m.y);
 if(!energy&&w.r.seed.pick(3,'Missle::Update/trailChance')===0){
  let x:number,y:number;
  if(w.r.argumentOrder==='rtl'){y=n.iy+m.vy*-16+17+w.r.seed.pick(5,'Missle::Update/trailY');x=n.ix+m.vx*-20+17+w.r.seed.pick(5,'Missle::Update/trailX');}
  else{x=n.ix+m.vx*-20+17+w.r.seed.pick(5,'Missle::Update/trailX');y=n.iy+m.vy*-16+17+w.r.seed.pick(5,'Missle::Update/trailY');}
  w.shot(Math.trunc(x),Math.trunc(y),8);
 }
 m.frame=energy?(m.frame+1)%5:missileFrame(m.vx,m.vy);
}
export function shootNativeMissile(m:MissileState,x:number,y:number,shot:(x:number,y:number,type:number)=>void,remove:()=>void){
 if(m.removed)return false;x=Math.trunc(x);y=Math.trunc(y);
 if(x<=m.x+10||x>=m.x+70||y<=m.y+10||y>=m.y+70)return false;
 if(m.reflected!==undefined){
  if(m.shield<1){
   const push=(v:number)=>{if(v<1&&v>=0)v=1;if(v>-1&&v<=0)v=-1;return v;};
   m.vx=push(((x-m.x)-40)/-5);m.vy=push(((y-m.y)-40)/-5);m.reflected=true;
  }
 }else{if(m.shield>0)return false;remove();}
 shot(x-40,y-40,2);return true;
}
export function nativeMissileRemoval(m:MissileState,r:NativeRunRandom['native'],shot:(x:number,y:number,type:number)=>void,sound:(name:'EXPLOSION4'|'EXPLODE')=>void){
 if(m.reflected!==undefined)sound('EXPLOSION4');sound('EXPLODE');
 const n=m.nativeMissile!,p=(v:number,site:string)=>r.seed.pick(v,'Missle::Remove/'+site);
 for(let i=p(3,'count')+2;i>0;i--){
  let x:number,y:number,t:number;
  if(r.argumentOrder==='rtl'){t=p(3,'type')+3;y=n.iy-10+p(30,'y');x=n.ix-10+p(30,'x');}
  else{x=n.ix-10+p(30,'x');y=n.iy-10+p(30,'y');t=p(3,'type')+3;}
  shot(x,y,t);
 }
}
