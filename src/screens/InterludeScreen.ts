import {drawAquariumAmbience} from './AquariumAmbience.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source-guided ending based on WinFish/InterludeScreen.cpp.
import {Widget,HyperlinkWidget,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
const PETS=['STINKY','NIKO','ITCHY','PREGO','ZORF','CLYDE','VERT','RUFUS','MERYL','WADSWORTH','SEYMOUR','SHRAPNEL','GUMBO','BLIP','RHUBARB','NIMBUS','AMP','GASH','ANGIE','PRESTO'];
const CAST=[['Guppy','SMALLSWIM',0],['Carnivore','SMALLSWIM',4],['Starcatcher','STARCATCHER',0],['Guppycruncher','GRUBBER',0],['Beetlemuncher','GEKKO',0],['Breeder','BREEDER',6],['Ultravore','ULTRA',0],['Sylvester','SYLV',0],['Balrog','BALROG',0],['Gus','GUS',0],['Destructor','DESTRUCTOR',0],['Ulysses','ULYSSES',0],['Psychosquid','PSYCHOSQUID',0],['Bilaterus','BILATERUS',2],['Cyrax','BOSS',0]] as const;
const CREDITS=[['Game Design','George Fan'],['Producer','Jason Kapalka','Sukhbir Sidhu'],['Programming','George Fan','Thien Tran','Brian Rothstein'],['Art','Josh Langley','Walter Wilson'],['Character Design','George Fan'],['Music','Jonne Valtonen','George Fan'],['PopCap Framework','Brian Fiete'],['Biz Dev','Don Walters'],['QA','Eric Harman','Shawn Conard','Brenna Flood','Chad Zoellner'],['Marmot Salesman','David P. Wycliff'],['Special Thanks','PopCap Beta Testers','Tysen Henderson','Hai-Pao Fan','Jan Campbell']];
export class InterludeScreen extends Widget implements ButtonListener{
  scroll=0;readonly end:number;
  constructor(private readonly res:ResourceManager,readonly casualties:readonly number[],private readonly back:()=>void,private readonly sound:(name:string)=>void){
    super();this.end=7590+Math.ceil(casualties.length/5)*145;this.Resize(0,0,640,480);
    const b=new HyperlinkWidget(0,this);b.mLabel=tr(res,'Back To Main Menu');b.SetFont(res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.mColor=new Color(0x808080);b.mOverColor=Color.White;b.mUnderlineSize=0;b.Resize(465,443,170,33);this.AddWidget(b);
  }
  override Update(){this.scroll=Math.min(this.end,this.scroll+1);this.MarkDirty();}
  override MouseDown(){if(this.scroll===this.end)this.back();}
  ButtonPress(){this.sound('BUTTONCLICK');}
  ButtonDepress(){this.back();}
  override Draw(g:Graphics){
    const im=(id:string)=>this.res.GetImageThrow('IMAGE_'+id),frame=Math.floor(this.scroll%20/2);
    g.SetColor(new Color(25,105,195));g.FillRect(0,0,640,480);drawAquariumAmbience(g,this.res,this.mUpdateCnt,new Rect(0,0,640,480),20,3);
    g.PushState();g.ClipRect(0,40,640,400);g.Translate(0,-this.scroll);
    let y=540;
    const text=(s:string,heading=false,cx=320,at=y,raw=false)=>{if(!raw)s=lt(this.res,s);if(at-this.scroll<0||at-this.scroll>520)return;const f=this.res.GetFontThrow(heading?'FONT_LIDDIE18':'FONT_LIDDIE15');g.SetFont(f);g.SetColor(heading?new Color(215,255,255):new Color(150,250,250));g.DrawString(s,cx-Math.floor(f.StringWidth(s)/2),at);};
    const line=(s:string,heading=false,gap=35)=>{s=lt(this.res,s);text(s,heading);y+=gap;};
    const cel=(name:string,x:number,at:number,row=0)=>{
      if(at-this.scroll< -170||at-this.scroll>480)return;
      const image=im(name);g.DrawImageCel(image,Math.trunc(x-image.GetCelWidth()/2),at,frame,row);
    };
    line('Congratulations!',true,70);
    for(const s of ["You've successfully vanquished the alien hordes!","The epic conflict between fish and evil has","finally come to a close.","Thanks to you, aquarium owners can","sleep easy tonight!"])line(s);
    y+=35;line('Many a pet gave their lives in the final battle,');line('but do not grieve, little one!');
    line('Angie purposefully sat out of the fight, and');line("word is she's got a few tricks up her sleeves...");
    y+=80;
    const restoreY=y;
    if(this.casualties.length){
      const rows=Math.ceil(this.casualties.length/5);
      for(let j=0;j<rows;j++){
        const at=restoreY+j*145;
        const progress=this.scroll-(at-240),x=clamp(640-progress*3,-80,640);
        cel('ANGIE',x,at);
        for(let i=0;i<5;i++){
          const id=this.casualties[j*5+i];if(id===undefined)continue;
          const px=60+i*130;
          if(x<=px||this.scroll>at-35)cel(PETS[id],px,at);
        }
      }
      y+=rows*145;line(`${18-this.casualties.length} pets survived the final battle.`);
      line('Angie has restored your fallen pets.');
    }else{line("You didn't lose any pets!!",true);line("That's really amazing!");}
    y+=70;line('Thanks for playing!',true);line("We'll see you next game!");y+=70;
    line('I N S A N I Q U A R I U M',true,100);line('Cast',true,60);
    const cards=[...CAST,...PETS.map(p=>[p,p,0] as const)];
    for(let i=0;i<cards.length;i+=2){
      const a=cards[i],b=cards[i+1];cel(a[1],198,y,a[2]);text(a[0],false,198,y+170);
      if(b){cel(b[1],442,y,b[2]);text(b[0],false,442,y+170);}
      y+=210;
    }
    for(const pair of [['EGGBRINKLEY','EGGNOSTRADAMUS'],['EGGSTANLEY','EGGWALTER']]){
      for(let i=0;i<2;i++){const image=im(pair[i]),x=i?442:198;if(y-this.scroll> -170&&y-this.scroll<480)g.DrawImage(image,x-Math.floor(image.mWidth/2),y);text('?',true,x,y+160);}
      y+=200;
    }
    line('Credits',true,80);
    for(const [heading,...names] of CREDITS){line(heading,true,40);names.forEach(n=>{text(n,false,320,y,true);y+=35;});y+=65;}
    line('brought to you by:',false,50);line('Flying Bear Entertainment',true,45);line('and');line('PopCap Games',true);
    g.PopState();g.SetColor(Color.Black);g.FillRect(0,0,640,40);g.FillRect(0,440,640,40);
  }
}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
