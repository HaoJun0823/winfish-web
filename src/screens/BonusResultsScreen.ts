import {trophyPreview} from '../gameplay/AdventureRecords.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,DialogButton,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import {formatChallengeTime,type ChallengeResult} from '../gameplay/Challenge.js';
import type {TrialResult} from '../gameplay/TimeTrial.js';
import {bonusItem,type ClassicProfile} from '../gameplay/Profile.js';
export class BonusResultsScreen extends Widget implements ButtonListener{
  readonly itemIndex:number;private readonly buyButton:DialogButton;private readonly continueButton:DialogButton;private menuButton:DialogButton|null=null;
  private bought=false;private reveal=0;private count=0;private readonly initial:number;
  constructor(private readonly res:ResourceManager,readonly profile:ClassicProfile,readonly reward:number,
    private readonly next:()=>void,private readonly menu:()=>void,private readonly buy:(id:number)=>void,
    private readonly sound:(s:string)=>void,readonly final=false,readonly survivorCount?:number,readonly trial?:TrialResult,readonly challenge?:ChallengeResult){
    super();this.Resize(0,0,640,480);this.itemIndex=profile.bonusItemId??0;this.initial=Math.max(0,profile.shells-reward);
    this.continueButton=this.button(0,challenge?'Click for Story Time':'Click Here To Continue',186,445,264);
    if(!final&&!challenge)this.menuButton=this.button(1,'Menu',525,4,80);
    this.buyButton=this.button(2,'',213,200,209,'FATBUTTON');
    this.buyButton.mVisible=!!bonusItem(profile);
  }
  private button(id:number,label:string,x:number,y:number,w:number,art='MAINBUTTON'){
    const im=this.res.GetImageThrow('IMAGE_'+art),cw=Math.trunc(im.mWidth/3),b=new DialogButton(im,id,this);
    b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);b.mDownRect=new Rect(cw*2,0,cw,im.mHeight);
    b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER12OUTLINE'));b.SetColor(0,new Color(0xfff000));b.Resize(x,y,w,im.mHeight);
    b.SetDisabled(true);this.AddWidget(b);return b;
  }
  confirmBought(){
    if(this.bought||this.profile.bonusItemId!==this.itemIndex+1)return;
    this.bought=true;this.reveal=this.itemIndex<4?1:141;this.buyButton.mVisible=false;this.sound('BUY');
  }
  override Update(){
    if(this.mUpdateCnt===30){this.continueButton.SetDisabled(false);this.menuButton?.SetDisabled(false);this.buyButton.SetDisabled(false);}
    if(this.mUpdateCnt>30&&!this.bought&&this.count<this.reward){
      this.count=Math.min(this.reward,this.count+Math.max(50,Math.floor(this.reward/50)));
      if(this.mUpdateCnt%3===1)this.sound('BONUSCOUNT');
    }
    if(this.bought&&this.reveal<200){if(this.mIsDown)this.reveal=140;if(++this.reveal===141)this.sound('HATCH');}
    this.MarkDirty();
  }
  ButtonPress(){this.sound('BUTTONCLICK');}
  ButtonDepress(id:number){
    if(this.mUpdateCnt<30)return;
    if(id===0)this.next();else if(id===1)this.menu();else if(id===2&&!this.bought)this.buy(this.itemIndex);
  }
  override Draw(g:Graphics){
    const im=(id:string)=>this.res.GetImageThrow('IMAGE_'+id);
    g.DrawImage(im('HATCHSCREEN'),0,0);g.DrawImageBox(new Rect(20,0,600,im('SCREENTITLE').mHeight),im('SCREENTITLE'));
    if(!this.final&&!this.challenge)g.DrawImageBox(new Rect(524,3,82,im('SCREENTITLEHOLE').mHeight),im('SCREENTITLEHOLE'));
    const line=(s:string,y:number,font='JUNGLEFEVER10OUTLINE',c=Color.White)=>{s=lt(this.res,s);const f=this.res.GetFontThrow('FONT_'+font);g.SetFont(f);g.SetColor(c);g.DrawString(s,320-Math.trunc(f.StringWidth(s)/2),y);};
    const centered=(id:string,y:number)=>{const i=im(id);g.DrawImage(i,320-Math.trunc(i.mWidth/2),y);};
    line(this.challenge?'Challenge Results':this.trial?'Time Trial Results':'BONUS RESULTS',25,'JUNGLEFEVER17OUTLINE',new Color(0xffc800));
    const item=this.bought?this.previousItem():bonusItem(this.profile);
    if(item&&item.pet!==null){
      if(this.bought&&this.reveal>=141){const i=im(item.image);g.DrawImageCel(i,320-i.GetCelWidth()/2,90,Math.floor(this.mUpdateCnt/(item.pet===20?4:2))%10,0);}
      else centered(item.egg!,85);
    }else if(item){const i=im('PETLIMITEGG'),n=this.itemIndex===4?4:7;for(let j=0;j<n;j++)g.DrawImage(i,320+(j%3-1)*36-i.mWidth/2,65+Math.floor(j/3)*42);}
    else centered(trophyPreview(this.profile)==='gold'?'BONUSAWARD2':'BONUSAWARD',66);
    g.DrawImage(im('HATCHREFLECTION'),240,60);
    if(item&&!this.bought){
      g.DrawImage(im('BONUSBUTTONOVERLAY'),200,178);
      // Child button paints over its background; label is rendered by the button.
      this.buyButton.mLabel=this.itemIndex<4?tr(this.res,'Buy Bonus Pet #{0}',this.itemIndex+1):tr(this.res,'Buy {0}',lt(this.res,item.name));
      line(`for ${item.price.toLocaleString('en-US')} Shells`,257);
    }
    if(this.bought){line('You Have Bought',280);line(item?.name??'',308,'JUNGLEFEVER15OUTLINE',new Color(0xffc800));}
    else if(this.challenge){line(`Level Time: ${formatChallengeTime(this.challenge.seconds)}`,280);line(`Your Best Time: ${formatChallengeTime(this.challenge.best)}`,302);}
    else if(this.trial){line(`Your Score: ${this.trial.score.toLocaleString('en-US')}`,280);line(`Your Best Score: ${this.trial.best.toLocaleString('en-US')}`,302);}
    else if(this.survivorCount!==undefined)line(`Surviving Pets: ${this.survivorCount}`,283);
    line('Shells',330,'JUNGLEFEVER12OUTLINE',new Color(0xffc800));
    line(`${this.trial?'5% Bonus Award':'Bonus Reward'}: ${this.count.toLocaleString('en-US')}`,355);
    line(`New Balance: ${(this.bought?this.profile.shells:Math.min(this.profile.shells,this.initial+this.count)).toLocaleString('en-US')}`,380,'JUNGLEFEVER12OUTLINE',new Color(0xffff00));
    line('Keep playing to earn more shells!',420);
  }
  private previousItem(){return bonusItem({...this.profile,bonusItemId:this.itemIndex});}
}
