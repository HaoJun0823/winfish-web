// SPDX-License-Identifier: AGPL-3.0-only
// GameObject.cpp::UpdateHungerAnimCounter / UpdateHungerCounter and
// Fish.cpp::GetImageToDraw / DrawFish.
type HungerPose={hunger:number;hungerFade:number;hungerWasVisible:boolean};
export function advanceClassicHungerPose(f:HungerPose,decay:boolean){
 if(f.hungerFade>0){
  if(f.hungerWasVisible){if(++f.hungerFade>5)f.hungerFade=0;}
  else f.hungerFade--;
 }
 // Called before the existing gameplay hunger decrement.
 if(decay&&f.hunger===305){f.hungerWasVisible=true;f.hungerFade=1;}
}
export function fadeClassicHungerAfterMeal(f:HungerPose,wasHungry:boolean){
 if(wasHungry&&f.hunger>=301){f.hungerWasVisible=false;f.hungerFade=5;}
}
export function classicSwimmerSheet(turn:number,eat:number):'TURN'|'EAT'|'SWIM'{
 return turn?'TURN':eat>0?'EAT':'SWIM';
}
export function classicGuppyGrowthOffset(growth:number,size:number){
 if(size===3||growth<=0)return 0;
 const factor=growth>3?(10-growth)*.7/7+.5:1+growth*.2/3;
 // Native computes an integer half-size delta, not rounded full width.
 return Math.trunc((factor-1)*40);
}
