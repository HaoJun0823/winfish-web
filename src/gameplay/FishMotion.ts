// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp::Update (433-530), Ultra.cpp::Init, FishUpdateAnimation.
export interface SwimmingPosition{x:number;y:number;vx:number;vy:number;speedMod:number;bought:number;}
export interface SwimBounds{left:number;right:number;top:number;bottom:number;}
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
/** Prepare the world position before animation and velocity integration.
 * The reference tests signed velocity, not its absolute value. */
export function prepareSwimmingPosition(f:SwimmingPosition,b:SwimBounds){
 if(f.bought){f.bought--;f.vy*=.9;}
 if(f.vx===0)f.y+=1/f.speedMod;
 else if(f.vx===1)f.y+=.75/f.speedMod;
 else if(f.vx===2)f.y+=.5/f.speedMod;
 else if(f.vx===3)f.y+=.25/f.speedMod;
 if(b.bottom<321)f.y-=.25;
 f.x=clamp(f.x,b.left,b.right);f.y=Math.min(f.y,b.bottom);
 if(!f.bought||f.vy<=0)f.y=Math.max(f.y,b.top);
 if(f.x>b.right-5&&f.vx>.1)f.vx-=.1;
 if(f.x<15&&f.vx<-.1)f.vx+=.1;
}
export function integrateSwimmingPosition(f:SwimmingPosition){
 f.x+=f.vx/f.speedMod;f.y+=f.vy/f.speedMod;
}
/** Native resets rather than subtracting the cycle length. A high-speed
 * step from 19 must return to 0, not 1. */
export function nextOrdinarySwim(swim:number,fast:boolean){
 const next=swim+(fast?2:1);return next>=20?0:next;
}

// Ultra.cpp::FindNearestFood / HungryBehavior / CollideWithFood.
// The consumer's world position is fractional; an already updated Oscar
// exposes its published integer top-left position to the consumer.
export function fishDisplayPosition(f:{x:number;y:number}){
 return {x:Math.trunc(f.x),y:Math.trunc(f.y)};
}
export function ultraPreyDistance(f:{x:number;y:number},prey:{x:number;y:number}){
 const p=fishDisplayPosition(prey);
 const dx=Math.trunc(f.x+80-p.x-40),dy=Math.trunc(f.y+80-p.y-40);
 return dx*dx+dy*dy;
}
export function ultraPursuitDelta(f:{x:number;y:number},prey:{x:number;y:number}){
 const p=fishDisplayPosition(prey);
 return {dx:p.x+40-Math.trunc(f.x+80),dy:p.y+40-Math.trunc(f.y+100)};
}
export function ultraFeedingContact(dx:number,dy:number):0|1|2{
 // Delta is prey centre minus Ultra world centre. Native mouth y+90
 // corresponds to the asymmetrical vertical contact rectangle below.
 if(dx> -80&&dx<80&&dy> -30&&dy<50)return 1;
 if(dx> -110&&dx<110&&dy> -50&&dy<70)return 2;
 return 0;
}

// Oscar.cpp::FindNearestFood / HungryBehavior / CollideWithFood.
// Both fish have 80px sprites; the distance casts the difference,
// whereas steering casts the consumer's mouth coordinate first.
export function oscarPreyDistance(f:{x:number;y:number},prey:{x:number;y:number}){
 const p=fishDisplayPosition(prey);
 const dx=Math.trunc(f.x-p.x),dy=Math.trunc(f.y-p.y);
 return dx*dx+dy*dy;
}
export function oscarPursuitDelta(f:{x:number;y:number},prey:{x:number;y:number}){
 const p=fishDisplayPosition(prey);
 return {dx:p.x+40-Math.trunc(f.x+40),dy:p.y+40-Math.trunc(f.y+50)};
}
export function oscarFeedingContact(dx:number,dy:number):0|1|2{
 if(dx> -30&&dx<30&&dy> -13&&dy<23)return 1;
 if(dx> -47&&dx<47&&dy> -25&&dy<35)return 2;
 return 0;
}

// Breeder.cpp::DropCoin: age the reproductive timer only for a mature
// breeder without an invasion. Growth sets the initial 900/500..699
// timing separately; reset before spawning the child.
export function advanceBreederBirth(f:{size:number;birthTicks:number;birthInterval:number},hasAlien:boolean){
 if(hasAlien||f.size<1)return false;
 if(++f.birthTicks<f.birthInterval)return false;
 f.birthTicks=0;return true;
}

// Fish.cpp::FindNearestFood / HungryBehavior / CollideWithFood;
// Breeder.cpp::HungryBehavior / FindNearestFood / CollideWithFood.
// The ordinary pellet sprite is 40x40, the consumer 80x80.
export function pelletPursuitDelta(f:{x:number;y:number},pellet:{x:number;y:number},breeder=false){
 const p=fishDisplayPosition(pellet);
 return {dx:p.x+20-Math.trunc(f.x+40),dy:p.y+20-Math.trunc(f.y+(breeder?45:40))};
}
export function pelletFeedingContact(dx:number,dy:number,breeder=false):0|1|2{
 if(breeder){
  if(dx> -20&&dx<20&&dy> -20&&dy<15)return 1;
  if(dx> -35&&dx<35&&dy> -25&&dy<20)return 2;
 }else{
  if(dx> -15&&dx<15&&dy> -15&&dy<20)return 1;
  if(dx> -30&&dx<30&&dy> -20&&dy<25)return 2;
 }
 return 0;
}

// Gekko.cpp::FoodCollided, expressed relative to the +36 larva centre.
export function gekkoLarvaContact(dx:number,dy:number):0|1|2{
 if(dx> -18&&dx<18&&dy> -18&&dy<18)return 1;
 if(dx> -40&&dx<40&&dy> -30&&dy<42)return 2;
 return 0;
}

// Fish.cpp::Update normal movement states. Native and Classic use the same
// velocity rules, but only explicitly opted-in native modes own VXAbs.
export interface OrdinarySwimState extends SwimmingPosition {
 prevVX:number;state:number;direction:number;specialTimer:number;stateTimer:number;
 nativeGuppyRate?:number;
}
const towards=(a:number,b:number)=>a<b?a+1:a>b?a-1:a;
export function advanceOrdinarySwimState(f:OrdinarySwimState,global:(n:number,site:string)=>number,
    left=10,right=540,trackNativeRate=false){
 const s=f.state;
 if(s===123){
  if(trackNativeRate)f.nativeGuppyRate=Math.trunc(Math.abs(f.vx));f.stateTimer=0;
  if(f.specialTimer>30){if(Math.abs(f.vx)>2)f.vx*=.95;if(Math.abs(f.vy)>2)f.vy*=.95;}
  if(f.specialTimer>50){
   f.specialTimer=0;f.state=global(9,'Fish::Update/recoverState')+1;
   if(f.x>right-20||f.x<left+20||global(3,'Fish::Update/recoverDirection')===0)f.vx*=-1;
  }
 }else if(s===0||s===1||s===2){
  if(f.bought===0)f.vy=s===0?.5:-.5;
  if(f.specialTimer>39){
   f.specialTimer=0;
   if(s===0){if(f.vx<-.5)f.vx+=.5;else if(f.vx>.5)f.vx-=.5;}
   else f.vx=towards(f.vx,s===1?1:-1);
   if(trackNativeRate)f.nativeGuppyRate=Math.trunc(Math.abs(f.vx));
  }
  f.y-=(s===0?.25:.5)/f.speedMod;
 }else if(s===3||s===4){
  if(f.specialTimer>39){
   f.specialTimer=0;f.vx=towards(f.vx,s===3?-1:1);f.vy=towards(f.vy,3);
   if(trackNativeRate){
    if(f.nativeGuppyRate!<5){if(f.vy<4)f.nativeGuppyRate!++;}
    else f.nativeGuppyRate!--;
   }
  }
  if(f.y>240)f.state=0;
 }else if(s>=5){
  if(f.bought===0)f.vy=f.y>=115?-.5:-.1;
  if(f.specialTimer>39){
   f.specialTimer=0;
   if(f.direction===1){f.vx+=f.vx<0?2:1;if(trackNativeRate)f.nativeGuppyRate=Math.trunc(Math.abs(f.vx));if(f.x>250){f.direction=-1;f.vx-=2;}}
   else if(f.direction===-1){f.vx-=f.vx>0?2:1;if(trackNativeRate)f.nativeGuppyRate=Math.trunc(Math.abs(f.vx));if(f.x<175){f.direction=1;f.vx+=2;}}
  }
 }
}
