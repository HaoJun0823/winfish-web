import {groundLaunchTargets,groundLaunchOffset} from './AlienTargets.js';
import {applyAlienHitImpulse,alienLaserDamage,type OrdinaryAlienKind} from './AlienMotion.js';
import {missileSteer,missileFrame} from './CombatGeometry.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {Bilaterus} from './Bilaterus.js';
import {Sylv,Psychosquid} from './Level2Entities.js';
import type {Fish} from './Tank1Model.js';
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
// Missle.cpp: constructor, ChaseTarget, CheckCollision, Shot, UpdateAnimations.
export class HomingMissile{
  nativeMissile?:import('./NativeGround.js').NativeMissileMotion;
  vx=0;vy=0;age=0;shield=15;removed=false;frame=1;
  constructor(public x:number,public y:number,readonly target:Fish){}
  shot(x:number,y:number):boolean{
    if(this.removed||this.shield>0||x<=this.x+10||x>=this.x+70||y<=this.y+10||y>=this.y+70)return false;
    this.removed=true;return true;
  }
  tick():void{
    if(this.removed)return;
    if(this.target.dead){this.removed=true;return;}
    this.age++;
    const tx=Math.trunc(this.target.x),ty=Math.trunc(this.target.y),cx=this.x+40,cy=this.y+40;
    this.vx=missileSteer(this.vx,tx+this.target.halfSize-cx,false,this.target.halfSize===80);this.vy=missileSteer(this.vy,ty+this.target.halfSize-cy,true,this.target.halfSize===80);
    if(cx>tx+10&&cx<tx+this.target.halfSize*2-10&&cy>ty+10&&cy<ty+this.target.halfSize*2-10){
      this.target.dead=true;this.removed=true;return;
    }
    this.x=clamp(this.x,10,550)+this.vx/.8;this.y=clamp(this.y,95,370)+this.vy/.8;
    if(this.shield)this.shield--;
    this.frame=missileFrame(this.vx,this.vy);
  }
}
// Alien.cpp:98-107,304-350,FindObjectToShoot. Ground-based opponent,
// attacks with missiles, never kills by the ordinary Sylv contact rule.
export class Destructor extends Sylv{
  nativeGround?:import('./NativeGus.js').NativeGusMotion;
  protected override get motionKind():OrdinaryAlienKind{return 'destructor';}
  protected override get poseSpecial(){return Math.max(0,this.launchFlash-1);}
  protected override get resetPoseSwim(){return this.launchFlash===1;}
  launchTimer=0;reload=75;launchFlash=0;
  constructor(x:number,dir:number){super(x,280,dir,false,true);this.health=150;}
  override shot(x:number,y:number,weaponLevel=2):boolean{
    if(this.hitFlash||x<=this.x||x>=this.x+160||y<=this.y||y>=this.y+160)return false;
    this.health-=alienLaserDamage('destructor',weaponLevel);this.hitFlash=10;
    applyAlienHitImpulse(this,'ground',this.speedMod,x-this.x,y-this.y,!!this.launchFlash);
    return true;
  }
  tickWithMissiles(fish:Fish[],missiles:readonly HomingMissile[],rand:(n:number)=>number,launch:(m:HomingMissile)=>void):void{
    const origin={x:Math.trunc(this.x),y:Math.trunc(this.y)};
    this.vy=0;
    if(this.x<10)this.vx=Math.abs(this.vx)||1;
    if(this.x>480)this.vx=-Math.abs(this.vx)||-1;
    super.tick([]);this.y=280;this.vy=0;
    if(this.launchFlash)this.launchFlash--;
    if(this.spawn||!fish.some(f=>!f.dead))return;
    if(++this.launchTimer<=this.reload)return;
    const targeted=new Set(missiles.filter(m=>!m.removed).map(m=>m.target));
    const targets=groundLaunchTargets(origin,fish.filter(f=>!f.dead&&!targeted.has(f)),f=>f,3);
    targets.forEach((f,i)=>{const o=groundLaunchOffset(false,this.vx>=0,i);launch(new HomingMissile(origin.x+o.x,origin.y+o.y,f));});
    this.launchTimer=0;this.reload=150+rand(50);if(targets.length)this.launchFlash=10;
  }
}

// Missle.cpp:28–58,112–141,248–249,584–603,865–887.
export class EnergyBall extends HomingMissile{
  reflected=false;
  override shot(x:number,y:number):boolean{
    if(this.removed||x<=this.x+10||x>=this.x+70||y<=this.y+10||y>=this.y+70)return false;
    if(this.shield===0){
      const push=(v:number)=>v>=0?Math.max(1,v):Math.min(-1,v);
      this.vx=push((this.x+40-x)/5);this.vy=push((this.y+40-y)/5);this.reflected=true;
    }
    return true;
  }
  override tick():void{
    if(this.removed)return;
    if(!this.reflected){super.tick();this.frame=(this.age+1)%5;return;}
    if(this.target.dead||this.x>580||this.x< -20||this.y>380||this.y<45){this.removed=true;return;}
    this.age++;this.frame=(this.age+1)%5;this.x+=this.vx/.8;this.y+=this.vy/.8;
  }
  collideAlien(aliens:readonly Sylv[]):Sylv|undefined{
    if(this.removed||!this.reflected)return;
    const a=aliens.find(a=>a.health>0&&!(a instanceof Psychosquid&&a.healing)&&
      this.x+40>a.x+(a instanceof Bilaterus?10:30)&&this.x+40<a.x+(a instanceof Bilaterus?70:140)&&this.y+40>a.y+10&&this.y+40<a.y+(a instanceof Bilaterus?70:150));
    if(a){a.health-=30;a.hitFlash=10;if(a instanceof Bilaterus)a.settleDamage();this.removed=true;return a;}
  }
}
// Alien.cpp:108–117,270–294,353–400,539–567.
export class Ulysees extends Destructor{
  protected override get motionKind():OrdinaryAlienKind{return 'ulysees';}
  constructor(x:number,dir:number){super(x,dir);this.health=220;this.speedMod=3.5;}
  override tickWithMissiles(fish:Fish[],missiles:readonly HomingMissile[],rand:(n:number)=>number,launch:(m:HomingMissile)=>void):void{
    const origin={x:Math.trunc(this.x),y:Math.trunc(this.y)};
    this.age++;if(this.hitFlash)this.hitFlash--;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    if(this.launchFlash>0){this.launchFlash--;this.vx=Math.max(-.1,Math.min(.1,this.vx));}
    else{
      if(this.x<=10)this.vx=Math.abs(this.vx)||1;
      else if(this.x>=480)this.vx=-Math.abs(this.vx)||-1;
      const phase=this.frame%5;
      if(phase===1||phase===2)this.vx+=(this.vx<0?-.55:.55);
      else if(phase===0||phase===4){
        if(this.vx<-.9)this.vx+=.8;else if(this.vx>.9)this.vx-=.8;
      }
      if(Math.abs(this.vx)<.2)this.vx=(this.prev<0?-1:1);
    }
    this.x=clamp(this.x+this.vx/this.speedMod,-10,490);this.y=280;this.vy=0;
    if(this.prev<0&&this.vx>0)this.turn=-20;else if(this.prev>0&&this.vx<0)this.turn=20;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    const targeted=new Set(missiles.filter(m=>!m.removed).map(m=>m.target));
    const targets=groundLaunchTargets(origin,fish.filter(f=>!f.dead&&!targeted.has(f)),f=>f,2);
    if(!this.spawn&&fish.some(f=>!f.dead)){
      this.launchTimer++;
      if(this.launchTimer===this.reload-15){
        if(this.turn)this.launchTimer-=2;
        else if(!targets.length)this.launchTimer=0;
        else this.launchFlash=40;
      }else if(this.launchTimer>this.reload){
        targets.forEach((f,i)=>{const o=groundLaunchOffset(true,this.vx>=0,i);launch(new EnergyBall(origin.x+o.x,origin.y+o.y,f));});
        this.launchTimer=0;this.reload=150+rand(50);
      }
    }
    this.frame=this.launchFlash>20?9-Math.floor((this.launchFlash-20)/2):this.launchFlash>0?Math.floor((this.launchFlash-1)/2):this.turn?9-Math.floor(Math.abs(this.turn)/2):Math.floor(this.age/8)%10;
    this.frame=clamp(this.frame,0,9);
  }
}
