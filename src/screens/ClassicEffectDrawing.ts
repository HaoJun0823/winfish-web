// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics,Color,type ResourceManager} from 'poplib-web';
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
