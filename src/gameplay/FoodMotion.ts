// SPDX-License-Identifier: AGPL-3.0-only
// Food.cpp::Update / Draw. World coordinates stay continuous.
export function advanceFoodRise(y:number){
 // The first y<150 branch in the reference shadows the narrower
 // y<135/130/125 branches. On crossing 120 the next update latches
 // the descent state without moving; falling starts one tick later.
 return y<120?{y,rising:false}:{y:y-(y>=150?8:2.5),rising:true};
}
export function advanceSnotPickup(f:{x:number;y:number}){
 // Native collection tests the previously published integer position
 // before publishing the interpolated one.
 const collected=Math.trunc(f.y)<40;
 f.x+=(550-f.x)/7;f.y+=(30-f.y)/7;
 return collected;
}
export function classicFoodPose(f:{x:number;y:number;type:number;snot:boolean;fade:number}){
 const x=Math.trunc(f.x),y=Math.trunc(f.y);
 if(f.snot)return {x,y,row:4,alpha:200};
 return {x:x+(f.type===3?0:-5),y:y+(f.type===3?-3:-4),row:f.type,
  alpha:f.fade?Math.trunc(f.fade*255/15):255};
}

/** Board::MouseDown and Fish/Breeder::MouseDown for ordinary positive clicks.
 * Widget-local integer input, followed by the native double world origin.
 * Eligibility (money, combat, held input, food limit) is owned by Board.
 */
export function classicFoodPlacement(x:number,y:number,fish?:{x:number;y:number}){
 x=Math.trunc(x);y=Math.trunc(y);
 if(!fish)return {x:x-10,y:y-10,delay:0,allowed:x>30&&x<587&&y>60&&y<400};
 const lx=x-Math.trunc(fish.x),ly=y-Math.trunc(fish.y);
 const wx=lx+fish.x,wy=ly+fish.y;
 return {x:Math.trunc(wx),y:Math.trunc(wy-10),delay:lx>=10&&lx<=70&&ly>=10&&ly<=70?Math.trunc((70-ly)/2):0,
  allowed:wx>30&&wx<587&&wy>60&&wy<400};
}
export function classicFishHit(x:number,y:number,fish:{x:number;y:number}){
 const lx=Math.trunc(x)-Math.trunc(fish.x),ly=Math.trunc(y)-Math.trunc(fish.y);
 return lx>=0&&lx<80&&ly>=0&&ly<80;
}

/** Food.cpp's conditional launch update. The source does NOT establish
 * the initial m0x18c value; callers must supply the state explicitly.
 * Constructor direction and motion mode are intentionally independent.
 */
// The reference member is a signed 32-bit int. Values other than
// 0/1/2 have defined conditional arithmetic when explicitly supplied:
// nonzero enables vertical impulse and position clamp, while only
// 1 and 2 enable horizontal acceleration. This does not establish
// any value for an uninitialized original member.
export type FoodLaunchMode=number;
export function validFoodLaunchMode(v:unknown):v is FoodLaunchMode{
 return typeof v==='number'&&Number.isInteger(v)&&v>=-2147483648&&v<=2147483647;
}
export interface FoodLaunch {mode:FoodLaunchMode;vy:number}
export function validFoodLaunch(v:unknown):v is FoodLaunch{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const a=v as Partial<FoodLaunch>;
 return validFoodLaunchMode(a.mode)&&typeof a.vy==='number'&&
  Number.isFinite(a.vy)&&a.vy>=-2&&a.vy<=0&&Number.isInteger(a.vy*2);
}
export function advanceFoodLaunch(f:{x:number;y:number;vx:number},launch:FoodLaunch):void{
 if(launch.mode===0)return;
 // Acceleration precedes integration. A crossing of zero horizontal
 // speed is not clamped: the original direction test runs next tick.
 if(launch.vy<0){launch.vy+=.5;f.y+=launch.vy;}
 if(launch.mode===2&&f.vx>0){f.vx-=.05;f.x+=f.vx;}
 else if(launch.mode===1&&f.vx<0){f.vx+=.05;f.x+=f.vx;}
 f.x=Math.max(20,Math.min(550,f.x));
}
