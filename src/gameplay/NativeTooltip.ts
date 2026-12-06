// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Board slot tooltips. Native MenuButtonWidget / ToolTipWidget
// reuse a single mouse-invisible label widget per button.
import {Widget,Graphics,Color,type Font} from 'poplib-web';
export const nativeSlotTooltip:Readonly<Record<number,string>>={
 1:'buy breeder',2:'upgrade food quality',3:'upgrade food quantity',
 4:'buy carnivore',9:'buy ultravore',10:'upgrade weapon',11:'buy egg piece'
};
export class NativeTooltip extends Widget{
 constructor(readonly text:string,private readonly font:Font){
  super();this.mMouseVisible=false;
  this.Resize(0,0,font.StringWidth(text)+10,font.GetHeight()+12);
 }
 show(owner:Widget){
  const parent=owner.mParent;if(!parent)return;
  this.Resize(owner.mX+15,owner.mY+60,this.mWidth,this.mHeight);
  parent.AddWidget(this);
 }
 hide(){this.mParent?.RemoveWidget(this);}
 override Update(){this.mParent?.BringToFront(this);}
 override Draw(g:Graphics){
  g.SetColor(new Color(255,255,200));g.FillRect(0,0,this.mWidth,this.mHeight);
  g.SetColor(Color.Black);g.DrawRect(0,0,this.mWidth-1,this.mHeight-1);
  g.SetFont(this.font);g.DrawString(this.text,5,this.font.GetAscent()+Math.trunc((this.mHeight-this.font.GetHeight())/2));
 }
}
