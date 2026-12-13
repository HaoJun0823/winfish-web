// SPDX-License-Identifier: AGPL-3.0-only
// GameSelector::SandboxActivated, Board::KeyChar, OtherTypePet::UpdateNikoPosition.
// No profile, score or persistence object belongs to this transient model.
import {Tank1Model,PET_KEYS,type Random} from './Tank1Model.js';
import {Sylv,Gus,Psychosquid} from './Level2Entities.js';
import {Destructor,Ulysees} from './Destructor.js';
import {Bilaterus} from './Bilaterus.js';
import {Niko} from './Niko.js';
export const sandboxUnlocked=(profile:{bonusItemId?:number})=>(profile.bonusItemId??0)>=6;
const sequence=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
export class SandboxUnlockSequence{
 private cursor=0;
 reset(){this.cursor=0;}
 push(key:string):boolean{
  const k=key.length===1?key.toLowerCase():key;
  if(k!==sequence[this.cursor]){this.cursor=k===sequence[0]?1:0;return false;}
  if(++this.cursor<sequence.length)return false;
  this.reset();return true;
 }
}
export const SANDBOX_FISH=['Guppy','Carnivore','Star Guppy','Starcatcher','Guppycruncher','Beetlemuncher','Breeder','Ultravore'] as const;
export const SANDBOX_PETS=['Stinky','Niko','Itchy','Prego','Zorf','Clyde','Vert','Rufus','Meryl','Wadsworth','Seymour','Shrapnel','Gumbo','Blip','Rhubarb','Nimbus','Amp','Gash','Angie','Presto','Brinkley','Nostradamus','Stanley','Walter'] as const;
export const SANDBOX_ALIENS=['Sylvester','Balrog','Gus','Destructor','Ulysses','Psychosquid','Bilaterus'] as const;
export type SandboxAction={kind:'fish'|'pet'|'alien';id:number}|{kind:'background';delta:-1|1};
export function sandboxKey(key:string):SandboxAction|undefined{
 const f='12345678'.indexOf(key),a='zxcvbnm'.indexOf(key),p='qwertyuiopasdfghjkl;ASFD'.indexOf(key);
 // Uppercase source shortcuts A/S/F/D represent Brinkley, Nostradamus,
 // Stanley and Walter, in that order. Do not fold to lowercase.
 if(key.length!==1)return;
 if(f>=0)return {kind:'fish',id:f};
 if(a>=0)return {kind:'alien',id:a};
 if(p>=0)return {kind:'pet',id:p};
 if(key==='+'||key==='-')return {kind:'background',delta:key==='+'?1:-1};
}
const NIKO_POS:readonly (readonly [number,number])[]=[[95,253],[175,163],[65,156],[145,260],[67,185],[160,176]];
export class SandboxModel extends Tank1Model{
 override get isSandbox(){return true;}
 background=1;
 private freePurchase=false;
 constructor(random:Random=Math.random){
  super(random,5,[],4,0,true,Array.from({length:24},(_,i)=>i),7);
  this.breeders=[];this.spawn(false);this.spawn(false);
  this.money=999999;this.nextInvader='none';this.alienTimer=0;
  this.guppyUnlocked=this.oscarUnlocked=this.pentaUnlocked=this.grubberUnlocked=this.gekkoUnlocked=this.breederUnlocked=this.ultraUnlocked=true;
  this.foodQualityUnlocked=this.foodQuantityUnlocked=this.potionUnlocked=this.weaponUnlocked=true;
  this.eggUnlocked=false;
  this.config.slotX={2:18,3:87,5:144,10:217};
 }
 protected override buy(price:number){return this.freePurchase||super.buy(price);}
 override buyEgg(){return false;}
 override tick(){super.tick();this.alienTimer=0;this.eggUnlocked=false;}
 act(action:SandboxAction):boolean{
  if(this.paused||this.won)return false;
  if(action.kind==='background'){
   if(action.delta!==1&&action.delta!==-1)return false;
   this.background=(this.background-1+action.delta+6)%6+1;
   if(this.niko){
    const next=new Niko(1,NIKO_POS[this.background-1]);next.age=this.niko.age;next.timer=this.niko.timer;next.pearlTaken=this.niko.pearlTaken;
    // Keep the pearl identity and its collection callback at the new Niko.
    for(const c of this.coins)if(c.kind==='pearl'&&!c.collected&&!c.removed&&c.x===this.niko.x+1&&c.y===this.niko.y-2){c.x=next.x+1;c.y=next.y-2;}
    this.niko=next;
   }
   return true;
  }
  const id=action.id;
  if(!Number.isInteger(id)||id<0)return false;
  if(action.kind==='fish'){
   // Bound explicit additions; births remain ordinary simulation behavior.
   if(id>=8||this.livestock.length>=100)return false;
   const methods=[()=>this.buyGuppy(),()=>this.buyOscar(),()=>{const f=this.spawn(true);f.size=3;this.sound('GROW');this.sound('SPLASH');return true;},
    ()=>this.buyPenta(),()=>this.buyGrubber(),()=>this.buyGekko(),()=>this.buyBreeder(),()=>this.buyUltra()];
   this.freePurchase=true;
   try{return methods[id]();}finally{this.freePurchase=false;}
  }
  if(action.kind==='pet'){
   if(id>=24||this[PET_KEYS[id]]||id===19&&this.prestoPet)return false;
   const pet=id===1?new Niko(1,NIKO_POS[this.background-1]):this.makePet(id,this.rand(520)+20,this.rand(265)+105);
   Object.assign(this,{[PET_KEYS[id]]:pet});this.sound('GROW');return true;
  }
  if(action.kind!=='alien'||id>=7||this.aliens.length>=8)return false;
  // Avoid incompatible Gus/mixed invader scenarios in the current engine.
  if(this.aliens.some(a=>a instanceof Gus)||id===2&&this.aliens.length)return false;
  const x=this.rand(450)+20,y=this.rand(195)+105,dir=this.rand(2)?1:-1;
  const a=[()=>new Sylv(x,y,dir,true),()=>new Sylv(x,y,dir,false,true),()=>new Gus(x,y,dir),
   ()=>new Destructor(x,dir),()=>new Ulysees(x,dir),()=>new Psychosquid(x,y,dir,n=>this.rand(n)),()=>new Bilaterus(x,y,dir)][id]();
  this.aliens.push(a);this.warp(a);
  this.sound(['ROAR','ROAR','GUFFAW','INTERFER','INTERFER','ROAR3','RATTLE'][id]);return true;
 }
}
