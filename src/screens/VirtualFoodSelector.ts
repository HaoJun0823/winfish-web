// SPDX-License-Identifier: AGPL-3.0-only
// Source: FoodDialog.cpp. The selector is nonmodal; the tank below it keeps running.
import {Widget,DialogButton,Graphics,Color,Rect,type ResourceManager,type ButtonListener} from 'poplib-web';
import {VT_SPECIAL_FOODS,type VirtualSpecialFood,type VirtualTankModel} from '../gameplay/VirtualTank.js';
import {lt} from '../i18n/Localizer.js';

export class VirtualFoodSelector extends Widget implements ButtonListener{
 private over=-1;private pressed=-1;
 readonly diets:readonly VirtualSpecialFood[];
 constructor(private readonly res:ResourceManager,private readonly model:VirtualTankModel,private readonly close:()=>void,private readonly click:()=>void){
  super();this.Resize(0,65,640,60);
  this.diets=VT_SPECIAL_FOODS.filter(d=>model.requiredFoods.includes(d));
  const image=res.GetImageThrow('IMAGE_MAINBUTTON'),cw=image.GetCelWidth();
  const button=new DialogButton(image,99,this);
  button.mNormalRect=new Rect(0,0,cw,image.mHeight);button.mOverRect=new Rect(cw,0,cw,image.mHeight);button.mDownRect=new Rect(2*cw,0,cw,image.mHeight);
  button.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));button.mLabel=lt(res,'CLOSE');button.SetColor(0,new Color(0xffff00));button.SetColor(1,Color.White);
  button.Resize(530,10,100,image.mHeight);button.mDoFinger=true;this.AddWidget(button);
 }
 private x(i:number){return 300-this.diets.length*28+i*56;}
 private at(x:number,y:number){return this.diets.findIndex((_,i)=>new Rect(this.x(i),2,50,50).Contains(x,y));}
 override MouseMove(x:number,y:number){this.over=this.at(x,y);this.MarkDirty();}
 override MouseDrag(x:number,y:number){this.MouseMove(x,y);}
 override MouseLeave(){this.over=-1;this.pressed=-1;this.MarkDirty();}
 override MouseDown(x:number,y:number){this.pressed=this.over=this.at(x,y);this.MarkDirty();}
 override MouseUp(x:number,y:number){
  const i=this.at(x,y);if(i>=0&&i===this.pressed){if(!this.model.feedOneSpecial(this.diets[i]))this.click();}
  this.pressed=-1;this.over=i;this.MarkDirty();
 }
 ButtonPress(){this.click();}
 ButtonDepress(){this.close();}
 override Draw(g:Graphics){
  const im=(id:string)=>this.res.GetImageThrow('IMAGE_'+id);
  g.SetColor(new Color(0,0,0,176));g.FillRect(0,0,640,60);g.SetColor(Color.White);g.DrawRect(0,0,639,59);
  const font=this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE');g.SetFont(font);g.SetColor(new Color(0xffff00));
  g.DrawString(lt(this.res,'SELECT'),10,font.GetAscent()+5);g.DrawString(lt(this.res,'FOOD'),10,font.GetAscent()+font.GetHeight());
  this.diets.forEach((diet,i)=>{
   const x=this.x(i),y=2,offset=this.pressed===i?1:0,xx=x+offset,yy=y+offset;
   g.DrawImage(im(this.pressed===i?'MENUBTND2':this.over===i?'MENUBTNO':'MENUBTNU'),x,y);
   const icon=g.Create();icon.ClipRect(x,y,57,58);
   if(diet==='guppy')icon.DrawImageCel(im('SMALLSWIM'),xx-10,yy-17,0,0);
   else if(diet==='star'||diet==='larva')icon.DrawImageCel(im('MONEY'),xx-8,yy-(diet==='star'?12:15),0,diet==='star'?2:5);
   else if(diet==='oscar'||diet==='ultra')icon.DrawImageCel(im(diet==='oscar'?'SCL_OSCAR':'SCL_ULTRA'),xx+8,yy+3,0);
   else icon.DrawImage(im(diet==='chicken'?'CHICKEN':diet==='pizza'?'PIZZA':'ICECREAM'),xx+(diet==='ice-cream'?13:8),yy+(diet==='ice-cream'?0:2));
   g.DrawImage(im('MENUBUTTONREFLECTION'),x,y,new Rect(0,0,im('MENUBUTTONREFLECTION').mWidth,40));
  });
 }
}
