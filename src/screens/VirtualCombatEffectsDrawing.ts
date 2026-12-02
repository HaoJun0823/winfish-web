// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
import {combatEffects,debrisPose,burstPose} from '../gameplay/VirtualCombatEffects.js';
const art={3:'EXPLOSION',4:'EXPLOSIONSMALL',5:'EXPLOSIONTINY',6:'SMOKETINY',7:'SMOKESMALL',8:'SMOKEMISSILE'} as const;
export function drawVirtualCombatEffects(g:Graphics,res:ResourceManager,owner:object,tick:number){
 const e=combatEffects(owner,tick),im=(s:string)=>res.GetImageThrow('IMAGE_'+s);
 for(const d of e.debris){
  const p=debrisPose(d,tick-d.start);if(!p)continue;
  g.DrawImageMirror(im('BILATERUS'),Math.trunc(p.x),Math.trunc(p.y),new Rect(p.frame*80,d.row*80,80,80),p.mirror);
 }
 for(const b of e.bursts){
  const p=burstPose(b,tick-b.start);if(!p)continue;
  const image=im(art[b.kind]);if(p.frame>=image.mNumCols)continue;
  g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,b.alpha));
  if(b.kind===3||b.kind===4)g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
  g.DrawImageCel(image,Math.trunc(p.x),Math.trunc(p.y),p.frame);g.PopState();
 }
 for(const f of e.flashes){
  const age=tick-f.start-1;if(age<0||age>=14)continue;
  // Board sets the Virtual Tank laser strength to eight: rows 2 and 3.
  const image=im('LASERS'),frame=Math.min(image.mNumCols-1,age),x=Math.trunc(f.x),y=Math.trunc(f.y);
  g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(5,150,250,100));
  g.DrawImageCel(image,x,y,frame,2);
  g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColor(new Color(5,150,250));
  g.DrawImageCel(image,x,y,frame,2);g.SetColor(Color.White);g.DrawImageCel(image,x,y,frame,3);g.PopState();
 }
}
