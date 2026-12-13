// SPDX-License-Identifier: AGPL-3.0-only
// Alien.cpp ordinary Gus: Update, FindNearestFood, ChaseBehavior,
// CheckCollision and UpdateAnimations. Native pointer-set order is projected
// by the caller's fish list; full native allocation order is not represented.
import type {NativeRunRandom} from './NativeRandom.js';
export interface NativeGusMotion {
 chaseDelay:number;movementState:number;movementChange:number;steerCounter:number;
 targetVX:number;targetVY:number;special:number;foundFood:boolean;
}
export function initialNativeGus(state:number):NativeGusMotion{
 return {chaseDelay:100,movementState:state,movementChange:20,steerCounter:40,targetVX:0,targetVY:0,special:0,foundFood:false};
}
export interface GusState {
 x:number;y:number;vx:number;vy:number;prev:number;speedMod:number;health:number;
 age:number;spawn:number;hitFlash:number;turn:number;frame:number;
 swim?:number;worldX?:number;worldY?:number;nativeGus?:NativeGusMotion;
}
export interface GusFood<T>{ref:T;x:number;y:number;delay:number;type:number;snot:boolean}
export interface GusFish<T>{ref:T;x:number;y:number;halfSize:number}
export interface GusWorld<F,P>{
 paused:boolean;seed:(n:number,site:string)=>number;
 foods:()=>GusFood<P>[];fish:()=>GusFish<F>[];
 eatFood:(p:P)=>void;eatFish:(f:F)=>void;
 explode:()=>void;slurp:()=>void;chomp:()=>void;burst:(x:number,y:number,large:boolean)=>void;
 die:()=>void;
}
const tr=Math.trunc;
export function tickNativeGus<F,P>(a:GusState,w:GusWorld<F,P>){
 if(w.paused)return;
 const n=a.nativeGus!;a.age++;
 a.worldX??=tr(a.x);a.worldY??=tr(a.y);a.swim??=0;
 let push=0;
 if(a.spawn!==0){
  if(a.spawn<=10)push=a.vx>=0?3:-3;
  if(--a.spawn>8)return;
 }
 const cx=a.worldX+80,cy=a.worldY+80;
 const foods=w.foods(),fish=w.fish();
 let best=100000000,target:{x:number;y:number}|undefined;
 if(foods.length||fish.length){
  n.foundFood=false;
  for(const f of foods)if(f.delay<=0&&!f.snot){
   const x=cx-tr(f.x)-20,y=cy-tr(f.y)-20,d=x*x+y*y;
   if(d<best){best=d-2500;n.foundFood=true;target=f;}
  }
  if(n.chaseDelay<=0)for(const f of fish){
   const x=cx-tr(f.x)-f.halfSize,y=cy-tr(f.y)-f.halfSize,d=x*x+y*y;
   // Source does NOT clear mGusFoundFood if a fish supersedes the food.
   if(d<best){best=d;target=f;}
  }
 }
 if(target){
  const off=n.foundFood?20:40;
  const tx=tr(target.x)+off,ty=tr(target.y)+off;
  if(a.x+80<tx&&a.vx<1.8)a.vx+=.1;
  else if(a.x+80>tx&&a.vx>-1.8)a.vx-=.1;
  if(a.y+80<ty&&a.vy<(n.foundFood?3:1.8))a.vy+=n.foundFood?.3:.1;
  else if(a.y+80>ty&&a.vy>-1.8)a.vy-=.1;
  for(const f of foods){
   const x=tr(f.x),y=tr(f.y);
   if(a.x+80<x+65&&a.x+80>x-25&&a.y+80<y+65&&a.y+80>y-25&&f.delay===0&&a.hitFlash<6){
    a.health-=f.type===3?20:f.type*2+4;
    if(f.type===3)w.explode();
    a.hitFlash=10;w.slurp();w.eatFood(f.ref);
   }
  }
  if(n.chaseDelay<1)for(const f of fish){
   const dx=cx-tr(f.x)-f.halfSize,dy=cy-tr(f.y)-f.halfSize;
   const big=f.halfSize===80;
   if(dx>-(big?70:45)&&dx<(big?70:45)&&dy>-(big?85:65)&&dy<(big?85:65)){
    w.chomp();a.hitFlash=10;a.health-=15;
    w.burst(tr(f.x),tr(f.y),big);w.eatFish(f.ref);break;
   }
  }
 }else{
  nativeSwimmerWander(a,n,w.seed);
 }
 nativeSwimmerMove(a as GusState&{swim:number},n,push);
 if(a.health<=0)w.die();
}
export interface NativeGusShot {x:number;y:number;age:number;alpha:number;type:number}
type Streams=NativeRunRandom['native'];
// Existing native Oscar/Ultra chomp shots share a logical 20-entry cap with
// these particles and projected lasers. Explicit zero-storage convention for
// the native Shot ctor's read-before-assignment of mShotType.
export function spawnGusShot(shots:NativeGusShot[],other:number,r:Streams,x:number,y:number,type:number){
 if(shots.length+other>=20)return;
 shots.push({x,y,age:0,type,alpha:r.seed.pick(200,'Shot::Shot/alpha')+50});
}
export function tickGusShot(s:NativeGusShot){
 s.age++;
 if(s.type===6||s.type===7){s.y-=2;return s.age>39;}
 if(s.type===1)return s.age>10;
 if(s.type===2)return s.age>29;
 if(s.alpha>150)s.age++;
 return s.age>19;
}
export function gusDeathParticles(r:Streams,x:number,y:number,bubble:(x:number,y:number)=>void,shot:(x:number,y:number,type:number)=>void,ordinary=false){
 const p=(n:number,site:string)=>r.seed.pick(n,'Alien::Remove/gus/'+site);
 const bub=(range:number,offset:number)=>{
  let a:number,b:number;
  if(r.argumentOrder==='rtl'){b=y+offset+p(range,'bubbleY');a=x+offset+p(range,'bubbleX');}
  else{a=x+offset+p(range,'bubbleX');b=y+offset+p(range,'bubbleY');}
  bubble(a,b);
 };
 for(let i=p(2,'bubbleCount')+(ordinary?0:2);i>0;i--){bub(70,30);bub(50,50);}
 for(let i=p(3,'explosionCount')+(ordinary?0:4);i>0;i--){gusRandomShot(r,x,y,50,20,3,3,shot);gusRandomShot(r,x,y,30,40,3,3,shot);}
 for(let i=p(2,'smokeCount')+(ordinary?0:2);i>0;i--){gusRandomShot(r,x,y,50,20,2,6,shot);gusRandomShot(r,x,y,30,40,2,6,shot);}
}
export function gusRandomShot(r:Streams,x:number,y:number,range:number,offset:number,n:number,base:number,shot:(x:number,y:number,type:number)=>void){
 let sx:number,sy:number,t:number;
 const p=(v:number,site:string)=>r.seed.pick(v,'Alien::gusShot/'+site);
 if(r.argumentOrder==='rtl'){t=base+p(n,'type');sy=y+offset+p(range,'y');sx=x+offset+p(range,'x');}
 else{sx=x+offset+p(range,'x');sy=y+offset+p(range,'y');t=base+p(n,'type');}
 shot(sx,sy,t);
}
export function gusFoodExplosion(r:Streams,x:number,y:number,shot:(x:number,y:number,type:number)=>void){
 for(let i=r.seed.pick(3,'Alien::CheckCollision/gusExplosionCount')+1;i>0;i--){
  gusRandomShot(r,x,y,40,10,3,3,shot);gusRandomShot(r,x,y,20,20,3,3,shot);
 }
}
export function gusFishBurst(r:Streams,x:number,y:number,large:boolean,shot:(x:number,y:number,type:number)=>void){
 for(let i=r.seed.pick(3,'Alien::OnFoodAte/shotCount')+2;i>0;i--){
  // x then y are separate statements in the source (unlike Oscar).
  const offset=large?55:15,sx=x+offset+r.seed.pick(20,'Alien::OnFoodAte/shotX'),sy=y+offset+r.seed.pick(20,'Alien::OnFoodAte/shotY');
  shot(sx,sy,1);
 }
}

export function nativeSwimmerWander(a:GusState,n:NativeGusMotion,seed:(n:number,site:string)=>number){
  if(n.movementState===0)n.targetVX=-1.5;
  else if(n.movementState===1)n.targetVX=1.5;
  else if(n.movementState===2)n.targetVY=-1.5;
  else if(n.movementState===3)n.targetVY=1.5;
  if(a.vy>n.targetVY)a.vy-=.1;if(a.vy<n.targetVY)a.vy+=.1;
  if(a.vx>n.targetVX)a.vx-=.1;if(a.vx<n.targetVX)a.vx+=.1;
  n.steerCounter++;
  if(n.special===0&&++n.movementChange>20){
   n.movementChange=0;if(seed(10,'Alien::Update/wanderChance')===0)n.movementState=seed(4,'Alien::Update/wanderState');
  }
}
export function nativeSwimmerMove(a:GusState&{swim:number},n:NativeGusMotion,push:number,psycho=false,healing=false){
 a.x=Math.max(-10,Math.min(490,a.x));a.y=Math.max(85,Math.min(290,a.y));
 a.x+=a.vx/a.speedMod+push;a.y+=a.vy/a.speedMod;
 if(a.hitFlash>0)a.hitFlash--;if(n.chaseDelay>0)n.chaseDelay--;
 // Widget Move precedes animation-dependent displacement.
 a.worldX=tr(a.x);a.worldY=tr(a.y);
 if(a.prev<0&&a.vx>0)a.turn=-10;else if(a.prev>0&&a.vx<0)a.turn=10;
 if(a.turn>0)a.turn--;else if(a.turn<0)a.turn++;
 if(n.special>0&&--n.special===0)a.swim=0;
 if(n.special<=0){
  if(a.turn===0){
   a.swim++;
   if(psycho||(a.vx>=-1.6&&a.vx<=1.6)){if(a.swim>19)a.swim=0;a.frame=tr(a.swim/2);}
   else if(a.swim<7){a.x-=a.vx/a.speedMod*.5*.5;a.y-=a.vy/a.speedMod*.5*.5;a.frame=tr(a.swim/2);}
   else if(a.swim<11){a.x+=a.vx/a.speedMod*.5*1.5;a.y+=a.vy/a.speedMod*.5*1.5;a.frame=tr(a.swim/2);}
   else if(a.swim<40){a.frame=6;a.x+=a.vx/a.speedMod*.5;a.y+=a.vy/a.speedMod*.5;}
   else if(a.swim<=50){a.frame=tr(Math.abs(a.swim-50)/2);a.x+=a.vx/a.speedMod*.5;a.y+=a.vy/a.speedMod*.5;}
   else{a.frame=0;a.swim=0;}
  }else a.frame=a.turn>0?9-a.turn:a.turn+10;
 }else if(psycho&&healing)a.frame=10-n.special;
 if(a.vx!==a.prev&&a.vx!==0&&a.prev!==0)a.prev=a.vx;
}
