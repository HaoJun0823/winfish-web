import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import {wrapLines} from './GameSelector.js';
export class NoticeDialog extends Widget implements ButtonListener{
  readonly button:DialogButton;private cancel?:()=>void;
  constructor(private readonly resources:ResourceManager,private readonly title:string,
    private readonly message:string,private readonly close:()=>void,label='OK',cancel?:()=>void){
    super();this.cancel=cancel;this.Resize(0,0,640,480);
    const image=resources.GetImageThrow('IMAGE_DIALOGBUTTON'),cw=Math.trunc(image.mWidth/3);
    this.button=new DialogButton(image,1,this);this.button.mLabel=lt(resources,label);
    this.button.mNormalRect=new Rect(0,0,cw,image.mHeight);this.button.mOverRect=new Rect(cw,0,cw,image.mHeight);
    this.button.mDownRect=new Rect(cw*2,0,cw,image.mHeight);
    this.button.SetFont(resources.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));
    this.button.SetColor(0,new Color(0xffff64));this.button.SetColor(1,Color.White);
    this.button.Resize(cancel?193:264,320,112,image.mHeight);this.AddWidget(this.button);
    if(cancel){
      const b=new DialogButton(image,2,this);b.mLabel=tr(resources,'No');
      b.mNormalRect=new Rect(0,0,cw,image.mHeight);b.mOverRect=new Rect(cw,0,cw,image.mHeight);b.mDownRect=new Rect(cw*2,0,cw,image.mHeight);
      b.SetFont(resources.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));b.SetColor(0,new Color(0xffff64));b.SetColor(1,Color.White);
      b.Resize(335,320,112,image.mHeight);this.AddWidget(b);
    }
  }
  override Draw(g:Graphics):void{
    g.SetColor(new Color(0,0,0,100));g.FillRect(0,0,640,480);
    g.DrawImageBox(new Rect(126,124,388,248),this.resources.GetImageThrow('IMAGE_DIALOG'));
    const head=this.resources.GetFontThrow('FONT_JUNGLEFEVER15OUTLINE');
    g.SetFont(head);g.SetColor(new Color(0xffc800));const title=lt(this.resources,this.title);g.DrawString(title,320-Math.trunc(head.StringWidth(title)/2),184);
    const body=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE');g.SetFont(body);g.SetColor(Color.White);
    let y=224;for(const row of wrapLines(body,lt(this.resources,this.message),320)){
      g.DrawString(row,320-Math.trunc(body.StringWidth(row)/2),y);y+=body.GetLineSpacing()+2;
    }
  }
  ButtonDepress(id:number):void{if(id===2)this.cancel?.();else this.close();}
}
