// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {classicGuppyGrowthOffset,classicBreederGrowthOffset,classicBreederRow} from '../gameplay/ClassicFishPose.js';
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

// Breeder.cpp::DrawBreeder / GetRowToDraw. Normal and hungry eating
// frames have different atlas rows, including during cross-fade.
export function drawClassicBreeder(g:Graphics,res:ResourceManager,f:{x:number;y:number;frame:number;mirror:boolean;size:number;growth:number;turn:number;eat:number;hungryVisible:boolean;hungerFade:number}){
 const row=classicBreederRow(f.size,f.turn,f.eat,f.hungryVisible);
 const offset=classicBreederGrowthOffset(f.growth);
 const dest=new Rect(Math.trunc(f.x)-offset,Math.trunc(f.y)-offset,80+2*offset,80+2*offset);
 const src=new Rect(Math.max(0,Math.min(9,f.frame))*80,row*80,80,80);
 g.PushState();g.SetColorizeImages(false);
 g.DrawImageMirror(res.GetImageThrow(f.hungryVisible?'IMAGE_HUNGRYBREEDER':'IMAGE_BREEDER'),dest,src,f.mirror);
 if(f.hungerFade>0){
  const hungrySrc=new Rect(src.mX,classicBreederRow(f.size,f.turn,f.eat,true)*80,80,80);
  g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(f.hungerFade*255/5)));
  g.DrawImageMirror(res.GetImageThrow('IMAGE_HUNGRYBREEDER'),dest,hungrySrc,f.mirror);
 }
 g.PopState();
}

// Ultra.cpp::DrawFish: when already hungry the sprite is fully tinted.
// Before the threshold and after a meal, blend the same tinted pose
// over the neutral atlas, using the existing five-tick counter.
export function drawClassicUltra(g:Graphics,res:ResourceManager,f:{x:number;y:number;frame:number;row:number;mirror:boolean;hungryVisible:boolean;hungerFade:number}){
 const image=res.GetImageThrow('IMAGE_ULTRA');
 const x=Math.trunc(f.x),y=Math.trunc(f.y),src=new Rect(f.frame*160,f.row*160,160,160);
 g.PushState();
 if(f.hungryVisible){
  g.SetColorizeImages(true);g.SetColor(new Color(0xfa,0xd7,0x5f));
  g.DrawImageMirror(image,x,y,src,f.mirror);
 }else{
  g.SetColorizeImages(false);g.DrawImageMirror(image,x,y,src,f.mirror);
  if(f.hungerFade>0){
   g.SetColorizeImages(true);g.SetColor(new Color(0xfa,0xd7,0x5f,Math.trunc(f.hungerFade*255/5)));
   g.DrawImageMirror(image,x,y,src,f.mirror);
  }
 }
 g.PopState();
}

// Penta.cpp::DrawPenta and Grubber.cpp::DrawGrubber use unmirrored
// ground atlases. Grubber's transitional hungry overlay is always row 2,
// even when the base pose is eating (native source behavior).
export function drawClassicGroundFish(g:Graphics,res:ResourceManager,f:{x:number;y:number;frame:number;hungryVisible:boolean;hungerFade:number;eat:number},grubber:boolean){
 const im=res.GetImageThrow(grubber?'IMAGE_GRUBBER':'IMAGE_STARCATCHER');
 const x=Math.trunc(f.x),y=Math.trunc(f.y),row=grubber?(f.eat>0?(f.hungryVisible?4:1):(f.hungryVisible?2:0)):(f.hungryVisible?1:0);
 const src=new Rect(f.frame*80,row*80,80,80);
 g.PushState();g.SetColorizeImages(false);
 g.DrawImageMirror(im,x,y,src,false);
 if(f.hungerFade>0){
  g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(f.hungerFade*255/5)));
  g.DrawImageMirror(im,x,y,new Rect(src.mX,grubber?160:80,80,80),false);
 }
 g.PopState();
}
