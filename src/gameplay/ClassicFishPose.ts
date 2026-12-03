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

// Breeder.cpp::DrawBreeder uses the full 80px factor for its signed
// offset, unlike Fish.cpp's 40px. Keep that actual source behavior.
export function classicBreederGrowthOffset(growth:number){
 if(growth<=0)return 0;
 const factor=growth>3?(10-growth)*.5/7+.7:1+growth*.2/3;
 return Math.trunc((factor-1)*80);
}
export function classicBreederRow(size:number,turn:number,eat:number,hungry:boolean){
 if(turn)return size*3+1;
 if(eat<=0)return size*3;
 return hungry?size+9:size*3+2;
}

// Penta.cpp:522–548 and Grubber.cpp:487–523. Ground creatures use
// direction-dependent atlas playback, not the ordinary swimmer cycle.
// Zero belongs to the reverse slow branch in the original source.
export function advanceClassicGroundPose(f:{vx:number;swim:number;frame:number;eat:number},grubber:boolean){
 if(grubber&&f.eat>0){
  f.eat--;
  f.frame=9-Math.trunc(f.eat/2);
  return;
 }
 const steps=Math.abs(f.vx)>1?2:4,period=steps*10;
 const phase=(f.swim+(f.vx>0?1:-1))%period;
 f.swim=phase<0?phase+period:phase===0?0:phase;
 f.frame=Math.trunc(f.swim/steps);
}
