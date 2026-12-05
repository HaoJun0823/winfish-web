// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Balrog / Psychosquid, source Alien.cpp. Native std::set pointer
// order is projected by the caller's fixed Web list, as in Gus.
import {initialNativeGus,nativeSwimmerWander,nativeSwimmerMove,gusRandomShot,type GusState,type NativeGusMotion,type GusFish} from './NativeGus.js';
import type {NativeRunRandom} from './NativeRandom.js';
export {initialNativeGus as initialNativeSwimmer};
export type NativeSwimmerMotion=NativeGusMotion;
export interface SwimmerState extends GusState {
 nativeSwimmer?:NativeSwimmerMotion;
 healing?:boolean;hasHealed?:boolean;switchTicks?:number;transition?:number;
}
export interface SwimmerWorld<T>{
 paused:boolean;seed:(n:number,site:string)=>number;fish:()=>GusFish<T>[];
 chomp:()=>void;burst:(x:number,y:number,large:boolean)=>void;eat:(f:T)=>void;
 roar:()=>void;resetMessage:()=>void;die:()=>void;
}
const tr=Math.trunc;
export function tickNativeSwimmer<T>(a:SwimmerState,w:SwimmerWorld<T>){
 if(w.paused)return;
 const n=a.nativeSwimmer!,psycho=a.healing!==undefined;
 a.age++;a.swim??=0;a.worldX??=tr(a.x);a.worldY??=tr(a.y);
 let push=0;
 if(a.spawn!==0){
  if(a.spawn<=10)push=a.vx>=0?3:-3;
  if(--a.spawn>8)return;
 }
 const cx=a.worldX+80,cy=a.worldY+80,fish=w.fish();
 let best=100000000,target:GusFish<T>|undefined;
 if(!a.healing&&fish.length){
  n.foundFood=false;
  for(const f of fish){
   const dx=cx-tr(f.x)-f.halfSize,dy=cy-tr(f.y)-f.halfSize,d=dx*dx+dy*dy;
   if(d<best){best=d;target=f;}
  }
 }
 if(target){
  // Even Ultra is pursued at its origin+40 (not its 80px center).
  const tx=tr(target.x)+40,ty=tr(target.y)+40;
  if(a.x+80<tx&&a.vx<1.8)a.vx+=.1;
  else if(a.x+80>tx&&a.vx>-1.8)a.vx-=.1;
  if(a.y+80<ty&&a.vy<1.8)a.vy+=.1;
  else if(a.y+80>ty&&a.vy>-1.8)a.vy-=.1;
  if(n.chaseDelay<1)for(const f of fish){
   const dx=cx-tr(f.x)-f.halfSize,dy=cy-tr(f.y)-f.halfSize,big=f.halfSize===80;
   if(dx>-(big?70:45)&&dx<(big?70:45)&&dy>-(big?85:65)&&dy<(big?85:65)){
    w.chomp();w.burst(tr(f.x),tr(f.y),big);w.eat(f.ref);break;
   }
  }
 }else nativeSwimmerWander(a,n,w.seed);
 // Choose chase with the old form, then switch before Move.
 if(psycho&&(a.switchTicks=(a.switchTicks??0)+1)>=400){
  a.healing=!a.healing;if(a.healing)a.hasHealed=true;
  n.special=10;a.switchTicks=w.seed(100,'Alien::Update/psychoSwitch');
  if(a.healing)a.speedMod=2;
  else{a.speedMod=.5;w.roar();w.resetMessage();}
 }
 nativeSwimmerMove(a as GusState&{swim:number},n,push,psycho,!!a.healing);
 if(psycho)a.transition=n.special;
 if(a.health<=0)w.die();
}
export interface SwimmerShotWorld {
 weapon:number;seed:(n:number,site:string)=>number;impact:(x:number,y:number)=>void;
 hitSound:()=>void;healMessage:()=>void;die:()=>void;
}
export function shootNativeSwimmer(a:SwimmerState,x:number,y:number,w:SwimmerShotWorld){
 x=tr(x);y=tr(y);
 if(x<=a.x||x>=a.x+160||y<=a.y||y>=a.y+160||a.hitFlash>0)return {accepted:false,killed:false};
 const psycho=a.healing!==undefined,n=a.nativeSwimmer!;
 if(psycho&&a.healing){a.health+=w.weapon*3;w.healMessage();}
 else{
  a.health-=w.weapon*3;w.impact(x-40,y-40);w.hitSound();
  if(psycho&&a.health<100&&!a.hasHealed){
   a.healing=true;a.hasHealed=true;n.special=10;a.transition=10;
   // Forced switch does NOT modify speedMod in Alien::Shot.
   a.switchTicks=w.seed(100,'Alien::Shot/psychoSwitch');
  }
 }
 const d=psycho?3.5:2.5,h=psycho?4:3,s=a.speedMod;
 if(x<a.x+60&&y<a.y+60){a.vx=s*d;a.vy=s*d;}
 else if(x<a.x+60&&y<a.y+100)a.vx=s*h;
 else if(x<a.x+60){a.vx=s*d;a.vy=s*-d;}
 else if(x<a.x+100&&y<a.y+60)a.vy=s*h;
 else if(x>a.x+100&&y>a.y+100){a.vx=s*-d;a.vy=s*-d;}
 else if(x>a.x+100&&y<a.y+60){a.vx=s*-d;a.vy=s*d;}
 else if(x>a.x+100)a.vx=s*-h;
 else if(y>a.y+100)a.vy=s*-h;
 if(a.health<=0){w.die();return {accepted:true,killed:true};}
 a.hitFlash=10;
 // Native Alien::Shot returns true only for a kill, not any accepted hit.
 return {accepted:true,killed:false};
}
export interface NativeDeadSwimmer{
 kind:'balrog'|'psychosquid'|'destructor'|'ulysees';x:number;y:number;ix:number;iy:number;vx:number;vy:number;
 timer:number;opacity:number;frame:number;right:boolean;
}
export function initialDeadSwimmer(a:SwimmerState,kind?:NativeDeadSwimmer['kind']):NativeDeadSwimmer{
 const x=tr(a.x),y=tr(a.y);
 return {kind:kind??(a.healing===undefined?'balrog':'psychosquid'),x,y,ix:x,iy:y,vx:0,vy:0,timer:125,opacity:1,frame:a.frame,right:a.vx>0};
}
type Streams=NativeRunRandom['native'];
export function tickDeadSwimmer(d:NativeDeadSwimmer,list:NativeDeadSwimmer[],r:Streams,
 bubble:(x:number,y:number)=>void,shot:(x:number,y:number,t:number)=>void,sound:()=>void){
 if(d.timer<1)return true;
 d.timer--;
 if(d.timer<105)d.opacity=Math.max(0,d.opacity-.02);
 if(d.timer%5===0&&d.timer>50&&list.every(a=>a.timer<=d.timer))sound();
 if(d.timer%7===0&&d.timer>50){
  const bub=(range:number,off:number)=>{
   let x:number,y:number;
   const pick=()=>r.seed.pick(range,'DeadAlien::Update/bubble');
   if(r.argumentOrder==='rtl'){y=d.iy+off+pick();x=d.ix+off+pick();}
   else{x=d.ix+off+pick();y=d.iy+off+pick();}
   bubble(x,y);
  };
  bub(70,30);bub(50,50);
  gusRandomShot(r,d.ix,d.iy,50,20,3,3,shot);gusRandomShot(r,d.ix,d.iy,30,40,3,3,shot);
  gusRandomShot(r,d.ix,d.iy,50,20,2,6,shot);gusRandomShot(r,d.ix,d.iy,30,40,2,6,shot);
 }
 if(d.vx<=0)d.vx+=.03;else d.vx-=.03;
 if(d.vy<2)d.vy+=.05;
 d.x=Math.max(-10,Math.min(490,d.x));if(d.kind==='destructor'||d.kind==='ulysees')d.y=Math.min(280,d.y);d.x+=d.vx;d.y+=d.vy;
 d.ix=tr(d.x);d.iy=tr(d.y);
 return false;
}
