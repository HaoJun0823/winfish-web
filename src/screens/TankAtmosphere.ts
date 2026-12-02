import {combatEffects} from '../gameplay/VirtualCombatEffects.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source: Board.cpp DrawTankBackground / MakeShadowForGameObject / DrawOverlay1,
// Shadow.cpp, BubbleMgr.cpp, DeadAlien.cpp and Shot.cpp.
// Pure visual timeline: no simulation RNG, no save-schema changes.
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {activeEffects,deathPose,cosmeticRand} from '../gameplay/ClassicEffects.js';
import {VT_ATTRACTOR_COORDS,type VirtualCombatData} from '../gameplay/VirtualCombat.js';
const colors=[0x423029,0x9a4d6f,0x2f277c,0x0f493a,0x6e5348,0x32003b];
export const BUBBULATOR_POS=[[470,300],[550,315],[550,315],[10,325],[540,315],[360,315]] as const;
export function drawFloorLighting(g:Graphics,res:ResourceManager,background:number,tick:number){
 const light=res.GetImageThrow('IMAGE_TANKLIGHTING');
 g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
 const speeds=[-1.6,1.8,2.2],opacity=[40,100,70];
 for(let i=0;i<3;i++){
  const x=Math.trunc(((i*213+tick*speeds[i])%640+640)%640);
  g.SetColor(new Color(255,255,255,opacity[i]));
  for(const at of [x,x-640])g.DrawImageMirror(light,at,365,new Rect(0,0,light.mWidth,light.mHeight),i===2);
 }
 g.PopState();g.DrawImage(res.GetImageThrow('IMAGE_TANKMASK'+background),0,365);
}
export function shadowGeometry(x:number,y:number,size:0|1|2,w:number,h:number){
 const sy=size===1?412:415-Math.trunc(Math.max(0,370-y)*30/370);
 const sx=x+(size===2?40:0);
 const alpha=Math.max(0,Math.min(255,Math.trunc((y-50)/2)*(size===2?2:1)));
 const scale=size===1?1:Math.min(1.3,Math.max(.9,(sy-y)/100))+(size===2?.4:0);
 const dx=Math.trunc(w*(scale-1)),dy=Math.trunc(h*(scale-1));
 return {x:Math.trunc(sx)-dx,y:sy-dy,w:w+dx*2,h:h+dy*2,alpha};
}
export function drawShadow(g:Graphics,res:ResourceManager,background:number,x:number,y:number,size:0|1|2=0,visibility=255){
 if(visibility<=0)return;
 const im=res.GetImageThrow('IMAGE_SHADOW'),p=shadowGeometry(x,y,size,im.mWidth,im.mHeight);
 const alpha=Math.round(p.alpha*visibility/255);if(alpha<=0)return;
 g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(colors[background-1]??0x333333,alpha));g.SetFastStretch(false);
 g.DrawImageMirror(im,new Rect(p.x,p.y,p.w,p.h),new Rect(0,0,im.mWidth,im.mHeight),false);g.PopState();
}
export function petShadow(id:number):0|1|2|null{
 return id===1?null:id===16?2:[0,7,14,20].includes(id)?1:0;
}
export function drawBubbulator(g:Graphics,res:ResourceManager,background:number,tick:number){
 const [x,y]=BUBBULATOR_POS[background-1],t=tick%500,frame=t<60?t%20:0;
 g.PushState();g.SetColorizeImages(true);g.SetColor(Color.Black);g.DrawImage(res.GetImageThrow('IMAGE_SHADOW'),x+10,y+64);g.PopState();
 g.DrawImageCel(res.GetImageThrow('IMAGE_BUBBULATOR'),x,y,frame);
}
function bubble(g:Graphics,res:ResourceManager,start:number,tick:number,x:number,y:number,salt:number){
 const age=tick-start;if(age<0||age>220)return;
 const speed=[2,2.5,3,3.2,2.3,2.8][cosmeticRand(start,salt,6)];
 const py=y-age*speed;if(py<82)return;
 const frame=cosmeticRand(start,salt+7,4),im=res.GetImageThrow('IMAGE_BUBBLES');
 g.DrawImageCel(im,Math.trunc(x)+cosmeticRand(tick,salt,2),Math.trunc(py),Math.min(frame,im.mNumCols-1));
}
export function drawTankBubbles(g:Graphics,res:ResourceManager,owner:object,tick:number,background:number,bubbulator=false){
 g.PushState();g.ClipRect(0,82,640,398);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
 if(bubbulator){
  const [x,y]=BUBBULATOR_POS[background-1];
  for(let start=Math.max(0,Math.floor((tick-220)/500)*500);start<=tick;start+=500)
   for(const offset of [13,33,53])for(let i=0;i<5+cosmeticRand(start+offset,19,5);i++)
    bubble(g,res,start+offset,tick,x+5+cosmeticRand(start,i,41),y-15-cosmeticRand(start,i+9,10),i+offset);
 }else{
  // Native spontaneous burst chance is 1/1000 per tick. Derive cosmetic
  // events from time, including a bounded lookback when loading a save.
  for(let start=Math.max(1,tick-220);start<=tick;start++)if(cosmeticRand(start,300,1000)===0)
   for(let i=0;i<2+cosmeticRand(start,301,3);i++)bubble(g,res,start,tick,150+cosmeticRand(start,i,22),400+cosmeticRand(start,i+5,6),i);
 }
 for(const d of activeEffects(owner,tick).deaths){
  const age=tick-d.start;
  for(let t=0;t<=Math.min(age,74);t+=7){
   const p=deathPose(d,t);
   for(let i=0;i<2;i++)bubble(g,res,d.start+t,tick,p.x+d.cell*.2+cosmeticRand(d.start+t,i,Math.floor(d.cell*.45)),p.y+d.cell*.2+cosmeticRand(d.start+t,i+8,Math.floor(d.cell*.45)),i+12);
  }
 }
 for(const [i,b] of combatEffects(owner,tick).bubbles.entries())bubble(g,res,b.start,tick,b.x,b.y,i+40);
 g.PopState();
}
export function drawDeadAliens(g:Graphics,res:ResourceManager,owner:object,tick:number){
 for(const d of activeEffects(owner,tick).deaths){
  if(!d.body)continue;
  const age=tick-d.start,p=deathPose(d,age);
  if(!p.alpha)continue;
  const im=res.GetImageThrow('IMAGE_'+d.art),src=new Rect(d.frame*d.cell,0,d.cell,d.cell);
  g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,p.alpha));
  g.DrawImageMirror(im,Math.trunc(p.x),Math.trunc(p.y),src,d.mirror);
  if(age<10){g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(255,255,255,(10-age)*20));for(let i=0;i<5;i++)g.DrawImageMirror(im,Math.trunc(p.x),Math.trunc(p.y),src,d.mirror);}
  g.PopState();
 }
}
export function drawDeathBursts(g:Graphics,res:ResourceManager,owner:object,tick:number){
 for(const d of activeEffects(owner,tick).deaths){
  const age=tick-d.start;
  for(let t=0;t<=Math.min(age,d.body?74:14);t+=7){
   const a=age-t;if(a>39)continue;const p=deathPose(d,t);
   for(let i=0;i<4;i++){
    const smoke=i>=2,art=smoke?(i%2?'SMOKESMALL':'SMOKETINY'):['EXPLOSION','EXPLOSIONSMALL','EXPLOSIONTINY'][cosmeticRand(d.start+t,i,3)];
    const im=res.GetImageThrow('IMAGE_'+art),frame=Math.floor(a/2);if(frame>=im.mNumCols)continue;
    const range=Math.max(1,Math.floor(d.cell*.35)),x=p.x+d.cell*.15+cosmeticRand(d.start+t,i+22,range),y=p.y+d.cell*.15+cosmeticRand(d.start+t,i+37,range)-(smoke?a*2:0);
    g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,50+cosmeticRand(d.start+t,i+41,200)));if(!smoke&&art!=='EXPLOSIONTINY')g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
    g.DrawImageCel(im,Math.trunc(x),Math.trunc(y),frame);g.PopState();
   }
  }
 }
}


/** Board::DrawOverlay0 / DrawAlienAttractorMisc. Visual state only. */
export function drawAlienAttractor(g:Graphics,res:ResourceManager,background:number,shown:boolean,combat:VirtualCombatData){
 if(!shown)return;
 const [x,y]=VT_ATTRACTOR_COORDS[background-1],im=(id:string)=>res.GetImageThrow('IMAGE_'+id);
 // The native post-spawn glow/beam counter starts at 35. The reduced
 // virtual combat model already persists the alien's age, so derive it
 // from that age instead of adding a separate save field.
 const remaining=combat.alien?Math.max(0,35-combat.alien.age):0;
 const time=remaining>0?0:combat.alien?3000:combat.timer;
 g.PushState();g.SetDrawMode(Graphics.DRAWMODE_NORMAL);g.SetColorizeImages(false);
 if(remaining>0||!combat.alien&&time<30){
  const beam=im('AA_BEAM'),rows=remaining>0?Math.min(5,remaining):5;
  g.DrawImageBox(new Rect(x-Math.floor(beam.mWidth/2)+40,y-beam.mHeight+40,beam.mWidth,rows*90),beam);
 }
 g.DrawImage(im('AA_BOTTOM'),x,y);
 if(time<30){g.DrawImage(im('AA_GLOW'),x-11,y-50);}
 else if(time<40){
  g.DrawImage(im('AA_TOP2'),x+25,y-26);
  g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc((30-time)*255/20+255)));
  g.DrawImage(im('AA_GLOW'),x-11,y-50);
 }else if(time<300){
  g.DrawImage(im('AA_TOP2'),x+25,y-26);
  const a=(300-time)%40,alpha=Math.trunc(Math.min(a,40-a)*255/20);
  g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,alpha));g.DrawImage(im('AA_TOP2'),x+25,y-26);
 }else g.DrawImage(im('AA_TOP1'),x+25,y-26);
 g.PopState();
}
