// SPDX-License-Identifier: AGPL-3.0-only
// GameObject.cpp::IsHungryBlipPointer / DrawCrosshair,
// fish-specific Draw methods and Board.cpp::DrawOverlay.
import type {VirtualSpecies} from './VirtualTank.js';
export function blipHungerVisible(species:VirtualSpecies,hunger:number,fed:number,blip:boolean,always=false){
 return blip&&hunger<(species==='grubber'?900:500)&&(fed<3||always);
}
export function blipHungerPosition(species:VirtualSpecies,x:number,y:number){
 // BallFish actual sprite is inset 15 within the legacy 80px save cell.
 switch(species){
  case 'guppy':return {x,y:y-5};
  case 'oscar':case 'penta':case 'bi':return {x,y:y-10};
  case 'ultra':return {x:x+40,y};
  case 'ball':return {x,y:y-5};
  case 'sylvester':return {x:x-10,y:y-15};
  default:return {x,y};
 }
}
export function targetMarker(x:number,y:number,size:number,ticks:number,phase=0){
 return {x:x+size/2-40,y:y+size/2-40,frame:(Math.floor(Math.max(0,ticks)/4)+phase)%5};
}
export type InvasionPreview={x:number;y:number;kind:string;phase:number};
export function invasionPreviews(kind:string,x:number,y:number,x2:number,y2:number,double=false):InvasionPreview[]{
 if(kind==='none')return [];
 const pair=kind==='mixed'||kind==='psycho-balrog'||kind==='destructor-ulysees'||kind==='balrog-bilaterus'||double;
 const first=kind==='mixed'||double?'sylv':kind==='psycho-balrog'?'psychosquid':kind==='destructor-ulysees'?'destructor':kind==='balrog-bilaterus'?'balrog':kind;
 const second=kind==='destructor-ulysees'?'ulysees':kind==='balrog-bilaterus'?'bilaterus':'balrog';
 const position=(k:string,x:number,y:number,phase:number)=>({kind:k,x,y:k==='destructor'||k==='ulysees'?280:y,phase});
 return pair?[position(first,x,y,0),position(second,x2,y2,2)]:[position(first,x,y,0)];
}
