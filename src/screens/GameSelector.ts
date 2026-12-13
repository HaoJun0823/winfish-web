import {sandboxUnlocked} from '../gameplay/Sandbox.js';
import {PROJECT_NAME,PROJECT_VERSION,PROJECT_LICENSE} from '../i18n/build-info.generated.js';
import {earnedTrophy} from '../gameplay/AdventureRecords.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source reference: WinFish/GameSelector.cpp and WinFishCommon.cpp (button layouts).
import {Widget,ButtonWidget,DialogButton,Graphics,ResourceManager,Color,Rect,Font,type ButtonListener} from 'poplib-web';
export type SelectorAction='adventure'|'virtual-tank'|'options'|'quit'|'hall-of-fame'|'help'|'time-trial'|'challenge'|'sandbox';
export interface SelectorProfile{name:string;tank:number;level:number;finishedGame:boolean;shells:number;bonusItemId?:number;stories?:number[];}
const LARGE_LABEL=new Color(0xfff000),LARGE_HOVER=new Color(200,200,255);
const modes:readonly [number,SelectorAction,string,number,number,number,number,string,string][]=[
  [1,'adventure','Adventure',357,48,217,66,'BATTLETANKBUTTON','BATTLETANKBUTTOND'],
  [2,'virtual-tank','Virtual Tank',357,287,217,66,'BATTLETANKBUTTON','BATTLETANKBUTTOND'],
  [8,'time-trial','Time Trial',359,142,213,48,'MIDDLEBUTTON','MIDDLEBUTTOND'],
  [9,'challenge','Challenge',359,212,213,48,'MIDDLEBUTTON','MIDDLEBUTTOND'],
];
const minor:readonly [number,SelectorAction,string,number,number,number,string][]=[
  [3,'options','Options',325,412,92,'LEFTBUTTON'],
  [4,'quit','GitHub',514,412,89,'RIGHTBUTTON'],
  [6,'hall-of-fame','Hall of Fame',401,380,127,'MAINBUTTON'],
  [7,'help','Help',419,412,93,'CENTERBUTTON'],
];
const hoverIds=[1,8,9,2];
export function wrapLines(font:Font,text:string,width:number):string[]{
  const result:string[]=[];
  if(/[\u3000-\u9fff]/u.test(text)){
    for(const paragraph of text.split('\n')){
      let row='';for(const ch of paragraph){if(row&&font.StringWidth(row+ch)>width){result.push(row);row='';}row+=ch;}result.push(row);
    }
    return result;
  }
  for(const line of text.split('\n')){
    let row='';
    for(const word of line.split(/\s+/)){
      if(!word)continue;
      const next=row?row+' '+word:word;
      if(row&&font.StringWidth(next)>width){result.push(row);row=word;}else row=next;
    }
    result.push(row);
  }
  return result;
}
export class GameSelector extends Widget implements ButtonListener{
  readonly buttons=new Map<number,ButtonWidget>();
  private readonly actions=new Map<number,SelectorAction>();
  private blink:number;private flop:number;
  private hover=0;private previousHover=0;private hoverTimer=0;private speechFade=0;
  constructor(private readonly res:ResourceManager,private readonly profile:SelectorProfile,
    private readonly select:(action:SelectorAction)=>void,private readonly sound:()=>void=()=>{},
    private readonly random:()=>number=Math.random){
    super();this.Resize(0,0,640,480);
    this.blink=this.roll(150)+100;this.flop=this.roll(500)+200;
    for(const [id,action,label,x,y,w,h,over,down] of modes){
      const b=new ButtonWidget(id,this);b.mLabel=lt(this.res,label);b.mDoFinger=true;
      b.mButtonImage=this.im('BLANK');b.mOverImage=this.im(over);b.mDownImage=this.im(down);
      b.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER15OUTLINE'));
      b.SetColor(0,LARGE_LABEL);b.SetColor(1,LARGE_HOVER);b.Resize(x,y,w,h);
      this.register(b,action);
    }
    for(const [id,action,label,x,y,w,name] of minor){
      const image=this.im(name),b=new DialogButton(image,id,this);
      const cw=Math.trunc(image.mWidth/3),ch=image.mHeight;
      b.mNormalRect=new Rect(0,0,cw,ch);b.mOverRect=new Rect(cw,0,cw,ch);b.mDownRect=new Rect(cw*2,0,cw,ch);
      b.mTextOffsetX=-2;b.mDoFinger=true;b.mLabel=lt(this.res,label);
      b.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.SetColor(0,LARGE_LABEL);b.SetColor(1,Color.White);
      b.Resize(x,y,w,ch);this.register(b,action);
    }
    if(sandboxUnlocked(profile)){
      const image=this.im('DIALOGBUTTON'),b=new DialogButton(image,10,this),cw=Math.trunc(image.mWidth/3),ch=image.mHeight;
      b.mNormalRect=new Rect(0,0,cw,ch);b.mOverRect=new Rect(cw,0,cw,ch);b.mDownRect=new Rect(cw*2,0,cw,ch);
      b.mLabel=lt(res,'Sandbox');b.mDoFinger=true;b.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.SetColor(0,LARGE_LABEL);b.SetColor(1,Color.White);
      b.Resize(325,443,127,ch);this.register(b,'sandbox');
    }
    this.updateAdventureLabel();
  }
  private register(button:ButtonWidget,action:SelectorAction):void{
    this.buttons.set(button.mId,button);this.actions.set(button.mId,action);this.AddWidget(button);
  }
  private im(name:string){return this.res.GetImageThrow('IMAGE_'+name);}
  private roll(max:number):number{return Math.max(0,Math.min(max-1,Math.floor(this.random()*max)));}
  private updateAdventureLabel():void{
    this.buttons.get(1)!.mLabel=lt(this.res,this.profile.finishedGame?'Bonus Adventure':
      this.profile.tank===1&&this.profile.level===1?'Start Adventure':'Adventure');
  }
  override Update():void{
    if(--this.blink<1)this.blink=this.roll(7)===0?this.roll(15)+15:this.roll(150)+100;
    if(--this.flop<1)this.flop=this.roll(500)+200;
    const active=hoverIds.findIndex(id=>{const b=this.buttons.get(id)!;return b.mIsOver||b.mIsDown;})+1||(this.trophyHover?(earnedTrophy(this.profile)==='gold'?6:5):0);
    if(active!==this.hover){
      if(++this.hoverTimer>5){this.previousHover=this.hover;this.hover=active;this.speechFade=5;this.hoverTimer=0;}
    }else this.hoverTimer=0;
    if(this.speechFade>0)this.speechFade--;
    this.updateAdventureLabel();this.MarkDirty();
  }
  private trophyHover=false;
  override MouseMove(x:number,y:number){this.trophyHover=!!earnedTrophy(this.profile)&&x>=170&&x<320&&y>=310&&y<445;}
  override MouseLeave(){this.trophyHover=false;}
  override MouseDown(x:number,y:number):void{if(x>19&&x<310&&y>149&&y<510&&this.flop>15)this.flop=15;}
  private speech(g:Graphics,id:number,alpha:number,drawBubble:boolean):void{
    const name=this.profile.name;
    if(!id&&!name)return;
    if(drawBubble)g.DrawImage(this.im('SELECTORSPEECHBUBBLE'),45,20);
    if(id){
      const messages=[
        this.profile.tank===1&&this.profile.level===1&&!this.profile.finishedGame?
          'New to Insaniquarium?\nClick here to start your aquatic adventure!':
          'Feed fish and fight aliens!\nClick here to continue\nyour adventure...',
        'How much money can you earn before time runs out?',
        'Can you fend off the increasingly difficult aliens?',
        'Buy and raise your own\ncustom fish, then use them\nas a screensaver!',
        'Wow! Nice trophy!',
        'You have earned the gold trophy by collecting every story and bonus item!'
      ];
      const f=this.res.GetFontThrow('FONT_BLAMBOTPRO8'),rows=wrapLines(f,lt(this.res,messages[id-1]??''),214);
      g.SetFont(f);g.SetColor(new Color(0,0,100,alpha));
      let y=40+Math.trunc((60-rows.length*20)/2)+f.GetAscent();
      for(const row of rows){g.DrawString(row,64+Math.trunc((214-f.StringWidth(row))/2),y);y+=20;}
    }else if(name){
      g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,alpha));
      const welcome=this.im('WELCOMETO');
      if(localizer(this.res).locale==='en')g.DrawImage(welcome,45+Math.trunc((250-welcome.mWidth)/2),33);g.PopState();
      const f=this.res.GetFontThrow('FONT_BLAMBOTPRO15'),label=localizer(this.res).locale==='en'?name+'!':tr(this.res,'Welcome, {0}!',name);
      g.SetFont(f);g.SetColor(new Color(0,0,100,alpha));g.DrawString(label,45+Math.trunc((250-f.StringWidth(label))/2),77);
    }
  }
  override Draw(g:Graphics):void{
    g.DrawImage(this.im('SELECTORSCREEN'),0,0);
    const trophy=earnedTrophy(this.profile);if(trophy)g.DrawImage(this.im(trophy==='gold'?'BONUSAWARD2':'BONUSAWARD'),170,310);
    g.DrawImageAnim(this.im('MERYLBLINK'),139,196,this.blink);
    g.DrawImageAnim(this.im('MERYLTAIL'),39,301,this.flop);
    if(this.speechFade>0){
      const a=Math.trunc(this.speechFade*255/5);this.speech(g,this.hover,255-a,true);this.speech(g,this.previousHover,a,false);
    }else this.speech(g,this.hover,255,true);
    const f=this.res.GetFontThrow('FONT_TINY');
    g.SetColor(new Color(7,30,54,220));g.FillRect(12,443,286,31);
    g.SetFont(f);g.SetColor(new Color(0xfbe3a7));g.DrawString(`${PROJECT_NAME} v${PROJECT_VERSION}`,20,455);
    g.SetColor(new Color(0xb9e3ed));g.DrawString(`${tr(this.res,'Open source')} · ${PROJECT_LICENSE}`,20,468);
  }
  ButtonPress():void{this.sound();}
  ButtonDepress(id:number):void{const action=this.actions.get(id);if(action)this.select(action);}
}
