// SPDX-License-Identifier: AGPL-3.0-only
// Alien.cpp::DrawAlien. Return false during emergence so callers do not
// show a health tube before the source sprite is fully drawn.
import {Graphics,Rect,Color,type ResourceManager} from 'poplib-web';
export interface AlienSpritePose{
 art:string;x:number;y:number;size:number;row:number;frame:number;mirror:boolean;
 spawn:number;hit:number;healing?:boolean;gusFoodHit?:boolean;mini?:boolean;launchFlash?:number;
}
export function drawAlienSprite(g:Graphics,res:ResourceManager,p:AlienSpritePose){
 const {size,row,mirror}=p,art=res.GetImageThrow('IMAGE_'+p.art);
 const x=Math.trunc(p.x),y=Math.trunc(p.y),frame=Math.max(0,Math.min(9,p.frame));
 const src=new Rect(frame*size,row*size,size,size);
 if(p.spawn>9)return false;
 if(p.spawn>0){
  const inset=Math.trunc(size*p.spawn/10);
  g.DrawImageMirror(art,new Rect(x+Math.trunc(inset/2),y+Math.trunc(inset/2),size-inset,size-inset),src,mirror);
  return false;
 }
 g.DrawImageMirror(art,x,y,src,mirror);
 const flash=p.hit&&!p.gusFoodHit&&!p.healing&&!p.mini?Math.min(255,p.hit*25):
  p.art==='DESTRUCTOR'&&p.launchFlash&&p.launchFlash<10?Math.trunc(Math.min(p.launchFlash,10-p.launchFlash)*255/5):0;
 if(flash){
  g.PushState();g.SetColorizeImages(true);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(255,255,255,flash));
  g.DrawImageMirror(art,x,y,src,mirror);g.PopState();
 }
 return true;
}
