// SPDX-License-Identifier: AGPL-3.0-only
// Tank 1-1 classic board: original resource IDs, sprite rectangles and HUD coordinates.
import {Widget,ButtonWidget,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import {Tank1Model,RULES,type TankEvent,type Random} from './Tank1Model.js';
class ShopButton extends ButtonWidget{
  private unlockTicks=8;
  constructor(private readonly resources:ResourceManager,private readonly board:Tank1Model,private readonly egg:boolean,listener:ButtonListener){
    super(egg?11:0,listener);this.Resize(egg?436:18,3,58,60);this.mClip=false;this.mDoFinger=true;
    this.mButtonImage=resources.GetImageThrow('IMAGE_MENUBTNU');
    this.mOverImage=resources.GetImageThrow('IMAGE_MENUBTNO');
    this.mDownImage=resources.GetImageThrow('IMAGE_MENUBTND2');
  }
  override Update(){if(!this.board.paused){super.Update();if(this.unlockTicks>0)this.unlockTicks--;}}
  override Draw(g:Graphics){
    const im=(name:string)=>this.resources.GetImageThrow('IMAGE_'+name);
    if(this.unlockTicks<7){
      super.Draw(g);
      if(this.egg)g.DrawImageCel(im('EGGPIECES'),7,3,Math.min(2,this.board.eggPieces));
      else g.DrawImageCel(im('SMALLSWIM'),-12,-18,Math.floor(this.board.tickCount/2)%10,0);
    }
    const f=this.resources.GetFontThrow('FONT_TINY'),label=this.egg?'$150':'$100';
    g.SetFont(f);g.SetColor(new Color(0x6efa6e));
    g.DrawString(label,Math.trunc((58-f.StringWidth(label))/2),f.GetAscent()+45);
    if(this.unlockTicks>0&&this.unlockTicks<7)g.DrawImageCel(im('HATCHANIMATION'),0,0,Math.floor((6-this.unlockTicks)/2));
    g.DrawImage(im('MENUBUTTONREFLECTION'),0,0);
  }
  override MouseDown(x:number,y:number,count:number){if(!this.board.paused)super.MouseDown(x,y,count);}
}
export class Board extends Widget implements ButtonListener{
  readonly model:Tank1Model;
  private guppyButton:ShopButton|null=null;private eggButton:ShopButton|null=null;
  constructor(private readonly resources:ResourceManager,
    private readonly event:(event:TankEvent)=>void,
    private readonly openMenu:()=>void,random?:Random){
    super();this.Resize(0,0,640,480);this.model=new Tank1Model(random);
    const b=new ButtonWidget(123,this);b.mDoFinger=true;b.Resize(525,3,101,29);
    b.mButtonImage=this.im('BLANK');b.mOverImage=this.im('OPTIONSBUTTON');b.mDownImage=this.im('OPTIONSBUTTOND');this.AddWidget(b);
  }
  private im(name:string){return this.resources.GetImageThrow('IMAGE_'+name);}
  private flush(){for(const event of this.model.drainEvents())this.event(event);}
  override Update(){
    if(!this.mIsDown)this.model.pointerUp();
    this.model.tick();
    if(this.model.guppyUnlocked&&!this.guppyButton){this.guppyButton=new ShopButton(this.resources,this.model,false,this);this.AddWidget(this.guppyButton);}
    if(this.model.eggUnlocked&&!this.eggButton){this.eggButton=new ShopButton(this.resources,this.model,true,this);this.AddWidget(this.eggButton);}
    this.flush();this.MarkDirty();
  }
  override MouseDown(x:number,y:number){this.model.pointerDown(x,y);this.flush();}
  override MouseDrag(x:number,y:number){this.model.pointerMove(x,y);}
  override MouseUp(){this.model.pointerUp();}
  ButtonPress(id:number):void{
    this.model.sound('BUTTONCLICK');
    if(id===0)this.model.buyGuppy();
    else if(id===11)this.model.buyEgg();
    this.flush();
  }
  ButtonDepress(id:number){if(id===123&&!this.model.won)this.openMenu();}
  override Draw(g:Graphics){
    const m=this.model,im=(name:string)=>this.im(name);
    g.DrawImage(im('AQUARIUM1'),0,0);
    g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
    const wave=im('WAVE'),side=im('WAVESIDE'),cel=wave.GetAnimCel(m.tickCount);
    if(cel>=0){
      g.DrawImageMirror(side,0,88,side.GetCelRect(cel),false);
      g.DrawImageCel(wave,160,88,cel);g.DrawImageCel(wave,320,88,cel);
      g.DrawImageMirror(side,480,88,side.GetCelRect(cel),true);
    }
    g.PopState();
    // Render fish and falling objects using original atlas cells. Native shadows,
    // animated floor lighting, ambient bubbles, and full z-sort remain pending.
    for(const f of m.fish){
      const hungry=f.hungryVisible;
      const key=(hungry?'HUNGRY':'SMALL')+f.sheet;
      const src=new Rect(Math.max(0,Math.min(9,f.frame))*80,f.row*80,80,80);
      const factor=f.growth>3?(10-f.growth)*.7/7+.5:f.growth>0?1+f.growth*.2/3:1;
      const size=Math.round(80*factor),x=Math.trunc(f.x)+(80-size)/2,y=Math.trunc(f.y)+(80-size)/2;
      g.DrawImageMirror(im(key),new Rect(Math.trunc(x),Math.trunc(y),size,size),src,f.mirror);
    }
    for(const d of m.deadFish){
      g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.round(255*Math.max(0,1-Math.max(0,d.age-20)/50))));
      g.DrawImageMirror(im('SMALLDIE'),Math.trunc(d.x),Math.trunc(d.y),new Rect(Math.min(9,Math.floor(d.age/2))*80,d.row*80,80,80),d.mirror);
      g.PopState();
    }
    for(const food of m.food){
      g.PushState();if(food.fade){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(food.fade*255/15)));}
      g.DrawImageCel(im('FOOD'),Math.trunc(food.x)-5,Math.trunc(food.y)-4,food.frame,0);g.PopState();
    }
    for(const coin of m.coins){
      g.PushState();if(coin.fade){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.trunc(coin.fade*255/5)));}
      g.DrawImageCel(im('MONEY'),Math.trunc(coin.x),Math.trunc(coin.y),coin.frame,coin.row);g.PopState();
    }
    g.DrawImage(im('MENUBAR'),0,0);
    const f=this.resources.GetFontThrow('FONT_CONTINUUMBOLD12'),money=String(m.money);
    g.SetFont(f);g.SetColor(new Color(0x6efa6e));g.DrawString(money,615-f.StringWidth(money),40+f.GetAscent());
    g.SetColor(new Color(0xa58c50));g.DrawString('Tank 1-1',15,470);
    if(m.messageTicks>0){
      const outline=this.resources.GetFontThrow('FONT_CONTINUUMBOLD14OUTLINE'),body=this.resources.GetFontThrow('FONT_CONTINUUMBOLD14');
      const x=92+Math.trunc((460-outline.StringWidth(m.message))/2),y=448+outline.GetAscent();
      g.SetFont(outline);g.SetColor(new Color(0x004b00));g.DrawString(m.message,x,y);
      g.SetFont(body);g.SetColor(new Color(0xb4fa5a));g.DrawString(m.message,x,y);
    }
    if(m.guppyUnlocked&&!m.eggUnlocked&&m.fish.length===2){
      g.DrawImage(im('HELPARROW'),40,70);g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
      g.SetColor(new Color(0x6efa6e));g.DrawString('Click here to',65,95);g.DrawString('buy fish!',83,107);
    }
    if(m.eggUnlocked&&m.eggPieces===0){
      g.DrawImage(im('HELPARROW'),460,70);g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
      g.SetColor(new Color(0x6efa6e));g.DrawString('Click here to',485,95);g.DrawString('buy egg piece!',480,107);
    }
  }
}
