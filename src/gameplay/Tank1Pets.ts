// SPDX-License-Identifier: AGPL-3.0-only
import type {Coin,Fish,Food} from './Tank1Model.js';
import {Psychosquid,type Sylv} from './Level2Entities.js';
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export type Tank1PetId=0|1|2|3|4|5|6|7|8|9|10|11|12|13|14|15;
export function validatePetSelection(unlocked:readonly number[],chosen:readonly number[]):Tank1PetId[]{
  if(chosen.length>3||new Set(chosen).size!==chosen.length||
     chosen.some(id=>!Number.isInteger(id)||id<0||id>15||!unlocked.includes(id)))
    throw Error('Invalid pet selection');
  return [...chosen] as Tank1PetId[];
}
export function defaultPets(level:number):Tank1PetId[]{
  return Array.from({length:Math.min(3,level-1)},(_,i)=>i as Tank1PetId);
}
export class SwimmingPet{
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

// FishTypePet.cpp:67-71,567-615,1629-1637.
export class Zorf extends SwimmingPet{
  foodTicks=0;
  override speedMod=3;
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number,hungry:boolean,battle:boolean,drop:(x:number,y:number,dir:number)=>void){
    this.age++;this.wander(rand);this.move();this.y=Math.min(this.y,270);
    if(!battle&&++this.foodTicks>=65&&hungry){this.foodTicks=-10;drop(this.x+15,this.y+10,this.vx<0?-1:1);}
  }
}
// OtherTypePet.cpp:66-67,480-489,639-650,715-741,1058-1079.
export class Clyde extends SwimmingPet{
  override speedMod=1.5;
  tick(coins:Coin[],rand:(n:number)=>number):Coin|undefined{
    this.age++;this.steer++;
    const available=coins.filter(c=>!c.removed&&!c.collected&&c.kind!=='pearl');
    if(available.length){
      const d=(c:Coin)=>(this.x+40-c.x-36)**2+(this.y+40-c.y-36)**2;
      const c=available.reduce((a,b)=>d(a)<=d(b)?a:b);
      if(this.steer>4){
        this.steer=0;const dx=c.x+36-this.x-40,dy=c.y+36-this.y-40;
        if(dx&&Math.sign(dx)*this.vx<2)this.vx+=Math.sign(dx);
        if(dy&&Math.sign(dy)*this.vy<2)this.vy+=Math.sign(dy);
      }
    }else this.wander(rand);
    this.move();const t=this.age%40;this.frame=t<7?Math.floor(t/2):t<16?4:Math.floor(t/4);
    return available.find(c=>Math.abs(this.x+40-c.x-36)<20&&Math.abs(this.y+40-c.y-36)<20);
  }
}
// FishTypePet.cpp:82-88,538-546.
export class Vert extends SwimmingPet{
  coinTicks=0;
  tick(rand:(n:number)=>number,battle:boolean,drop:(x:number,y:number)=>void){
    this.age++;this.wander(rand);this.move();
    if(!battle&&++this.coinTicks>=216){this.coinTicks=0;drop(this.x+15,this.y+10);}
  }
}

// OtherTypePet.cpp:51-63,742-756,1100-1119.
export class Rufus extends SwimmingPet{
  override speedMod=2;
  attacking=false;
  constructor(x:number){super(x,365);}
  get row(){return this.attacking||Math.abs(this.vx)>.01?1:0;}
  tick(aliens:readonly Sylv[],rand:(n:number)=>number,damage:(a:Sylv)=>void){
    this.age++;this.attacking=false;
    if(aliens.length){
      const d=(a:Sylv)=>(a.x+80-this.x-40)**2+(a.y+80-405)**2;
      const a=aliens.reduce((a,b)=>d(a)<=d(b)?a:b);
      const dx=a.x+80-this.x-40;
      if(dx&&Math.sign(dx)*this.vx<5)this.vx+=Math.sign(dx)*1.8;
      for(const a of aliens){
        if(this.x+40>a.x+30&&this.x+40<a.x+140&&405>a.y+10&&405<a.y+150){
          damage(a);this.vx=0;this.attacking=true;
        }
      }
    }else this.wander(rand);
    this.x=clamp(this.x+this.vx/2,10,560);this.y=365;this.frame=Math.floor(this.age/4)%10;
  }
}
// FishTypePet.cpp:73-76,340-342,616-629; Fish.cpp:1302-1304.
export class Meryl extends SwimmingPet{
  songTicks=0;singing=false;
  get row(){return (this.singing?2:0)+(this.turn?1:0);}
  tick(rand:(n:number)=>number,battle:boolean,sing:()=>void){
    this.age++;this.wander(rand);this.move();
    if(!battle){
      this.songTicks++;
      if(this.songTicks===4220){this.singing=true;sing();}
      if(this.songTicks>=4320){this.songTicks=0;this.singing=false;}
    }
  }
}

// FishTypePet.cpp:77-81,726-759; Fish.cpp:390-419,540-545,1748-1752.
export class Wadsworth extends SwimmingPet{
  override speedMod=4;
  protecting=false;mouthTimer=0;
  get row(){return this.mouthTimer>0?2:this.turn?1:0;}
  get mouthFrame(){
    const t=this.mouthTimer;
    return t===0?this.frame:Math.max(0,Math.min(9,!this.protecting&&t>20?9-Math.trunc((29-t)/2):this.protecting&&t>110?9-Math.trunc((119-t)/2):t<11?9-Math.trunc((t-1)/2):5));
  }
  tick(rand:(n:number)=>number,battle:boolean){
    this.age++;if(this.mouthTimer>0)this.mouthTimer--;
    if(battle!==this.protecting){this.protecting=battle;this.mouthTimer=battle?120:30;}
    else if(battle&&this.mouthTimer===0)this.mouthTimer=100;
    this.wander(rand);this.move();
  }
}
export class Seymour extends SwimmingPet{
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number){this.age++;this.wander(rand);this.move();if(!this.turn)this.frame=Math.floor(this.age/8)%10;}
}
// FishTypePet.cpp:98-104,557-565. Bombs are collectible but hazardous after 30 ticks.
export class Shrapnel extends SwimmingPet{
  bombTicks=0;
  constructor(x:number,y:number,readonly interval:number){super(x,y);}
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number,battle:boolean,drop:(x:number,y:number)=>void){
    this.age++;this.wander(rand);this.move();
    if(!battle&&++this.bombTicks>=this.interval){this.bombTicks=0;drop(this.x+15,this.y+10);}
  }
}

// FishTypePet.cpp:720–724,924–936,1136–1163,1586–1597.
export class Gumbo extends SwimmingPet{
  battle=false;light=0;
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number,aliens:readonly Sylv[]){
    this.age++;this.battle=aliens.length>0;
    const enemies=aliens.filter(a=>!(a instanceof Psychosquid&&a.healing));
    if(enemies.length){
      const d=(a:Sylv)=>(this.x+40-a.x-80)**2+(this.y+40-a.y-80)**2;
      const a=enemies.reduce((a,b)=>d(a)<=d(b)?a:b);
      if(++this.steer>=5){
        this.steer=0;
        if(a.y+80>260&&this.vy>-8)this.vy-=2;else if(a.y+80<300&&this.vy<8)this.vy+=2;
        if(a.x+80>290&&this.vx>-8)this.vx-=2;else if(a.x+80<330&&this.vx<8)this.vx+=2;
      }
      if(this.x<=12&&this.vx<0)this.vx=0;if(this.x>=538&&this.vx>0)this.vx=0;
      if(this.y<=97&&this.vy<0)this.vy=0;if(this.y>=358&&this.vy>0)this.vy=0;
    }else this.wander(rand);
    if(this.battle){this.light+=.1;if(this.light>=1)this.light=-1;}
    this.move();
  }
}
// FishTypePet.cpp:145–152; GameObject.cpp IsHungryBlipPointer.
export class Blip extends SwimmingPet{
  revealed=false;
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number,gameTick:number,reveal:()=>void){
    this.age++;this.wander(rand);this.move();
    if(!this.revealed&&gameTick>200){this.revealed=true;reveal();}
  }
}

// OtherTypePet.cpp:49–50,757–770,1122–1164.
export class Rhubarb extends SwimmingPet{
  override speedMod=2;snap=0;
  constructor(x:number){super(x,355);}
  get row(){return this.snap?1:0;}
  tick(fish:readonly Fish[],battle:boolean,rand:(n:number)=>number){
    this.age++;if(this.snap)this.snap--;
    const low=fish.filter(f=>!f.dead&&f.y>(battle?260:270));
    if(low.length){
      const f=low.reduce((a,b)=>Math.abs(a.x-this.x)<=Math.abs(b.x-this.x)?a:b);
      if(f.x!==this.x&&Math.sign(f.x-this.x)*this.vx<5)this.vx+=Math.sign(f.x-this.x)*1.8;
      for(const g of low){
        if(Math.abs(g.x-this.x)<50&&!this.snap)this.snap=20;
        if(Math.abs(g.x-this.x)<40&&this.snap===5){g.bought=50;g.vy=rand(2)?-30:-20;}
      }
    }else this.wander(rand);
    this.x=clamp(this.x+this.vx/this.speedMod,10,550);this.y=355;this.frame=this.snap?Math.min(9,Math.floor((20-this.snap)/2)):Math.floor(this.age/4)%10;
  }
}
// FishTypePet.cpp:105–109,1182–1217,1378–1416.
export class Nimbus extends SwimmingPet{
  override speedMod=.5;
  get row(){return this.turn?1:0;}
  tick(coins:readonly Coin[],food:readonly Food[],battle:boolean,hasPenta:boolean,rand:(n:number)=>number){
    this.age++;
    const cs=coins.filter(c=>!c.removed&&!c.collected&&!c.bounced&&c.kind!=='bomb'&&c.kind!=='larva'&&c.kind!=='pearl'&&(!hasPenta||c.kind!=='star'));
    const fs=battle?[]:food.filter(f=>!f.removed&&!f.bounced&&f.type<3);
    const options=[...cs.map(c=>({x:c.x,y:c.y,half:36})),...fs.map(f=>({x:f.x,y:f.y,half:20}))];
    if(options.length){
      const d=(o:{x:number;y:number;half:number})=>(o.x+o.half-this.x-40)**2+(o.y+o.half-this.y-40)**2;
      const o=options.reduce((a,b)=>d(a)<=d(b)?a:b);
      const dx=o.x+o.half-this.x-40;
      if(dx&&Math.sign(dx)*this.vx<2)this.vx+=Math.sign(dx)*.5;
    }else this.wander(rand);
    this.x=clamp(this.x+this.vx/.5,10,540);this.y=320;
    this.frame=Math.floor(this.age/2)%10;
    const c=cs.find(c=>Math.abs(c.x+36-this.x-40)<30&&Math.abs(c.y+36-this.y-40)<30);
    if(c)c.bounce(this.y-25);
    const f=fs.find(f=>Math.abs(f.x+20-this.x-40)<30&&Math.abs(f.y+20-this.y-40)<30);
    if(f)f.bounce(this.y-30);
  }
}
