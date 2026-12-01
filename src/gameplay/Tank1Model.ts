// SPDX-License-Identifier: AGPL-3.0-only
// Source references: Board.cpp 2167,2674,3223,3843,4881,5209;
// Fish.cpp 108,668,936,1109,1297,1355,1487,1658; Food.cpp; Coin.cpp.
// Classic Tank 1-1 through 1-5. No rendering or native save format.
import {Stinky,Sylv} from './Level2Entities.js';
import {Niko} from './Niko.js';
import {Itchy,Prego,defaultPets,validatePetSelection,type Tank1PetId} from './Tank1Pets.js';
export type AdventureLevel=1|2|3|4|5;
export const RULES=Object.freeze({
  startMoney:200,foodPrice:5,foodLimit:1,guppyPrice:100,eggPrice:150,
  eggPieces:3,silverValue:15,goldValue:35,diamondValue:200,
  frameTime:28,foodFall:1.5,foodBottom:410,coinFall:1.5,coinBottom:370,
  coinBottomTicks:150,beginnerDeath:-500,
});
export type Random=()=>number;
export type Size=0|1|2|4;
export type CoinKind='silver'|'gold'|'diamond'|'pearl';
export type TankEvent={kind:'sound';name:string}|{kind:'message';text:string}|
  {kind:'loan'}|{kind:'rescue'}|{kind:'won'}|{kind:'gameover'}|{kind:'warning';tip:0|1};
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
const approach=(x:number,target:number,d:number)=>x<target?Math.min(target,x+d):Math.max(target,x-d);
export class Fish {
  size:Size=0;foodAte=0;hunger:number;foodNeeded:number;coinInterval:number;coinTicks=0;
  vx:number;vy=-0.5;prevVX:number;speedMod:number;state:number;direction=1;
  specialTimer=40;stateTimer=0;swim=0;frame=0;turn=0;eat=0;growth=0;hungerFade=0;
  bought=0;dead=false;age=0;speedyTimer=0;hungerWasVisible=false;
  constructor(public x:number,public y:number,r:(n:number)=>number){
    this.vx=r(2)?-0.1:0.1;this.prevVX=this.vx<0?-1:1;
    this.speedMod=[2,1.8,1.6][r(3)];
    this.hunger=r(200)+400;this.foodNeeded=r(3)+4;
    this.state=r(10);this.coinInterval=r(200)+150;
  }
  get hungryVisible(){return this.hunger<301&&this.hungerFade===0;}
  get mirror(){return this.turn>0||this.turn===0&&(this.vx>0||Math.trunc(this.vx)===0&&this.prevVX>0);}
  get row():number{return this.size===4?3:this.size;}
  get sheet(){return this.turn?'TURN':this.eat>0||this.speedyTimer>50?'EAT':'SWIM';}
}
/** Oscar uses the native fifth row in the shared fish atlas, never eats pellets. */
export class Oscar extends Fish{
  constructor(x:number,y:number,r:(n:number)=>number){
    super(x,y,r);this.hunger=r(200)+600;
  }
  override get row(){return 4;}
}
export class Food {
  age=0;fade=0;removed=false;
  constructor(public x:number,public y:number,public delay:number,public frameDelay:number,public type=0){}
  get frame(){return Math.floor(this.age/this.frameDelay)%10;}
  tick():void{
    if(this.delay>0)this.delay--;
    this.age++;
    if(this.fade){if(--this.fade===0)this.removed=true;return;}
    this.y+=RULES.foodFall;
    if(this.y>RULES.foodBottom)this.fade=15;
  }
}
export class Coin {
  age=0;bottomTicks=0;fade=0;collected=false;removed=false;
  constructor(public x:number,public y:number,public readonly kind:CoinKind,public readonly bottomLimit=150){}
  get value(){return this.kind==='silver'?15:this.kind==='gold'?35:this.kind==='pearl'?250:200;}
  get row(){return this.kind==='silver'?0:this.kind==='gold'?1:3;}
  get frame(){return Math.floor(this.age/2)%10;}
  hit(x:number,y:number){return !this.removed&&!this.collected&&x>=this.x&&x<this.x+72&&y>=this.y&&y<this.y+72;}
  tick():number{
    this.age++;
    if(this.collected){
      // Native Coin.cpp:330-344: credit after reaching the upper money counter.
      const arrived=Math.trunc(this.y)<40;
      this.x+=(550-this.x)/7;this.y+=(30-this.y)/7;
      if(arrived){this.removed=true;return this.value;}
    }else if(this.kind==='pearl'){
      // Stationary inside Niko, 217 ticks to collect.
      if(this.age>=217)this.removed=true;
    }else if(this.fade){
      if(--this.fade===0)this.removed=true;
    }else{
      this.y+=RULES.coinFall;
      if(this.y>RULES.coinBottom){
        this.y=RULES.coinBottom;
        if(++this.bottomTicks>=this.bottomLimit)this.fade=5;
      }
    }
    return 0;
  }
}
interface DeadFish{ x:number;y:number;row:number;mirror:boolean;age:number; }
export class Tank1Model{
  money:number=RULES.startMoney;eggPieces=0;tickCount=0;
  guppyUnlocked=false;eggUnlocked=false;paused=false;won=false;
  foodQualityUnlocked=false;foodQuantityUnlocked=false;foodType=0;foodLimit=1;
  niko:Niko|null=null;oscars:Oscar[]=[];oscarUnlocked=false;weaponUnlocked=false;weaponLevel=2;
  stinky:Stinky|null=null;itchy:Itchy|null=null;prego:Prego|null=null;
  readonly selectedPets:readonly Tank1PetId[];
  aliens:Sylv[]=[];alienTimer=1750;alienSpawnX=200;alienSpawnY=120;
  private alienSpawnX2=300;private alienSpawnY2=180;nextDouble=false;
  get alien():Sylv|null{return this.aliens[0]??null;}
  set alien(value:Sylv|null){this.aliens=value?[value]:[];}
  shots:{x:number;y:number;age:number;hit:boolean}[]=[];private warnings=0;
  private feedDelay=0;
  get eggPrice(){return [150,500,2000,3000,5000][this.level-1];}
  fish:Fish[]=[];food:Food[]=[];coins:Coin[]=[];deadFish:DeadFish[]=[];
  message='Welcome to the Insaniquarium!';messageTicks=185;
  private events:TankEvent[]=[];private shown=new Set<string>();
  private waiting:'loan'|'rescue'|'gameover'|'warning'|null=null;
  private hold:{x:number;y:number;since:number}|null=null;
  constructor(private readonly random:Random=Math.random,readonly level:AdventureLevel=1,pets?:readonly number[]){
    const unlocked=Array.from({length:level-1},(_,i)=>i);
    this.selectedPets=validatePetSelection(unlocked,pets??defaultPets(level));
    if(this.selectedPets.includes(0))this.stinky=new Stinky(this.rand(520)+20);
    if(this.selectedPets.includes(1))this.niko=new Niko();
    if(this.selectedPets.includes(2))this.itchy=new Itchy(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(3))this.prego=new Prego(this.rand(520)+20,this.rand(265)+105);
    if(level>=3)this.alienTimer=3000;
    for(let i=0;i<2;i++){const f=this.spawn(false);f.foodAte=2;}
    if(level===2)this.message='Welcome to the next level!';
    if(level>=3){this.message='';this.messageTicks=0;}
  }
  private rand(n:number):number{return clamp(Math.floor(this.random()*n),0,n-1);}
  private emit(e:TankEvent){this.events.push(e);}
  drainEvents():TankEvent[]{return this.events.splice(0);}
  sound(name:string){this.emit({kind:'sound',name});}
  say(text:string,onceKey?:string,force=false){
    if(onceKey&&this.shown.has(onceKey))return;
    if(onceKey)this.shown.add(onceKey);
    if(!force&&this.messageTicks>0)return;
    this.message=text;this.messageTicks=185;this.emit({kind:'message',text});
  }
  private spawn(bought:boolean):Fish{
    const f=new Fish(this.rand(520)+20,this.rand(265)+105,n=>this.rand(n));
    if(bought){f.vy=this.rand(5)+18;f.y=30;f.bought=this.rand(10)+45;}
    this.fish.push(f);return f;
  }
  get pendingMoney(){return this.coins.reduce((sum,c)=>sum+(c.collected&&!c.removed?c.value:0),0);}
  private buy(price:number):boolean{
    if(this.money+this.pendingMoney<price){
      this.sound('BUZZER');
      if(this.level===1&&this.money===0&&!this.waiting){
        this.waiting='loan';this.paused=true;this.hold=null;this.emit({kind:'loan'});
      }
      return false;
    }
    this.money-=price;return true;
  }
  buyGuppy():boolean{
    if(this.paused||this.won||!this.guppyUnlocked)return false;
    if(!this.buy(RULES.guppyPrice)){this.say("You can't afford new fish yet! Collect more money!",'poor-fish');return false;}
    this.spawn(true);this.sound('GROW');this.sound('SPLASH');return true;
  }
  buyEgg():boolean{
    if(this.paused||this.won||!this.eggUnlocked||!this.buy(this.eggPrice))return false;
    this.eggPieces++;this.sound('BUY');
    if(this.eggPieces===1)this.say('Collect 2 more egg pieces to finish level!','first-egg',true);
    if(this.eggPieces===RULES.eggPieces){this.won=true;this.paused=true;this.hold=null;this.emit({kind:'won'});}
    return true;
  }
  buyFoodQuality():boolean{
    if(this.paused||this.won||!this.foodQualityUnlocked||this.foodType>=2||!this.buy(200))return false;
    this.foodType++;if(this.level===2){this.foodQuantityUnlocked=true;this.eggUnlocked=true;}this.sound('BUY');return true;
  }
  buyFoodQuantity():boolean{
    if(this.paused||this.won||!this.foodQuantityUnlocked||this.foodLimit>=9||!this.buy(300))return false;
    this.foodLimit++;this.sound('BUY');return true;
  }
  buyOscar():boolean{
    if(this.paused||this.won||!this.oscarUnlocked||!this.buy(1000))return false;
    const f=new Oscar(this.rand(520)+20,this.rand(265)+105,n=>this.rand(n));
    f.vy=this.rand(5)+23;f.y=40;f.bought=this.rand(10)+45;this.oscars.push(f);
    this.weaponUnlocked=true;this.eggUnlocked=true;this.sound('GROW');this.sound('SPLASH');return true;
  }
  buyWeapon():boolean{
    if(this.paused||this.won||!this.weaponUnlocked||this.weaponLevel>=12||!this.buy(1000))return false;
    this.weaponLevel++;this.sound('BUY');return true;
  }
  acceptWarning():void{if(this.waiting==='warning'){this.waiting=null;this.paused=false;}}
  dropFood(x:number,y:number,auto=false):boolean{
    if(this.paused||this.won||this.alien||this.feedDelay>0||!(x>30&&x<587&&y>60&&y<400))return false;
    // Board::Buy precedes DropFood; blocked pellets are refunded.
    if(!this.buy(RULES.foodPrice))return false;
    if(this.food.filter(f=>!f.removed).length>=this.foodLimit){
      this.money+=RULES.foodPrice;this.say(this.level===1?'You can only drop 1 food pellet at a time for now':'Upgrade Food Quantity to drop more food at once!','food-limit');return false;
    }
    // Fish::MouseDown has a distinct spawn offset and mouth-overlap delay.
    const hit=auto?undefined:[...this.fish].reverse().find(f=>!f.dead&&x>=f.x&&x<f.x+80&&y>=f.y&&y<f.y+80);
    const lx=hit?x-hit.x:0,ly=hit?y-hit.y:0;
    const delay=auto?20:hit&&lx>=10&&lx<=70&&ly>=10&&ly<=70?Math.trunc((70-ly)/2):0;
    this.food.push(new Food(hit?x:x-10,y-10,delay,this.rand(2)+3,this.foodType));
    this.sound('DROPFOOD');return true;
  }
  pointerDown(x:number,y:number):void{
    if(this.paused||this.won)return;
    const coin=[...this.coins].reverse().find(c=>c.hit(x,y));
    if(coin){coin.collected=true;coin.fade=0;
      if(coin.kind==='pearl'&&this.niko)this.niko.pearlTaken=true;
      this.sound(coin.kind==='pearl'?'PEARL':coin.kind==='diamond'?'DIAMOND':'POINTS');return;}
    if(this.alien){this.shoot(x,y);if(this.weaponLevel>=12&&this.alien)this.hold={x,y,since:this.tickCount};return;}
    this.dropFood(x,y);
    if(!this.paused&&x>30&&x<587&&y>60&&y<400)this.hold={x,y,since:this.tickCount};
  }
  shoot(x:number,y:number):boolean{
    if(this.paused||!this.alien||y<=40)return false;
    let hit=false;
    for(const a of [...this.aliens]){
      if(!a.shot(x,y,this.weaponLevel))continue;
      hit=true;this.sound('HIT');
      if(a.health<=0){this.removeAlien(a);break;}
    }
    this.shots.push({x:x-40,y:y-40,age:0,hit});this.sound('ZAP');return hit;
  }
  private removeAlien(a:Sylv):void{
    if(!this.aliens.includes(a))return;
    this.coins.push(new Coin(a.x+25,a.y+25,'diamond',20));
    this.aliens=this.aliens.filter(x=>x!==a);this.sound('EXPLOSION1');
    if(!this.aliens.length){this.alienTimer=3000;this.feedDelay=36;this.hold=null;}
  }
  pointerMove(x:number,y:number):void{if(this.hold){this.hold.x=x;this.hold.y=y;}}
  pointerUp():void{this.hold=null;}
  setPaused(value:boolean):void{if(!this.waiting&&!this.won)this.paused=value;this.hold=null;}
  acceptLoan():void{if(this.waiting!=='loan')return;this.money+=100;this.waiting=null;this.paused=false;}
  acceptRescue():void{if(this.waiting!=='rescue')return;this.spawn(true);this.waiting=null;this.paused=false;}
  private ate(f:Fish,food:Food):void{
    food.removed=true;this.sound('SLURP');f.hunger=Math.min([800,1000,1400][food.type],f.hunger+[this.level===1?700:500,700,1100][food.type]);
    f.foodAte+=food.type+1;f.eat=f.eat||8;f.speedyTimer=0;
    if(f.foodAte>=f.foodNeeded&&f.size<2){
      f.size=(f.size+1) as Size;f.foodAte=0;f.growth=10;this.sound('GROW');
      if(f.size===1&&!this.guppyUnlocked){this.guppyUnlocked=true;this.say('Your fish has grown! Good work!','first-grow',true);}
      if(f.size===2){
        if(this.level===1&&!this.eggUnlocked){this.eggUnlocked=true;this.say('Buy 3 egg pieces to complete level!','egg-unlock',true);}
        if(this.level>=3){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.oscarUnlocked=true;}
        if(this.level===2&&!this.foodQualityUnlocked){this.foodQualityUnlocked=true;this.say('Upgrade Food Quality to make food more nourishing!','quality-unlock',true);}
      }
    }else if(f.size===2&&f.foodAte>=f.foodNeeded*15){f.size=4;this.sound('CROWNED');}
  }
  private chase(f:Fish):boolean{
    if(f.hunger>=500)return false;
    const available=this.food.filter(p=>!p.removed&&p.delay===0);
    if(!available.length)return false;
    const cx=Math.trunc(f.x+40),cy=Math.trunc(f.y+40);
    const dist=(p:Food)=>(cx-(p.x+20))**2+(cy-(p.y+20))**2;
    const p=available.reduce((a,b)=>dist(a)<=dist(b)?a:b);
    if(dist(p)<10000)f.speedyTimer=100;
    if(f.specialTimer>2){
      f.specialTimer=0;
      const dx=p.x+20-cx,dy=p.y+20-cy,very=f.hunger<301;
      if(dx!==0){
        const inc=Math.abs(dx)>8?(very?1.3:1):Math.abs(dx)>4?(very?.2:.1):.05;
        const dir=Math.sign(dx),cap=very?4:3;
        if(dir*f.vx<cap)f.vx+=dir*inc;
      }
      if(dy<0&&f.vy>-(very?3:2))f.vy-=Math.abs(dy)>6?(very?1:.6):(very?.5:.3);
      if(dy>0&&f.vy<(very?4:3))f.vy+=dy>6?(very?1.3:1):(very?.7:.5);
    }
    // Same collision rectangle as Fish::CollideWithFood.
    for(const food of available){
      if(cx>food.x+5&&cx<food.x+35&&cy>food.y&&cy<food.y+35){this.ate(f,food);break;}
      if(f.eat===0&&cx>food.x-10&&cx<food.x+50&&cy>food.y-5&&cy<food.y+40)f.eat=20;
    }
    return true;
  }

  private chaseOscar(f:Oscar):boolean{
    if(f.hunger>=500)return false;
    const prey=this.fish.filter(g=>!g.dead&&g.size===0);
    if(!prey.length)return false;
    const dist=(g:Fish)=>(f.x-g.x)**2+(f.y-g.y)**2;
    const g=prey.reduce((a,b)=>dist(a)<=dist(b)?a:b);
    if(dist(g)<10000)f.speedyTimer=100;
    if(f.specialTimer>2){
      f.specialTimer=0;
      const dx=g.x-f.x,dy=g.y+40-(f.y+50),very=f.hunger<=300;
      const inc=Math.abs(dx)>8?1.5:Math.abs(dx)>4?.2:very?.05:.1;
      if(dx&&Math.sign(dx)*f.vx<(very?5:4))f.vx+=Math.sign(dx)*inc;
      if(dy<0&&f.vy>-3)f.vy-=Math.abs(dy)>6?(very?1.3:.8):(very?.5:.3);
      if(dy>0&&f.vy<4)f.vy+=Math.abs(dy)>6?(very?1.5:1.3):(very?.7:.5);
    }
    for(const preyFish of prey){
      const dx=f.x+40-preyFish.x,dy=f.y+45-preyFish.y;
      if(dx>10&&dx<70&&dy>22&&dy<58){
        preyFish.dead=true;f.hunger=Math.min(1300,f.hunger+900);f.eat=f.eat||8;
        this.sound('CHOMP');break;
      }else if(!f.eat&&dx>-7&&dx<87&&dy>10&&dy<70)f.eat=20;
    }
    return true;
  }
  private wander(f:Fish):void{
    // Normal movement-state subset of Fish::Update. Original RNG stream and
    // special named-fish/pet states are not emulated in this milestone.
    if(f.state===0||f.state===1||f.state===2){
      if(!f.bought)f.vy=f.state===0?.5:-.5;
      if(f.specialTimer>39){
        f.specialTimer=0;f.vx=approach(f.vx,f.state===0?0:f.state===1?1:-1,f.state===0?.5:1);
      }
      f.y-=(f.state===0?.25:.5)/f.speedMod;
    }else if(f.state===3||f.state===4){
      if(f.specialTimer>39){f.specialTimer=0;f.vx=approach(f.vx,f.state===3?-1:1,1);f.vy=approach(f.vy,3,1);}
      if(f.y>240)f.state=0;
    }else{
      if(!f.bought)f.vy=f.y>=115?-.5:-.1;
      if(f.specialTimer>39){
        f.specialTimer=0;
        if(f.direction===1){
          f.vx+=f.vx<0?2:1;if(f.x>250){f.direction=-1;f.vx-=2;}
        }else{
          f.vx-=f.vx>0?2:1;if(f.x<175){f.direction=1;f.vx+=2;}
        }
      }
    }
  }
  private updateFish(f:Fish):void{
    f.age++;if(!this.alien)f.hunger--;if(f.speedyTimer>0)f.speedyTimer--;
    if(f.hunger===-1)this.say('Fish are hungry! Click to drop food!','hungry',true);
    if(f.hunger===-200){this.say('Fish are REALLY hungry! Click to feed!','really-hungry',true);this.sound('AWOOGA');}
    if(f.hunger===-400)this.say('Fish are about to die of hunger! Click on aquarium!','near-death',true);
    if(f.hunger<=(this.level===1?RULES.beginnerDeath:0)){
      f.dead=true;this.deadFish.push({x:f.x,y:f.y,row:f.row,mirror:f.mirror,age:0});this.sound('DIE');return;
    }
    if(!(f instanceof Oscar?this.chaseOscar(f):this.chase(f)))this.wander(f);
    f.specialTimer++;if(++f.stateTimer>20){f.stateTimer=0;if(this.rand(10)===0)f.state=this.rand(9)+1;}
    if(!this.alien&&(f instanceof Oscar||f.size>=1)&&++f.coinTicks>=f.coinInterval){
      f.coinTicks=0;this.coins.push(new Coin(Math.trunc(f.x)+5,Math.trunc(f.y)+10,f instanceof Oscar?'diamond':f.size===1?'silver':f.size===2?'gold':'diamond',this.level===1?150:20));
      this.say('Click on coins for extra money!','first-coin',true);
    }
    if(f.bought){f.bought--;f.vy*=.9;}
    if(f.vx===0)f.y+=1/f.speedMod;
    else if(f.vx===1)f.y+=.75/f.speedMod;
    else if(f.vx===2)f.y+=.5/f.speedMod;
    else if(f.vx===3)f.y+=.25/f.speedMod;
    f.x=clamp(f.x,10,540);f.y=Math.min(f.y,f instanceof Oscar?360:370);
    if(!f.bought||f.vy<=0)f.y=Math.max(f.y,95);
    if(f.x>535&&f.vx>.1)f.vx-=.1;
    if(f.x<15&&f.vx<-.1)f.vx+=.1;
    if(f.prevVX<0&&f.vx>0)f.turn=-20;
    else if(f.prevVX>0&&f.vx<0)f.turn=20;
    if(f.turn>0)f.turn--;else if(f.turn<0)f.turn++;
    if(f.eat>0)f.eat--;
    if(f.turn)f.frame=9-Math.trunc(Math.abs(f.turn)/2);
    else if(f.eat>0)f.frame=9-Math.trunc(f.eat/2);
    else{f.swim=(f.swim+(Math.abs(f.vx)<2?1:2))%20;f.frame=Math.floor(f.swim/2);}
    if(f.growth>0)f.growth--;
    if(f.vx!==0)f.prevVX=f.vx;
    if(f.hungerFade>0)f.hungerFade--;
    f.x+=f.vx/f.speedMod;f.y+=f.vy/f.speedMod;
  }
  tick():void{
    if(this.paused||this.won)return;
    this.tickCount++;if(this.messageTicks>0)this.messageTicks--;if(this.feedDelay>0)this.feedDelay--;
    if(this.level>=2&&!this.alien){
      if(this.level===2&&this.alienTimer===277&&this.warnings<2){
        this.waiting='warning';this.paused=true;this.hold=null;this.emit({kind:'warning',tip:this.warnings++ as 0|1});return;
      }
      this.alienTimer--;
      if(this.alienTimer===275){
        this.alienSpawnX=this.rand(450)+20;this.alienSpawnY=this.rand(195)+105;
        if(this.level===5){this.alienSpawnX2=this.rand(450)+20;this.alienSpawnY2=this.rand(195)+105;}
        this.message=this.level===5&&this.nextDouble?'MULTIPLE ALIEN SIGNATURES DETECTED':'ENEMY APPROACHING';this.messageTicks=274;this.sound('AWOOGA');
      }
      if(this.alienTimer<=0){
        const dir=()=>this.rand(2)?1:-1;
        if(this.level===5&&this.nextDouble)this.aliens=[new Sylv(this.alienSpawnX,this.alienSpawnY,dir()),new Sylv(this.alienSpawnX2,this.alienSpawnY2,dir(),false,true)];
        else this.aliens=[new Sylv(this.alienSpawnX,this.alienSpawnY,dir(),this.level===3,this.level>=4)];
        if(this.level===5)this.nextDouble=this.rand(2)===0;
        this.hold=null;this.sound('ROAR');
      }
    }
    if(this.level<=2&&this.tickCount===150)this.say(this.level===1?'Here are your first fish! Take good care of them!':'On this level you will meet your 1st alien opponent!','first-fish',true);
    if(this.hold&&this.alien&&this.weaponLevel>=12&&this.tickCount-this.hold.since>=5&&this.tickCount%5===0)
      this.shoot(this.hold.x,this.hold.y);
    else if(this.hold&&this.tickCount-this.hold.since>=8&&this.tickCount%(16-this.foodLimit)===0){
      this.dropFood(this.hold.x,this.hold.y,true);if(this.paused)return;
    }
    // Stable iteration order. Exact native mixed-widget priority ordering
    // remains a separate fidelity task.
    for(const f of this.fish)if(!f.dead)this.updateFish(f);
    for(const f of this.oscars)if(!f.dead)this.updateFish(f);
    for(const food of this.food)if(!food.removed)food.tick();
    for(const coin of this.coins)if(!coin.removed)this.money=Math.min(9999999,this.money+coin.tick());
    if(this.niko)this.niko.tick(n=>this.rand(n),()=>{
      const p=this.niko!;this.coins.push(new Coin(p.x+1,p.y-2,'pearl'));
    },name=>this.sound(name));
    if(this.stinky){
      const coin=this.stinky.tick(this.coins,!!this.alien,n=>this.rand(n));
      if(coin){coin.removed=true;this.money=Math.min(9999999,this.money+coin.value);this.sound(coin.kind==='diamond'?'DIAMOND':'POINTS');}
    }
    if(this.itchy)this.itchy.tick(this.aliens,n=>this.rand(n),a=>{
      a.health-=1;if(this.tickCount%11===0)this.sound('PUNCH');if(a.health<=0)this.removeAlien(a);
    });
    if(this.prego)this.prego.tick(n=>this.rand(n),()=>this.fish.filter(f=>!f.dead).length,(x,y)=>{
      this.fish.push(new Fish(x,y,n=>this.rand(n)));this.sound('BABY');
    },!!this.alien);
    for(const a of this.aliens){
      const victim=a.tick([...this.fish,...this.oscars]);
      if(victim){victim.dead=true;this.sound('CHOMP');}
    }
    this.shots=this.shots.filter(s=>++s.age<10);
    for(const d of this.deadFish){d.age++;d.y=Math.min(380,d.y+1);}
    this.fish=this.fish.filter(f=>!f.dead);this.oscars=this.oscars.filter(f=>!f.dead);this.food=this.food.filter(p=>!p.removed);
    this.coins=this.coins.filter(c=>!c.removed);this.deadFish=this.deadFish.filter(d=>d.age<125);
    if(this.fish.length===0&&this.oscars.length===0&&!this.waiting){
      this.waiting=this.level===1?'rescue':'gameover';this.paused=true;this.hold=null;this.emit({kind:this.waiting});
    }
  }
}
