// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure 4-3/4-4. Mapped source drawing, not VT/invisibility,
// special colors, zombie mode or fish-song callbacks.
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {drawZombieFish} from '../screens/ClassicExtrasDrawing.js';
import {drawClassicSwimmer,drawClassicBreeder,drawClassicUltra} from '../screens/ClassicEffectDrawing.js';
import {drawAlienSprite} from '../screens/AlienSpriteDrawing.js';
import {drawAlienHealthBar,drawTargetMarker} from '../screens/CombatIndicatorDrawing.js';
export type NativeFishArt='guppy'|'breeder'|'oscar'|'ultra';
export interface NativeFishDrawState{
 x:number;y:number;vx:number;prevVX:number;turn:number;eat:number;
 size:number;growth:number;frame:number;hunger:number;hungerFade:number;
}
// Fish::Draw/Breeder::Draw: a small positive vx truncates to zero,
// and uses the PREVIOUS direction. Negative vx always faces left.
export function nativeOrdinaryMirror(vx:number,prev:number,turn:number){
 return turn!==0?turn>0:!(vx<0||Math.trunc(vx)===0&&prev<0);
}
export function drawNativeOrdinaryFish(g:Graphics,res:ResourceManager,kind:NativeFishArt,f:NativeFishDrawState,blip:boolean,targetTimer?:number,owner?:object){
 const hungryVisible=f.hunger<301&&f.hungerFade===0;
 const mirror=nativeOrdinaryMirror(f.vx,f.prevVX,f.turn),x=Math.trunc(f.x),y=Math.trunc(f.y);
 // The base helpers implement the source's signed growth offsets and
 // distinct hungry atlas rows. Ordinary Oscar never has a growth scale.
 const pose={...f,x,y,mirror,hungryVisible,frame:f.frame,
  row:kind==='oscar'?4:kind==='ultra'?f.turn?2:f.eat>0?1:0:f.size===4?3:f.size===3?2:f.size,
  sheet:f.turn?'TURN':f.eat>0?'EAT':'SWIM',
  growth:kind==='oscar'||kind==='breeder'&&f.size===3?0:f.growth};
 g.PushState();
 try{
  if(owner&&drawZombieFish(g,res,owner,kind,pose)){}else if(kind==='breeder')drawClassicBreeder(g,res,pose);
  else if(kind==='ultra')drawClassicUltra(g,res,pose);
  else drawClassicSwimmer(g,res,pose);
  // The source phase belongs to the fish and freezes when detached.
  if(targetTimer!==undefined)drawTargetMarker(g,res,x,y,kind==='ultra'?160:80,targetTimer);
  // Native mTimesFedToday is VT-only. Web timesFed is a lifetime
  // coverage counter, so must not gate ordinary adventure markers.
  if(blip&&f.hunger<500){
   const ox=kind==='ultra'?40:0,oy=kind==='guppy'?-5:kind==='oscar'?-10:0;
   g.DrawImageCel(res.GetImageThrow('IMAGE_MISCITEMS'),x+ox,y+oy,2);
  }
 }finally{g.PopState();}
}
export type NativeDrawPet='PREGO'|'BLIP'|'AMP'|'GASH';
export interface NativePetDrawState{
 x:number;y:number;vx:number;prev:number;turn:number;frame:number;
 birthTicks?:number;birthInterval?:number;chargeTicks?:number;chargeInterval?:number;
 clicks?:number;pulse?:number;eatTicks?:number;
}
// Ordinary selected pets have no morph, sleep, special colors or VT effects.
export function drawNativeOrdinaryPet(g:Graphics,res:ResourceManager,kind:NativeDrawPet,p:NativePetDrawState,battle:boolean){
 const x=Math.trunc(p.x),y=Math.trunc(p.y),amp=kind==='AMP',w=amp?160:80,h=amp?60:80;
 let frame=p.frame,row=p.turn?1:0;
 if(kind==='PREGO'){
  row=p.turn?2:0;
  if(!p.turn){
   const t=p.birthTicks!,n=p.birthInterval!;
   if(n-200<t){
    if(t<n-190){row=3;frame=Math.trunc((t-n+200)/2);}
    else if(n-5<t){row=3;frame=t-n+10;}
    else row=1;
   }
  }
 }else if(kind==='GASH'&&!p.turn&&p.eatTicks!>0)row=2;
 const src=new Rect(frame*w,row*h,w,h),mirror=nativeOrdinaryMirror(p.vx,p.prev,p.turn);
 g.PushState();
 try{
  g.DrawImageMirror(res.GetImageThrow('IMAGE_'+kind),x,y,src,mirror);
  if(amp&&(p.chargeTicks!>=p.chargeInterval!||p.chargeTicks!<0&&!battle)){
   const clicks=p.chargeTicks!>=p.chargeInterval!?p.clicks!:0;
   g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
   g.SetColor(new Color(255,clicks===0?255:clicks===1?200:100,clicks===0?200:100,Math.min(255,Math.trunc(Math.abs(p.pulse!)*2*255))));
   g.DrawImageMirror(res.GetImageThrow('IMAGE_AMPCHARGE'),x,y,src,mirror);
  }
 }finally{g.PopState();}
}
export type NativeOrdinaryAlienArt='GUS'|'BALROG'|'PSYCHOSQUID'|'DESTRUCTOR'|'ULYSSES';
export interface NativeAlienDrawState{
 x:number;y:number;vx:number;turn:number;frame:number;spawn:number;hitFlash:number;health:number;
 special:number;healing:boolean;
}
export function drawNativeOrdinaryAlien(g:Graphics,res:ResourceManager,art:NativeOrdinaryAlienArt,a:NativeAlienDrawState,blip:boolean){
 const special=a.special!==0&&(art==='PSYCHOSQUID'||art==='ULYSSES'),gusHit=art==='GUS'&&a.hitFlash>0;
 const row=gusHit?2:special?art==='PSYCHOSQUID'?4:2:(a.turn?1:0)+(art==='PSYCHOSQUID'&&a.healing?2:0);
 const mirror=gusHit||special||!a.turn?a.vx>=0:a.turn>0;
 // Source comments identify Gus hitFlash==10 as an invalid atlas index
 // (debug assert). Preserve the existing safe frame-9 substitution.
 const frame=gusHit?Math.min(9,a.hitFlash):a.frame;
 const visible=drawAlienSprite(g,res,{art,x:a.x,y:a.y,size:160,row,frame,mirror,spawn:a.spawn,hit:a.hitFlash,healing:a.healing,gusFoodHit:gusHit,launchFlash:art==='DESTRUCTOR'?a.special:undefined});
 if(visible&&blip)drawAlienHealthBar(g,res,a.x,a.y,160,a.health,{GUS:100,BALROG:130,PSYCHOSQUID:260,DESTRUCTOR:150,ULYSSES:220}[art]);
}
