// SPDX-License-Identifier: AGPL-3.0-only
// Bilaterus.cpp, BilaterusHead.cpp and BilaterusBone.cpp.
// Native independent heads; the body uses a reduced segment-following integration.
import {Sylv} from './Level2Entities.js';
import type {Fish} from './Tank1Model.js';
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
type Head={x:number;y:number;health:number;kind:0|1;vx:number;vy:number;hitFlash:number;frame:number};
export class Bilaterus extends Sylv{
  active:Head;passive:Head|null;readonly bones:{x:number;y:number}[]=[];
  switchTicks=0;firstHeadDefeated=false;
  constructor(x:number,y:number,dir:number){
    super(x,y,dir);this.health=100;this.speedMod=.8;
    this.active={x,y,health:100,kind:0,vx:dir*.1,vy:-.5,hitFlash:0,frame:0};
    this.passive={x,y,health:100,kind:1,vx:0,vy:0,hitFlash:0,frame:0};
    for(let i=0;i<6;i++)this.bones.push({x,y});
    if(dir<0)this.changeHead();
  }
  private sync(){this.x=this.active.x;this.y=this.active.y;this.health=this.active.health;this.hitFlash=this.active.hitFlash;this.vx=this.active.vx;this.vy=this.active.vy;this.frame=this.active.frame;}
  changeHead(){
    if(!this.passive)return;
    [this.active,this.passive]=[this.passive,this.active];
    this.bones.reverse();this.active.vx=0;this.passive.vx=0;this.switchTicks=0;this.sync();
  }
  // Return true only after both heads die, so the board awards one diamond.
  settleDamage():boolean{
    this.active.health=this.health;
    if(this.health>0)return false;
    if(this.passive){this.changeHead();this.passive=null;this.firstHeadDefeated=true;this.sync();return false;}
    return true;
  }
  override shot(x:number,y:number,weaponLevel=2):boolean{
    const h=this.active;
    if(this.hitFlash||x<=h.x||x>=h.x+80||y<=h.y||y>=h.y+80)return false;
    const dx=x-h.x,dy=y-h.y;
    if(dx<30||dx>50)h.vx=(dx<30?1:-1)*.8*(dy<30||dy>50?3.5:4);
    if(dy<30||dy>50)h.vy=(dy<30?1:-1)*.8*(dx<30||dx>50?3.5:4);
    this.health-=weaponLevel*2+2;h.health=this.health;h.hitFlash=10;this.hitFlash=10;
    this.settleDamage();return true;
  }
  override tick(fish:Fish[]):Fish|undefined{
    this.age++;
    if(this.spawn){this.spawn--;return;}
    this.active.health=this.health;this.active.hitFlash=this.hitFlash;
    if(this.settleDamage())return;
    if(this.passive&&++this.switchTicks>=1000)this.changeHead();
    const h=this.active,alive=fish.filter(f=>!f.dead);
    const d=(f:Fish)=>(h.x+40-f.x-f.halfSize)**2+(h.y+40-f.y-f.halfSize)**2;
    const f=alive.length?alive.reduce((a,b)=>d(a)<=d(b)?a:b):undefined;
    if(f){
      const dx=f.x+f.halfSize-h.x-40,dy=f.y+f.halfSize-h.y-40;
      if(dx&&Math.sign(dx)*h.vx<1.8)h.vx+=Math.sign(dx)*.1;
      if(dy&&Math.sign(dy)*h.vy<1.8)h.vy+=Math.sign(dy)*.1;
    }
    h.x=clamp(h.x+h.vx/.8,10,540);h.y=clamp(h.y+h.vy/.8,95,370);
    if(h.hitFlash)h.hitFlash--;h.frame=Math.floor(this.age/2)%10;
    let prev:{x:number;y:number}=h;
    for(const b of this.bones){
      const dx=prev.x-b.x,dy=prev.y-b.y,dist=Math.hypot(dx,dy);
      if(dist>18){b.x+=dx*(dist-18)/dist;b.y+=dy*(dist-18)/dist;}
      prev=b;
    }
    if(this.passive){
      const t=this.passive,dx=prev.x-t.x,dy=prev.y-t.y,dist=Math.hypot(dx,dy);
      if(dist>28){t.x+=dx*(dist-28)/dist;t.y+=dy*(dist-28)/dist;}
      if(t.hitFlash)t.hitFlash--;t.frame=h.frame;
    }
    this.sync();
    if(this.age>115)return alive.find(f=>Math.abs(h.x+40-f.x-f.halfSize)<f.halfSize-10&&Math.abs(h.y+40-f.y-f.halfSize)<f.halfSize-10);
  }
}
