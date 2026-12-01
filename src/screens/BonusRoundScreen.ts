import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,Graphics,ResourceManager,Color} from 'poplib-web';
import {BonusRound} from '../gameplay/BonusRound.js';
export class BonusRoundScreen extends Widget{
  readonly model:BonusRound;private completed=false;
  constructor(private readonly res:ResourceManager,private readonly done:(reward:number)=>void,sound:(name:string)=>void,random?:()=>number,tank:1|2|3|4=1,level=6,restored?:BonusRound){
    super();this.Resize(0,0,640,480);this.model=restored??new BonusRound(random,sound,tank,level);
  }
  override MouseDown(x:number,y:number){this.model.click(x,y);}
  override Update(){this.model.tick();this.MarkDirty();if(this.model.finished&&!this.completed){this.completed=true;this.done(this.model.reward);}}
  override Draw(g:Graphics){
    const m=this.model,im=(id:string)=>this.res.GetImageThrow('IMAGE_'+id);
    g.DrawImage(im('AQUARIUM'+[1,2,4,5][m.tank-1]),0,0);g.DrawImage(im('MENUBAR'),0,0);
    const text=(s:string,x:number,y:number,font:string,color:Color,center=false)=>{s=lt(this.res,s);
      const f=this.res.GetFontThrow(font);g.SetFont(f);g.SetColor(color);g.DrawString(s,center?x-Math.trunc(f.StringWidth(s)/2):x,y);
    };
    if(m.startedAt!==null||m.tickCount>=130)g.DrawImage(im('BONUSBUCKET'),260,265);
    for(const shell of m.shells){
      const x=Math.trunc(shell.x),y=Math.trunc(shell.y);g.PushState();
      if(shell.fade){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,51*shell.fade));}
      if(shell.kind===4)g.DrawImageCel(im('MONEYBAG'),x+18,y+18,0,0);
      else g.DrawImageCel(im('SHELLS'),x+20,y+20,Math.floor(shell.age/2)%20,shell.kind);
      g.PopState();
    }
    text('Bonus Round',15,470,'FONT_CONTINUUMBOLD12',new Color(0xa58c50));
    text('Time Remaining: 0:'+String(m.remaining).padStart(2,'0'),465,470,'FONT_CONTINUUMBOLD12',new Color(0xa58c50));
    text(String(m.reward),315,416,'FONT_CONTINUUMBOLD14',new Color(0xf0a33b),true);
    if(m.startedAt===null){
      text('BONUS ROUND',320,235,'FONT_JUNGLEFEVER17OUTLINE',new Color(0xffff00),true);
      text('Collect as many shells as you can!',320,260,'FONT_CONTINUUMBOLD14',new Color(0xb4fa5a),true);
      const frame=Math.trunc((148-m.tickCount)/36);
      if(m.tickCount<148&&frame>=0&&frame<3){const i=im('BONUS'+(frame+1));g.DrawImage(i,320-Math.trunc(i.mWidth/2),90);}
    }
  }
}
