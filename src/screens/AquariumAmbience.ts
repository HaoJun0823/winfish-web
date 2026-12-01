// SPDX-License-Identifier: AGPL-3.0-only
// Native BubbleMgr uses up to 20 rising bubbles and three swimming fish in
// Hall of Fame. Cosmetic time is independent of the game RNG.
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';
export function drawAquariumAmbience(g:Graphics,res:ResourceManager,tick:number,bounds=new Rect(0,60,640,420),bubbleCount=20,fishCount=3){
 const draw=g.Create();draw.ClipRect(bounds);const bubble=res.GetImageThrow('IMAGE_BUBBLES');
 draw.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
 for(let i=0;i<bubbleCount;i++){
  const speed=[2,2.5,3,3.2,2.3,2.8][i%6],span=bounds.mHeight+bubble.GetCelHeight();
  const y=bounds.mY+bounds.mHeight-((tick*speed+i*71)%span);
  const x=bounds.mX+((i*173+31)%Math.max(1,bounds.mWidth-bubble.GetCelWidth()))+Math.sin(tick/12+i)*1.5;
  draw.DrawImageCel(bubble,Math.trunc(x),Math.trunc(y),i%4);
 }
 draw.SetDrawMode(Graphics.DRAWMODE_NORMAL);
 for(let i=0;i<fishCount;i++){
  const speed=[1.3,1.7,2.5][i%3],span=bounds.mWidth+160,phase=(tick*speed+i*233)%span,mirror=i%2===0;
  const x=bounds.mX+(mirror?phase:span-phase)-80,y=bounds.mY+20+(i*119)%Math.max(1,bounds.mHeight-100)+Math.sin(tick*Math.PI/36+i)*3;
  const src=new Rect((Math.floor(tick/2)%10)*80,(i%3)*80,80,80);
  const colors=[0xa5e5fd,0xe9bf83,0xc6b7ee],shades=[0x3a759f,0x9a624b,0x5976a7];
  draw.PushState();draw.SetColorizeImages(true);draw.SetColor(new Color(0xffffff,130));
  draw.DrawImageMirror(res.GetImageThrow('IMAGE_SIMSWIM1'),Math.trunc(x),Math.trunc(y),src,mirror);
  draw.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);draw.SetColor(new Color(shades[i%3],100));
  draw.DrawImageMirror(res.GetImageThrow('IMAGE_SIMSWIM2'),Math.trunc(x),Math.trunc(y),src,mirror);
  draw.SetColor(new Color(colors[i%3],100));
  draw.DrawImageMirror(res.GetImageThrow('IMAGE_SIMSWIM3'),Math.trunc(x),Math.trunc(y),src,mirror);draw.PopState();
 }
}
