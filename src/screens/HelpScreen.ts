import {drawAquariumAmbience} from './AquariumAmbience.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source reference: WinFish/HelpScreen.cpp, pages 0–8.
// Original artwork, independently summarized instructions.
import {Widget,DialogButton,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import {tr,lt} from '../i18n/Localizer.js';
import {wrapLines} from './GameSelector.js';
type Topic={title:string;rows:readonly (readonly [string,string,string?,number?,number?])[]};
export const HELP_TOPICS:readonly Topic[]=[
 {title:'Instructions',rows:[
  ['Feed your fish','Click the tank to drop food. Keep your fish well fed so they grow.','HUNGRYSWIM',0,1],
  ['Collect money','Click falling coins to buy fish and upgrades.','MONEY',1,1],
  ['Defend your aquarium','Click invading aliens to shoot them.','HELPALIEN'],
  ['Complete the egg','Buy three egg pieces to finish the level.','EGGPIECES',0,2]
 ]},
 {title:'The Basics',rows:[
  ['Feed your fish','Hungry fish turn green. Feed them before they starve.','HUNGRYSWIM',0,1],
  ['Collect money','Larger fish drop more valuable coins. Pick them up before they disappear.','MONEY',1,1],
  ['Defend your aquarium','Shoot an alien on the right to push it left, or on the left to push it right.','HELPALIEN'],
  ['Complete the egg','Use the top shop buttons to buy three egg pieces and earn a new pet.','EGGPIECES',0,2]
 ]},
 {title:'Upgrades',rows:[
  ['Buy fish','Buy additional fish using the buttons at the top of the tank.','SMALLSWIM',0,1],
  ['Food Quality','Better food keeps fish full longer and helps them grow.','FOOD',2,1],
  ['Food Quantity','Increase the number of food pellets you can drop at once.','FOOD',0,1],
  ['Weapon Power','Upgrade your laser to defeat aliens in fewer clicks.','LASERUPGRADES',0,1]
 ]},
 {title:'Pets',rows:[
  ['Hatch new pets','Collect all three egg pieces to unlock helpful pets in Adventure.','EGGPIECES',0,2],
  ['Itchy','The swordfish attacks invading aliens.','SCL_ITCHY',0,1],
  ['Stinky','The snail gathers coins along the aquarium floor.','SCL_STINKY',0,1],
  ['Choose Your Pets','Choose up to three pets at first. Bonus upgrades increase the limit.','HELPPETCHOOSE']
 ]},
 {title:'Game Modes',rows:[
  ['Adventure','Complete the tanks, collect pets, and defeat the final boss.','SMALLSWIM',0,1],
  ['Time Trial','Collect as much money as possible before time runs out.','MONEY',2,1],
  ['Challenge','Deal with rising prices and stronger alien invasions.','HELPALIEN'],
  ['Virtual Tank','Spend shells earned in game modes on your own permanent aquarium.','SCL_STINKY',0,1]
 ]},
 {title:'Virtual Tank',rows:[
  ['Store','Buy fish and aquarium items with shells.','TROPHYBUTTONS',0,2],
  ['Shells','Earn shells from bonus rounds, mode rewards and your virtual fish.','HELPSHELL'],
  ['Daily stock','The store refreshes with the real-world date.','SIMSWIM1',0,1],
  ['Rare fish','Visit the store regularly to discover special fish and unusual traits.','BALLS',0,1]
 ]},
 {title:'Virtual Tank Fish',rows:[
  ['Daily feeding','Fish want to eat three times a day. Regular feeding keeps them happy.','SIMSWIM1',0,1],
  ['Growth','Virtual fish grow over real-world days when cared for.','SIMSWIM1',1,1],
  ['Special diets','Use the Feed button for fish that do not eat ordinary pellets.','TROPHYBUTTONS',0,1],
  ['Safe fish','Owned virtual fish cannot die or be killed, but still need care.','SMALLDIE',0,1]
 ]},
 {title:'Configuring Virtual Tank',rows:[
  ['Fish','View details, rename, hide, show or sell your fish.','TROPHYBUTTONS',0,3],
  ['Pets','Choose which unlocked pets appear in your aquarium.','TROPHYBUTTONS',0,4],
  ['Tank Options','Change the backdrop, fish names and available decorations.','TROPHYBUTTONS',0,5],
  ['Observation','Use the browser observation mode for fullscreen viewing without changing the save.','HELPSCREENSAVER']
 ]},
 {title:'Credits',rows:[
  ['Game Design','George Fan'],
  ['Programming','George Fan, Thien Tran, Brian Rothstein'],
  ['Art','Josh Langley, Walter Wilson'],
  ['Music','Jonne Valtonen, George Fan']
 ]}
];
export class HelpScreen extends Widget implements ButtonListener{
 page:number;private previous:DialogButton;private next:DialogButton;
 constructor(private readonly res:ResourceManager,page:number,private readonly back:()=>void,private readonly click:()=>void,private readonly changed:(page:number)=>void=()=>{}){
  super();this.page=Math.max(0,Math.min(8,Math.trunc(page)||0));this.Resize(0,0,640,480);
  this.button(0,'Menu',525,4,80);this.button(3,'Instructions',20,430,140);
  this.previous=this.button(1,'Previous',190,430,120);this.next=this.button(2,'Next',330,430,120);this.sync();
 }
 private button(id:number,label:string,x:number,y:number,w:number){
  const im=this.res.GetImageThrow('IMAGE_MAINBUTTON'),cw=Math.floor(im.mWidth/3),b=new DialogButton(im,id,this);
  b.mNormalRect=new Rect(0,0,cw,im.mHeight);b.mOverRect=new Rect(cw,0,cw,im.mHeight);b.mDownRect=new Rect(2*cw,0,cw,im.mHeight);
  b.mLabel=tr(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.SetColor(0,new Color(0xffff55));b.SetColor(1,Color.White);
  b.Resize(x,y,w,im.mHeight);this.AddWidget(b);return b;
 }
 private sync(){this.previous.SetDisabled(this.page===0);this.next.SetDisabled(this.page===8);this.changed(this.page);this.MarkDirty();}
 ButtonPress(){this.click();}
 ButtonDepress(id:number){if(id===0){this.back();return;}this.page=id===3?0:Math.max(0,Math.min(8,this.page+(id===1?-1:1)));this.sync();}
 override Update(){this.MarkDirty();}
 override Draw(g:Graphics){
  const im=(s:string)=>this.res.GetImageThrow('IMAGE_'+s);
  for(let y=0;y<480;y+=4){g.SetColor(new Color(19,Math.max(30,105-y/5),Math.max(70,165-y/6)));g.FillRect(0,y,640,4);}
  drawAquariumAmbience(g,this.res,this.mUpdateCnt,new Rect(0,60,640,420),15,3);
  g.DrawImageBox(new Rect(20,0,600,im('SCREENTITLE').mHeight),im('SCREENTITLE'));g.DrawImageBox(new Rect(524,3,82,im('SCREENTITLEHOLE').mHeight),im('SCREENTITLEHOLE'));
  const line=(text:string,x:number,y:number,font:string,color:Color,center=false)=>{
   const f=this.res.GetFontThrow('FONT_'+font);g.SetFont(f);g.SetColor(color);g.DrawString(text,center?x-Math.floor(f.StringWidth(text)/2):x,y);
  };
  const topic=HELP_TOPICS[this.page];
  line(tr(this.res,'Insaniquarium Help'),320,25,'JUNGLEFEVER17OUTLINE',new Color(0xffc800),true);
  line(tr(this.res,topic.title),320,63,'JUNGLEFEVER12OUTLINE',Color.White,true);
  line(tr(this.res,'Page {0} of 8',this.page),320,81,'TINY',new Color(0xb5f2ff),true);

  if(this.page===8){
   const groups=[
    ['Game Design','George Fan'],['Producer','Jason Kapalka, Sukhbir Sidhu'],
    ['Programming','George Fan, Thien Tran, Brian Rothstein'],['Art','Josh Langley, Walter Wilson'],
    ['Character Design','George Fan'],['Music','Jonne Valtonen, George Fan'],
    ['PopCap Framework','Brian Fiete'],['Biz Dev','Don Walters'],
    ['QA','Eric Harman, Shawn Conard, Brenna Flood, Chad Zoellner'],
    ['Marmot Salesman','David P. Wycliff'],
    ['Special Thanks','PopCap Beta Testers, Tysen Henderson, Hai-Pao Fan, Jan Campbell']
   ];
   const body=this.res.GetFontThrow('FONT_TINY');
   groups.forEach(([title,desc],i)=>{
    const col=i<6?0:1,row=col?i-6:i,x=36+col*303,y=105+row*50;
    line(lt(this.res,title),x,y,'JUNGLEFEVER10OUTLINE',new Color(0xffff88));
    wrapLines(body,desc,280).forEach((t,j)=>line(t,x,y+14+j*12,'TINY',Color.White));
   });
   line('Flying Bear Entertainment / PopCap Games',320,418,'TINY',Color.White,true);return;
  }
  const body=this.res.GetFontThrow('FONT_CONTINUUMBOLD12');
  topic.rows.forEach(([title,description,art,row=0,frame=0],i)=>{
   const y=94+i*78;
   g.SetColor(new Color(0,0,0,48));g.FillRect(30,y,580,72);g.SetColor(new Color(100,172,180));g.DrawRect(30,y,580,72);
   if(art){
    const img=im(art),c=img.GetCelRect(Math.min(img.mNumCols-1,frame===1&&img.mNumCols>3?Math.floor(this.mUpdateCnt/4)%img.mNumCols:frame),Math.min(row,img.mNumRows-1));
    const scale=Math.min(1,100/c.mWidth,62/c.mHeight),w=Math.max(1,Math.round(c.mWidth*scale)),h=Math.max(1,Math.round(c.mHeight*scale));
    g.DrawImage(img,new Rect(88-Math.floor(w/2),y+36-Math.floor(h/2),w,h),c);
   }
   const x=art?155:60;
   line(lt(this.res,title),x,y+21,'JUNGLEFEVER12OUTLINE',new Color(0xffff88));
   for(const [j,s] of wrapLines(body,lt(this.res,description),600-x).entries())
    line(s,x,y+39+j*15,'CONTINUUMBOLD12',Color.White);
  });
 }
}
