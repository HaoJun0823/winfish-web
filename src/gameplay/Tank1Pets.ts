// SPDX-License-Identifier: AGPL-3.0-only
import type {Sylv} from './Level2Entities.js';
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export type Tank1PetId=0|1|2|3|4;
export function validatePetSelection(unlocked:readonly number[],chosen:readonly number[]):Tank1PetId[]{
  if(chosen.length>3||new Set(chosen).size!==chosen.length||
     chosen.some(id=>!Number.isInteger(id)||id<0||id>4||!unlocked.includes(id)))
    throw Error('Invalid pet selection');
  return [...chosen] as Tank1PetId[];
}
export function defaultPets(level:number):Tank1PetId[]{
  return Array.from({length:Math.min(3,level-1)},(_,i)=>i as Tank1PetId);
}
class SwimmingPet{
  vx=.5;vy=-.5;prev=1;turn=0;frame=0;age=0;speedMod=1.8;protected steer=0;
  constructor(public x:number,public y:number){}
  get mirror(){return this.turn?this.turn>0:this.prev>0;}
  protected wander(rand:(n:number)=>number){
    if(this.age%40===0){this.vx=(rand(5)-2)*.5;this.vy=(rand(3)-1)*.5;}
    if(this.x<=12)this.vx=Math.max(.5,this.vx);if(this.x>=538)this.vx=Math.min(-.5,this.vx);
    if(this.y<=97)this.vy=.5;if(this.y>=358)this.vy=-.5;
  }
  protected move(){
    this.x=clamp(this.x+this.vx/this.speedMod,10,540);this.y=clamp(this.y+this.vy/this.speedMod,95,360);
    if(this.prev<0&&this.vx>0)this.turn=-20;else if(this.prev>0&&this.vx<0)this.turn=20;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    this.frame=this.turn?9-Math.floor(Math.abs(this.turn)/2):Math.floor(this.age/2)%10;
  }
}
// FishTypePet.cpp:696-700,879-895,1245-1274,1941-1950,1963-1981.
export class Itchy extends SwimmingPet{
  battle=false;
  get row(){return (this.battle?2:0)+(this.turn?1:0);}
  tick(aliens:readonly Sylv[],rand:(n:number)=>number,damage:(a:Sylv)=>void){
    this.age++;this.battle=aliens.length>0;this.steer++;
    if(aliens.length){
      const d=(a:Sylv)=>(a.x+80-this.x-40)**2+(a.y+80-this.y-40)**2;
      const a=aliens.reduce((x,y)=>d(x)<=d(y)?x:y);
      if(this.steer>=5){
        this.steer=0;
        const dx=a.x+80-this.x-40,dy=a.y+80-this.y-40;
        if(dx&&Math.sign(dx)*this.vx<10)this.vx+=Math.sign(dx)*2.5;
        if(dy&&Math.sign(dy)*this.vy<4)this.vy+=Math.sign(dy)*1.5;
      }
      if(Math.abs(this.x+40-a.x-80)<20&&Math.abs(this.y+40-a.y-80)<20)damage(a);
    }else this.wander(rand);
    this.move();
  }
}
// FishTypePet.cpp:62-65,511-537,1983-2010.
export class Prego extends SwimmingPet{
  birthTicks=0;birthInterval=930;
  get row(){return this.turn?2:this.birthInterval-this.birthTicks<200?
    (this.birthInterval-this.birthTicks>190||this.birthInterval-this.birthTicks<5?3:1):0;}
  get birthFrame(){
    const left=this.birthInterval-this.birthTicks;
    return this.row!==3?this.frame:left>190?Math.floor((200-left)/2):10-left;
  }
  tick(rand:(n:number)=>number,fishCount:()=>number,birth:(x:number,y:number)=>void,battle=false){
    this.age++;this.wander(rand);this.move();
    if(!battle&&++this.birthTicks>=this.birthInterval){
      this.birthTicks=0;birth(Math.trunc(this.x)+7,Math.trunc(this.y)+25);
      const n=fishCount();this.birthInterval=n>10?2000:n>5?1230:930;
    }
  }
}
