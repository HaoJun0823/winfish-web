import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Interim pause panel using the original dialog artwork; OptionsDialog parity is pending.
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
export type TankMenuAction='resume'|'restart'|'exit'|'options';
export class TankMenu extends Widget implements ButtonListener{
  constructor(private readonly resources:ResourceManager,private readonly onAction:(action:TankMenuAction)=>void){
    super();this.Resize(0,0,640,480);this.mZOrder=100;
    const im=resources.GetImageThrow('IMAGE_DIALOGBUTTON'),cw=Math.trunc(im.mWidth/3);
    for(const [id,label,y] of [[0,'Continue',211],[1,'Restart Tank',259],[2,'Main Menu',307],[3,'Options',355]] as const){
      const b=new DialogButton(im,id,this);b.mLabel=lt(this.resources,label);b.mDoFinger=true;
      b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);
      b.mDownRect=new Rect(2*cw,0,cw,im.mHeight);b.SetFont(resources.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));
      b.SetColor(0,new Color(0xffff64));b.SetColor(1,Color.White);
      b.Resize(235,y,170,im.mHeight);this.AddWidget(b);
    }
  }
  override Draw(g:Graphics):void{
    g.SetColor(new Color(0,0,0,100));g.FillRect(0,0,640,480);
    g.DrawImageBox(new Rect(126,124,388,294),this.resources.GetImageThrow('IMAGE_DIALOG'));
    const f=this.resources.GetFontThrow('FONT_JUNGLEFEVER15OUTLINE');
    g.SetFont(f);g.SetColor(new Color(0xffc800));g.DrawString(lt(this.resources,'Game Paused'),320-Math.trunc(f.StringWidth(lt(this.resources,'Game Paused'))/2),184);
  }
  ButtonDepress(id:number){const action=(['resume','restart','exit','options'] as const)[id];if(action)this.onAction(action);}
}
