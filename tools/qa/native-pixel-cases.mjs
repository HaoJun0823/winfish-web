// SPDX-License-Identifier: AGPL-3.0-only
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Rect,Color} from '../../../poplib-web/dist/math.js';
export function rasterCase(c,image){
 const g=new Graphics(64,48),s=new Rect(c.sx,c.sy,c.sw,c.sh),d=new Rect(c.dx,c.dy,c.dw,c.dh);
 g.SetColor(new Color(17,53,91));g.FillRect(0,0,64,48);
 if(c.clip)g.ClipRect(10,9,22,20);
 g.SetFastStretch(!!c.fast);g.SetDrawMode(c.mode);g.SetColorizeImages(true);
 g.SetColor(c.white?new Color(255,255,255,c.alpha):new Color(128,220,64,c.alpha));
 switch(c.op){
 case 0:g.DrawImage(image,c.dx,c.dy,s);break;
 case 1:g.DrawImageMirror(image,c.dx,c.dy,s,true);break;
 case 2:g.DrawImage(image,d,s);break;
 case 3:g.DrawImageMirror(image,d,s,true);break;
 case 4:g.DrawImageF(image,c.dx+.25,c.dy+.75,s);break;
 case 5:g.DrawImageRotated(image,c.dx,c.dy,c.angle,s);break;
 case 6:g.DrawImageRotatedF(image,c.dx+.5,c.dy+.5,c.angle,s);break;
 default:throw Error('Unknown raster op');
 }
 return g.commands;
}
