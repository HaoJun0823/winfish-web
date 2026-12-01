// SPDX-License-Identifier: AGPL-3.0-only
// Alien.cpp:70–92,178–223,247–268,688–739; Board.cpp CyraxSpawnMiniAlien.
import {Sylv} from './Level2Entities.js';
import type {Fish} from './Tank1Model.js';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const approach=(v:number,t:number,d:number)=>v<t?Math.min(t,v+d):Math.max(t,v-d);
export class Cyrax extends Sylv{
  readonly maxHealth:number;
  reinforcementTicks=0;miniTicks=0;movementTicks=20;movementState=0;targetVX=0;targetVY=0;
  constructor(x:number,y:number,dir:number,losses=0){
    super(x,y,dir);this.health=this.maxHealth=5000-Math.trunc(clamp(losses-1,0,20)*2500/20);
    this.speedMod=2;
  }
  tickBoss(rand:(n:number)=>number,empty:boolean,reinforce:(type:number)=>void,mini:()=>void){
    this.age++;if(this.hitFlash)this.hitFlash--;
    if(this.spawn>0){this.spawn--;if(this.spawn>8)return;}
    if(empty&&++this.reinforcementTicks>=300){this.reinforcementTicks=0;reinforce(4+rand(6));}
    if(++this.miniTicks>=75){this.miniTicks=0;mini();}
    if(this.movementState===0)this.targetVX=-1.5;
    else if(this.movementState===1)this.targetVX=1.5;
    else if(this.movementState===2)this.targetVY=-1.5;
    else if(this.movementState===3)this.targetVY=1.5;
    this.vx=approach(this.vx,this.targetVX,.1);this.vy=approach(this.vy,this.targetVY,.1);
    if(++this.movementTicks>20){this.movementTicks=0;if(rand(10)===0)this.movementState=rand(4);}
    this.x=clamp(this.x+this.vx/2,-10,490);this.y=clamp(this.y+this.vy/2,85,290);
    if(this.prev<0&&this.vx>0)this.turn=-10;else if(this.prev>0&&this.vx<0)this.turn=10;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    this.frame=this.turn?9-Math.abs(this.turn):Math.floor(this.age/2)%10;
  }
}
export class MiniSylv extends Sylv{
  constructor(x:number,y:number,dir:number,rand:(n:number)=>number){
    super(x,y,dir);this.health=1;this.speedMod=.8+rand(5)/10;this.hitFlash=30;
  }
  override shot(x:number,y:number,_weaponLevel=10):boolean{
    if(this.hitFlash||x<=this.x||x>=this.x+80||y<=this.y||y>=this.y+80)return false;
    this.health=0;return true;
  }
  override tick(fish:Fish[]):Fish|undefined{
    this.age++;if(this.hitFlash)this.hitFlash--;
    if(this.spawn){this.spawn--;if(this.spawn>8)return;}
    const alive=fish.filter(f=>!f.dead);
    const d=(f:Fish)=>(this.x+40-f.x-f.halfSize)**2+(this.y+40-f.y-f.halfSize)**2;
    if(alive.length){
      const f=alive.reduce((a,b)=>d(a)<=d(b)?a:b);
      const dx=f.x+f.halfSize-this.x-40,dy=f.y+f.halfSize-this.y-40;
      if(dx&&Math.sign(dx)*this.vx<1.8)this.vx+=Math.sign(dx)*.1;
      if(dy&&Math.sign(dy)*this.vy<1.8)this.vy+=Math.sign(dy)*.1;
    }
    this.x=clamp(this.x+this.vx/this.speedMod,10,540);this.y=clamp(this.y+this.vy/this.speedMod,95,370);
    if(this.prev<0&&this.vx>0)this.turn=-10;else if(this.prev>0&&this.vx<0)this.turn=10;
    if(this.turn>0)this.turn--;else if(this.turn<0)this.turn++;
    if(this.vx!==0)this.prev=this.vx;
    this.frame=this.turn?9-Math.abs(this.turn):Math.floor(this.age/2)%10;
    if(this.age>=40)return alive.find(f=>Math.abs(this.x+40-f.x-f.halfSize)<30&&Math.abs(this.y+40-f.y-f.halfSize)<30);
  }
}
