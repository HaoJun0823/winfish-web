// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {bilaterusBoneFrame} from '../gameplay/CombatGeometry.js';
import {type VirtualAlien,type VirtualHead,VT_ALIEN_ART,VT_ALIEN_HP} from '../gameplay/VirtualCombat.js';

export function drawVirtualAlien(g:Graphics,res:ResourceManager,a:VirtualAlien,blip:boolean){
 const im=(name:string)=>res.GetImageThrow('IMAGE_'+name),art=im(VT_ALIEN_ART[a.kind]);
 if(a.kind==='bilaterus'){
  const body=a.body??{passive:a.heads===2?{x:a.x,y:a.y,health:100,vx:0,vy:0,hit:0}:null,
   bones:Array.from({length:6},()=>({x:a.x,y:a.y})),switchTicks:0};
  const drawHead=(h:VirtualHead,kind:0|1,active:boolean)=>{
   if(a.age<9)return;
   const dx=h.x-body.bones[0].x;
   const angled=!active&&dx>-30&&dx<36;
   const row=(kind===1?0:3)+(angled?0:2),frame=angled?bilaterusBoneFrame(h.x,body.bones[0].x):
    active?(kind===0?Math.floor(a.age/2)%10:Math.abs(a.age%20-(a.age%20<10?9:10))):4;
   const src=new Rect(frame*80,row*80,80,80);
   const shrink=a.age<15?((15-a.age)/7)*(active?.8:1):0;
   const inset=shrink>0?Math.trunc(80*(active?shrink*shrink:shrink)):0;
   const x=Math.trunc(h.x),y=Math.trunc(h.y),mirror=!angled&&h.vx>0;
   g.DrawImageMirror(art,new Rect(x+Math.floor(inset/2),y+Math.floor(inset/2),80-inset,80-inset),src,mirror);
   if(h.hit&&a.age>=15){g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,h.hit*25));g.DrawImageMirror(art,x,y,src,mirror);g.PopState();}
  };
  if(body.passive)drawHead(body.passive,a.head===0?1:0,false);
  if(a.age>=15)for(let i=5;i>=0;i--){
   const b=body.bones[i],prev=i===0?a:body.bones[i-1];
   g.DrawImageCel(art,Math.trunc(b.x),Math.trunc(b.y),bilaterusBoneFrame(b.x,prev.x),6+i%2);
  }
  drawHead(a,a.head,true);
  if(blip){const bar=im('HEALTHBAR'),w=Math.max(0,Math.min(bar.mWidth,Math.trunc(bar.mWidth*a.health/100))),x=Math.trunc(a.x)-20,y=Math.trunc(a.y)+77;
   if(w)g.DrawImage(bar,x,y,new Rect(0,0,w,bar.mHeight));g.DrawImage(im('HEALTHBARTUBE'),x,y);}
  return;
 }
 const row=a.kind==='psychosquid'&&a.healing?2:a.kind==='ulysees'&&a.launchFlash?2:0;
 const frame=a.kind==='ulysees'&&a.launchFlash?Math.max(0,Math.min(9,a.launchFlash>20?9-Math.floor((a.launchFlash-20)/2):Math.floor((a.launchFlash-1)/2))):Math.floor(a.age/3)%10;
 const x=Math.trunc(a.x),y=Math.trunc(a.y),src=new Rect(frame*160,row*160,160,160);
 g.PushState();
 if(a.age<15){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.round(a.age*255/15)));}
 g.DrawImageMirror(art,x,y,src,a.vx>0);g.PopState();
 if(a.hit&&a.age>=15){g.PushState();g.SetColorizeImages(true);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(255,255,255,a.hit*25));g.DrawImageMirror(art,x,y,src,a.vx>0);g.PopState();}
 if(blip){const bar=im('HEALTHBAR'),w=Math.max(0,Math.min(bar.mWidth,Math.trunc(bar.mWidth*a.health/VT_ALIEN_HP[a.kind])));
  if(w)g.DrawImage(bar,x+10,y+157,new Rect(0,0,w,bar.mHeight));g.DrawImage(im('HEALTHBARTUBE'),x+10,y+157);}
}
