// SPDX-License-Identifier: AGPL-3.0-only
// Ultra.cpp ordinary Adventure. Ultra and Oscar both derive directly from Fish.
// Web size remains 0; native TYPE_ULTRA=6; the geometry is 160x160.
import {nativeGuppyInitialFields,tickNativeGuppy,type NativeGuppyState} from './NativeGuppy.js';
import type {NativeOscarWorld,NativeOscarPrey} from './NativeOscar.js';
import {fadeClassicHungerAfterMeal} from './ClassicFishPose.js';
type Pick=(n:number,site:string)=>number;
export interface NativeUltraWorld<T> extends Omit<NativeOscarWorld<T>,'diamond'>{treasure:(x:number,y:number)=>void}
export function nativeUltraInitialFields(global:Pick,seed:Pick){
 return {...nativeGuppyInitialFields(global),hunger:seed(200,'Ultra::Init/hunger')+600,coinInterval:seed(250,'Ultra::Init/coin')+200};
}
const tr=Math.trunc;
function eligible<T>(p:NativeOscarPrey<T>){
 return !p.dead&&(p.delay??0)<1&&(p.virtualId??-1)<0;
}
// The caller supplies only Oscar objects, not guppies or arbitrary fish.
export function nativeUltraHunt<T>(f:NativeGuppyState,w:NativeUltraWorld<T>):boolean{
 if(f.hunger>=500)return false;
 const prey=w.prey();let nearest:NativeOscarPrey<T>|undefined,best=100000000;
 for(const p of prey)if(eligible(p)){
  const dx=tr(f.x+80-(tr(p.x)+40)),dy=tr(f.y+80-(tr(p.y)+40)),dist=dx*dx+dy*dy;
  if(dist<best){best=dist;nearest=p;}
 }
 if(!nearest)return false;
 if(best<10000)f.speedyTimer=100;
 if(f.specialTimer>2){
  f.specialTimer=0;
  const x=tr(f.x+80),y=tr(f.y+100),px=tr(nearest.x)+40,py=tr(nearest.y)+40;
  const very=f.hunger<=300,limit=very?5:4;
  if(x>px+4){if(f.vx>-limit)f.vx-=1.5;}
  else if(x<px-4){if(f.vx<limit)f.vx+=1.5;}
  else if(x>px+2){if(f.vx>-limit)f.vx-=.2;}
  else if(x<px-2){if(f.vx<limit)f.vx+=.2;}
  else if(x>px){if(f.vx>-limit)f.vx-=very?.05:.1;}
  else if(x<px){if(f.vx<limit)f.vx+=very?.05:.1;}
  if(very){
   if(y>py){if(f.vy>-3)f.vy-=1.3;}
   else if(y<py){if(f.vy<4)f.vy+=1.3;}
  }else{
   if(y>py+3){if(f.vy>-3)f.vy-=.8;}
   else if(y<py-3){if(f.vy<4)f.vy+=1.3;}
   else if(y>py){if(f.vy>-3)f.vy-=.3;}
   else if(y<py){if(f.vy<4)f.vy+=.5;}
  }
  if(f.nativeGuppyRate!<5)f.nativeGuppyRate!++;
 }
 const cx=f.x+80,cy=f.y+90;
 for(const p of prey)if(eligible(p)){
  const x=tr(p.x),y=tr(p.y);
  if(cx<x+120&&cx>x-40&&cy<y+80&&cy>y){
   const wasHungry=f.hunger<301&&f.hungerFade===0;
   f.speedyTimer=0;f.hunger=Math.max(300,f.hunger);
   w.chomp();f.hunger=Math.min(1300,f.hunger+900);
   w.burst(x,y);fadeClassicHungerAfterMeal(f,wasHungry);
   w.removePrey(p.ref);if(f.eat===0)f.eat=8;return true;
  }
  if(f.eat===0&&cx<x+150&&cx>x-70&&cy<y+100&&cy>y-20)f.eat=20;
 }
 return true;
}
export function nativeUltraAnimation(f:NativeGuppyState){
 if(f.prevVX<0&&f.vx>0)f.turn=-20;else if(f.prevVX>0&&f.vx<0)f.turn=20;
 if(f.turn>0)f.turn--;else if(f.turn<0)f.turn++;
 if(f.eat>0){f.eat--;f.frame=9-tr(f.eat/2);}
 if(f.turn===0){
  if(f.eat<1){f.swim+=f.nativeGuppyRate!<2?1:2;if(f.swim>19)f.swim=0;f.frame=tr(f.swim/2);}
 }else{f.eat=0;f.frame=9-tr(Math.abs(f.turn)/2);}
 if(f.prevVX!==f.vx&&f.prevVX!==0&&f.vx!==0)f.prevVX=f.vx;
}
export function tickNativeUltra<T>(f:NativeGuppyState,w:NativeUltraWorld<T>){
 tickNativeGuppy(f,{...w,foods:()=>[],slurp:()=>{},removeFood:()=>{},grow:()=>{},crowned:()=>{},coin:()=>{}},
  {hunt:()=>nativeUltraHunt(f,w),coin:w.treasure,left:0,right:480,top:75,bottom:310,adultBubbles:true,ultra:true,animate:()=>nativeUltraAnimation(f)});
}
