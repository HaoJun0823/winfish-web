import {drawClassicBackdrop,drawZombieFish,drawClassicManualBubbles,drawClassicExtraNotice,type ZombieSpecies} from './ClassicExtrasDrawing.js';
import {drawTargetMarker,drawBlipHunger} from './CombatIndicatorDrawing.js';
import {missileFrame} from '../gameplay/CombatGeometry.js';
import {drawVirtualCombatEffects} from './VirtualCombatEffectsDrawing.js';
import {interceptBallPosition,stanleyFrame} from '../gameplay/StanleyMotion.js';
import {ownedFishMirror,ownedFishGrowthScale,type VirtualFishAnimation} from '../gameplay/VirtualFishAnimation.js';
import {ownedHungryVisible} from '../gameplay/VirtualCare.js';
import {drawVirtualPrey} from './VirtualPreyDrawing.js';
import {drawVirtualAlien} from './VirtualAlienDrawing.js';
import {drawVirtualPet,drawVirtualPetNotes} from './VirtualPetDrawing.js';
import {VirtualFoodSelector} from './VirtualFoodSelector.js';
import {storeDescription} from '../gameplay/StoreDescription.js';
import {drawFloorLighting,drawShadow,petShadow,drawBubbulator,drawTankBubbles,drawDeadAliens,drawDeathBursts,drawAlienAttractor} from './TankAtmosphere.js';
import {drawWarps,drawChomps} from './ClassicEffectDrawing.js';
import {tr,lt,localizer,localizeParts} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Widget,ButtonWidget,DialogButton,HyperlinkWidget,Graphics,Color,Rect,ResourceManager,type ButtonListener} from 'poplib-web';
import {VirtualTankModel,VIRTUAL_NAMES,type VirtualFish,type VirtualOffer,type VirtualSpecies,type VirtualColor,type ShellValue} from '../gameplay/VirtualTank.js';
import {VT_ATTRACTOR_COORDS,vtAlienSize,hasVirtualThreat} from '../gameplay/VirtualCombat.js';
import {renderedFishPalette} from '../gameplay/VirtualColors.js';
import {fishBiography,type FishBiographyCatalog} from '../gameplay/VirtualBiography.js';
import {wrapLines} from './GameSelector.js';
import {wrapLocalContent} from './LocalContentLayout.js';
import {fishVisibility,specialLabel,NAMED_DEFINITIONS} from '../gameplay/VirtualSpecialFish.js';
import {PET_ART} from '../gameplay/Tank1Model.js';
const ART:Record<VirtualSpecies,[string,number,number]>={guppy:['SMALLSWIM',0,80],oscar:['SMALLSWIM',4,80],penta:['STARCATCHER',0,80],grubber:['GRUBBER',0,80],gekko:['GEKKO',0,80],breeder:['BREEDER',6,80],ultra:['ULTRA',0,160],bi:['BILATERUS',2,80],ball:['BALLS',0,50],sylvester:['MINISYLV',0,80]};
const PET_NAMES=['Stinky','Niko','Itchy','Prego','Zorf','Clyde','Vert','Rufus','Meryl','Wadsworth','Seymour','Shrapnel','Gumbo','Blip','Rhubarb','Nimbus','Amp','Gash','Angie','Presto','Brinkley','Nostradamus','Stanley','Walter'];
function drawFish(g:Graphics,res:ResourceManager,species:VirtualSpecies,size:number,color:VirtualColor,tint:number,frame:number,x:number,y:number,w:number,mirror=false,hungry=false,alpha=255,forceTint=false,palette?:readonly number[],phase=frame,biVariant?:0|1,animation?:VirtualFishAnimation,screaming=false){
 let [art,row,cell]=ART[species];
 const turning=!!animation?.turn,eating=!!animation?.eat||screaming;
 const action=turning?'TURN':eating?'EAT':'SWIM';
 if(species==='guppy'||species==='oscar'){
  row=species==='guppy'?size===3?3:size:4;
  art=(hungry?'HUNGRY':'SMALL')+action;
 }else if(species==='breeder'){
  row=Math.min(2,size)*3+(turning?1:eating?2:0);
  if(hungry){art='HUNGRYBREEDER';if(eating&&!turning)row=Math.min(2,size)+9;}
 }else if(species==='penta'){row=hungry?1:0;mirror=false;}
 else if(species==='grubber'){row=eating?(hungry?4:1):(hungry?2:0);mirror=false;}
 else if(species==='gekko'){row=turning?(hungry?4:1):eating?(hungry?6:2):hungry?3:0;}
 else if(species==='ultra'){row=turning?2:eating?1:0;}
 else if(species==='bi'){
  row=biVariant===0?(turning?(animation?.biFlip?3:4):5):(turning?(animation?.biFlip?0:1):2);
 }else if(species==='ball')row=[0,2,1][Math.min(2,size)];
 else if(species==='sylvester'){if(size>=2){art='SYLV';cell=160;}row=turning?1:0;}


 const image=res.GetImageThrow('IMAGE_'+art);
 g.PushState();
 if(color!=='normal'&&!hungry&&(species==='guppy'||species==='oscar')){
  const colors=renderedFishPalette(species,color,tint,phase,palette),dst=new Rect(Math.trunc(x),Math.trunc(y),w,w);
  const layer=(id:string,sourceRow:number,tint:number,additive:boolean)=>{
   g.SetDrawMode(additive?Graphics.DRAWMODE_ADDITIVE:Graphics.DRAWMODE_NORMAL);g.SetColorizeImages(true);g.SetColor(new Color(tint,alpha));
   g.DrawImageMirror(res.GetImageThrow('IMAGE_'+id),dst,new Rect(frame*80,sourceRow*80,80,80),mirror);
  };
  if(species==='guppy'){const maskRow=Math.min(2,row),prefix='SIM'+action;layer(prefix+'1',maskRow,0xffffff,false);layer(prefix+'2',maskRow,colors[1],true);layer(prefix+'3',maskRow,colors[0],true);}
  else{const base=turning?4:eating?8:0;layer('SIMCARNIVORE',base+3,0xffffff,false);layer('SIMCARNIVORE',base+1,colors[1],true);layer('SIMCARNIVORE',base,colors[0],true);layer('SIMCARNIVORE',base+2,colors[2],true);}
  g.PopState();return;
 }
 if(alpha!==255||forceTint||color!=='normal'&&!hungry||species==='ultra'&&hungry){g.SetColorizeImages(true);g.SetColor(new Color(hungry&&species==='ultra'?0xfad75f:hungry&&!forceTint?0xffffff:color==='rainbow'?renderedFishPalette(species,color,tint,phase,palette)[0]:tint,alpha));}
 g.DrawImageMirror(image,new Rect(Math.trunc(x),Math.trunc(y),w,w),new Rect(frame*cell,row*cell,cell,cell),mirror);
 g.PopState();
}
function shell(g:Graphics,res:ResourceManager,value:ShellValue,x:number,y:number,frame:number){
 if(value===20)g.DrawImage(res.GetImageThrow('IMAGE_MONEYBAG'),x-18,y-18);
 else if(value===3)g.DrawImageCel(res.GetImageThrow('IMAGE_MONEY'),x-36,y-36,frame%10,2);
 else g.DrawImageCel(res.GetImageThrow('IMAGE_SHELLS'),x-16,y-16,frame%20,value===1?0:value===2?1:value===10?3:2);
}
function offerLabel(res:ResourceManager,model:VirtualTankModel,o:VirtualOffer){
 if(o.kind!=='fish')return lt(res,model.offerName(o));
 if(o.name)return o.name;
 const name=lt(res,VIRTUAL_NAMES[o.species]);
 return o.color==='normal'?name:tr(res,o.color==='rainbow'?'Rainbow {0}':'Colorful {0}',name);
}
abstract class VirtualScreen extends Widget implements ButtonListener{
 constructor(protected readonly res:ResourceManager,readonly model:VirtualTankModel,protected readonly click:()=>void){super();this.Resize(0,0,640,480);}
 protected im(id:string){return this.res.GetImageThrow('IMAGE_'+id);}
 protected label(g:Graphics,s:string,x:number,y:number,font='JUNGLEFEVER10OUTLINE',color=Color.White,align:'left'|'center'|'right'='center',raw=false){
  if(!raw)s=lt(this.res,s);
  const f=this.res.GetFontThrow('FONT_'+font);g.SetFont(f);g.SetColor(color);
  g.DrawString(s,Math.trunc(x-(align==='center'?f.StringWidth(s)/2:align==='right'?f.StringWidth(s):0)),y);
 }
 protected button(id:number,label:string,x:number,y:number,w:number,art='MAINBUTTON'){
  const i=this.im(art),cw=Math.floor(i.mWidth/3),b=new DialogButton(i,id,this);
  b.mNormalRect=new Rect(0,0,cw,i.mHeight);b.mOverRect=new Rect(cw,0,cw,i.mHeight);b.mDownRect=new Rect(cw*2,0,cw,i.mHeight);
  b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_JUNGLEFEVER10OUTLINE'));b.SetColor(0,new Color(0xfff000));b.SetColor(1,Color.White);b.Resize(x,y,w,i.mHeight);this.AddWidget(b);return b;
 }
 protected title(g:Graphics,s:string){
  g.DrawImageBox(new Rect(-5,-5,650,490),this.im('SCREENBACK'));
  g.DrawImageBox(new Rect(20,0,600,this.im('SCREENTITLE').mHeight),this.im('SCREENTITLE'));
  this.label(g,s,320,25,'JUNGLEFEVER17OUTLINE',new Color(0xffc800));
 }
 ButtonPress(){this.click();}
 abstract ButtonDepress(id:number):void;
 override Update(){this.MarkDirty();}
}
export type VirtualAction='store'|'fish'|'pets'|'feed'|'tank'|'back';
const ACTIONS=['store','fish','pets','feed','tank','back'] as const;

export interface VirtualObservationOptions{rotateBackdrops:boolean;periodicDim:boolean;showShells:boolean;sound:boolean;}
export const defaultObservationOptions:VirtualObservationOptions={rotateBackdrops:true,periodicDim:true,showShells:false,sound:true};
export class VirtualTankScreen extends VirtualScreen{
 private actionButtons:ButtonWidget[]=[];
 private hold:{x:number;y:number}|null=null;
 private foodSelector:VirtualFoodSelector|null=null;
 paused=false;
 private observationTicks=0;private observationStartShells=0;
 constructor(res:ResourceManager,model:VirtualTankModel,click:()=>void,private readonly action:(a:VirtualAction)=>void,private readonly observation?:VirtualObservationOptions,private readonly stopObservation?:()=>void){
  super(res,model,click);
  if(observation){this.observationStartShells=model.profile.shells;return;}
  [70,144,216,290,364,438].forEach((x,id)=>{
   const b=new ButtonWidget(id,this);b.Resize(x,2,58,60);b.mButtonImage=this.im('MENUBTNU');b.mOverImage=this.im('MENUBTNO');b.mDownImage=this.im('MENUBTND2');b.mDoFinger=true;
   const icon=[2,3,4,1,5,0][id],child=new class extends Widget{override Draw(g:Graphics){g.DrawImageCel(res.GetImageThrow('IMAGE_TROPHYBUTTONS'),5,1,icon);const font=res.GetFontThrow('FONT_TINY');g.SetFont(font);g.SetColor(new Color(0xaaffaa));const s=lt(res,ACTIONS[id].toUpperCase());g.DrawString(s,Math.floor((58-font.StringWidth(s))/2),font.GetAscent()+45);g.DrawImage(res.GetImageThrow('IMAGE_MENUBUTTONREFLECTION'),0,0);}}();
   child.Resize(0,0,58,60);child.mMouseVisible=false;b.AddWidget(child);this.AddWidget(b);this.actionButtons.push(b);
  });
  this.sync();
 }

 petPosition(slot:number):[number,number,boolean]{return this.model.petPosition(slot);}
 isPrestoAt(x:number,y:number){
  if(!this.model.data.pets.includes(19))return false;const [px,py]=this.petPosition(19),art=this.im(PET_ART[this.model.data.prestoForm]);
  return x>=px&&x<px+art.GetCelWidth()&&y>=py&&y<py+art.GetCelHeight();
 }
 private sync(){if(this.observation)return;this.actionButtons[1].mVisible=this.model.data.fish.length>0;this.actionButtons[2].mVisible=this.model.profile.unlockedPets.length>0;this.actionButtons[3].mVisible=this.model.requiredFoods.length>0;}
 requestFeed(){
  if(this.observation||this.paused||!this.model.missingFoods.length)return;
  const required=this.model.requiredFoods;
  if(required.length===1){this.model.feedOneSpecial(required[0]);return;}
  this.closeFoodSelector();
  this.foodSelector=new VirtualFoodSelector(this.res,this.model,()=>this.closeFoodSelector(),this.click);
  this.AddWidget(this.foodSelector);
 }
 closeFoodSelector(){if(this.foodSelector){const selector=this.foodSelector;this.foodSelector=null;this.RemoveWidget(selector);this.ReleaseDetachedFonts(selector);}}
 ButtonDepress(id:number){this.hold=null;if(id!==3)this.closeFoodSelector();this.action(ACTIONS[id]);}
 override MouseDown(x:number,y:number){if(this.observation){this.stopObservation?.();return;}if(this.paused)return;if(this.model.collect(x,y)||this.model.clickPet(x,y)||this.model.shoot(x,y)||this.model.tapSingingFish(x,y))return;if(this.model.dropFood(x,y))this.hold={x,y};}
 override MouseMove(x:number,y:number){if(this.hold)this.hold={x,y};}
 override MouseUp(){this.hold=null;}

 override Update(){
  if(this.observation){
   const d=this.model.data;this.observationTicks++;
   if(this.observation.rotateBackdrops&&this.observationTicks%10800===0&&d.backgrounds.length>1)this.model.setBackground(d.backgrounds[(d.backgrounds.indexOf(d.background)+1)%d.backgrounds.length]);
   if(this.observationTicks%30===0){
    for(const f of this.model.activeFish){if(f.diet==='pellet'&&f.hunger<400&&!d.food.some(p=>p.diet==='pellet'))this.model.dropFood(Math.max(20,Math.min(620,f.x+40)),Math.max(65,Math.min(405,f.y+40))); }
    this.model.feedSpecial();
    for(const c of [...d.shells])if(!c.pickedUp&&!c.bomb&&c.y>380)this.model.collect(c.x,c.y);
   }
   this.model.tick();this.MarkDirty();return;
  }
  if(!this.paused){if(this.hold&&this.model.data.tick%15===0)this.model.dropFood(this.hold.x,this.hold.y);this.model.tick();this.sync();}this.MarkDirty();}
 override Draw(g:Graphics){
  const d=this.model.data,im=(s:string)=>this.im(s);
  const water=drawClassicBackdrop(g,this.model,im('AQUARIUM'+d.background),d.tick);
  if(water){g.PushState();g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);const wave=im('WAVE'),frame=wave.GetAnimCel(d.tick);
  if(frame>=0){g.DrawImageMirror(im('WAVESIDE'),0,88,im('WAVESIDE').GetCelRect(frame),false);g.DrawImageCel(wave,160,88,frame);g.DrawImageCel(wave,320,88,frame);g.DrawImageMirror(im('WAVESIDE'),480,88,im('WAVESIDE').GetCelRect(frame),true);}g.PopState();
  drawFloorLighting(g,this.res,d.background,d.tick);}
  if(this.model.bubbulatorVisible)drawBubbulator(g,this.res,d.background,d.tick);
  drawAlienAttractor(g,this.res,d.background,d.attractorOn,d.combat);
  if(d.pets.includes(1))drawVirtualPet(g,this.res,this.model,1);
  const whaleSlot=(d.combat.alien||d.combat.projectiles.length)?[...d.pets].reverse().find(slot=>(slot===19?d.prestoForm:slot)===9):undefined;
  const ownedSheltered=(f:VirtualFish)=>{
   if(whaleSlot===undefined||f.species!=='guppy'||f.size>=2)return false;
   const [x,y]=this.model.petPosition(whaleSlot);
   return Math.abs(f.x-x)<8&&Math.abs(f.y-y)<8;
  };
  if(water){for(const f of this.model.activeFish)if(!ownedSheltered(f))drawShadow(g,this.res,d.background,f.x,f.y,f.species==='ultra'||f.species==='sylvester'&&f.size>=2?2:f.species==='penta'||f.species==='grubber'?1:0,fishVisibility(f));
  for(const p of d.food)if(!p.sheltered&&['guppy','oscar','ultra'].includes(p.diet)){const half=p.diet==='ultra'?80:40;drawShadow(g,this.res,d.background,p.x-half,p.y-half,p.diet==='ultra'?2:0);}
  for(const c of d.corpses??[]){const half=c.diet==='ultra'?80:40;drawShadow(g,this.res,d.background,c.x-half,c.y-half,c.diet==='ultra'?2:0);}
  for(const slot of d.pets){const id=slot===19?d.prestoForm:slot,size=petShadow(id),[x,y]=this.petPosition(slot);if(size!==null)drawShadow(g,this.res,d.background,x,y,size);}
  if(d.combat.alien&&d.combat.alien.kind!=='bilaterus'){const a=d.combat.alien;drawShadow(g,this.res,d.background,a.x,a.y,2,Math.min(255,Math.round(a.age*255/15)));}
  }
  drawDeadAliens(g,this.res,this.model,d.tick);
  drawVirtualPetNotes(g,this.res,this.model);
  drawWarps(g,this.res,this.model,d.tick);
  const drawOwned=(f:VirtualFish)=>{
   if(ownedSheltered(f))return;
   const w=f.species==='ultra'||f.species==='sylvester'&&f.size>=2?160:80;
   const alpha=fishVisibility(f),a=f.animation,fade=this.observation?0:a?.hungerFade??0;
   const hungry=!this.observation&&!fade&&ownedHungryVisible(f,d.alwaysShowHungry);
   const visualSize=f.species==='ball'?50:w,scale=ownedFishGrowthScale(f),width=Math.max(1,Math.trunc(visualSize*scale));
   const x=f.x+(w-width)/2,y=f.y+(w-width)/2;
   const zombie=['guppy','oscar','breeder','ultra','penta','grubber','gekko'].includes(f.species)&&drawZombieFish(g,this.res,this.model,f.species as ZombieSpecies,{x:f.x,y:f.y,size:f.size,mirror:ownedFishMirror(f),hungryVisible:hungry,alpha});
   const draw=(h:boolean,opacity:number,glow=false)=>{
    g.PushState();if(glow)g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
    drawFish(g,this.res,f.species,f.size,f.color,f.tint,f.frame,x,y,width,ownedFishMirror(f),h,opacity,!h&&f.specialId==='kilgore',f.palette,d.tick+f.id*13,f.biVariant,a,(f.screamTicks??0)>100);
    g.PopState();
   };
   if(!zombie){
    draw(hungry,alpha);
    if(fade&&['guppy','oscar','breeder','penta','grubber','gekko','ultra'].includes(f.species))draw(true,Math.floor(alpha*fade/5));
    if(f.specialId==='cookie'&&a?.grow&&Math.floor(a.grow/8)%2===0)draw(hungry,alpha,true);
   }
   if(f.songTicks&&alpha>0)this.label(g,'Singing',f.x+w/2,f.y-6,'TINY',new Color(0xffe3a1));
   if(!this.observation&&alpha>0)drawBlipHunger(g,this.res,f.species,f.x,f.y,f.hunger,f.fedToday,this.model.petForms.includes(13),d.alwaysShowHungry,w);
   if(!this.observation&&d.showNames&&alpha>0)this.label(g,f.name,f.x+w/2,f.y+w-3,'JUNGLEFEVER10OUTLINE',hungry?new Color(0xd6cf29):Color.White,'center',true);
  };
  const drawFood=(p:typeof d.food[number])=>{
   if(p.sheltered)return;
   g.PushState();if(p.fade!==undefined){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.round(p.fade*255/(p.diet==='star'?5:15))));}
   if(p.diet==='snot'){g.PushState();g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,200));g.DrawImageCel(im('FOOD'),Math.trunc(p.x)-20,Math.trunc(p.y)-20,Math.floor(p.age/4)%10,4);g.PopState();}
   else if(p.diet==='pellet')g.DrawImageCel(im('FOOD'),Math.trunc(p.x)-20,Math.trunc(p.y)-20,Math.floor(p.age/4)%10,d.foodUpgrade?2:0);
   else if(p.diet==='guppy'||p.diet==='oscar'||p.diet==='ultra')drawVirtualPrey(g,this.res,p);
   else if(p.diet==='star')g.DrawImageCel(im('MONEY'),Math.trunc(p.x)-36,Math.trunc(p.y)-36,Math.floor(p.age/(this.model.petForms.includes(10)?4:2))%10,2);
   else if(p.diet==='larva')g.DrawImageCel(im('MONEY'),Math.trunc(p.x)-36,Math.trunc(p.y)-36,p.age%10,5);
   else {const art=im(p.diet==='pizza'?'PIZZA':p.diet==='chicken'?'CHICKEN':'ICECREAM');g.DrawImage(art,Math.trunc(p.x-art.mWidth/2),Math.trunc(p.y-art.mHeight/2));}
   g.PopState();
   if(!this.observation&&(p.diet==='guppy'||p.diet==='oscar'||p.diet==='ultra')){
    const size=p.diet==='ultra'?160:80;
    drawBlipHunger(g,this.res,p.diet,p.x-size/2,p.y-size/2,p.prey?.hunger??550,0,this.model.petForms.includes(13),false,size);
   }
  }

  for(const corpse of d.corpses??[]){
   const art=im(corpse.diet==='ultra'?'ULTRA':'SMALLDIE'),w=corpse.diet==='ultra'?160:80,row=corpse.diet==='ultra'?3:corpse.diet==='oscar'?4:0;
   g.DrawImageMirror(art,Math.trunc(corpse.x-w/2),Math.trunc(corpse.y-w/2),new Rect((Math.floor((125-corpse.remaining)/4)%10)*w,row*w,w,w),false);
   if(corpse.revive)g.DrawImageCel(im('HALO'),Math.trunc(corpse.x)-40,Math.trunc(corpse.y)-60,Math.min(9,10-corpse.revive));
  }

  for(const species of ['penta','grubber'] as const)for(const f of this.model.activeFish)if(f.species===species)drawOwned(f);
  for(const p of d.food)if(p.diet!=='guppy'&&p.diet!=='oscar'&&p.diet!=='ultra'&&p.diet!=='star'&&p.diet!=='larva')drawFood(p);
  const layers=['guppy','oscar','gekko','ultra','breeder','bi','ball','sylvester'] as const;
  for(const species of layers){
   for(const p of d.food)if(p.diet===species)drawFood(p);
   for(const f of this.model.activeFish)if(f.species===species&&!(f.species==='guppy'&&f.size===3))drawOwned(f);
   if(species==='oscar')for(const p of d.food)if(p.diet==='larva')drawFood(p);
  }
  for(const f of this.model.activeFish)if(f.species==='guppy'&&f.size===3)drawOwned(f);
  const a=d.combat.alien;
  if(a){
   drawVirtualAlien(g,this.res,a,this.model.petForms.includes(13));
  }else if(!hasVirtualThreat(d.combat)&&d.attractorOn&&d.combat.timer>0&&d.combat.timer<=275){const [x,y]=VT_ATTRACTOR_COORDS[d.background-1],bil=d.combat.next==='bilaterus';drawTargetMarker(g,this.res,x+(bil?1:-39),y-180,bil?80:160,d.tick);}
  for(const slot of [...d.pets].filter(slot=>slot!==1).sort((a,b)=>Number(![0,1,5,7,14].includes(a===19?d.prestoForm:a))-Number(![0,1,5,7,14].includes(b===19?d.prestoForm:b)))){
   const id=slot===19?d.prestoForm:slot,[x,y]=this.petPosition(slot);
   drawVirtualPet(g,this.res,this.model,slot);
   if(!this.observation&&slot===19&&id!==19)this.label(g,'Presto',x+40,y+76,'TINY',new Color(0xb9ffbb));
  }
  // A native missile owns its target pointer until removal, including
  // reflected energy balls. This lock is independent of the Blip pet.
  for(const p of d.combat.projectiles){
   const target=p.targetId===undefined?undefined:d.food.find(f=>f.preyId===p.targetId&&!f.sheltered);
   if(target){const size=target.diet==='ultra'?160:80;drawTargetMarker(g,this.res,target.x-size/2,target.y-size/2,size,p.age);}
  }
  for(const p of d.combat.projectiles){
   const art=im(p.kind==='energy'?'ENERGYBALL':'MISSILE'),frame=p.kind==='energy'?(p.age+1)%5:missileFrame(p.vx,p.vy);
   const x=Math.trunc(p.x-art.GetCelWidth()/2),y=Math.trunc(p.y-art.GetCelHeight()/2);
   g.PushState();
   if(p.kind==='energy'){
    g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
    g.SetColor(p.reflected?new Color(175,175,50,255):new Color(100,100,255,55));
    g.DrawImageCel(art,x,y,frame);g.SetColor(new Color(100,100,255,255));g.DrawImageCel(art,x,y,5);
   }else g.DrawImageCel(art,x,y,frame);
   g.PopState();
   if(p.intercept){
    const t=p.intercept,b=interceptBallPosition(t,p.x,p.y);
    g.DrawImageCel(im('BALLS'),Math.trunc(b.x)-25,Math.trunc(b.y)-25,t.age%10,t.variant);
   }
  }


  if(d.combat.stanleyBall){
   const b=d.combat.stanleyBall;
   g.DrawImageCel(im('BALLS'),Math.trunc(b.x)-25,Math.trunc(b.y)-25,stanleyFrame(b),b.variant);
  }
  drawDeathBursts(g,this.res,this.model,d.tick);
  drawVirtualCombatEffects(g,this.res,this.model,d.tick);
  drawChomps(g,this.res,this.model,d.tick);
  for(const p of d.food)if(p.diet==='star')drawFood(p);
  for(const c of d.shells){
   if(c.nikoSlot!==undefined&&!c.pickedUp)continue;
   g.PushState();
   if(c.fade!==undefined){g.SetColorizeImages(true);g.SetColor(new Color(255,255,255,Math.floor(c.fade*255/5)));}
   const x=Math.trunc(c.x),y=Math.trunc(c.y);
   if(c.nikoSlot!==undefined)g.DrawImage(im('PEARL'),x-36,y-36);
   else if(c.bomb){
    const spark=im('SPARKS');g.DrawImageCel(im('MISCITEMS'),x-36,y-36,0);
    g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.DrawImageCel(spark,x-26,y-46,Math.floor(c.age/2)%spark.mNumCols);
   }else shell(g,this.res,c.value,x,y,Math.floor(c.age/(this.model.petForms.includes(10)?4:2)));
   g.PopState();
  }

  drawTankBubbles(g,this.res,this.model,d.tick,d.background,this.model.bubbulatorVisible);
  drawClassicManualBubbles(g,this.res,this.model,d.tick);drawClassicExtraNotice(g,this.res,this.model,d.tick);
  if(this.observation){
   // Source screensaver dimensions retained. This Web preview is explicitly
   // isolated and never changes the player's real wallet or ownership.
   g.SetColor(Color.Black);g.FillRect(0,0,640,60);g.FillRect(0,445,640,35);
   this.label(g,'Aquarium observation - click or Esc to exit',320,40,'JUNGLEFEVER10OUTLINE',Color.White);
   this.label(g,'Preview only - your save is unchanged',320,468,'TINY',Color.White);
   if(this.observation.showShells)this.label(g,`Preview shells: ${this.model.profile.shells-this.observationStartShells}`,620,20,'TINY',Color.White,'right');
   if(this.observation.periodicDim){const t=this.observationTicks%3000;if(t>=1320&&t<=1680){const alpha=Math.round(200*Math.min(1,(t-1320)/30,(1680-t)/30));g.SetColor(new Color(0,0,0,alpha));g.FillRect(0,60,640,385);}}
   return;
  }
  const singer=this.model.activeFish.find(f=>f.songFile),song=singer&&this.model.songTitle(singer);if(song){const font=this.res.GetFontThrow('FONT_TINY');let title=song;while(title.length>1&&font.StringWidth(title)>590)title=title.slice(0,-1);this.label(g,title,320,440,'TINY',new Color(0xffe3a1),'center',true);}
  g.DrawImage(im('TROPHYBAR'),0,0);
  this.label(g,String(this.model.profile.shells),615,40+this.res.GetFontThrow('FONT_CONTINUUMBOLD12').GetAscent(),'CONTINUUMBOLD12',new Color(250,155,150),'right');
  this.label(g,'Virtual Tank',15,471,'JUNGLEFEVER10OUTLINE',Color.White,'left');
  this.label(g,`${this.model.activeFish.length} shown / ${d.fish.length} owned`,625,471,'JUNGLEFEVER10OUTLINE',Color.White,'right');
  if(hasVirtualThreat(d.combat))this.label(g,d.combat.alien?.kind==='gus'?'Feed the invader!':'Defend the tank!',320,87,'JUNGLEFEVER12OUTLINE',new Color(0xff8080));
  else if(d.attractorOn&&d.combat.timer<=275)this.label(g,'ENEMY APPROACHING',320,87,'JUNGLEFEVER12OUTLINE',new Color(0xff8080));
  if(!this.model.activeFish.length)this.label(g,d.fish.length?'Use FISH to show your fish.':'Visit the Store to buy your first fish!',320,100,'JUNGLEFEVER12OUTLINE',new Color(0xffff88));
 }
}
export const STORE_RECTS=[[1,5,109,140],[1,143,109,140],[1,282,109,140],[193,38,98,140],[303,38,98,140],[414,38,98,140],[525,38,98,140],[489,339,121,100]] as const;
export class VirtualStoreScreen extends VirtualScreen{
 private hover=-1;
 constructor(res:ResourceManager,model:VirtualTankModel,click:()=>void,private readonly buy:(slot:number)=>void,private readonly back:()=>void){
  super(res,model,click);model.refreshDay();this.button(99,'Back',6,440,113);
 }
 ButtonDepress(id:number){if(id===99)this.back();}
 override Update(){if(this.mUpdateCnt%150===0)this.model.refreshDay();this.MarkDirty();}
 override MouseMove(x:number,y:number){this.hover=STORE_RECTS.findIndex(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h);}
 override MouseDown(x:number,y:number){this.model.refreshDay();this.MouseMove(x,y);if(this.hover>=0&&!this.model.data.bought[this.hover]){this.click();this.buy(this.hover);}}
 override Draw(g:Graphics){
  g.DrawImage(this.im('STORESCREEN'),0,0);
  if(localizer(this.res).locale!=='en'){
   g.SetColor(new Color(44,65,119));g.FillRect(262,183,272,31);
   this.label(g,'Fish Emporium',398,205,'JUNGLEFEVER12OUTLINE',new Color(0xd5ff86));
  }
  for(let i=0;i<8;i++){
   const [x,y,w,h]=STORE_RECTS[i],o=this.model.data.offers[i],sold=this.model.data.bought[i];
   const xx=x+w/2,yy=y+12;
   if(this.hover===i&&!sold){g.SetColor(new Color(255,240,140,110));g.DrawRect(x+2,y+2,w-4,h-4);}
   if(sold){this.label(g,'SOLD OUT',xx,y+h/2,'JUNGLEFEVER10OUTLINE',new Color(0xffb5a0));continue;}
   if(o.kind==='fish'){drawFish(g,this.res,o.species,0,o.color,o.tint,Math.floor(this.mUpdateCnt/3)%10,xx-39,yy,78,false,false,o.traits?.includes('invisible')?35+Math.floor(Math.abs(Math.sin(this.mUpdateCnt/48))*65):255,o.specialId==='kilgore',o.palette,this.mUpdateCnt,o.biVariant);}
   else if(o.kind==='background')g.DrawImage(this.im('TANKBACKDROP'+o.background),new Rect(xx-49,yy,98,61),new Rect(0,0,this.im('TANKBACKDROP'+o.background).mWidth,this.im('TANKBACKDROP'+o.background).mHeight));
   else if(o.kind==='bubbulator'||o.kind==='attractor'){const art=this.im(o.kind==='bubbulator'?'BUBBULATOR_STORE':'AA_STORE');g.DrawImage(art,Math.trunc(xx-art.mWidth/2),yy);}
   else g.DrawImageCel(this.im('FOOD'),Math.trunc(xx-20),yy+16,0,2);
   const name=offerLabel(this.res,this.model,o);if(o.kind==='fish'&&(o.specialId||o.traits?.length||o.exoticDiet))this.label(g,o.specialId?'RARE':'SPECIAL',xx,y+9,'TINY',new Color(0xfff1a4));
   // Shop labels use a small native font; wrap long names at spaces.
   const f=this.res.GetFontThrow('FONT_TINY'),lines=wrapLines(f,name,w-6);
   lines.slice(0,2).forEach((s,j)=>this.label(g,s,xx,y+h-32+j*11,'TINY'));
   this.label(g,`${o.price}`,xx,y+h-6,'JUNGLEFEVER10OUTLINE',new Color(0xffff88));
  }
  this.label(g,String(this.model.profile.shells),315,457,'CONTINUUMBOLD12',new Color(250,155,150),'right');
  const offer=this.hover>=0?this.model.data.offers[this.hover]:null;
  const msg=storeDescription(localizer(this.res),offer,!!(this.hover>=0&&this.model.data.bought[this.hover]));
  // The native 207×114 speech bubble is transparent around its tail;
  // wrap inside its central text-safe rectangle.
  g.DrawImage(this.im('SPEECHBUBBLE'),390,220);
  const f=this.res.GetFontThrow('FONT_TINY'),lines=wrapLines(f,msg,174).slice(0,6);
  const first=248+Math.max(0,Math.floor((4-lines.length)*5));
  lines.forEach((line,i)=>this.label(g,line,492,first+i*11,'TINY',Color.Black,'center',true));
 }
}
export class VirtualFishScreen extends VirtualScreen{
 selected=-1;private renameButton:DialogButton;private sellButton:DialogButton;private visibilityButton:DialogButton;private allButton:DialogButton;private bioButton:DialogButton;private bioMode=false;biographyPage=0;private bioLines:string[]=[];private bioTownOverflow=false;private readonly bioPrev:HyperlinkWidget;private readonly bioNext:HyperlinkWidget;
 constructor(res:ResourceManager,model:VirtualTankModel,click:()=>void,private readonly rename:(id:number)=>void,private readonly sell:(id:number)=>void,private readonly back:()=>void,private readonly catalog?:FishBiographyCatalog){
  super(res,model,click);this.button(99,'Back',525,4,80);this.renameButton=this.button(100,'Rename',365,398,112);this.sellButton=this.button(101,'Sell',489,398,112);
  this.visibilityButton=this.button(102,'Hide',365,438,112);this.allButton=this.button(103,'Hide All',489,438,112);this.bioButton=this.button(104,'Biography',365,363,236);
  this.bioPrev=this.pageLink(105,'Previous page',354);this.bioNext=this.pageLink(106,'Next page',502);
  this.selected=model.data.fish[0]?.id??-1;this.sync();
 }
 private pageLink(id:number,label:string,x:number){
  const b=new HyperlinkWidget(id,this);b.mLabel=lt(this.res,label);b.SetFont(this.res.GetFontThrow('FONT_TINY'));b.Resize(x,343,112,18);this.AddWidget(b);return b;
 }
 get biographyPageCount(){return Math.max(1,Math.ceil(this.bioLines.length/5));}
 visibleBiographyLines(){return this.bioLines.slice(this.biographyPage*5,this.biographyPage*5+5);}
 private layoutBiography(){
  const f=this.model.data.fish.find(f=>f.id===this.selected),font=this.res.GetFontThrow('FONT_TINY');
  const info=f&&this.bioMode?fishBiography(f,this.catalog,localizer(this.res)):undefined;
  const town=info?tr(this.res,'Hometown: {0}',info.town):'';
  this.bioTownOverflow=font.StringWidth(town)>258;
  this.bioLines=info?wrapLocalContent(font,(this.bioTownOverflow?town+'\n':'')+info.notes,258):[];
  this.biographyPage=Math.min(this.biographyPage,this.biographyPageCount-1);
  const visible=this.bioMode&&!!f&&this.biographyPageCount>1;
  for(const b of [this.bioPrev,this.bioNext])if(b.mVisible!==visible)b.SetVisible(visible);
  this.bioPrev.SetDisabled(this.biographyPage===0);this.bioNext.SetDisabled(this.biographyPage===this.biographyPageCount-1);
 }
 private sync(){const selected=this.model.data.fish.find(f=>f.id===this.selected),enabled=!!selected;this.renameButton.SetDisabled(!enabled);this.sellButton.SetDisabled(!enabled);this.visibilityButton.SetDisabled(!enabled);this.bioButton.SetDisabled(!enabled);this.visibilityButton.mLabel=lt(this.res,selected?.hidden?'Show':'Hide');this.allButton.mLabel=lt(this.res,this.model.activeFish.length?'Hide All':'Show All');this.allButton.SetDisabled(!this.model.data.fish.length);this.bioButton.mLabel=lt(this.res,this.bioMode?'Fish Details':'Biography');this.layoutBiography();}
 ButtonDepress(id:number){if(id===99)this.back();else if(id===100)this.rename(this.selected);else if(id===101)this.sell(this.selected);else if(id===102){const f=this.model.data.fish.find(f=>f.id===this.selected);if(f)this.model.setFishShown(f.id,!!f.hidden);}else if(id===103)this.model.setAllFishShown(this.model.activeFish.length===0);else if(id===104){this.bioMode=!this.bioMode;this.biographyPage=0;}else if(id===105||id===106)this.biographyPage=Math.max(0,Math.min(this.biographyPageCount-1,this.biographyPage+(id===105?-1:1)));this.sync();}
 override MouseDown(x:number,y:number){
  if(x>=18&&x<330&&y>=48&&y<448){const col=Math.floor((x-18)/78),row=Math.floor((y-48)/80),f=this.model.data.fish[row*4+col];this.selected=f?.id??-1;this.biographyPage=0;this.sync();}
 }
 override Update(){if(!this.model.data.fish.some(f=>f.id===this.selected)){this.selected=this.model.data.fish[0]?.id??-1;this.biographyPage=0;}this.sync();this.MarkDirty();}
 override Draw(g:Graphics){
  this.title(g,'Your Fish');
  for(let i=0;i<this.model.capacity;i++){
   const x=18+(i%4)*78,y=48+Math.floor(i/4)*80,f=this.model.data.fish[i];
   g.SetColor(new Color(10,45,83));g.FillRect(x,y,73,75);g.SetColor(new Color(f?.id===this.selected?0xffdc6b:0x5885ae));g.DrawRect(x,y,73,75);
   if(f){drawFish(g,this.res,f.species,f.size,f.color,f.tint,f.frame,x+2,y,68,false,false,f.hidden?110:255,f.specialId==='kilgore',f.palette,this.mUpdateCnt,f.biVariant);this.label(g,f.name,x+36,y+70,'TINY',f.hidden?new Color(0xff8888):Color.White,'center',true);}
  }
  const f=this.model.data.fish.find(f=>f.id===this.selected);
  if(f){
   g.DrawImageBox(new Rect(344,48,280,337),this.im('FISHBOX'));
   drawFish(g,this.res,f.species,f.size,f.color,f.tint,Math.floor(this.mUpdateCnt/3)%10,424,70,120,false,false,255,f.specialId==='kilgore',f.palette,this.mUpdateCnt,f.biVariant);
   this.label(g,f.name,484,202,'JUNGLEFEVER15OUTLINE',new Color(0xffc800),'center',true);

   if(this.bioMode){
    const info=fishBiography(f,this.catalog,localizer(this.res));
    this.label(g,tr(this.res,'{0}: {1}',lt(this.res,info.label),info.date),484,223,'TINY',new Color(0xffcf66));
    this.label(g,this.bioTownOverflow?lt(this.res,'Hometown in notes'):tr(this.res,'Hometown: {0}',info.town),484,241,'TINY',Color.White,'center',true);
    this.label(g,info.mood,484,259,'JUNGLEFEVER10OUTLINE',new Color(0xffcf66));
    this.label(g,'Additional Notes',484,277,'TINY',new Color(0xffcf66));
    this.visibleBiographyLines().forEach((line,i)=>this.label(g,line,484,292+i*10,'TINY',Color.White,'center',true));
    if(this.biographyPageCount>1)this.label(g,`${this.biographyPage+1}/${this.biographyPageCount}`,484,355,'TINY');
   }else{
   this.label(g,f.specialId?NAMED_DEFINITIONS[f.specialId].name+' - '+lt(this.res,VIRTUAL_NAMES[f.species]):lt(this.res,VIRTUAL_NAMES[f.species]),484,225);
   const attributes=localizeParts(this.res,specialLabel(f));if(attributes)this.label(g,attributes,484,238,'TINY',new Color(0xffe1a2));
   this.label(g,tr(this.res,'Diet: {0}',lt(this.res,f.diet)),484,250);
   this.label(g,tr(this.res,'Growth: {0}',lt(this.res,['Small','Medium','Large','Crowned'][f.size])),484,274);
   this.label(g,`Happiness: ${f.mood}/6   Fed today: ${f.fedToday}/3`,484,299,'TINY');
   this.label(g,f.born?'Born in this aquarium':`Purchase: ${f.price} shells`,484,326);
   this.label(g,`Resale: ${this.model.sellPrice(f.id)} shells${f.hidden?' (Hidden)':''}`,484,350);
   }
  }else this.label(g,'No fish selected',484,240);
  this.label(g,`${this.model.activeFish.length} shown / ${this.model.data.fish.length} owned`,174,467,'JUNGLEFEVER10OUTLINE',Color.White);
 }
}
export class VirtualOptionsScreen extends VirtualScreen{
 constructor(res:ResourceManager,model:VirtualTankModel,click:()=>void,private readonly confirmSell:()=>void,private readonly back:()=>void){
  super(res,model,click);this.button(99,'Back',525,4,80);this.button(1,'Previous',50,292,112);this.button(2,'Next',478,292,112);
  this.button(3,'Sell backdrop',244,320,152).SetDisabled(model.data.backgrounds.length<=1);
  this.button(4,'Toggle fish names',225,365,190);
  this.button(5,'Toggle Alien Attractor',225,410,190).SetDisabled(!model.data.attractor);
  this.button(6,'Hungry indicator',438,365,184);
  this.button(7,'Show Bubbulator',16,365,190).SetDisabled(!model.data.bubbulator);
  this.button(8,'Allow shell drops',438,410,184);
 }
 ButtonDepress(id:number){const d=this.model.data;
  if(id===99)this.back();
  else if(id===1||id===2){const i=d.backgrounds.indexOf(d.background);this.model.setBackground(d.backgrounds[(i+(id===1?-1:1)+d.backgrounds.length)%d.backgrounds.length]);}
  else if(id===3)this.confirmSell();else if(id===4)this.model.setShowNames(!d.showNames);else if(id===5)this.model.setAttractor(!d.attractorOn);else if(id===6)this.model.setAlwaysShowHungry(!d.alwaysShowHungry);else if(id===7)this.model.setBubbulatorShown(!this.model.bubbulatorVisible);else if(id===8)this.model.setAllowShellDrops(!this.model.shellDropsAllowed);
 }
 override Draw(g:Graphics){
  this.title(g,'Tank Options');const d=this.model.data,image=this.im('AQUARIUM'+d.background);
  g.DrawImage(image,new Rect(160,53,320,240),new Rect(0,0,image.mWidth,image.mHeight));
  this.label(g,`Backdrop ${d.background}  (${d.backgrounds.length}/6 owned)`,320,309);
  this.label(g,d.bubbulator?tr(this.res,'Bubbulator: {0}',lt(this.res,this.model.bubbulatorVisible?'ON':'OFF')):lt(this.res,'Not owned'),111,404,'TINY',Color.White,'center',true);
  this.label(g,tr(this.res,'Fish names: {0}',lt(this.res,d.showNames?'ON':'OFF')),320,404,'TINY',Color.White,'center',true);
  this.label(g,tr(this.res,'Attractor: {0}',lt(this.res,d.attractor?d.attractorOn?'ON':'OFF':'Not owned')),320,449,'TINY',Color.White,'center',true);
  this.label(g,d.alwaysShowHungry?'Always show hunger':'Daily care only',530,404,'TINY');
  this.label(g,tr(this.res,'Shell drops: {0}',lt(this.res,this.model.shellDropsAllowed?'ON':'OFF')),530,449,'TINY',Color.White,'center',true);
  this.label(g,'Owned fish are safe from invaders.',111,431,'TINY',new Color(0xffff88));
  this.label(g,`${this.model.profile.shells} shells`,580,468,'TINY');
 }
}
