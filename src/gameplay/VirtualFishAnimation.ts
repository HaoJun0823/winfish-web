import {nextOrdinarySwim} from './FishMotion.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp::FishUpdateAnimation, Breeder.cpp::GetRowToDraw,
// Penta/Grubber::UpdateAnimations, BiFish/BallFish/SylvesterFish animation.
import type {VirtualFish,VirtualSpecies} from './VirtualTank.js';
export interface VirtualFishAnimation{
 turn:number;eat:number;grow:number;swim:number;right:boolean;
 biFlip:boolean;hungerFade:number;hungerShowing:boolean;
}
const mod=(x:number,n:number)=>((x%n)+n)%n;
export function fishAnimation(f:VirtualFish):VirtualFishAnimation{
 return f.animation??={turn:0,eat:0,grow:0,swim:f.frame*2,right:f.vx>0,biFlip:false,hungerFade:0,hungerShowing:false};
}
export function validateFishAnimation(v:unknown,species:VirtualSpecies):VirtualFishAnimation{
 const a=v as VirtualFishAnimation;
 const int=(n:unknown,l:number,h:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=l&&n<=h;
 if(!a||typeof a!=='object'||Array.isArray(a)||
  !int(a.turn,species==='sylvester'||species==='ball'?-10:-20,species==='sylvester'||species==='ball'?10:20)||
  !int(a.eat,0,20)||!int(a.grow,0,species==='gekko'?72:10)||!int(a.swim,0,119)||
  typeof a.right!=='boolean'||typeof a.biFlip!=='boolean'||!int(a.hungerFade,0,5)||typeof a.hungerShowing!=='boolean'||
  (species==='penta'||species==='grubber')&&a.turn!==0||species!=='bi'&&a.biFlip)
  throw Error('Invalid permanent fish animation');
 return {turn:a.turn,eat:a.eat,grow:a.grow,swim:a.swim,right:a.right,biFlip:a.biFlip,hungerFade:a.hungerFade,hungerShowing:a.hungerShowing};
}
export function revealInvisible(f:VirtualFish){
 if(f.traits?.includes('invisible')){
  const t=f.visibleTicks??0;f.visibleTicks=t===0?1:Math.min(10,t);
 }
}
export function prepareFishMeal(f:VirtualFish,consumed:boolean){
 const a=fishAnimation(f);
 if(!a.eat){a.eat=consumed?(f.species==='grubber'?12:8):20;revealInvisible(f);}
 else if(consumed)revealInvisible(f);
}
export function finishFishMeal(f:VirtualFish,wasHungry:boolean){
 prepareFishMeal(f,true);
 if(wasHungry){const a=fishAnimation(f);a.hungerFade=5;a.hungerShowing=false;}
}
export function updateOwnedHungerAnimation(f:VirtualFish,before:number,always=false){
 const a=fishAnimation(f);
 if(before===305&&f.hunger===304&&(f.fedToday<3||always)){a.hungerFade=1;a.hungerShowing=true;}
 else if(a.hungerFade){
  if(a.hungerShowing){if(++a.hungerFade>5)a.hungerFade=0;}
  else a.hungerFade--;
 }
}
export function advanceOwnedFishAnimation(f:VirtualFish){
 const a=fishAnimation(f),kind=f.species,right=f.vx===0?a.right:f.vx>0;
 let displacement=1;
 if(kind!=='penta'&&kind!=='grubber'&&right!==a.right&&(kind!=='bi'||!a.turn)){
  const duration=kind==='ball'||kind==='sylvester'?10:20;
  a.turn=a.right?duration:-duration;
  if(kind==='bi')a.biFlip=!a.biFlip;
 }
 a.right=right;
 if(a.turn)a.turn-=Math.sign(a.turn);
 if(a.eat)a.eat--;
 if(a.grow)a.grow--;
 if(kind==='penta'||kind==='grubber'){
  const steps=Math.abs(f.vx)>1?2:4;
  if(kind==='grubber'&&a.eat)f.frame=9-Math.trunc(a.eat/2);
  else{a.swim=mod(a.swim+(right?1:-1),steps*10);f.frame=Math.floor(a.swim/steps);}
  if(kind==='grubber'&&(f.screamTicks??0)>100)f.frame=4;
 }else if(kind==='ball'){
  const delay=f.size===1?12:6,rate=Math.abs(f.vx*2)>1?3:Math.abs(f.vx*2)>.5?2:1;
  a.swim=mod(a.swim+(right?rate:-rate),delay*10);f.frame=Math.floor(a.swim/delay);
 }else if(a.turn){
  if(kind==='ultra')a.eat=0;
  f.frame=kind==='sylvester'?a.turn<0?a.turn+10:9-a.turn:9-Math.trunc(Math.abs(a.turn)/2);
 }else if(kind==='bi'){
  a.swim=mod(a.swim+1,20);
  f.frame=f.biVariant===0?Math.floor(a.swim/2):Math.abs(a.swim<10?a.swim-9:a.swim-10);
  if((f.screamTicks??0)>100)f.frame=f.biVariant===0?0:9;
 }else if(kind==='sylvester'){
  // FishUpdateAnimation modifies mXD/mYD before Fish::Update adds
  // the normal velocity displacement: 0.75x, 1.75x, then 1.5x.
  if(Math.abs(f.vx*2)>1.6){
   if(++a.swim<7){f.frame=Math.floor(a.swim/2);displacement=.75;}
   else if(a.swim<11){f.frame=Math.floor(a.swim/2);displacement=1.75;}
   else if(a.swim<=50){if(a.swim<40)f.frame=6;displacement=1.5;}
   else{a.swim=0;f.frame=0;}
  }else{if(++a.swim>=20)a.swim=0;f.frame=Math.floor(a.swim/2);}
  if((f.screamTicks??0)>100)f.frame=0;
 }else if((f.screamTicks??0)>100){f.frame=4;}
 else if(a.eat){f.frame=9-Math.trunc(a.eat/2);}
 else{a.swim=nextOrdinarySwim(a.swim,Math.abs(f.vx)>=2);f.frame=Math.floor(a.swim/2);}
 f.frame=Math.max(0,Math.min(9,f.frame));
 return displacement;
}
export function ownedFishMirror(f:VirtualFish){
 if(f.species==='penta'||f.species==='grubber')return false;
 const a=f.animation,base=a?.turn?a.turn>0:f.vx>0;
 return (base!==!!f.traits?.includes('backward'))!==!!(f.species==='bi'&&a?.turn&&a.biFlip);
}
export function ownedFishGrowthScale(f:VirtualFish){
 const t=f.animation?.grow??0;if(t<=0||f.species==='gekko')return 1;
 if(f.species==='breeder')return t>3?((10-t)*.5/7+.7)*2-1:1+t*.4/3;
 if(f.species==='sylvester')return t>3?(10-t)*.7/7+.6:1+t*.3/3;
 // BallFish's native destination math can make the 50px rect negative at
 // the beginning of growth; use the valid centered guppy curve here.
 return t>3?(10-t)*.7/7+.5:1+t*.2/3;
}
