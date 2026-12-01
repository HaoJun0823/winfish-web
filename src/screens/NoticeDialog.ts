// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import {wrapLines} from './GameSelector.js';
export class NoticeDialog extends Widget implements ButtonListener{
  readonly button:DialogButton;
  constructor(private readonly resources:ResourceManager,private readonly title:string,
    private readonly message:string,private readonly close:()=>void,label='OK'){
    super();this.Resize(0,0,640,480);
    const image=resources.GetImageThrow('IMAGE_DIALOGBUTTON'),cw=Math.trunc(image.mWidth/3);
    this.button=new DialogButton(image,1,this);this.button.mLabel=label;
    this.button.mNormalRect=new Rect(0,0,cw,image.mHeight);this.button.mOverRect=new Rect(cw,0,cw,image.mHeight);
    this.button.mDownRect=new Rect(cw*2,0,cw,image.mHeight);
    this.button.SetFont(resources.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));
    this.button.SetColor(0,new Color(0xffff64));this.button.SetColor(1,Color.White);
    this.button.Resize(264,320,112,image.mHeight);this.AddWidget(this.button);
  }
  override Draw(g:Graphics):void{
    g.SetColor(new Color(0,0,0,100));g.FillRect(0,0,640,480);
    g.DrawImageBox(new Rect(126,124,388,248),this.resources.GetImageThrow('IMAGE_DIALOG'));
    const head=this.resources.GetFontThrow('FONT_JUNGLEFEVER15OUTLINE');
    g.SetFont(head);g.SetColor(new Color(0xffc800));g.DrawString(this.title,320-Math.trunc(head.StringWidth(this.title)/2),184);
    const body=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE');g.SetFont(body);g.SetColor(Color.White);
    let y=224;for(const row of wrapLines(body,this.message,320)){
      g.DrawString(row,320-Math.trunc(body.StringWidth(row)/2),y);y+=body.GetLineSpacing()+2;
    }
  }
  ButtonDepress():void{this.close();}
}
