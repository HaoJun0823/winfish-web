// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp::Update and WadsworthActive; FishTypePet.cpp::Hungry,
// WadsworthTimerResetCheck and WadsworthFishesCheck.
export interface ShelterGuppy{x:number;y:number;size:number;dead?:boolean;}
export function isShelterGuppy(f:{size:number;dead?:boolean}){
 return !f.dead&&f.size<2;
}
export function shouldGuardGuppies(threat:boolean,challenge:boolean,waves:number,guppies:readonly ShelterGuppy[],otherFish:number){
 // Original Challenge anti-stall rule: after the second invasion, a tank
 // containing only small/medium guppies cannot stay protected indefinitely.
 return threat&&!(challenge&&waves>1&&otherFish===0&&guppies.every(f=>f.dead||isShelterGuppy(f)));
}
export function renewShelter(guardCount:number,x:number,y:number,guppies:readonly ShelterGuppy[]){
 return guardCount===1&&guppies.some(f=>isShelterGuppy(f)&&Math.abs(f.x-x)>10&&Math.abs(f.y-y)>10);
}
export function chaseShelter(x:number,y:number,tx:number,ty:number){
 const step=(v:number,target:number,far:number)=>{
  const d=target-v;
  // Original Fish::Update stops the explicit correction inside ±5.
  return Math.abs(d)<=5?v:v+Math.sign(d)*(Math.abs(d)>50?far:3);
 };
 const nx=step(x,tx,5),ny=step(y,ty,4);
 return {x:nx,y:ny,arrived:Math.abs(nx-tx)<8&&Math.abs(ny-ty)<8};
}
