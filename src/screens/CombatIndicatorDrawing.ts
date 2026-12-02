// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Rect,type ResourceManager} from 'poplib-web';
import {blipHungerVisible,blipHungerPosition,targetMarker} from '../gameplay/CombatIndicators.js';
import type {VirtualSpecies} from '../gameplay/VirtualTank.js';
export function drawTargetMarker(g:Graphics,res:ResourceManager,x:number,y:number,size:number,ticks:number,phase=0){
 const p=targetMarker(x,y,size,ticks,phase);
 g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(false);
 g.DrawImageCel(res.GetImageThrow('IMAGE_CROSSHAIR'),Math.trunc(p.x),Math.trunc(p.y),p.frame);g.PopState();
}
export function drawBlipHunger(g:Graphics,res:ResourceManager,species:VirtualSpecies,x:number,y:number,hunger:number,fed:number,blip:boolean,always=false,size=80){
 if(!blipHungerVisible(species,hunger,fed,blip,always))return;
 const p=blipHungerPosition(species,x,y);
 g.DrawImageCel(res.GetImageThrow('IMAGE_MISCITEMS'),Math.trunc(p.x),Math.trunc(p.y),2);
}
export function drawAlienHealthBar(g:Graphics,res:ResourceManager,x:number,y:number,size:number,health:number,max:number,bilaterus=false){
 const bar=res.GetImageThrow('IMAGE_HEALTHBAR'),w=Math.max(0,Math.min(bar.mWidth,Math.trunc(bar.mWidth*health/max)));
 const bx=Math.trunc(x)+(bilaterus?-20:10),by=Math.trunc(y)+size-3;
 if(w)g.DrawImage(bar,bx,by,new Rect(0,0,w,bar.mHeight));g.DrawImage(res.GetImageThrow('IMAGE_HEALTHBARTUBE'),bx,by);
}
