import {selectAlienTarget,gusFoodContact} from './AlienTargets.js';
import {applyAlienHitImpulse,alienLaserDamage,chaseAlien,advanceAlienPose,integrateSwimmerPosition,correctSwimmerPosition,swimmerContact,advanceAlienWander,psychosquidFormChange,psychosquidLowHealth,type AlienWanderState,type OrdinaryAlienKind} from './AlienMotion.js';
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
  nativeShadowId?:number;
  nativeSwimmer?:import('./NativeSwimmer.js').NativeSwimmerMotion;
  health:number;speedMod:number;vx:number;vy=0;age=0;hitFlash=0;spawn=15;turn=0;prev:number;frame=0;
  swim?:number;worldX?:number;worldY?:number;
  constructor(public x:number,public y:number,dir:number,readonly strong=false,readonly balrog=false){
    this.vx=dir*3;this.prev=dir;this.health=balrog?130:strong?60:50;this.speedMod=balrog?1.2:strong?1.6:2;
    this.swim=0;
  }
  protected get motionKind():OrdinaryAlienKind{return this.balrog?'balrog':'sylv';}
  protected get poseSpecial(){return 0;}
  protected get poseHealing(){return false;}
  protected get resetPoseSwim(){return false;}
  protected advancePose(){
    // Legacy checkpoints only stored an age-derived cel and a 20-tick
    // turn. Infer the missing phase once; preserve subsequent exact state.
    const pose={turn:this.swim===undefined?Math.trunc(this.turn/2):this.turn,
      swim:this.resetPoseSwim?0:this.swim??((this.age-1)%20),frame:this.frame,right:this.prev>0};
    const factor=advanceAlienPose(this.motionKind,this.vx,pose,this.poseSpecial,this.poseHealing);
    this.turn=pose.turn;this.swim=pose.swim;this.frame=pose.frame;
    if(this.vx!==0)this.prev=this.vx;
    return factor;
  }
  get mirror(){return this.turn?this.turn>0:this.prev>0;}
  shot(x:number,y:number,weaponLevel=2):boolean{
    const ax=this.worldX??this.x,ay=this.worldY??this.y;
    if(this.hitFlash||x<=ax||x>=ax+160||y<=ay||y>=ay+160)return false;
    this.health-=alienLaserDamage('sylv',weaponLevel);this.hitFlash=10;
    applyAlienHitImpulse(this,'swimmer',this.speedMod,x-ax,y-ay);
    return true;
  }
  tick(fish:Fish[]):Fish|undefined{
    if(this.motionKind==='sylv'||this.motionKind==='balrog'){
      this.age++;
      const push=this.spawn>0&&this.spawn<=10?(this.vx>=0?3:-3):0;
      if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
      const alive=fish.filter(f=>!f.dead);
      if(alive.length){
        const distance=(f:Fish)=>(this.x+80-Math.trunc(f.x)-f.halfSize)**2+(this.y+80-Math.trunc(f.y)-f.halfSize)**2;
        const f=alive.reduce((a,b)=>distance(a)<=distance(b)?a:b);
        chaseAlien(this,Math.trunc(f.x)+40-(this.worldX??this.x)-80,Math.trunc(f.y)+40-(this.worldY??this.y)-80);
      }
      const victim=this.age>=107?alive.find(f=>swimmerContact(this,f)):undefined;
      integrateSwimmerPosition(this,this.vx,this.vy,this.speedMod,push);
      if(this.hitFlash)this.hitFlash--;
      correctSwimmerPosition(this,this.vx,this.vy,this.speedMod,this.advancePose());
      return victim;
    }
    this.age++;if(this.hitFlash)this.hitFlash--;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    const alive=fish.filter(f=>!f.dead);
    if(alive.length){
      const distance=(f:Fish)=>(this.x+80-f.x-f.halfSize)**2+(this.y+80-f.y-f.halfSize)**2;
      const f=alive.reduce((a,b)=>distance(a)<distance(b)?a:b);
      chaseAlien(this,f.x+f.halfSize-this.x-80,f.y+f.halfSize-this.y-80);
    }
    this.x=clamp(this.x+this.vx/this.speedMod,-10,490);this.y=clamp(this.y+this.vy/this.speedMod,55,300);
    this.advancePose();
    if(this.age>100&&!this.spawn)return alive.find(f=>Math.abs(this.x+80-f.x-f.halfSize)<45+f.halfSize-40&&Math.abs(this.y+80-f.y-f.halfSize)<65+f.halfSize-40);
  }
}

// Alien.cpp:93-97,797-825,875-885,923-969; Board.cpp:1534-1544.
export class Gus extends Sylv{
  nativeGus?:import('./NativeGus.js').NativeGusMotion;
  protected override get motionKind():OrdinaryAlienKind{return 'gus';}
  constructor(x:number,y:number,dir:number){super(x,y,dir,true);this.health=100;}
  override shot(_x:number,_y:number,_weaponLevel=2){return false;}
  bossShot(x:number,y:number,weaponLevel=10){return super.shot(x,y,weaponLevel);}
  override tick(fish:Fish[]):Fish|undefined{return this.tickWithFood(fish,[],()=>{});}
  tickWithFood(fish:Fish[],food:Food[],sound:(name:string)=>void):Fish|undefined{
    this.age++;
    const push=this.spawn>0&&this.spawn<=10?(this.vx>=0?3:-3):0;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    const available=food.filter(f=>!f.removed&&!f.delay&&!f.snot&&!f.pickedUp);
    const alive=this.age>=107?fish.filter(f=>!f.dead):[];
    const point=(f:Fish|Food)=>({x:f.x,y:f.y,halfSize:'halfSize' in f?f.halfSize:20});
    const {target,foodFlag}=selectAlienTarget<Fish|Food>(this,available,alive,point);
    let victim:Fish|undefined;
    if(target){
      const offset=foodFlag?20:40;
      chaseAlien(this,Math.trunc(target.x)+offset-(this.worldX??this.x)-80,
        Math.trunc(target.y)+offset-(this.worldY??this.y)-80,foodFlag);
      if(this.hitFlash<6){
        const snack=available.find(p=>gusFoodContact(this,point(p)));
        if(snack){
          snack.removed=true;this.health-=snack.type===3?20:snack.type*2+4;this.hitFlash=10;
          if(snack.type===3)sound('EXPLODE');
          sound('SLURP');
        }
      }
      victim=alive.find(f=>swimmerContact(this,f));
      if(victim){this.health-=15;this.hitFlash=10;}
    }
    // OnFoodAte and food damage occur before Move. The board settles
    // removal once, after this update, even if a snack was already fatal.
    integrateSwimmerPosition(this,this.vx,this.vy,this.speedMod,push);
    if(this.hitFlash)this.hitFlash--;
    correctSwimmerPosition(this,this.vx,this.vy,this.speedMod,this.advancePose());
    return victim;
  }
}

// Alien.cpp:118-125,225-244,526-557. Shooting the healing form restores health.
export class Psychosquid extends Sylv{
  protected override get motionKind():OrdinaryAlienKind{return 'psychosquid';}
  protected override get poseSpecial(){return this.transition;}
  protected override get poseHealing(){return this.healing;}
  healing=false;hasHealed=false;switchTicks=200;transition=0;private random:(n:number)=>number;
  idleMotion?:AlienWanderState;
  constructor(x:number,y:number,dir:number,rand:(n:number)=>number){
    super(x,y,dir);this.health=260;this.speedMod=.5;this.random=rand;
    this.idleMotion={state:Math.max(0,Math.min(9,Math.trunc(rand(10)))),change:20,targetVX:0,targetVY:0};
  }
  private switchForm(healing:boolean,timed:boolean){
    const next=psychosquidFormChange(healing,this.speedMod,this.random,timed);
    this.healing=next.healing;this.hasHealed||=healing;this.speedMod=next.speed;
    this.transition=next.transition;this.switchTicks=next.phase;
  }
  private applyShot(x:number,y:number,weaponLevel:number,boss:boolean){
    const ax=this.worldX??this.x,ay=this.worldY??this.y;
    if(this.hitFlash||x<=ax||x>=ax+160||y<=ay||y>=ay+160)return false;
    // Compatibility boundary: the complete source impulse + forced
    // switch migration fails the existing Tank 4-3 normal-action player.
    // Retain the old classic shot response; VT uses the source rule.
    if(!this.healing)applyAlienHitImpulse(this,'swimmer',this.speedMod,x-ax,y-ay);
    this.health-=alienLaserDamage('psychosquid',weaponLevel,this.healing,boss);
    if(!this.healing&&psychosquidLowHealth(this.health,this.hasHealed))this.switchForm(true,true);
    this.hitFlash=10;
    return true;
  }
  bossShot(x:number,y:number,weaponLevel=10){return this.applyShot(x,y,weaponLevel,true);}
  override shot(x:number,y:number,weaponLevel=2):boolean{return this.applyShot(x,y,weaponLevel,false);}
  override tick(fish:Fish[],sound:(name:string)=>void=()=>{}):Fish|undefined{
    this.age++;
    const push=this.spawn>0&&this.spawn<=10?(this.vx>=0?3:-3):0;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    const alive=this.healing?[]:fish.filter(f=>!f.dead);
    const {target}=selectAlienTarget(this,[],alive,f=>f);
    let victim:Fish|undefined;
    if(target){
      chaseAlien(this,Math.trunc(target.x)+40-(this.worldX??this.x)-80,
        Math.trunc(target.y)+40-(this.worldY??this.y)-80);
      if(this.age>=107)victim=alive.find(f=>swimmerContact(this,f));
    }else{
      // Old saves did not record the idle state. Adopt a neutral initial
      // state without consuming an extra random sample on restore.
      const idle=this.idleMotion??={state:5,change:20,targetVX:0,targetVY:0};
      advanceAlienWander(this,'psychosquid',idle,this.random,this.transition);
    }
    // Choose pursuit using the old form. The timer switches before
    // Move, so this tick already uses the new periodic speed divisor.
    if(++this.switchTicks>=400){
      this.switchForm(!this.healing,true);
      if(!this.healing)sound('ROAR3');
    }
    integrateSwimmerPosition(this,this.vx,this.vy,this.speedMod,push);
    if(this.hitFlash)this.hitFlash--;
    if(this.transition&&!--this.transition)this.swim=0;
    correctSwimmerPosition(this,this.vx,this.vy,this.speedMod,this.advancePose());
    return victim;
  }
}
