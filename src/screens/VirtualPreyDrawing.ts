// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect,type Graphics,type ResourceManager} from 'poplib-web';
import type {VirtualFood} from '../gameplay/VirtualTank.js';
export function drawVirtualPrey(g:Graphics,res:ResourceManager,f:VirtualFood){
 const p=f.prey,ultra=f.diet==='ultra',cell=ultra?160:80,turn=p?.turn??0,eat=p?.eat??0;
 const hungry=(p?.hunger??550)<301,frame=Math.max(0,Math.min(9,turn?9-Math.trunc(Math.abs(turn)/2):eat?9-Math.trunc(eat/2):Math.floor(f.age/2)%10));
 const mirror=turn>0||!turn&&(p?.vx??-1)>0;
 const key=ultra?'ULTRA':(hungry?'HUNGRY':'SMALL')+(turn?'TURN':eat?'EAT':'SWIM');
 const row=ultra?(turn?2:eat?1:0):f.diet==='oscar'?4:0;
 const x=Math.trunc(f.x-cell/2),y=Math.trunc(f.y-cell/2);
 g.PushState();
 if(ultra&&hungry){g.SetColorizeImages(true);g.SetColor(new Color(0xfad75f));}
 g.DrawImageMirror(res.GetImageThrow('IMAGE_'+key),x,y,new Rect(frame*cell,row*cell,cell,cell),mirror);
 g.PopState();
}
