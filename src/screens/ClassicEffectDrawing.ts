// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {classicGuppyGrowthOffset} from '../gameplay/ClassicFishPose.js';
import {activeEffects,warpFrame,chompFrame} from '../gameplay/ClassicEffects.js';
export function drawWarps(g:Graphics,res:ResourceManager,owner:object,tick:number){
 for(const w of activeEffects(owner,tick).warps){
  const frame=warpFrame(tick-w.start);if(frame<0)continue;
  g.PushState();
  g.DrawImageCel(res.GetImageThrow('IMAGE_WARPHOLE'),Math.trunc(w.x)+20,Math.trunc(w.y),frame);
  g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
  g.DrawImageCel(res.GetImageThrow('IMAGE_WARPGLOW'),Math.trunc(w.x),Math.trunc(w.y),frame);
  g.PopState();
 }
}
export function drawChomps(g:Graphics,res:ResourceManager,owner:object,tick:number){
 for(const c of activeEffects(owner,tick).chomps){
  const frame=chompFrame(tick-c.start-c.delay);if(frame<0)continue;
  g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,c.alpha));
  g.DrawImageCel(res.GetImageThrow('IMAGE_CHOMP'),Math.trunc(c.x),Math.trunc(c.y),frame);g.PopState();
 }
}

// Gekko.cpp::DrawGekko / GetDrawRow: a hungry row fades over the
// normal pose, preserving mirror, source frame and graphics state.
export function drawClassicGekko(g:Graphics,res:ResourceManager,f:{x:number;y:number;frame:number;row:number;mirror:boolean;hungerFade:number;turn:number;eat:number}){
 const image=res.GetImageThrow('IMAGE_GEKKO'),x=Math.trunc(f.x),y=Math.trunc(f.y);
 g.DrawImageMirror(image,x,y,new Rect(f.frame*80,f.row*80,80,80),f.mirror);
 if(f.hungerFade>0){
  const row=f.turn?4:f.eat>0?6:3;
  g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(f.hungerFade*255/5)));
  g.DrawImageMirror(image,x,y,new Rect(f.frame*80,row*80,80,80),f.mirror);g.PopState();
 }
}

// Fish.cpp::DrawFish and Oscar.cpp::DrawFish. Preserve original atlas
// rows and mirror; hunger overlay is visual only.
export function drawClassicSwimmer(g:Graphics,res:ResourceManager,f:{x:number;y:number;frame:number;row:number;mirror:boolean;size:number;growth:number;sheet:string;hungryVisible:boolean;hungerFade:number}){
 const im=(key:string)=>res.GetImageThrow('IMAGE_'+key);
 const key=(f.hungryVisible?'HUNGRY':'SMALL')+f.sheet;
 const src=new Rect(Math.max(0,Math.min(9,f.frame))*80,f.row*80,80,80);
 const offset=classicGuppyGrowthOffset(f.growth,f.size);
 const dest=new Rect(Math.trunc(f.x)-offset,Math.trunc(f.y)-offset,80+offset*2,80+offset*2);
 g.PushState();
 if(f.size===3){
  g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,155));
  g.DrawImageMirror(im(key),dest,src,f.mirror);
  if(!f.hungryVisible||f.hungerFade){
   g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
   g.SetColor(new Color(255,255,255,Math.trunc((5-f.hungerFade)*200/5)));
   g.DrawImageMirror(im(key),dest,src,f.mirror);
  }
 }else{
  g.SetColorizeImages(false);g.DrawImageMirror(im(key),dest,src,f.mirror);
  if(f.hungerFade>0){
   g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(f.hungerFade*255/5)));
   g.DrawImageMirror(im('HUNGRY'+f.sheet),dest,src,f.mirror);
  }
 }
 g.PopState();
}
