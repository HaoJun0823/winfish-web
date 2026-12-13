// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PixiRenderer,Graphics,Rect,Color} from 'poplib-web';
const {makePixiFixture,spriteCorners}=await import(pathToFileURL(join(process.argv[3],'tests/helpers/pixi-sampling-fixture.mjs')));
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),f=makePixiFixture(),r=await PixiRenderer.create(f.pixi,640,480,{sampling:'native-accelerated'});
const image=r.fromCanvas({width:64,height:48},2,2),s=new Rect(5,7,31,23);
for(const [id,c] of cases.entries()){
 const {op,fast,linear,mode,alpha,w,h,angle,scale,x,y}=c;
 const g=new Graphics(640,480),d=new Rect(x,y,w,h);
 g.SetColor(new Color(128,64,32,alpha));g.SetColorizeImages(true);g.SetDrawMode(mode);g.SetFastStretch(!!fast);g.SetLinearBlend(!!linear);g.Translate(3,4);
 if(scale===1)g.SetScale(1.5,.5,12,16);
 if(scale===2)g.SetScale(.5,1.25,12,16);
 switch(op){
  case 0:g.DrawImage(image,x,y);break;
  case 1:g.DrawImage(image,x,y,s);break;
  case 2:g.DrawImageMirror(image,x,y,s,true);break;
  case 3:g.DrawImageMirror(image,x,y,s,false);break;
  case 4:g.DrawImage(image,d,s);break;
  case 5:g.DrawImageMirror(image,d,s,true);break;
  case 6:g.DrawImageMirror(image,d,s,false);break;
  case 7:g.DrawImage(image,x,y,w,h);break;
  case 8:g.DrawImageF(image,x+.25,y+.75,s);break;
  case 9:g.DrawImageRotated(image,x,y,angle,8,6,s);break;
  case 10:g.DrawImageRotatedF(image,x+.25,y+.75,angle,8.5,6.25,s);break;
  case 11:g.DrawImageCel(image,x,y,3);break;
  case 12:g.DrawImageCel(image,d,3);break;
  case 13:g.DrawImageMirror(image,x,y,true);break;
  case 14:g.DrawImageRotated(image,x,y,angle,s);break;
  case 15:g.DrawImageRotatedF(image,x+.25,y+.75,angle,s);break;
 }
 assert.equal(g.commands.length,1);r.render(g.commands);const [a]=f.sprites(r),frame=a.texture.frame;
 assert.equal(f.sprites(r).length,1);
 assert.equal(a.texture.source.minFilter,a.texture.source.magFilter);
 assert.equal(a.texture.source.scaleMode,g.commands[0].sampling);
 const color=[(a.tint>>>16)&255,(a.tint>>>8)&255,a.tint&255,Math.round(a.alpha*255)];
 console.log(JSON.stringify({case:id,sampling:a.texture.source.scaleMode,blend:a.blendMode,src:[frame.x,frame.y,frame.width,frame.height],color,corners:spriteCorners(a,frame.width,frame.height)}));
}
assert.equal(f.createdSources.length,3);r.releaseImage(image);r.destroy();
