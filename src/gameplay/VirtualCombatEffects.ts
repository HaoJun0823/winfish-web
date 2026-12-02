// SPDX-License-Identifier: AGPL-3.0-only
// Native special removal paths: Missle::IsTargetless, BilaterusHead::Die,
// Bilaterus::Remove, Alien::Remove, Shot::Update and Draw.
import {cosmeticRand,spawnAlienDeath} from './ClassicEffects.js';
import {VT_ALIEN_ART,vtAlienSize,virtualAlienCel,type VirtualAlien,type StanleyIntercept,type VirtualProjectile} from './VirtualCombat.js';
export interface Debris {x:number;y:number;vx:number;vy:number;start:number;row:1|4|6;}
export interface EscapeFlash {x:number;y:number;start:number;}
export interface Burst {x:number;y:number;start:number;kind:3|4|5|6|7|8;delay:number;alpha:number;}
interface Effects{debris:Debris[];flashes:EscapeFlash[];bursts:Burst[];bubbles:EscapeFlash[];}
const map=new WeakMap<object,Effects>();
const velocities=[-6,-5,-4,4,5,6],vertical=[-6,-5,-4,4,4,4];
export function debrisPose(d:Debris,age:number){
 const x=d.x+d.vx/.8*age,y=d.y+d.vy/.8*age;
 if(age<0||age>=150||x< -20||x>580||y<45||y>380)return null;
 return {x,y,frame:age%10,mirror:d.row!==6&&Math.floor(age/10)%2===0};
}
export function burstPose(b:Burst,age:number){
 const t=age-b.delay,smoke=b.kind===6||b.kind===7;
 if(t<=0)return null;
 const counter=t*(smoke||b.alpha<=150?1:2),max=smoke?39:19;
 if(counter>max)return null;
 const frame=Math.floor(counter/2)-1;
 if(frame<0)return null;
 return {x:b.x,y:b.y-(smoke?t*2:0),frame};
}
export function combatEffects(owner:object,tick:number){
 let s=map.get(owner);if(!s){s={debris:[],flashes:[],bursts:[],bubbles:[]};map.set(owner,s);}
 s.debris=s.debris.filter(d=>debrisPose(d,tick-d.start)!==null);
 s.flashes=s.flashes.filter(f=>tick>=f.start&&tick-f.start<15);
 s.bursts=s.bursts.filter(b=>tick>=b.start&&tick-b.start<=41);
 s.bubbles=s.bubbles.filter(b=>tick>=b.start&&tick-b.start<220);
 return s;
}
export function spawnVirtualDeath(owner:object,tick:number,a:VirtualAlien){
 const s=combatEffects(owner,tick);
 if(a.kind==='bilaterus'){
  // A first head is ejected alone; the second death ejects all six bones.
  const add=(x:number,y:number,row:Debris['row'],salt:number)=>s.debris.push({x,y,row,start:tick,
   vx:velocities[cosmeticRand(tick,salt,6)],vy:vertical[cosmeticRand(tick,salt+41,6)]});
  add(a.x,a.y,a.head===0?4:1,1);
  if(a.heads===1){
   for(const [i,b] of (a.body?.bones??[]).entries())add(b.x,b.y,6,i+10);
   spawnSpecialBursts(owner,tick,a.x,a.y,80,false);
  }
 }else if(a.kind==='gus')spawnSpecialBursts(owner,tick,a.x,a.y,160,true);
 else spawnAlienDeath(owner,tick,VT_ALIEN_ART[a.kind],a.x,a.y,virtualAlienCel(a).frame,a.vx>0,vtAlienSize(a));
}
function spawnSpecialBursts(owner:object,tick:number,x:number,y:number,cell:number,smoke:boolean){
 const s=combatEffects(owner,tick),r=(salt:number,n:number)=>cosmeticRand(tick,salt,n);
 const add=(kind:Burst['kind'],small:boolean,i:number)=>{
  const range=cell===160?(small?30:50):(small?20:40),offset=cell===160?(small?40:20):(small?20:10);
  s.bursts.push({kind,x:x+offset+r(i+100,range),y:y+offset+r(i+200,range),start:tick,delay:r(i+300,3),alpha:50+r(i+400,200)});
 };
 for(let i=0;i<(2+r(19,2))*2;i++){
  const small=i%2===1,range=cell===160?(small?50:70):(small?20:40),offset=cell===160?(small?50:30):(small?20:10);
  s.bubbles.push({x:x+offset+r(i+500,range),y:y+offset+r(i+600,range),start:tick});
 }
 const count=4+r(5,3);
 for(let i=0;i<count*2;i++)add((3+r(i+10,3)) as 3|4|5,i%2===1,i);
 if(smoke)for(let i=0;i<(2+r(11,2))*2;i++)add((6+r(i+60,2)) as 6|7,i%2===1,i+20);
 // Native Board caps the shot list. Bound this separate cosmetic queue too.
 if(s.bursts.length>96)s.bursts.splice(0,s.bursts.length-96);
}
export function spawnEscapeFlash(owner:object,tick:number,a:VirtualAlien){
 const s=combatEffects(owner,tick),half=vtAlienSize(a)/2;
 s.flashes.push({x:a.x+half-40,y:a.y+half-40,start:tick});
 if(a.kind==='bilaterus'&&a.body?.passive){
  const p=a.body.passive;
  s.flashes.push({x:p.x,y:p.y,start:tick},{x:(p.x+a.x)/2,y:(p.y+a.y)/2,start:tick});
 }
}
// Missle::DrawHelper projects the interpolated point 50px ahead, using
// a small normal offset. Native source marks the projection approximate.
export function interceptBallPosition(t:StanleyIntercept,x:number,y:number){
 const q=Math.min(1,t.age/t.duration),ix=t.x+(x-t.x)*q,iy=t.y+(y-t.y)*q;
 const dx=x-ix,dy=y-iy,len=Math.hypot(dx,dy);
 if(len<=50)return {x,y};
 return {x:ix+dx/len*50-Math.trunc(dy/len*3),y:iy+dy/len*50};
}

/** Missile removal (not silent encounter cleanup) emits 2–4 explosions. */
export function spawnProjectileBurst(owner:object,tick:number,p:VirtualProjectile){
 const s=combatEffects(owner,tick),salt=Math.trunc(p.x)*31+Math.trunc(p.y);
 for(let i=0;i<2+cosmeticRand(tick,salt,3);i++){
  s.bursts.push({x:p.x-50+cosmeticRand(tick,salt+i*9+1,30),y:p.y-50+cosmeticRand(tick,salt+i*9+2,30),
   start:tick,kind:(3+cosmeticRand(tick,salt+i*9+3,3)) as 3|4|5,delay:cosmeticRand(tick,salt+i*9+4,3),alpha:50+cosmeticRand(tick,salt+i*9+5,200)});
 }
 if(s.bursts.length>96)s.bursts.splice(0,s.bursts.length-96);
}
export function spawnProjectileTrail(owner:object,tick:number,p:VirtualProjectile){
 const salt=Math.trunc(p.x)*31+Math.trunc(p.y);
 if(p.kind!=='missile'||cosmeticRand(tick,salt,3)!==0)return;
 const s=combatEffects(owner,tick);
 s.bursts.push({x:p.x-23-p.vx*20+cosmeticRand(tick,salt+1,5),y:p.y-23-p.vy*16+cosmeticRand(tick,salt+2,5),
  start:tick,kind:8,delay:cosmeticRand(tick,salt+3,3),alpha:50+cosmeticRand(tick,salt+4,200)});
 if(s.bursts.length>96)s.bursts.splice(0,s.bursts.length-96);
}
