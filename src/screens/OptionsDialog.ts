import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Original OptionsDialog sliders and checkbox artwork. Browser display
// mode is a host action; legacy registration/update links are not included.
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import type {ClassicSettings} from '../gameplay/ClassicSettings.js';
export class OptionsDialog extends Widget implements ButtonListener{
 private dragging: 'musicVolume'|'sfxVolume'|null=null;
 constructor(private readonly res:ResourceManager,private readonly read:()=>ClassicSettings,private readonly change:(patch:Partial<ClassicSettings>)=>void,private readonly click:()=>void,private readonly close:()=>void,private readonly fullscreen?:()=>void,private readonly cursorAvailable=true){
  super();this.Resize(0,0,640,480);this.mZOrder=100;
  this.button(0,'OK',245,355,150);
  this.button(1,'Toggle Fullscreen',220,309,200).SetDisabled(!fullscreen);
 }
 private button(id:number,label:string,x:number,y:number,w:number){
  const im=this.res.GetImageThrow('IMAGE_DIALOGBUTTON'),cw=Math.trunc(im.mWidth/3),b=new DialogButton(im,id,this);
  b.mLabel=lt(this.res,label);b.mDoFinger=true;b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);b.mDownRect=new Rect(2*cw,0,cw,im.mHeight);
  b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));b.SetColor(0,new Color(0xffff64));b.SetColor(1,Color.White);b.Resize(x,y,w,im.mHeight);this.AddWidget(b);return b;
 }
 ButtonDepress(id:number){this.click();if(id===0)this.close();else if(id===1)this.fullscreen?.();}
 private slider(x:number){if(!this.dragging)return;const v=Math.round(Math.min(1,Math.max(0,(x-308)/156))*100)/100;this.change({[this.dragging]:v});this.MarkDirty();}
 override MouseDown(x:number,y:number){
  if(x>=290&&x<=485&&(y>=174&&y<=210||y>=216&&y<=252)){this.dragging=y<213?'musicVolume':'sfxVolume';this.slider(x);return;}
  const s=this.read();if(this.cursorAvailable&&x>=173&&x<=468&&y>=256&&y<280){this.change({customCursors:!s.customCursors});this.click();}
  else if(x>=173&&x<=468&&y>=280&&y<306){this.change({pauseOnBlur:!s.pauseOnBlur});this.click();}this.MarkDirty();
 }
 override MouseDrag(x:number,_y:number){if(this.dragging)this.slider(x);}
 override MouseMove(_x:number,_y:number){if(!this.mIsDown)this.dragging=null;}
 override MouseUp(x:number,_y:number){if(this.dragging)this.slider(x);if(this.dragging==='sfxVolume')this.click();this.dragging=null;}
 override Draw(g:Graphics){
  const im=(n:string)=>this.res.GetImageThrow('IMAGE_'+n),f=this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE');
  const s=this.read();g.SetColor(new Color(0,0,0,110));g.FillRect(0,0,640,480);g.DrawImageBox(new Rect(95,91,450,320),im('DIALOG'));
  const title=this.res.GetFontThrow('FONT_JUNGLEFEVER17OUTLINE');g.SetFont(title);g.SetColor(new Color(0xffc800));g.DrawString(lt(this.res,'Options'),320-Math.trunc(title.StringWidth(lt(this.res,'Options'))/2),151);
  g.SetColor(new Color(255,236,158,105));g.FillRect(145,163,350,1);g.FillRect(145,253,350,1);
  g.SetFont(f);g.SetColor(new Color(0xffff99));
  for(const [name,v,y] of [['Music',s.musicVolume,189],['Sound FX',s.sfxVolume,231]] as const){
   g.DrawString(lt(this.res,name),159,y+6);g.DrawImage(im('SLIDERTRACK'),308,y-8);
   const thumb=im('SLIDERTHUMB');g.DrawImage(thumb,Math.round(308+156*v-thumb.mWidth/2),Math.round(y-thumb.mHeight/2));
   const percent=String(Math.round(v*100))+'%';g.DrawString(percent,508-f.StringWidth(percent),y+6);
  }
  for(const [label,checked,y] of [['Custom Cursors',s.customCursors,264],['Pause when tab hidden',s.pauseOnBlur,288]] as const){
   if(label==='Custom Cursors'&&!this.cursorAvailable)continue;
   const a=im(checked?'CHECKED':'UNCHECKED');g.DrawImage(a,new Rect(175,y-10,22,22),new Rect(0,0,a.mWidth,a.mHeight));g.DrawString(lt(this.res,label),210,y+7);
  }
 }
}
