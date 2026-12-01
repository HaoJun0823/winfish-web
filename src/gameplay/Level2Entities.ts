// SPDX-License-Identifier: AGPL-3.0-only
import type {Coin,Fish,Food} from './Tank1Model.js';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const approach=(v:number,t:number,d:number)=>v<t?Math.min(t,v+d):Math.max(t,v-d);
// OtherTypePet.cpp:47-78,180-284,438-475,604-617,669-711.
export class Stinky{
  y=360;vx=0;prev=1;turn=0;shell=0;frame=0;age=0;chase=40;
  constructor(public x:number){}
  get row(){return this.shell?2:this.turn?1:0;}
  get mirror(){return this.turn?this.turn>0:this.prev>0;}
  tick(coins:Coin[],battle:boolean,rand:(n:number)=>number):Coin|undefined{
    this.age++;this.chase++;
    this.shell=clamp(this.shell+(battle?1:-1),0,9);
    if(this.shell)this.vx=0;
    else{
      const available=coins.filter(c=>!c.removed&&!c.collected&&c.kind!=='pearl');
      if(available.length){
        const distance=(c:Coin)=>(this.x+40-c.x-36)**2+(this.y+40-c.y-36)**2;
        const c=available.reduce((a,b)=>distance(a)<distance(b)?a:b);
        if(this.chase>4){
          this.chase=0;const dx=c.x+36-(this.x+40);
          if(Math.abs(dx)>12&&Math.sign(dx)*this.vx<2.3)this.vx+=Math.sign(dx);
          else if(Math.abs(dx)>4&&Math.sign(dx)*this.vx<1.3)this.vx+=Math.sign(dx)*.5;
          else if(Math.abs(dx)<=4)this.vx=0;
        }
      }else{
        if(this.age%21===0&&rand(10)===0)this.vx=(rand(3)-1)*.5;
        if(this.x<=10)this.vx=.5;if(this.x>=550)this.vx=-.5;
      }
      this.x=clamp(this.x+this.vx/1.2,10,550);
    }
    if(this.prev<0&&this.vx>0)this.turn=-20;else if(this.prev>0&&this.vx<0)this.turn=20;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    this.frame=this.shell|| (this.turn?9-Math.floor(Math.abs(this.turn)/2):Math.floor(this.age/(Math.abs(this.vx)>=.3?2:4))%10);
    if(battle||this.shell)return;
    return coins.find(c=>!c.collected&&!c.removed&&c.kind!=='pearl'&&Math.abs(this.x+40-c.x-36)<20&&Math.abs(this.y+40-c.y-36)<20);
  }
}
// Alien.cpp: weak Sylv health=50, speed modifier=2, 10-tick hit cooldown.
export class Sylv{
  health:number;speedMod:number;vx:number;vy=0;age=0;hitFlash=0;spawn=15;turn=0;prev:number;frame=0;
  constructor(public x:number,public y:number,dir:number,readonly strong=false,readonly balrog=false){
    this.vx=dir*3;this.prev=dir;this.health=balrog?130:strong?60:50;this.speedMod=balrog?1.2:strong?1.6:2;
  }
  get mirror(){return this.turn?this.turn>0:this.prev>0;}
  shot(x:number,y:number,weaponLevel=2):boolean{
    if(this.hitFlash||x<=this.x||x>=this.x+160||y<=this.y||y>=this.y+160)return false;
    this.health-=weaponLevel*3;this.hitFlash=10;
    const dx=x-this.x,dy=y-this.y;
    if(dx<60){this.vx=this.speedMod*(dy<60||dy>=100?2.5:3);if(dy<60)this.vy=this.speedMod*2.5;else if(dy>=100)this.vy=-this.speedMod*2.5;}
    else if(dx>100){this.vx=-this.speedMod*(dy<60||dy>100?2.5:3);if(dy<60)this.vy=this.speedMod*2.5;else if(dy>100)this.vy=-this.speedMod*2.5;}
    else if(dy<60)this.vy=this.speedMod*3;else if(dy>100)this.vy=-this.speedMod*3;
    return true;
  }
  tick(fish:Fish[]):Fish|undefined{
    this.age++;if(this.hitFlash)this.hitFlash--;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    const alive=fish.filter(f=>!f.dead);
    if(alive.length){
      const distance=(f:Fish)=>(this.x+80-f.x-f.halfSize)**2+(this.y+80-f.y-f.halfSize)**2;
      const f=alive.reduce((a,b)=>distance(a)<distance(b)?a:b);
      if(this.x+80<f.x+f.halfSize&&this.vx<1.8)this.vx+=.1;
      else if(this.x+80>f.x+f.halfSize&&this.vx>-1.8)this.vx-=.1;
      if(this.y+80<f.y+f.halfSize&&this.vy<1.8)this.vy+=.1;
      else if(this.y+80>f.y+f.halfSize&&this.vy>-1.8)this.vy-=.1;
    }
    this.x=clamp(this.x+this.vx/this.speedMod,-10,490);this.y=clamp(this.y+this.vy/this.speedMod,55,300);
    if(this.prev<0&&this.vx>0)this.turn=-20;else if(this.prev>0&&this.vx<0)this.turn=20;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    this.frame=this.turn?9-Math.floor(Math.abs(this.turn)/2):Math.floor(this.age/2)%10;
    if(this.age>100&&!this.spawn)return alive.find(f=>Math.abs(this.x+80-f.x-f.halfSize)<45+f.halfSize-40&&Math.abs(this.y+80-f.y-f.halfSize)<65+f.halfSize-40);
  }
}

// Alien.cpp:93-97,797-825,875-885,923-969; Board.cpp:1534-1544.
export class Gus extends Sylv{
  constructor(x:number,y:number,dir:number){super(x,y,dir,true);this.health=100;}
  override shot(_x:number,_y:number,_weaponLevel=2){return false;}
  bossShot(x:number,y:number,weaponLevel=10){return super.shot(x,y,weaponLevel);}
  tickWithFood(fish:Fish[],food:Food[],sound:(name:string)=>void):Fish|undefined{
    const available=food.filter(f=>!f.removed&&!f.delay);
    const d=(p:{x:number;y:number})=>(this.x+80-p.x-20)**2+(this.y+80-p.y-20)**2;
    const target=available.length?available.reduce((a,b)=>d(a)<=d(b)?a:b):undefined;
    if(!target)return this.tick(fish);
    // Food pursuit accelerations; use the common spawn and movement integration,
    // without allowing the base fish chase to override the food steering.
    const dx=target.x+20-this.x-80,dy=target.y+20-this.y-80;
    if(dx&&Math.sign(dx)*this.vx<1.8)this.vx+=Math.sign(dx)*.1;
    if(dy>0&&this.vy<3)this.vy+=.3;else if(dy<0&&this.vy>-1.8)this.vy-=.1;
    this.tick([]);
    for(const p of available){
      if(this.hitFlash<6&&this.x+80>p.x-25&&this.x+80<p.x+65&&this.y+80>p.y-25&&this.y+80<p.y+65){
        p.removed=true;this.health-=p.type===3?20:p.type*2+4;this.hitFlash=10;
        sound(p.type===3?'EXPLODE':'SLURP');break;
      }
    }
    if(this.age>100&&!this.spawn)return fish.find(f=>!f.dead&&Math.abs(this.x+80-f.x-f.halfSize)<45+f.halfSize-40&&Math.abs(this.y+80-f.y-f.halfSize)<65+f.halfSize-40);
  }
}

// Alien.cpp:118-125,225-244,526-557. Shooting the healing form restores health.
export class Psychosquid extends Sylv{
  healing=false;hasHealed=false;switchTicks=200;transition=0;private random:(n:number)=>number;
  constructor(x:number,y:number,dir:number,rand:(n:number)=>number){super(x,y,dir);this.health=260;this.speedMod=.5;this.random=rand;}
  private switchForm(healing:boolean){
    this.healing=healing;this.hasHealed||=healing;this.speedMod=healing?2:.5;this.transition=10;this.switchTicks=this.random(100);
  }
  bossShot(x:number,y:number,weaponLevel=10){
    if(this.healing){if(this.hitFlash||x<=this.x||x>=this.x+160||y<=this.y||y>=this.y+160)return false;this.hitFlash=10;return true;}
    return this.shot(x,y,weaponLevel);
  }
  override shot(x:number,y:number,weaponLevel=2):boolean{
    if(this.healing){
      if(this.hitFlash||x<=this.x||x>=this.x+160||y<=this.y||y>=this.y+160)return false;
      this.health+=weaponLevel*3;this.hitFlash=10;return true;
    }
    if(!super.shot(x,y,weaponLevel))return false;
    if(this.health>0&&this.health<100&&!this.hasHealed)this.switchForm(true);
    return true;
  }
  override tick(fish:Fish[]):Fish|undefined{
    if(++this.switchTicks>=400)this.switchForm(!this.healing);
    if(this.transition)this.transition--;
    return super.tick(this.healing?[]:fish);
  }
}
