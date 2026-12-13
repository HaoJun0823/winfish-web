import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
// The supplied original StoryScreen.cpp is the reference for the titles and synopsis.
// Full original prose can be supplied locally via extract_story_text.py.
import {Widget,HyperlinkWidget,Graphics,Color,ResourceManager,type ButtonListener} from 'poplib-web';
import {PET_ART} from '../gameplay/Tank1Model.js';
import {wrapLocalContent} from './LocalContentLayout.js';
const TITLES=["STINKY the Snail", "NIKO the Oyster", "ITCHY the Swordfish", "PREGO the Momma Fish", "ZORF the Sea Horse", "CLYDE the Jellyfish", "VERT the Skeleton", "RUFUS the Fiddler Crab", "MERYL the Mermaid", "WADSWORTH the Whale", "SEYMOUR the Turtle", "SHRAPNEL the Robot Fish", "GUMBO the Angler", "BLIP the Porpoise", "RHUBARB the Hermit Crab", "NIMBUS the Manta Ray", "AMP the Electric Eel", "GASH the Shark", "ANGIE the Angelfish", "PRESTO the Tadpole", "BRINKLEY the Scuba Diving Elephant", "NOSTRADAMUS the Nose", "STANLEY the Startlingly Small Sea Serpent", "WALTER the Penguin", "SYLVESTER the Alien", "BALROG the Alien", "GUS the Baby-Faced Man-Child", "DESTRUCTOR the Alien", "ULYSSES the Alien", "PSYCHOSQUID", "BILATERUS the Alien", "MINISYLVESTER the Alien", "CYRAX the Evil Alien Mastermind"];
const SYNOPSES=["Stinky loves collecting money and hopes his wealth will impress the ladies.", "Niko worries that opening his shell might let demons steal his soul.", "Itchy once preferred peaceful pursuits, but an alien attack changed his life.", "Prego's beloved scarf came from one of her many children.", "Zorf prefers organic level-two food to processed alternatives.", "Clyde saves money for his mother's operation.", "Vert reassures players that his gold coins are proof of his good intentions.", "Rufus was a dance instructor before becoming a mercenary.", "Meryl's singing career has earned admirers and critics alike.", "Wadsworth recovered from a difficult period and won back the players' affection.", "Seymour still remembers his famous victory over the hare.", "Shrapnel's valuable bombs prompt a humorous economic explanation.", "Gumbo insists he is not secretly working with the aliens.", "Blip learned to use his psychic abilities to protect other fish.", "Rhubarb wants the fish to stay off the aquarium floor.", "Nimbus is proud of a very long coin-bouncing record.", "Amp is at the center of rumors about turning water into diamonds.", "Gash has a long-standing grudge against the aliens and Itchy.", "Angie explains that resurrecting every fish would be too much for the game.", "Presto is a fictional creature invented for the game.", "Brinkley escaped the circus but never lost his appetite.", "Nostradamus claims an unusual connection to President Hayes.", "Stanley has an endless enthusiasm for his projectiles.", "Walter hides his insecurities behind a formidable boxing glove.", "Sylvester left the restaurant business to chase fish in the aquarium.", "Balrog shares an elaborate routine for keeping his hair glossy.", "Gus is still laughing at a joke he heard years ago.", "Destructor was originally built as a toy and learned to be destructive.", "Ulysses follows his own odd code of fairness when firing missiles.", "Psychosquid acquired his nickname from a former girlfriend.", "Bilaterus fans argue about which of its two heads is superior.", "Cyrax created the miniature Sylvesters to serve him.", "After the final battle, Cyrax became a controversial late-night talk-show host."];
const ART=[...PET_ART,'SYLV','BALROG','GUS','DESTRUCTOR','ULYSSES','PSYCHOSQUID','BILATERUS','MINISYLV','BOSS'];
export class StoryScreen extends Widget implements ButtonListener{
  storyId:number;
  readonly ids:number[];
  textPage=0;private textLines:string[]=[];private readonly previousPage:HyperlinkWidget;private readonly nextPage:HyperlinkWidget;
  constructor(private readonly res:ResourceManager,ids:readonly number[],id:number,private readonly back:()=>void,private readonly sound:()=>void,private readonly text?:readonly string[]){
    super();this.Resize(0,0,640,480);this.ids=[...ids].sort((a,b)=>a-b);this.storyId=this.ids.includes(id)?id:this.ids[0]??0;
    this.link(0,'Back To Main Menu',460,443,170);
    if(this.ids.length>1){this.link(1,'Back',155,8,65);this.link(2,'Next',420,8,65);}
    this.previousPage=this.link(3,'Previous page',50,405,160);
    this.nextPage=this.link(4,'Next page',430,405,160);this.layoutStory();
  }
  private link(id:number,label:string,x:number,y:number,w:number){
    const b=new HyperlinkWidget(id,this);b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.mColor=Color.White;b.mOverColor=new Color(0xc8ffff);b.Resize(x,y,w,30);this.AddWidget(b);return b;
  }
  get textPageCount(){return Math.max(1,Math.ceil(this.textLines.length/7));}
  visibleStoryLines(){return this.textLines.slice(this.textPage*7,this.textPage*7+7);}
  private syncPages(){
    this.previousPage.SetVisible(this.textPageCount>1);this.nextPage.SetVisible(this.textPageCount>1);
    this.previousPage.SetDisabled(this.textPage===0);this.nextPage.SetDisabled(this.textPage===this.textPageCount-1);
  }
  private layoutStory(){
    this.textPage=0;this.textLines=wrapLocalContent(this.res.GetFontThrow('FONT_CONTINUUMBOLD14'),this.text?.[this.storyId]??lt(this.res,SYNOPSES[this.storyId]),540);this.syncPages();
  }
  ButtonPress(){this.sound();}
  ButtonDepress(id:number){
    if(id===0){this.back();return;}
    if(id===3||id===4){this.textPage=Math.max(0,Math.min(this.textPageCount-1,this.textPage+(id===3?-1:1)));this.syncPages();}
    else if((id===1||id===2)&&this.ids.length){const i=this.ids.indexOf(this.storyId);this.storyId=this.ids[(i+(id===1?-1:1)+this.ids.length)%this.ids.length];this.layoutStory();}
    this.MarkDirty();
  }
  override Update(){this.MarkDirty();}
  override Draw(g:Graphics){
    g.SetColor(new Color(25,105,195));g.FillRect(0,0,640,480);
    for(let i=0;i<12;i++){const x=(i*97+31)%620,y=(480-(this.mUpdateCnt*(1+i%3)+i*83)%480);g.SetColor(new Color(135,210,245,80));g.DrawRect(x,y,3+i%6,3+i%6);}
    const line=(s:string,y:number,font='LIDDIE15',c=new Color(150,250,150))=>{s=lt(this.res,s);const f=this.res.GetFontThrow('FONT_'+font);g.SetFont(f);g.SetColor(c);g.DrawString(s,320-Math.floor(f.StringWidth(s)/2),y);};
    line('The Story Of',80,'LIDDIE18',new Color(215,255,255));line(TITLES[this.storyId],110);
    const art=this.res.GetImageThrow('IMAGE_'+ART[this.storyId]);
    g.DrawImageCel(art,320-Math.floor(art.GetCelWidth()/2),190-Math.floor(art.GetCelHeight()/2),art.GetAnimCel(this.mUpdateCnt),this.storyId===7?1:this.storyId===30?2:0);
    const f=this.res.GetFontThrow('FONT_CONTINUUMBOLD14'),lines=this.visibleStoryLines();
    g.SetFont(f);g.SetColor(Color.White);lines.forEach((s,i)=>g.DrawString(s,50,284+i*18));
    g.SetColor(Color.Black);g.FillRect(0,0,640,40);g.FillRect(0,440,640,40);
    line(`${this.storyId+1} of 33`,28,'CONTINUUMBOLD12',Color.White);
    if(this.textPageCount>1)line(tr(this.res,'Page {0} of {1}',this.textPage+1,this.textPageCount),426,'CONTINUUMBOLD12',Color.White);
    else if(!this.text)line('Story synopsis - original text can be imported locally',427,'JUNGLEFEVER10OUTLINE',new Color(0xaed8ff));
  }
}
