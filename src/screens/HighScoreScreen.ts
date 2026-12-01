import {drawAquariumAmbience} from './AquariumAmbience.js';
import {defaultAdventureRecords,adventureIndex,type AdventureRecords} from '../gameplay/AdventureRecords.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// HighScoreScreen.cpp — Time Trial page and the currently implemented personal records.
import {Widget,DialogButton,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import type {ClassicProfile} from '../gameplay/Profile.js';
import {formatChallengeTime} from '../gameplay/Challenge.js';
import type {TrialRecords} from '../gameplay/TimeTrial.js';
export class HighScoreScreen extends Widget implements ButtonListener{
  page:'adventure'|'time-trial'|'challenge'|'personal'='time-trial';
  constructor(private readonly res:ResourceManager,readonly profile:ClassicProfile,readonly records:TrialRecords,private readonly back:()=>void,private readonly sound:()=>void,readonly challengeRecords:TrialRecords=[[],[],[],[]],readonly adventureRecords:AdventureRecords=defaultAdventureRecords()){
    super();this.Resize(0,0,640,480);this.button(99,'Menu',525,4,80);
    this.button(0,'Adventure',20,443,120);this.button(1,'Time Trial',180,443,120);this.button(3,'Challenge',340,443,120);this.button(2,'Personal',500,443,120);
  }
  private button(id:number,label:string,x:number,y:number,w:number){
    const i=this.res.GetImageThrow('IMAGE_MAINBUTTON'),cw=Math.floor(i.mWidth/3),b=new DialogButton(i,id,this);
    b.mNormalRect=new Rect(0,0,cw,i.mHeight);b.mOverRect=new Rect(cw,0,cw,i.mHeight);b.mDownRect=new Rect(cw*2,0,cw,i.mHeight);
    b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));b.SetColor(0,new Color(0xfff000));b.SetColor(1,Color.White);b.Resize(x,y,w,i.mHeight);this.AddWidget(b);
  }
  ButtonPress(){this.sound();}
  ButtonDepress(id:number){if(id===99)this.back();else{this.page=id===0?'adventure':id===1?'time-trial':id===3?'challenge':'personal';this.MarkDirty();}}
  override Draw(g:Graphics){
    for(let y=0;y<480;y+=4){g.SetColor(new Color(19,Math.max(30,105-y/5),Math.max(70,165-y/6)));g.FillRect(0,y,640,4);}drawAquariumAmbience(g,this.res,this.mUpdateCnt);
    const line=(s:string,x:number,y:number,align:'left'|'right'|'center'='left',heading=false,raw=false)=>{
      if(!raw)s=lt(this.res,s);const f=this.res.GetFontThrow(heading?'FONT_JUNGLEFEVER12OUTLINE':'FONT_JUNGLEFEVER10OUTLINE');g.SetFont(f);g.SetColor(heading?new Color(0xffff88):Color.White);
      g.DrawString(s,x-(align==='center'?Math.trunc(f.StringWidth(s)/2):align==='right'?f.StringWidth(s):0),y);
    };
    const title=this.res.GetImageThrow('IMAGE_SCREENTITLE'),hole=this.res.GetImageThrow('IMAGE_SCREENTITLEHOLE');
    g.DrawImageBox(new Rect(0,0,640,title.mHeight),title);g.DrawImageBox(new Rect(524,3,82,hole.mHeight),hole);
    const f=this.res.GetFontThrow('FONT_JUNGLEFEVER17OUTLINE');g.SetFont(f);g.SetColor(new Color(0xffc800));g.DrawString(lt(this.res,'Hall of Fame'),320-Math.trunc(f.StringWidth(lt(this.res,'Hall of Fame'))/2),25);
    line(this.page==='adventure'?'Adventure':this.page==='time-trial'?'Time Trial':this.page==='challenge'?'Challenge':'Personal Records',320,65,'center',true);
    if(this.page==='adventure'){
      for(let t=1;t<=4;t++){
        const x=t%2?60:380,y=t<=2?100:this.profile.finishedGame?240:280;
        line(`Tank ${t}`,x+100,y,'center',true);
        for(let l=1;l<=5;l++){const r=this.adventureRecords[adventureIndex(t,l)][0],at=y+25+(l-1)*19;
          line(`${t}-${l}`,x-30,at);line(r?.name??'-----',x+10,at,'left',false,true);line(r?formatChallengeTime(r.score):'-----',x+200,at,'right');}
      }
      if(this.profile.finishedGame){line('Tank 5 (Surviving Pets)',320,365,'center',true);
        this.adventureRecords[20].forEach((r,i)=>{line(r.name,220,385+i*15,'left',false,true);line(`${r.score} / 18`,420,385+i*15,'right');});}
    }else if(this.page!=='personal'){
      (this.page==='challenge'?this.challengeRecords:this.records).forEach((list,i)=>{
        const x=i%2?380:60,y=i<2?100:280;
        line(`Tank ${i+1}`,x+100,y,'center',true);
        list.forEach((r,j)=>{line(r.name,x,y+30+j*19,'left',false,true);line(this.page==='challenge'?formatChallengeTime(r.score):r.score.toLocaleString('en-US'),x+200,y+30+j*19,'right');});
      });
    }else{
      line(this.profile.name,320,88,'center',true,true);
      line('Adventure',320,111,'center',true);
      for(let t=1;t<=4;t++)for(let l=1;l<=5;l++){
        const x=20+(t-1)*160,y=140+(l-1)*19,score=this.profile.adventureScores?.[adventureIndex(t,l)]??-1;
        line(`${t}-${l}`,x,y);line(score<0?'-----':formatChallengeTime(score),x+106,y,'right');
      }
      const boss=this.profile.adventureScores?.[20]??-1;
      line('Final Boss',215,247,'center',true);line(boss<0?'-----':tr(this.res,'{0}/18 Pets Saved',boss),405,247,'center');
      line('Time Trial',173,290,'center',true);line('Challenge',466,290,'center',true);
      for(let t=1;t<=4;t++){
        line(`Tank ${t}`,60,315+(t-1)*24,'left',true);line(`Tank ${t}`,355,315+(t-1)*24,'left',true);
        const a=this.profile.timeTrialScores?.[t-1]??-1,b=this.profile.challengeScores?.[t-1]??-1;
        line(a<0?'-----':a.toLocaleString('en-US'),260,315+(t-1)*24,'right');line(b<0?'-----':formatChallengeTime(b),555,315+(t-1)*24,'right');
      }
    }
  }
}
