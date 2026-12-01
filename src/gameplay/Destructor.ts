// SPDX-License-Identifier: AGPL-3.0-only
import {Sylv} from './Level2Entities.js';
import type {Fish} from './Tank1Model.js';
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
// Missle.cpp: constructor, ChaseTarget, CheckCollision, Shot, UpdateAnimations.
export class HomingMissile{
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
    const steer=(v:number,delta:number,vertical=false)=>{
      if(delta>40&&v<1.8)return v+.2;
      if(delta< -40&&v> -1.8)return v-.2;
      if(delta>20&&v<1.4)return v+.2;
      if(delta< -20&&v> -1.4)return v-.2;
      const cap=vertical?.2:.6,inc=vertical?.1:.2;
      if(delta>0&&v<cap)return v+inc;
      if(delta<0&&v> -cap)return v-inc;
      return v;
    };
    this.vx=steer(this.vx,tx+40-cx);this.vy=steer(this.vy,ty+40-cy,true);
    if(cx>tx+10&&cx<tx+70&&cy>ty+10&&cy<ty+70){
      this.target.dead=true;this.removed=true;return;
    }
    this.x=clamp(this.x,10,550)+this.vx/.8;this.y=clamp(this.y,95,370)+this.vy/.8;
    if(this.shield)this.shield--;
    if(Math.abs(this.vx)<.8)this.frame=this.vy<=0?4:12;
    else if(this.vy<=-2.5)this.frame=4;
    else if(this.vy>2.5)this.frame=12;
    else{
      const abs=Math.abs(this.vy),off=abs>2?3:abs>1.5?2:abs>1?1:0;
      this.frame=this.vx<0?8+(this.vy>=0?off:-off):(this.vy>=0?(16-off)%16:off);
    }
  }
}
// Alien.cpp:98-107,304-350,FindObjectToShoot. Ground-based opponent,
// attacks with missiles, never kills by the ordinary Sylv contact rule.
export class Destructor extends Sylv{
  launchTimer=0;reload=75;launchFlash=0;
  constructor(x:number,dir:number){super(x,280,dir,false,true);this.health=150;}
  override shot(x:number,y:number,weaponLevel=2):boolean{
    if(this.hitFlash||x<=this.x||x>=this.x+160||y<=this.y||y>=this.y+160)return false;
    this.health-=weaponLevel*2+2;this.hitFlash=10;
    if(!this.launchFlash){
      if(x<this.x+60)this.vx=this.speedMod*3;
      else if(x>this.x+100)this.vx=-this.speedMod*3;
    }
    return true;
  }
  tickWithMissiles(fish:Fish[],missiles:readonly HomingMissile[],rand:(n:number)=>number,launch:(m:HomingMissile)=>void):void{
    this.vy=0;
    if(this.x<10)this.vx=Math.abs(this.vx)||1;
    if(this.x>480)this.vx=-Math.abs(this.vx)||-1;
    super.tick([]);this.y=280;this.vy=0;
    if(this.launchFlash)this.launchFlash--;
    if(this.spawn||!fish.some(f=>!f.dead))return;
    if(++this.launchTimer<=this.reload)return;
    const targeted=new Set(missiles.filter(m=>!m.removed).map(m=>m.target));
    const d=(f:Fish)=>(this.x+80-f.x-40)**2+(this.y+80-f.y-40)**2;
    const targets=fish.filter(f=>!f.dead&&!targeted.has(f)).sort((a,b)=>d(b)-d(a)).slice(0,3);
    targets.forEach((f,i)=>launch(new HomingMissile(this.x+(this.vx>=0?90+i*15:-10-i*15),this.y-35+i*5,f)));
    this.launchTimer=0;this.reload=150+rand(50);if(targets.length)this.launchFlash=10;
  }
}
