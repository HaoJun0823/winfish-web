import {PROJECT_NAME,PROJECT_VERSION,PROJECT_LICENSE} from '../i18n/build-info.generated.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source reference: WinFish/TitleScreen.cpp. Only classic loading and play UI;
// no original executable, trial, registration, or DRM code is used.
import {Widget,HyperlinkWidget,Graphics,ResourceManager,Rect,Color,type ButtonListener} from 'poplib-web';
export class TitleScreen extends Widget implements ButtonListener{
  private progress=0;private complete=false;private revealed=false;
  private bar=0;private speed=0;private stinkyX=160;private blend=0;
  readonly play:HyperlinkWidget;
  private readonly width:number;
  constructor(private readonly resources:ResourceManager,private readonly finish:()=>void,
    private readonly playClick:()=>void=()=>{}){
    super();this.Resize(0,0,640,480);
    const bar=resources.GetImageThrow('IMAGE_LOADERBAR');this.width=bar.mWidth;
    this.play=new HyperlinkWidget(0,this);this.play.mDoFinger=true;
    this.play.Resize(180,415,bar.mWidth,bar.mHeight);
    this.play.SetVisible(false);this.AddWidget(this.play);
  }
  SetLoadingProgress(progress:number,complete=false):void{
    this.progress=Math.max(this.progress,Math.min(1,Math.max(0,progress)));
    this.complete=complete;if(complete)this.progress=1;
  }
  get ready():boolean{return this.revealed;}
  override Update():void{
    if(this.blend>0)this.blend--;
    if(this.bar<this.progress*this.width){
      this.speed=Math.min(3,this.speed+1);this.bar+=this.speed;
      this.stinkyX=160+this.bar;
      if(this.bar>this.width){this.bar=this.width;this.speed--;}
    }else if(!this.revealed&&this.complete){
      this.revealed=true;this.blend=8;this.play.SetVisible(true);
    }else if(this.revealed&&this.stinkyX<this.mWidth){
      this.speed=Math.min(3,this.speed+1);this.stinkyX+=this.speed;
    }
    this.MarkDirty();
  }
  override Draw(g:Graphics):void{
    const im=(name:string)=>this.resources.GetImageThrow('IMAGE_'+name);
    const pressed=this.play.mVisible&&this.play.IsButtonDown();
    const x=pressed?181:180,y=pressed?416:415;
    const bar=im(this.play.mVisible&&this.play.mIsOver?'LOADERBAROVER':'LOADERBAR');
    g.DrawImage(im('TITLEPAGE'),0,0);
    const clipped=g.Create();clipped.ClipRect(x,y,this.bar,bar.mHeight);
    clipped.DrawImage(bar,x,y);
    if(localizer(this.resources).locale!=='en'){
      const f=this.resources.GetFontThrow('FONT_JUNGLEFEVER17OUTLINE'),label=tr(this.resources,this.play.mVisible?'Play':'Loading...');g.SetFont(f);g.SetColor(Color.White);g.DrawString(label,320-Math.floor(f.StringWidth(label)/2),y+Math.floor(bar.mHeight/2)+Math.floor(f.GetAscent()/2));
    }else if(!this.play.mVisible)clipped.DrawImage(im('LOADERBARLOADING'),230,415);
    else if(this.blend>0){
      const a=Math.trunc(this.blend*255/8);
      g.PushState();g.SetColorizeImages(true);
      g.SetColor(new Color(255,255,255,a));g.DrawImage(im('LOADERBARLOADING'),230,415);
      g.SetColor(new Color(255,255,255,255-a));g.DrawImage(im('LOADERPLAY'),x,y);g.PopState();
    }else g.DrawImage(im('LOADERPLAY'),x,y);
    if(this.stinkyX<510)g.DrawImageMirror(im('STINKY'),this.stinkyX,y-30,
      new Rect((Math.floor(this.mUpdateCnt/4)%10)*80,0,80,80),true);
    g.DrawImage(im('TITLEPAGEMASK'),384,388);
    // Port-specific version text is intentionally not presented as the original binary version.
    const font=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'),label=`${PROJECT_NAME} · v${PROJECT_VERSION}`;
    const sub=`${tr(this.resources,'Open source')} · ${PROJECT_LICENSE}`,small=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE');
    g.SetColor(new Color(10,34,58,210));g.FillRect(160,187,320,43);
    g.SetColor(new Color(255,219,130));g.DrawRect(160,187,320,43);
    g.SetFont(font);g.SetColor(new Color(0xffedaa));g.DrawString(label,Math.trunc((640-font.StringWidth(label))/2),205);
    g.SetFont(small);g.SetColor(new Color(0xc4e8f5));g.DrawString(sub,Math.trunc((640-small.StringWidth(sub))/2),221);
  }
  ButtonPress():void{this.playClick();}
  ButtonDepress():void{if(this.revealed)this.finish();}
}
