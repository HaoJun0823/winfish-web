// SPDX-License-Identifier: AGPL-3.0-only
// Missle::Draw / DrawHelper (ordinary targeted missiles, energy balls,
// and targetless Bilaterus pieces). Stanley's BALL/trail is out of scope.
import {Graphics,Rect,Color,type ResourceManager} from 'poplib-web';
export type NativeProjectileArt='missile'|'energy'|'bone'|'head1'|'head2';
export function drawNativeProjectile(g:Graphics,res:ResourceManager,kind:NativeProjectileArt,x:number,y:number,frame:number,reflected=false,cycle=1):void{
 g.PushState();
 try{
  if(kind==='energy'){
   const im=res.GetImageThrow('IMAGE_ENERGYBALL');
   g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
   g.SetColor(reflected?new Color(175,175,50,255):new Color(100,100,255,55));
   g.DrawImageCel(im,x,y,frame);
   g.SetColor(new Color(100,100,255,255));g.DrawImageCel(im,x,y,5);
  }else if(kind==='missile'){
   // Native is a raw horizontal source rectangle, not atlas cel
   // division based on mNumCols. Keep the full sixteen directions.
   g.DrawImage(res.GetImageThrow('IMAGE_MISSILE'),x,y,new Rect(frame*80,0,80,80));
  }else{
   const im=res.GetImageThrow('IMAGE_BILATERUS'),row=kind==='bone'?6:kind==='head2'?1:4;
   const src=new Rect(frame*80,row*80,80,80);
   if(kind==='bone')g.DrawImage(im,x,y,src);
   else g.DrawImageMirror(im,x,y,src,cycle%2===0);
  }
 }finally{g.PopState();}
}
