// SPDX-License-Identifier: AGPL-3.0-only
// Oscar.cpp ordinary Adventure (no exotic diet, named/special fish or VT).
// Web Oscar retains size=0 for rendering/storage; native mSize=TYPE_OSCAR.
import {nativeGuppyInitialFields,tickNativeGuppy,type NativeGuppyState,type NativeGuppyWorld} from './NativeGuppy.js';
import {fadeClassicHungerAfterMeal} from './ClassicFishPose.js';
type Pick=(n:number,site:string)=>number;
export function nativeOscarInitialFields(global:Pick,seed:Pick){
 return {...nativeGuppyInitialFields(global),hunger:seed(200,'Oscar::Init/hunger')+600};
}
export interface NativeOscarPrey<T>{
 ref:T;x:number;y:number;size:number;dead:boolean;delay?:number;virtualId?:number;
}
export interface NativeOscarWorld<T> extends Omit<NativeGuppyWorld<never>,'foods'|'slurp'|'removeFood'|'grow'|'crowned'|'coin'>{
 prey:()=>NativeOscarPrey<T>[];chomp:()=>void;burst:(x:number,y:number)=>void;removePrey:(p:T)=>void;diamond:(x:number,y:number)=>void;
}
const tr=Math.trunc;
function eligible<T>(p:NativeOscarPrey<T>){
 return !p.dead&&p.size===0&&(p.delay??0)<1&&(p.virtualId??-1)<0;
}
export function nativeOscarHunt<T>(f:NativeGuppyState,w:NativeOscarWorld<T>):boolean{
 if(f.hunger>=500)return false;
 const prey=w.prey();let nearest:NativeOscarPrey<T>|undefined,best=100000000;
 // Native converts the difference to int, not the center separately.
 for(const p of prey)if(eligible(p)){
  const dx=tr(f.x+40-(tr(p.x)+40)),dy=tr(f.y+40-(tr(p.y)+40)),d=dx*dx+dy*dy;
  if(d<best){best=d;nearest=p;}
 }
 if(!nearest)return false;
 if(best<10000)f.speedyTimer=100;
 if(f.specialTimer>2){
  f.specialTimer=0;
  const x=tr(f.x+40),y=tr(f.y+50),px=tr(nearest.x)+40,py=tr(nearest.y)+40;
  const very=f.hunger<=300,limit=very?5:4;
  if(x>px+8){if(f.vx>-limit)f.vx-=1.5;}
  else if(x<px-8){if(f.vx<limit)f.vx+=1.5;}
  else if(x>px+4){if(f.vx>-limit)f.vx-=.2;}
  else if(x<px-4){if(f.vx<limit)f.vx+=.2;}
  else if(x>px){if(f.vx>-limit)f.vx-=very?.05:.1;}
  else if(x<px){if(f.vx<limit)f.vx+=very?.05:.1;}
  if(y>py+6){if(f.vy>-3)f.vy-=very?1.3:.8;}
  else if(y<py-6){if(f.vy<4)f.vy+=very?1.5:1.3;}
  else if(y>py){if(f.vy>-3)f.vy-=very?.5:.3;}
  else if(y<py){if(f.vy<4)f.vy+=very?.7:.5;}
  if(f.nativeGuppyRate!<5)f.nativeGuppyRate!++;
 }
 // Chase uses integer centers, collision uses the continuous Oscar center
 // and the prey's displayed Widget coordinates. Scan list, not nearest.
 const cx=f.x+40,cy=f.y+45;
 for(const p of prey)if(eligible(p)){
  const x=tr(p.x),y=tr(p.y);
  if(cx<x+70&&cx>x+10&&cy<y+58&&cy>y+22){
   w.chomp();
   const wasHungry=f.hunger<301&&f.hungerFade===0;
   f.speedyTimer=0;f.hunger=Math.min(1300,Math.max(300,f.hunger)+900);
   w.burst(x,y);
   fadeClassicHungerAfterMeal(f,wasHungry);
   w.removePrey(p.ref);if(f.eat===0)f.eat=8;return true;
  }
  if(f.eat===0&&cx<x+87&&cx>x-7&&cy<y+70&&cy>y+10)f.eat=20;
 }
 return true;
}
export function tickNativeOscar<T>(f:NativeGuppyState,w:NativeOscarWorld<T>){
 // Oscar::Hungry does not prohibit hunting during invasions, unlike guppy.
 tickNativeGuppy(f,{...w,foods:()=>[],slurp:()=>{},removeFood:()=>{},grow:()=>{},crowned:()=>{},coin:()=>{}},
  {hunt:()=>nativeOscarHunt(f,w),coin:w.diamond,bottom:360,adultBubbles:true});
}

export interface NativeOscarShot {x:number;y:number;age:number;alpha:number}
// Shot.cpp reads mShotType before assigning it. For the existing explicit
// zero-storage convention, ctor delay is 0 and alpha consumes one seed draw.
// The position draws occur even when Board::SpawnShot rejects at the cap.
export function spawnNativeOscarBurst(shots:NativeOscarShot[],otherCount:number,x:number,y:number,seed:Pick,order:'rtl'|'ltr',species:'Oscar'|'Ultra'='Oscar'){
 forNativeOscarBurst(x,y,seed,order,species,(sx,sy)=>{
  if(shots.length+otherCount<20)shots.push({x:sx,y:sy,age:0,alpha:seed(200,'Shot::Shot/alpha')+50});
 });
}
export function forNativeOscarBurst(x:number,y:number,seed:Pick,order:'rtl'|'ltr',species:'Oscar'|'Ultra',spawn:(x:number,y:number)=>void){
 const count=seed(3,`${species}::OnFoodAte/shotCount`)+2;
 for(let i=0;i<count;i++){
  let sx:number,sy:number;
  if(order==='rtl'){sy=y+15+seed(20,`${species}::OnFoodAte/shotY`);sx=x+15+seed(20,`${species}::OnFoodAte/shotX`);}
  else{sx=x+15+seed(20,`${species}::OnFoodAte/shotX`);sy=y+15+seed(20,`${species}::OnFoodAte/shotY`);}
  spawn(sx,sy);
 }
}
