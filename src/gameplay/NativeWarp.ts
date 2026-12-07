// SPDX-License-Identifier: AGPL-3.0-only
// Warp.cpp and Alien::SpawnWarp / Bilaterus::SpawnWarp. The ordinary
// invisible-to-mouse sibling outlives its creating alien independently.
export interface NativeWarp{x:number;y:number;remaining:number}
export function initialNativeWarp(x:number,y:number,bilaterus=false):NativeWarp{
 return {x:Math.trunc(x)+(bilaterus?-10:30),y:Math.trunc(y)-(bilaterus?70:40),remaining:36};
}
export function tickNativeWarp(w:NativeWarp,paused:boolean,remove:()=>void){
 if(paused)return;
 if(w.remaining<1)remove();
 // Source SafeDelete defers disposal; even a detached Warp decrements.
 w.remaining--;
}
export function nativeWarpFrame(w:NativeWarp){return 17-Math.trunc(w.remaining/2);}
export function nativeWarpDraw(w:NativeWarp){
 const frame=nativeWarpFrame(w);
 return frame<0?[]:[
  {art:'WARPHOLE',x:w.x+20,y:w.y,frame,additive:false},
  {art:'WARPGLOW',x:w.x,y:w.y,frame,additive:true}
 ];
}

interface WarpPainter<I,M>{
 PushState():void;PopState():void;SetDrawMode(mode:M):void;ClipRect(x:number,y:number,w:number,h:number):void;
 DrawImageCel(image:I,x:number,y:number,frame:number):void;
}
export function drawNativeWarpQueue<I,M>(g:WarpPainter<I,M>,list:readonly NativeWarp[],image:(name:string)=>I,normal:M,additive:M,widgetClip=false):void{
 for(const w of list)for(const d of nativeWarpDraw(w)){
  g.PushState();
  try{if(widgetClip)g.ClipRect(w.x,w.y,100,220);g.SetDrawMode(d.additive?additive:normal);g.DrawImageCel(image(d.art),d.x,d.y,d.frame);}
  finally{g.PopState();}
 }
}
