import {drawAlienSprite} from './AlienSpriteDrawing.js';
import {drawAlienHealthBar} from './CombatIndicatorDrawing.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {leaderCel} from '../gameplay/VirtualBilaterusMotion.js';
import {bilaterusBoneFrame} from '../gameplay/CombatGeometry.js';
import {type VirtualAlien,type VirtualHead,VT_ALIEN_ART,VT_ALIEN_HP,virtualAlienCel} from '../gameplay/VirtualCombat.js';

export function drawVirtualAlien(g:Graphics,res:ResourceManager,a:VirtualAlien,blip:boolean){
 const im=(name:string)=>res.GetImageThrow('IMAGE_'+name),art=im(VT_ALIEN_ART[a.kind]);
 if(a.kind==='bilaterus'){
  const body=a.body??{passive:a.heads===2?{x:a.x,y:a.y,health:100,vx:0,vy:0,hit:0}:null,
   bones:Array.from({length:6},()=>({x:a.x,y:a.y})),switchTicks:0};
  const drawHead=(h:VirtualHead,kind:0|1,active:boolean)=>{
   if(a.age<9)return;
   const dx=h.x-body.bones[0].x;
   const angled=!active&&dx>-30&&dx<36;
   const pose=active&&body.leader?leaderCel(body.leader,kind):undefined;
   const row=pose?.row??((kind===1?0:3)+(angled?0:2)),frame=pose?.frame??(angled?bilaterusBoneFrame(h.x,body.bones[0].x):
    active?(kind===0?Math.floor(a.age/2)%10:Math.abs(a.age%20-(a.age%20<10?9:10))):4);
   const src=new Rect(frame*80,row*80,80,80);
   const shrink=a.age<15?((15-a.age)/7)*(active?.8:1):0;
   const inset=shrink>0?Math.trunc(80*(active?shrink*shrink:shrink)):0;
   const x=Math.trunc(h.x),y=Math.trunc(h.y),mirror=pose?.mirror??(!angled&&h.vx>0);
   g.DrawImageMirror(art,new Rect(x+Math.floor(inset/2),y+Math.floor(inset/2),80-inset,80-inset),src,mirror);
   if(h.hit&&a.age>=15){g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,h.hit*25));g.DrawImageMirror(art,x,y,src,mirror);g.PopState();}
  };
  if(body.passive)drawHead(body.passive,a.head===0?1:0,false);
  if(a.age>=15)for(let i=5;i>=0;i--){
   const b=body.bones[i],prev=i===0?a:body.bones[i-1];
   g.DrawImageCel(art,Math.trunc(b.x),Math.trunc(b.y),bilaterusBoneFrame(b.x,prev.x),6+i%2);
  }
  drawHead(a,a.head,true);
  if(blip&&a.age>=15)drawAlienHealthBar(g,res,a.x,a.y,80,a.health,100,true);
  return;
 }
 const {row,frame,mirror}=virtualAlienCel(a);
 if(drawAlienSprite(g,res,{art:VT_ALIEN_ART[a.kind],x:a.x,y:a.y,size:160,row,frame,mirror,
  spawn:Math.max(0,15-a.age),hit:a.hit,healing:a.healing,gusFoodHit:a.kind==='gus',launchFlash:a.launchFlash})&&blip)
  drawAlienHealthBar(g,res,a.x,a.y,160,a.health,VT_ALIEN_HP[a.kind]);
}
