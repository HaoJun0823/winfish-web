import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// TankScreen.cpp — original 2x2 tank chooser and lock conditions.
import {Widget,DialogButton,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import type {ClassicProfile} from '../gameplay/Profile.js';
import {challengeTankUnlocked} from '../gameplay/Challenge.js';
import {trialTankUnlocked,type TrialTank} from '../gameplay/TimeTrial.js';
export class TankScreen extends Widget implements ButtonListener{
  constructor(private readonly res:ResourceManager,readonly profile:ClassicProfile,private readonly choose:(t:TrialTank)=>void,private readonly back:()=>void,private readonly sound:()=>void,readonly mode:'time-trial'|'challenge'='time-trial',private readonly stories?:()=>void){
    super();this.Resize(0,0,640,480);
    this.button(99,'Menu',525,4,80);
    if(this.mode==='challenge'&&profile.stories?.length)this.button(100,'Stories',245,247,150);
    for(let i=0;i<4;i++){
      const t=(i+1) as TrialTank,x=70+280*(i%2),y=i<2?71:this.mode==='challenge'&&this.profile.stories?.length?284:264;
      const b=this.button(t,`Tank ${t}`,x+14,y+134,193);
      b.SetDisabled(!this.unlocked(t));
    }
  }
  private im(n:string){return this.res.GetImageThrow('IMAGE_'+n);}
  private button(id:number,label:string,x:number,y:number,w:number){
    const i=this.im('MAINBUTTON'),cw=Math.floor(i.mWidth/3),b=new DialogButton(i,id,this);
    b.mNormalRect=new Rect(0,0,cw,i.mHeight);b.mOverRect=new Rect(cw,0,cw,i.mHeight);b.mDownRect=new Rect(cw*2,0,cw,i.mHeight);
    b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));b.SetColor(0,new Color(0xfff000));b.SetColor(1,Color.White);b.Resize(x,y,w,i.mHeight);this.AddWidget(b);return b;
  }
  private unlocked(t:TrialTank){return this.mode==='challenge'?challengeTankUnlocked(this.profile,t):trialTankUnlocked(this.profile,t);}
  ButtonPress(){this.sound();}
  ButtonDepress(id:number){if(id===99)this.back();else if(id===100)this.stories?.();else if(this.unlocked(id as TrialTank))this.choose(id as TrialTank);}
  override Draw(g:Graphics){
    g.DrawImageBox(new Rect(-5,-5,650,490),this.im('SCREENBACK'));
    const horz=this.im('HORZCREASE'),vert=this.im('VERTCREASE');
    g.DrawImageBox(new Rect(13,130,614,horz.mHeight),horz);g.DrawImageBox(new Rect(13,320,614,horz.mHeight),horz);
    g.DrawImageBox(new Rect(180,100,vert.mWidth,369),vert);g.DrawImageBox(new Rect(460,100,vert.mWidth,369),vert);
    for(const x of [50,590,30,610,320])for(const y of [110,370])g.DrawImage(this.im('BOLT'),x,y);
    const title=this.im('SCREENTITLE'),hole=this.im('SCREENTITLEHOLE');
    g.DrawImageBox(new Rect(20,0,600,title.mHeight),title);g.DrawImageBox(new Rect(524,3,82,hole.mHeight),hole);
    const line=(s:string,x:number,y:number,font='JUNGLEFEVER10OUTLINE',c=Color.White)=>{s=lt(this.res,s);const f=this.res.GetFontThrow('FONT_'+font);g.SetFont(f);g.SetColor(c);g.DrawString(s,x-Math.floor(f.StringWidth(s)/2),y);};
    line(this.mode==='challenge'?'Challenge':'Time Trial',320,25,'JUNGLEFEVER17OUTLINE',new Color(0xffc800));
    line(this.mode==='challenge'?'Can you fend off the increasingly hungry aliens?':'How much money can you earn before time runs out?',320,60);
    for(let i=0;i<4;i++){
      const t=(i+1) as TrialTank,x=70+280*(i%2),y=i<2?71:this.mode==='challenge'&&this.profile.stories?.length?284:264;
      g.DrawImage(this.im('TANKCHOOSER'),x,y);
      if(this.unlocked(t)){
        g.DrawImage(this.im('TANKBACKDROP'+[1,2,4,5][i]),x+16,y+10);
      }else{
        line(`Complete Tank ${this.mode==='challenge'?t-1:t}`,x+110,y+63);line(this.mode==='challenge'?'in Challenge Mode':'in Adventure Mode',x+110,y+81);line('to Unlock this Tank',x+110,y+99);
      }
    }
  }
}
