import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// PetDialog.cpp: 10,120 then 50px down; 52px across; right column.
import {Widget,ButtonWidget,DialogButton,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import {PET_ART} from '../gameplay/Tank1Model.js';
export function prestoPosition(id:number):[number,number]{
  if(id<0||id>=24||!Number.isInteger(id))throw Error('Invalid Presto form');
  if(id<7)return [10,120+50*id];
  if(id<18)return [62+52*(id-7),420];
  return [582,420-50*(id-17)];
}
// Native for loop x=62; x<634; x+=52 => 11 entries, IDs 7..17.
// Remaining IDs 18..23 occupy right column y=370..120.
export class PrestoDialog extends Widget implements ButtonListener{
  constructor(private readonly res:ResourceManager,unlocked:readonly number[],private readonly choose:(id:number)=>void,private readonly sound:()=>void){
    super();this.Resize(0,0,640,480);
    for(const id of unlocked){
      const b=new ButtonWidget(id,this);const [x,y]=prestoPosition(id);b.Resize(x,y,50,50);
      b.mButtonImage=res.GetImageThrow('IMAGE_PETBTNU');b.mOverImage=res.GetImageThrow('IMAGE_PETBTNO');b.mDownImage=b.mOverImage;b.mDoFinger=true;
      const img=res.GetImageThrow('IMAGE_SCL_'+PET_ART[id]);
      const icon=new class extends Widget{override Draw(g:Graphics){const src=img.GetCelRect(0);g.DrawImage(img,new Rect(5,5,40,40),src);}}();
      icon.Resize(0,0,50,50);icon.mMouseVisible=false;b.AddWidget(icon);this.AddWidget(b);
    }
    const im=res.GetImageThrow('IMAGE_MAINBUTTON'),cw=Math.floor(im.mWidth/3),b=new DialogButton(im,99,this);
    b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);b.mDownRect=new Rect(cw*2,0,cw,im.mHeight);
    b.mLabel=tr(res,'CANCEL');b.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.Resize(270,30,100,im.mHeight);this.AddWidget(b);
  }
  ButtonPress(){this.sound();}
  ButtonDepress(id:number){this.choose(id===99?-1:id);}
  override Draw(g:Graphics){
    g.SetColor(new Color(0,0,0,176));g.FillRect(0,0,70,480);g.FillRect(570,0,70,480);g.FillRect(70,0,500,70);g.FillRect(70,410,500,70);
    g.SetColor(Color.White);g.DrawRect(70,70,500,340);
    const f=this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE');g.SetFont(f);g.SetColor(new Color(0xffff00));g.DrawString(lt(this.res,'PRESTO CHANGE-O'),320-Math.floor(f.StringWidth(lt(this.res,'PRESTO CHANGE-O'))/2),25);
  }
}
