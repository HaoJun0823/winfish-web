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
