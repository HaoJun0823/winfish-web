// SPDX-License-Identifier: AGPL-3.0-only
// Board.cpp ordinary Adventure, no cheats, screen saver or music pets.
// Widget::Update runs before Board's pause return. Game tick belongs to
// the existing Tank1Model; updateTick is the independent Widget clock.
import type {NativeBubble} from './NativeTank4Runtime.js';
export interface NativeBoardClock {updateTick:number;lighting:number[]}
export function initialNativeBoardClock(lighting:readonly number[]):NativeBoardClock{
 return {updateTick:0,lighting:[...lighting]};
}
export function beginNativeBoardUpdate(clock:NativeBoardClock,feedDelay:number){
 clock.updateTick++;
 return feedDelay!==0?feedDelay-1:0;
}
export function advanceNativeLighting(clock:NativeBoardClock):void{
 const speeds=[-1.6,1.8,2.2];
 for(let i=0;i<3;i++){
  // The source member is float; literals are double, then assigned to float.
  const x=Math.fround(clock.lighting[i]+speeds[i]);
  clock.lighting[i]=x>640?0:x<0?640:x;
 }
}
export function nativeLightingDraw(clock:NativeBoardClock){
 return clock.lighting.flatMap((x,i)=>[x,x-640].map(at=>({x:Math.trunc(at)||0,y:365,alpha:[40,100,70][i],mirror:i===2})));
}
export function nativeBubbleDraw(bubbles:readonly NativeBubble[]){
 return bubbles.map(b=>({x:Math.trunc(Math.fround(b.x+b.shake))||0,y:Math.trunc(b.y)||0,frame:b.type}));
}
export function nativePreviewDraw(b:{hasBlip:boolean;alienTimer:number;nextInvader:string;alienSpawnX:number;alienSpawnY:number;alienSpawnX2:number;alienSpawnY2:number;tickCount:number}){
 if(!b.hasBlip||b.alienTimer<1||b.alienTimer>225)return [];
 const frame=Math.trunc(b.tickCount/4);
 const p=[{x:b.alienSpawnX+40,y:280+40,frame:frame%5}];
 if(['mixed','psycho-balrog','destructor-ulysees','balrog-bilaterus'].includes(b.nextInvader))
  p.push({x:b.alienSpawnX2+40,y:(b.nextInvader==='destructor-ulysees'?280:b.alienSpawnY2)+40,frame:(frame+2)%5});
 return p;
}
// Abstract the actual production overlay command path for real Graphics
// tests without requiring the browser or original commercial art assets.
interface CelPainter<I,M>{
 PushState():void;PopState():void;SetDrawMode(mode:M):void;
 DrawImageCel(image:I,x:number,y:number,frame:number):void;
}
export function drawNativeBubbleOverlay<I,M>(g:CelPainter<I,M>,bubbles:readonly NativeBubble[],image:I,additive:M):void{
 g.PushState();
 try{g.SetDrawMode(additive);for(const b of nativeBubbleDraw(bubbles))g.DrawImageCel(image,b.x,b.y,b.frame);}
 finally{g.PopState();}
}
