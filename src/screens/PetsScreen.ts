import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Original 24-slot layout from PetsScreen.cpp and PetButtonWidget.cpp.
import {Widget,ButtonWidget,DialogButton,Graphics,ResourceManager,Color,Rect,type ButtonListener} from 'poplib-web';
import {validatePetSelection,type Tank1PetId} from '../gameplay/Tank1Pets.js';
const INFO=[
 ['STINKY','Stinky','STINKY roams around the','bottom of your tank, catching','any coins you may have missed.'],
 ['NIKO','Niko','NIKO produces pearls that','you can click on for a','hefty sum of money.'],
 ['ITCHY','Itchy','ITCHY helps you by attacking','aliens when they appear.'],
 ['PREGO','Prego','PREGO helps populate your','tank by giving birth to a new','baby guppy every so often.'],
 ['ZORF','Zorf','ZORF gives you a hand in','keeping your fish fed.'],
 ['CLYDE','Clyde','CLYDE drifts slowly through','your tank, collecting any','coins it passes by.'],
 ['VERT','Vert','VERT drops gold coins just like','a large guppy, but doesn\'t need','fish food to survive.'],
 ['RUFUS','Rufus','RUFUS does heavy damage to','enemies you lure to the','bottom of the tank.'],
 ['MERYL','Meryl','MERYL sings to your guppies,','making them drop coins','much faster.'],
 ['WADSWORTH','Wadsworth','WADSWORTH helps by sheltering','your baby and medium guppies','from hungry aliens.'],
 ['SEYMOUR','Seymour',"SEYMOUR's presence makes all",'coins and diamonds drift','at a slower rate.'],
 ['SHRAPNEL','Shrapnel','SHRAPNEL drops bombs that','blow up fish on contact but','give lots of cash when clicked.'],
 ['GUMBO','Gumbo','GUMBO attracts guppies using','the lantern on his head,','luring them away from aliens.'],
 ['BLIP','Blip','BLIP provides you with info','that helps you better combat','aliens and keep your fish fed.'],
 ['RHUBARB','Rhubarb','RHUBARB snaps his claws at','fish, keeping them off the','bottom of your tank.'],
 ['NIMBUS','Nimbus','NIMBUS tosses any coins or','food he catches back up','toward the top of the tank.'],
 ['AMP','Amp','AMP can electrocute your','entire tank, killing your fish','and turning them into diamonds.'],
 ['GASH','Gash','GASH viciously attacks aliens,','but will snack on one of','your guppies from time to time.'],
 ['ANGIE','Angie','ANGIE has the ability to','resurrect dead fish.'],
 ['PRESTO','Presto','Right click PRESTO to change','into an unlocked pet.'],
 ['BRINKLEY','Brinkley','BRINKLEY eats fish food','and drops valuable rewards.'],
 ['NOSTRADAMUS','Nostradamus','NOSTRADAMUS drops snot and','may postpone an alien attack.'],
 ['STANLEY','Stanley','STANLEY shoots balls at aliens','and intercepts missiles.'],
 ['WALTER','Walter','Click WALTER to punch nearby','fish into producing money.']
] as const;
export function petPosition(id:number):[number,number]{
  if(id<0||id>=24)throw Error('Invalid pet ID');
  if(id<5)return [25,41+id*83];
  if(id<10)return [119,41+(id-5)*83];
  if(id<15)return [425,41+(id-10)*83];
  if(id<20)return [519,41+(id-15)*83];
  if(id<22)return [226,290+(id-20)*83];
  return [323,290+(id-22)*83];
}
class PetButton extends ButtonWidget{
  selected=false;
  constructor(private readonly resources:ResourceManager,id:number,unlocked:boolean,listener:ButtonListener){
    super(id,listener);const [x,y]=petPosition(id);this.Resize(x,y,90,83);
    const im=resources.GetImageThrow('IMAGE_PETBUTTON');this.mButtonImage=im;
    const w=Math.trunc(im.mWidth/4),h=im.mHeight;
    this.mNormalRect=new Rect(w,0,w,h);this.mOverRect=new Rect(w*3,0,w,h);
    this.mDownRect=new Rect(w*2,0,w,h);this.mDisabledRect=new Rect(0,0,w,h);
    this.SetDisabled(!unlocked);this.mDoFinger=true;
  }
  setSelected(value:boolean){
    this.selected=value;const w=this.mNormalRect.mWidth,h=this.mNormalRect.mHeight;
    this.mNormalRect=new Rect(w*(value?2:1),0,w,h);
    this.mDownRect=new Rect(w*(value?1:2),0,w,h);
    this.mOverRect=value?this.mNormalRect:new Rect(w*3,0,w,h);
  }
  override Draw(g:Graphics){
    super.Draw(g);
    if(!this.mDisabled)g.DrawImageAnim(this.resources.GetImageThrow('IMAGE_SCL_'+INFO[this.mId][0]),14,10,this.mUpdateCnt);
    g.DrawImage(this.resources.GetImageThrow('IMAGE_PETBUTTONRING'),0,0);
    if(!this.mDisabled)g.DrawImage(this.resources.GetImageThrow('IMAGE_PETBUTTONREFLECT'),0,0);
  }
}
export class PetsScreen extends Widget implements ButtonListener{
  readonly selection=new Set<number>();private readonly buttons:PetButton[]=[];private hovered=-1;
  constructor(private readonly res:ResourceManager,private readonly unlocked:readonly number[],
    private readonly next:(pets:Tank1PetId[])=>void,private readonly menu:()=>void,
    private readonly click:()=>void,private readonly confirm:(resume:()=>void)=>void,readonly limit=3,initial:readonly number[]=[]){
    super();this.Resize(0,0,640,480);
    for(let i=0;i<24;i++){
      const b=new PetButton(res,i,unlocked.includes(i)&&i<INFO.length,this);this.buttons.push(b);this.AddWidget(b);
    }
    for(const id of validatePetSelection(unlocked,initial,limit)){this.selection.add(id);this.buttons[id].setSelected(true);}
    this.button(99,'Click Here To Continue',225,250,186);
    this.button(100,'Menu',525,4,80);
  }
  private button(id:number,label:string,x:number,y:number,w:number){
    const im=this.res.GetImageThrow('IMAGE_MAINBUTTON'),cw=Math.trunc(im.mWidth/3),b=new DialogButton(im,id,this);
    b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);b.mDownRect=new Rect(cw*2,0,cw,im.mHeight);
    b.mLabel=lt(this.res,label);b.mTextOffsetX=-2;b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));
    b.SetColor(0,new Color(0xfff000));b.SetColor(1,Color.White);b.Resize(x,y,w,im.mHeight);this.AddWidget(b);
  }
  override Draw(g:Graphics){
    const im=(id:string)=>this.res.GetImageThrow('IMAGE_'+id);
    g.DrawImageBox(new Rect(-5,-5,650,490),im('SCREENBACK'));
    g.DrawImageBox(new Rect(20,0,600,im('SCREENTITLE').mHeight),im('SCREENTITLE'));
    g.DrawImageBox(new Rect(524,3,82,im('SCREENTITLEHOLE').mHeight),im('SCREENTITLEHOLE'));
    g.DrawImage(im('FISHBOX'),216,48);g.DrawImage(im('FISHBOXBUTTON'),221,243);
    for(let i=0;i<24;i++){const [x,y]=petPosition(i);g.DrawImage(im('PETBUTTONHOLE'),x,y);}
    const text=(s:string,y:number,font:string,color:Color)=>{s=lt(this.res,s);
      const f=this.res.GetFontThrow(font);g.SetFont(f);g.SetColor(color);g.DrawString(s,320-Math.trunc(f.StringWidth(s)/2),y);
    };
    text('Choose Your Pets',25,'FONT_JUNGLEFEVER17OUTLINE',new Color(0xffc800));
    const free=Math.min(this.limit,this.unlocked.length)-this.selection.size;
    if(free>0){text(`Choose ${free} more pet${free===1?'':'s'}`,75,'FONT_TINY',Color.White);text('to take to the next level',90,'FONT_TINY',Color.White);}
    const id=this.hovered>=0?this.hovered:[...this.selection].at(-1)??-1;
    if(id>=0&&id<INFO.length){
      const [image,name,...lines]=INFO[id];const i=im(image);
      g.DrawImageCel(i,id===16?240:280,id===1?85:90,i.GetAnimCel(this.mUpdateCnt),0);
      text(name,180,'FONT_JUNGLEFEVER15OUTLINE',new Color(0xffc800));
      lines.forEach((line,j)=>text(line,200+j*15,'FONT_TINY',Color.White));
    }
  }
  ButtonPress(){this.click();}
  ButtonMouseEnter(id:number){if(id<INFO.length&&this.unlocked.includes(id))this.hovered=id;}
  ButtonMouseLeave(id:number){if(this.hovered===id)this.hovered=-1;}
  ButtonDepress(id:number){
    if(id===100){this.menu();return;}
    if(id===99){
      const chosen=validatePetSelection(this.unlocked,[...this.selection],this.limit);
      if(chosen.length<Math.min(this.limit,this.unlocked.length))this.confirm(()=>this.next(chosen));else this.next(chosen);return;
    }
    if(!this.unlocked.includes(id)||id>=INFO.length)return;
    if(this.selection.has(id))this.selection.delete(id);else if(this.selection.size<this.limit)this.selection.add(id);
    this.buttons[id].setSelected(this.selection.has(id));this.MarkDirty();
  }
}
