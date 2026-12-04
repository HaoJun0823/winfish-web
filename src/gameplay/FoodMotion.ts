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
