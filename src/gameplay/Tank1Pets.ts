import {initialPetMotion,tickNativePet,type NativePetMotion,type NativePetFrame} from './NativeFishTypePet.js';
import {ampPointerHit} from './PetPointer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import type {Coin,Fish,Food,DeadFish} from './Tank1Model.js';
import {Bilaterus} from './Bilaterus.js';
import {Psychosquid,type Sylv} from './Level2Entities.js';
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export type Tank1PetId=0|1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23;
export function validatePetSelection(unlocked:readonly number[],chosen:readonly number[],limit=3):Tank1PetId[]{
  if(chosen.length>Math.min(7,limit)||new Set(chosen).size!==chosen.length||
     chosen.some(id=>!Number.isInteger(id)||id<0||id>23||!unlocked.includes(id)))
    throw Error('Invalid pet selection');
  return [...chosen] as Tank1PetId[];
}
export function defaultPets(level:number):Tank1PetId[]{
  return Array.from({length:Math.min(3,level-1)},(_,i)=>i as Tank1PetId);
}
export class SwimmingPet{
  nativeShadowId?:number;
  vx=.5;vy=-.5;prev=1;turn=0;frame=0;age=0;speedMod=1.8;protected steer=0;
  nativeMotion?:NativePetMotion;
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
  // Only parity matters for the ordinary-board Brinkley cadence. Old
  // checkpoints without this optional field start at the native zero.
  brinkleyParity?:number;
  override speedMod=3;
  get row(){return this.turn?1:0;}
  tick(rand:(n:number,site?:string)=>number,hungry:boolean,battle:boolean,drop:(x:number,y:number,dir:number)=>void,classic?:{brinkley:boolean;morphed?:boolean}){
    if(classic){
      // Existing Web constructors and old snapshots do not contain the
      // native movement state. Adopt a deterministic neutral-state bridge
      // once, without extra constructor RNG or discarding continuous x/y.
      if(!this.nativeMotion){
        this.nativeMotion=initialPetMotion(this.x,this.y,0);
        this.nativeMotion.vxAbs=Math.trunc(Math.abs(this.vx));
        this.nativeMotion.swim=this.turn===0?Math.max(0,Math.min(19,Math.trunc(this.frame)*2)):0;
      }
      const p:NativePetFrame={id:4,x:Math.trunc(this.x),y:Math.trunc(this.y),vx:this.vx,vy:this.vy,
        prev:this.prev,turn:this.turn,frame:this.frame,age:this.age,speedMod:this.speedMod,
        motion:this.nativeMotion,coinTimer:this.foodTicks,coinInterval:65,eating:0,pulse:0};
      const unused=()=>{throw new Error('Unexpected Zorf world callback');};
      tickNativePet(p,{gameTick:0,paused:false,rand:(n,site)=>rand(n,site),battle:()=>battle,
        fish:unused,aliens:unused,reveal:unused,birth:unused,ready:unused,damage:unused,eat:unused,zorfMorphed:classic.morphed,
        zorfDrop:q=>{
          if(++q.coinTimer<65)return;
          if(classic.brinkley)this.brinkleyParity=((this.brinkleyParity??0)+1)%2;
          if(hungry||(classic.brinkley&&this.brinkleyParity===0)){
            q.coinTimer=-10;drop(q.x+15,q.y+10,q.vx<0?-1:1);
          }else if(classic.brinkley)q.coinTimer=0;
        }});
      this.x=p.x;this.y=p.y;this.vx=p.vx;this.vy=p.vy;this.prev=p.prev;
      this.turn=p.turn;this.frame=p.frame;this.age=p.age;this.foodTicks=p.coinTimer;
    }else{
      // Keep the existing boss/special-mode approximation separate.
      this.age++;this.wander(rand);this.move();this.y=Math.min(this.y,270);
      if(!battle&&++this.foodTicks>=65&&hungry){this.foodTicks=-10;drop(this.x+15,this.y+10,this.vx<0?-1:1);}
    }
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
  tick(rand:(n:number)=>number,battle:boolean,renew=true){
    this.age++;if(this.mouthTimer>0)this.mouthTimer--;
    if(battle!==this.protecting){this.protecting=battle;this.mouthTimer=battle?120:30;}
    else if(battle&&renew&&this.mouthTimer===0)this.mouthTimer=100;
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
    const fs=battle?[]:food.filter(f=>!f.removed&&!f.pickedUp&&!f.bounced&&f.type<3);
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

// FishTypePet.cpp:110–119,635–644,1703–1776. Three separate clicks.
export class Amp extends SwimmingPet{
  nativeMouseVisible?:boolean;nativeDoFinger?:boolean;
  override speedMod=.5;
  chargeTicks=300;chargeInterval=3000;clicks=0;pulse=0;
  get row(){return this.turn?1:0;}
  get ready(){return this.chargeTicks>=this.chargeInterval;}
  tick(rand:(n:number)=>number,battle:boolean,ready:()=>void){
    this.age++;this.wander(rand);this.move();this.x=Math.min(460,this.x);
    if(!battle&&++this.chargeTicks===this.chargeInterval)ready();
    this.pulse+=this.ready?.1:.5;if(this.pulse>=1)this.pulse=-1;
  }
  click(x:number,y:number,sound:(s:string)=>void,discharge:()=>void):boolean{
    if(!this.ready||!ampPointerHit(this.x,this.y,x,y))return false;
    if(++this.clicks<3)sound('EEL3');
    else{discharge();sound('EEL1');this.chargeInterval+=200;this.chargeTicks=-20;this.clicks=0;this.pulse=0;}
    return true;
  }
}
// FishTypePet.cpp:121–126,631–634,711–718,896–923,1088–1134,1276–1351.
export class Gash extends SwimmingPet{
  hungerTicks=-1550;eatTicks=0;
  get row(){return this.turn?1:this.eatTicks?2:0;}
  tick(aliens:readonly Sylv[],fish:readonly Fish[],rand:(n:number)=>number,damage:(a:Sylv)=>void,eat:(f:Fish)=>void){
    this.age++;if(this.eatTicks)this.eatTicks--;if(!aliens.length)this.hungerTicks++;
    const enemies=aliens.filter(a=>!(a instanceof Psychosquid&&a.healing));
    const candidates=aliens.length?enemies.map(a=>({x:a.x,y:a.y,half:a instanceof Bilaterus?40:80,a,f:undefined})):
      this.hungerTicks>1570?fish.filter(f=>!f.dead).map(f=>({x:f.x,y:f.y,half:40,a:undefined,f})):[];
    if(candidates.length){
      const d=(v:typeof candidates[number])=>(v.x+v.half-this.x-40)**2+(v.y+v.half-this.y-40)**2;
      const target=candidates.reduce((a,b)=>d(a)<=d(b)?a:b);
      const dx=target.x+target.half-this.x-40,dy=target.y+target.half-this.y-40;
      if(++this.steer>=3){
        this.steer=0;if(dx&&Math.sign(dx)*this.vx<(aliens.length?9:8))this.vx+=Math.sign(dx)*2.5;
        if(dy&&Math.sign(dy)*this.vy<4)this.vy+=Math.sign(dy)*1.5;
      }
      if(Math.abs(dx)<30&&Math.abs(dy)<30&&!this.eatTicks)this.eatTicks=10;
      if(Math.abs(dx)<20&&Math.abs(dy)<20){
        if(target.a)damage(target.a);else if(target.f){eat(target.f);this.hungerTicks=0;}
      }
    }else this.wander(rand);
    this.move();if(!this.turn&&this.eatTicks)this.frame=Math.max(0,9-this.eatTicks);
  }
}
// FishTypePet.cpp:676–680,937–971,1164–1180,1353–1376; DeadFish.cpp Update.
export class Angie extends SwimmingPet{
  pulse=0;
  get row(){return this.turn?1:0;}
  tick(corpses:readonly DeadFish[],rand:(n:number)=>number){
    this.age++;this.pulse+=.1;if(this.pulse>=1)this.pulse=-1;
    const eligible=corpses.filter(d=>(d.remaining??125-d.age)>95&&d.reviveTicks===undefined);
    if(eligible.length){
      const half=(d:DeadFish)=>d.species==='ultra'?80:40;
      const d=(a:DeadFish)=>(a.x+half(a)-this.x-40)**2+(a.y+half(a)-this.y-40)**2;
      const target=eligible.reduce((a,b)=>d(a)<=d(b)?a:b);
      const dx=target.x+half(target)-this.x-40,dy=target.y+half(target)-this.y-40;
      if(++this.steer>=3){
        this.steer=0;
        if(dx&&Math.sign(dx)*this.vx<3)this.vx+=Math.sign(dx)*(Math.abs(dx)>4?1:Math.abs(dx)>2?.1:.05);
        if(dy<0&&this.vy>-2)this.vy-=Math.abs(dy)>3?.6:.3;
        if(dy>0&&this.vy<3)this.vy+=Math.abs(dy)>3?1:.5;
      }
      const reach=target.species==='ultra'?60:30;
      if(Math.abs(dx)<reach&&Math.abs(dy)<reach)target.reviveTicks=10;
    }else this.wander(rand);
    this.move();
  }
}

export class Presto extends SwimmingPet{
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number){this.age++;this.wander(rand);this.move();}
}
// FishTypePet.cpp:548–556,1420–1449,646–671 and 1779–1813.
export class Brinkley extends SwimmingPet{
  fed=0;chew=0;
  get row(){return this.turn?1:0;}
  tick(food:Food[],battle:boolean,rand:(n:number,site?:string)=>number,drop:(tier:number,x:number,y:number)=>void,sound:(n:string)=>void){
    // Match Zorf's neutral-state Web migration policy, not a new native
    // constructor RNG sequence. Persist the continuous position thereafter.
    if(!this.nativeMotion){
      this.nativeMotion=initialPetMotion(this.x,this.y,0);
      this.nativeMotion.vxAbs=Math.trunc(Math.abs(this.vx));
      this.nativeMotion.swim=this.turn===0?Math.max(0,Math.min(39,Math.trunc(this.frame)*4)):0;
    }
    const p:NativePetFrame={id:20,x:Math.trunc(this.x),y:Math.trunc(this.y),vx:this.vx,vy:this.vy,
      prev:this.prev,turn:this.turn,frame:this.frame,age:this.age,speedMod:this.speedMod,
      motion:this.nativeMotion,coinTimer:this.chew,coinInterval:0,eating:0,pulse:0};
    const unused=()=>{throw new Error('Unexpected Brinkley world callback');};
    tickNativePet<Food>(p,{gameTick:0,paused:false,rand:(n,site)=>rand(n,site),battle:()=>battle,
      fish:unused,aliens:unused,reveal:unused,birth:unused,ready:unused,damage:unused,eat:unused,
      brinkley:{
        // The reference sees the live Board list, including potion,
        // delayed, fading and exotic food. Removed Web objects are tombstones.
        foods:()=>food.filter(f=>!f.removed).map(ref=>({ref,x:Math.trunc(ref.x),y:Math.trunc(ref.y)})),
        consume:(f,q)=>{
          sound('SLURP');f.removed=true;
          const i=food.indexOf(f);if(i>=0)food.splice(i,1);
          this.fed++;
          if(this.fed%3===0)drop(this.fed%135===0?4:this.fed%45===0?3:this.fed%15===0?2:1,q.x+5,q.y-10);
        }
      }});
    this.x=p.x;this.y=p.y;this.vx=p.vx;this.vy=p.vy;this.prev=p.prev;this.turn=p.turn;
    this.frame=p.frame;this.age=p.age;this.chew=p.coinTimer;
  }
}
export class Nostradamus extends SwimmingPet{
  dropTicks=0;
  constructor(x:number,y:number,readonly interval:number){super(x,y);}
  get row(){return this.turn?1:0;}
  tick(rand:(n:number)=>number,battle:boolean,drop:(x:number,y:number)=>void){
    this.age++;this.wander(rand);
    if(!battle&&++this.dropTicks>=this.interval){this.dropTicks=0;drop(Math.trunc(this.x)+15,Math.trunc(this.y)+10);}
    this.move();
  }
}
export class Stanley extends SwimmingPet{
  launchTicks=0;interceptCooldown=0;attackTicks=0;battle=false;
  get row(){return this.battle?(this.attackTicks?4:this.turn?3:2):this.turn?1:0;}
  tick(rand:(n:number)=>number,battle:boolean,launch:()=>boolean,intercept:()=>boolean){
    this.age++;this.battle=battle;if(this.attackTicks)this.attackTicks--;if(this.interceptCooldown)this.interceptCooldown--;
    this.wander(rand);this.move();
    if(!this.interceptCooldown&&intercept()){
      const n=rand(100);this.interceptCooldown=n<10?30:n>59?90:60;this.launchTicks=0;this.attackTicks=10;
    }
    if(battle&&++this.launchTicks>100){this.launchTicks=0;if(launch()){this.attackTicks=10;if(!this.interceptCooldown)this.interceptCooldown=50;}}
  }
}
export class Walter extends SwimmingPet{
  cooldown=0;uses=0;punchTicks=0;
  get row(){return this.punchTicks?2:this.turn?1:0;}
  tick(rand:(n:number)=>number,hit:(x:number,y:number,dir:number)=>void){
    this.age++;if(this.cooldown)this.cooldown--;
    if(this.punchTicks){this.punchTicks--;if(this.punchTicks===29||this.punchTicks===20||this.punchTicks===13)hit(this.x+40+(this.mirror?1:-1)*(this.punchTicks===29?20:this.punchTicks===20?50:80),this.y+40,this.mirror?1:-1);}
    else{this.wander(rand);this.move();}
  }
  click(x:number,y:number):boolean{
    if(this.cooldown||this.punchTicks||this.turn||x<this.x||x>=this.x+80||y<this.y+10||y>=this.y+65)return false;
    this.punchTicks=40;if(++this.uses===5){this.uses=0;this.cooldown=360;}return true;
  }
}
