// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager,type Image} from 'poplib-web';
import {classicExtras,EXTRA,manualBubbles,hasExtra,classicExtraNotice} from '../gameplay/ClassicExtras.js';
import {lt} from '../i18n/Localizer.js';
import {cosmeticRand} from '../gameplay/ClassicEffects.js';
export function alternateBackdrop(owner:object){return (classicExtras(owner)&(EXTRA.void|EXTRA.space))!==0;}
/** Returns true when ordinary water and floor overlays should be drawn. */
export function drawClassicBackdrop(g:Graphics,owner:object,image:Image,tick:number):boolean{
 const f=classicExtras(owner);
 if(f&EXTRA.void){g.PushState();try{g.SetColor(Color.White);g.FillRect(0,0,640,480);}finally{g.PopState();}return false;}
 if(f&EXTRA.space){
  g.PushState();try{
   g.SetColor(Color.Black);g.FillRect(0,0,640,480);
   for(let i=0;i<180;i++){
    const z=1+cosmeticRand(0,i+1000,3),x=(cosmeticRand(0,i+1400,640)+Math.floor(tick*z/4))%640;
    const y=cosmeticRand(0,i+1800,480),v=120+z*40;
    g.SetColor(new Color(v,v,Math.min(255,v+15)));g.FillRect(x,y,z===3?2:1,z===3?2:1);
   }
  }finally{g.PopState();}
  return false;
 }
 g.DrawImage(image,0,0);
 if(f&EXTRA.wavy){
  g.PushState();try{
   g.ClipRect(0,0,640,480);
   for(let y=0;y<480;y+=24){
    const dy=Math.round(Math.sin((tick+y*3/8)*Math.PI/36)*2);
    g.DrawImage(image,0,y+dy,new Rect(0,y,640,24));
   }
  }finally{g.PopState();}
 }
 return true;
}
export type ZombieSpecies='guppy'|'oscar'|'breeder'|'ultra'|'penta'|'grubber'|'gekko';
export function drawZombieFish(g:Graphics,res:ResourceManager,owner:object,species:ZombieSpecies,f:{x:number;y:number;size:number;mirror:boolean;hungryVisible:boolean;alpha?:number}):boolean{
 if(!hasExtra(owner,EXTRA.zombie))return false;
 const alpha=f.alpha??255;if(alpha===0)return true;
 const hungry=f.hungryVisible,cell=species==='ultra'?160:80;
 const art={guppy:'SMALLDIE',oscar:'SMALLDIE',breeder:'HUNGRYBREEDER',ultra:'ULTRA',penta:'STARCATCHER',grubber:'GRUBBER',gekko:'GEKKO'}[species];
 const row=species==='guppy'?Math.min(3,f.size===3?2:f.size===4?3:f.size):species==='oscar'?4:species==='breeder'?Math.min(2,f.size)*3+2:species==='ultra'?3:species==='penta'?2:species==='grubber'?3:5;
 const frame=species==='ultra'?9:hungry?(species==='penta'?4:6):9;
 const image=res.GetImageThrow('IMAGE_'+art);
 // Resource packs without the corresponding corpse cell retain normal art.
 if((frame+1)*cell>image.mWidth||(row+1)*cell>image.mHeight)return false;
 g.PushState();try{
  g.SetColorizeImages(alpha!==255||species==='ultra'&&hungry);
  if(alpha!==255||species==='ultra'&&hungry)g.SetColor(new Color(species==='ultra'&&hungry?0xfad75f:0xffffff,alpha));
  g.DrawImageMirror(image,Math.trunc(f.x),Math.trunc(f.y),new Rect(frame*cell,row*cell,cell,cell),species==='penta'||species==='grubber'?false:f.mirror);
 }finally{g.PopState();}
 return true;
}
export function drawClassicManualBubbles(g:Graphics,res:ResourceManager,owner:object,tick:number){
 const bubbles=manualBubbles(owner,tick);if(!bubbles.length)return;
 const image=res.GetImageThrow('IMAGE_BUBBLES');
 g.PushState();try{
  g.ClipRect(0,82,640,398);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
  for(const b of bubbles){
   const y=b.y-(tick-b.start)*(2+cosmeticRand(b.start,b.salt,4)*.4);
   if(y<82)continue;
   g.DrawImageCel(image,b.x+cosmeticRand(tick,b.salt,2),Math.trunc(y),Math.min(image.mNumCols-1,cosmeticRand(b.start,b.salt,4)));
  }
 }finally{g.PopState();}
}
export function drawClassicExtraNotice(g:Graphics,res:ResourceManager,owner:object,tick:number){
 const message=classicExtraNotice(owner,tick);if(!message)return;
 const font=res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'),text=lt(res,message),width=font.StringWidth(text)+20;
 g.PushState();try{
  g.SetColor(new Color(5,25,40,220));g.FillRect(Math.floor((640-width)/2),73,width,22);
  g.SetColor(new Color(0xffeb91));g.SetFont(font);g.DrawString(text,Math.floor((660-width)/2),88);
 }finally{g.PopState();}
}
