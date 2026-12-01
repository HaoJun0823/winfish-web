import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// WinFish/HatchScreen.cpp: classic first twenty pets and mastermind reveal.
import {Widget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
const PETS=[
 {image:'STINKY',y:100,title:'STINKY the Snail',description:['STINKY roams around the','bottom of your tank, catching','any coins you may have missed.']},
 {image:'NIKO',y:70,title:'NIKO the Oyster',description:['NIKO produces pearls that','you can click on for a','hefty sum of money.']},
 {image:'ITCHY',y:90,title:'ITCHY the Swordfish',description:['ITCHY helps you by attacking','aliens when they appear.']},
 {image:'PREGO',y:90,title:'PREGO the Momma Fish',description:['PREGO helps populate your','tank by giving birth to a new','baby guppy every so often.']},
 {image:'ZORF',y:90,title:'ZORF the Sea Horse',description:['ZORF gives you a hand in','keeping your fish fed.']},
 {image:'CLYDE',y:100,title:'CLYDE the Jellyfish',description:['CLYDE drifts slowly through','your tank, collecting any','coins it passes by.']},
 {image:'VERT',y:90,title:'VERT the Skeleton',description:['VERT drops gold coins just like','a large guppy, but doesn\'t need','fish food to survive.']},
 {image:'RUFUS',y:100,title:'RUFUS the Fiddler Crab',description:['RUFUS does heavy damage to','enemies you\'ve lured to the','bottom of the tank.']},
 {image:'MERYL',y:70,title:'MERYL the Mermaid',description:["MERYL's song cheers up all the",'guppies in the tank, making','them drop coins faster.']},
 {image:'WADSWORTH',y:90,title:'WADSWORTH the Whale',description:['WADSWORTH helps by sheltering','your baby and medium guppies','from hungry aliens.']},
 {image:'SEYMOUR',y:90,title:'SEYMOUR the Turtle',description:["SEYMOUR's presence makes all",'coins and diamonds drift','at a slower rate.']},
 {image:'SHRAPNEL',y:90,title:'SHRAPNEL the Robot Fish',description:['SHRAPNEL drops bombs that','blow up fish on contact but','give lots of cash when clicked.']},
 {image:'GUMBO',y:90,title:'GUMBO the Angler',description:['GUMBO attracts guppies using','the lantern on his head,','luring them away from aliens.']},
 {image:'BLIP',y:90,title:'BLIP the Porpoise',description:['BLIP provides you with info','that helps you better combat','aliens and keep your fish fed.']},
 {image:'RHUBARB',y:100,title:'RHUBARB the Hermit Crab',description:['RHUBARB snaps his claws at','fish, keeping them off the','bottom of your tank.']},
 {image:'NIMBUS',y:90,title:'NIMBUS the Manta Ray',description:['NIMBUS tosses any coins or','food he catches back up','toward the top of the tank.']},
 {image:'AMP',y:100,title:'AMP the Electric Eel',description:['AMP can electrocute your','entire tank, killing your fish','and turning them into diamonds.']},
 {image:'GASH',y:90,title:'GASH the Shark',description:['GASH viciously attacks aliens,','but will snack on one of','your guppies from time to time.']},
 {image:'ANGIE',y:90,title:'ANGIE the Angelfish',description:['ANGIE has the ability to','resurrect dead fish.']},
 {image:'PRESTO',y:90,title:'PRESTO the Tadpole',description:['PRESTO has the ability to','metamorph into any of','your other pets.']}
] as const;
export class HatchScreen extends Widget implements ButtonListener{
  ticks=0;private shakeX=0;private shakeY=0;
  readonly continueButton:DialogButton;
  constructor(private readonly resources:ResourceManager,readonly petId:0|1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|999,
    private readonly saved:boolean,private readonly next:()=>void,private readonly menu:()=>void,
    private readonly sound:(name:string)=>void,private readonly random:()=>number=Math.random){
    super();this.Resize(0,0,640,480);
    this.continueButton=this.button(99,'Please Wait...',186,445,264,'FONT_JUNGLEFEVER12OUTLINE');
    this.continueButton.mMouseVisible=false;
    if(petId!==19)this.button(100,'Menu',525,4,80,'FONT_JUNGLEFEVER10OUTLINE');
  }
  private im(name:string){return this.resources.GetImageThrow('IMAGE_'+name);}
  private button(id:number,label:string,x:number,y:number,w:number,font:string){
    const im=this.im('MAINBUTTON'),cw=Math.trunc(im.mWidth/3),b=new DialogButton(im,id,this);
    b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);
    b.mDownRect=new Rect(cw*2,0,cw,im.mHeight);b.mLabel=lt(this.resources,label);b.mTextOffsetX=-2;
    b.SetFont(this.resources.GetFontThrow(font));b.SetColor(0,new Color(0xfff000));b.SetColor(1,Color.White);
    b.Resize(x,y,w,im.mHeight);b.mDoFinger=true;this.AddWidget(b);return b;
  }
  override Update(){
    this.shakeX=Math.floor(this.random()*4);this.shakeY=Math.floor(this.random()*2);
    if(this.mIsDown&&this.ticks<=139)this.ticks=140;
    else if(this.ticks===141)this.sound('HATCH');
    if(this.ticks===170){this.continueButton.mLabel=tr(this.resources,'Click Here to Continue');this.continueButton.mMouseVisible=true;}
    this.ticks++;this.MarkDirty();
  }
  override Draw(g:Graphics){
    const t=this.ticks,p=this.petId===999?{image:'BOSS',y:75,title:'Evil Alien Mastermind',description:["EVIL ALIEN MASTERMIND actually","isn't very helpful at all.  Unless","you consider devouring the entire","contents of your fishtank helpful."]}:PETS[this.petId];
    g.DrawImage(this.im('HATCHSCREEN'),0,0);
    g.DrawImageBox(new Rect(20,0,600,this.im('SCREENTITLE').mHeight),this.im('SCREENTITLE'));
    g.DrawImageBox(new Rect(524,3,82,this.im('SCREENTITLEHOLE').mHeight),this.im('SCREENTITLEHOLE'));
    g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER17OUTLINE'));g.SetColor(new Color(0xffc800));
    g.DrawString(lt(this.resources,'You have found:'),215,25);
    const dy=[0,-1,-2,-1,0,1,2,1][Math.floor(t%32/4)];
    if(t<81)g.DrawImageCel(this.im('EGGCRACK1'),258,60+dy,t>55?Math.floor((t-56)/2):0);
    else if(t<141)g.DrawImageCel(this.im('EGGCRACK2'),258+this.shakeX,60+dy+this.shakeY,t>119?Math.min(9,Math.floor((t-120)/2)):0);
    else{
      let frame=Math.floor(t%20/2);
      if(this.petId===5||this.petId===7)frame=Math.floor(t%40/4);
      if(this.petId===1||this.petId===6){frame=t%20;if(frame>9)frame=19-frame;}
      if(this.petId===999)g.DrawImage(this.im('BOSS'),238,p.y,new Rect(frame*160,0,160,160));
      else if(this.petId===16)g.DrawImage(this.im(p.image),236,p.y,new Rect(frame*160,0,160,60));
      else g.DrawImage(this.im(p.image),278,p.y,new Rect(frame*80,0,80,80));
      g.SetFont(this.resources.GetFontThrow('FONT_JUNGLEFEVER15OUTLINE'));g.SetColor(new Color(0xffc800));
      const title=lt(this.resources,p.title);g.DrawString(title,Math.trunc((650-g.GetFont()!.StringWidth(title))/2)-3,260);
    }
    if(t>170){
      const font=this.resources.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE');g.SetFont(font);g.SetColor(Color.White);
      p.description.forEach((line,i)=>{line=lt(this.resources,line);g.DrawString(line,Math.trunc((650-font.StringWidth(line))/2)-3,300+i*20);});
      g.SetColor(new Color(0xffff64));
      const msg=lt(this.resources,this.petId===19?'You have been awarded 5000 shells':this.saved?'Your game has been saved.':'Progress saved for this session.');
      g.DrawString(msg,320-Math.trunc(font.StringWidth(msg)/2),390);
      if(this.petId===19){const line=tr(this.resources,"for defeating the Final Boss!");g.DrawString(line,320-Math.trunc(font.StringWidth(line)/2),410);}
    }
    g.DrawImage(this.im('HATCHREFLECTION'),240,60);
    if(this.petId!==999&&t>139&&t<200){
      const v=[-10,-15,3,-13,10,5,14,12,1,-11,-14,12,-15,11,13,-1],offset=t-140;
      for(let i=0;i<8;i++)g.DrawImageCel(this.im('EGGSHARDS'),268+v[i+8]*offset,70+v[i]*offset,i);
    }
  }
  ButtonPress(){this.sound('BUTTONCLICK');}
  ButtonDepress(id:number){if(id===100)this.menu();else if(id===99&&this.continueButton.mMouseVisible)this.next();}
}
