// SPDX-License-Identifier: AGPL-3.0-only
// Virtual Tank combat uses its own serializable, reduced encounter state.
// Native target selection excludes ALL objects with a permanent virtual ID.
import type {VirtualTankData,VirtualFood} from './VirtualTank.js';
export const VT_ALIENS=['sylv','balrog','gus','destructor','ulysees','psychosquid','bilaterus'] as const;
export type VirtualAlienKind=typeof VT_ALIENS[number];
export const VT_ALIEN_HP:Record<VirtualAlienKind,number>={sylv:60,balrog:130,gus:100,destructor:150,ulysees:220,psychosquid:260,bilaterus:100};
export const VT_ALIEN_ART:Record<VirtualAlienKind,string>={sylv:'SYLV',balrog:'BALROG',gus:'GUS',destructor:'DESTRUCTOR',ulysees:'ULYSSES',psychosquid:'PSYCHOSQUID',bilaterus:'BILATERUS'};
export const VT_ATTRACTOR_COORDS=[[267,320],[255,310],[260,310],[270,345],[292,320],[210,352]] as const;
export interface VirtualAlien {
 kind:VirtualAlienKind;x:number;y:number;vx:number;vy:number;health:number;age:number;hit:number;
 healing:boolean;healed:boolean;phase:number;heads:1|2;head:0|1;launch:number;
}
export interface VirtualProjectile{
 kind:'missile'|'energy';x:number;y:number;vx:number;vy:number;age:number;reflected:boolean;
}
export interface VirtualCombatData{timer:number;next:VirtualAlienKind;alien:VirtualAlien|null;projectiles:VirtualProjectile[];wins:number;escaped:number;}
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const int=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const num=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function newVirtualCombat():VirtualCombatData{return {timer:3000,next:'sylv',alien:null,projectiles:[],wins:0,escaped:0};}
export function validateVirtualCombat(raw:unknown):VirtualCombatData{
 const v=raw as VirtualCombatData,fail=()=>{throw Error('Invalid Virtual Tank combat state');};
 if(!v||!int(v.timer,0,3000)||!VT_ALIENS.includes(v.next)||!int(v.wins,0,9999999)||!int(v.escaped,0,9999999)||!Array.isArray(v.projectiles)||v.projectiles.length>12)fail();
 let a:VirtualAlien|null=null;
 if(v.alien!==null){
  const x=v.alien;
  if(!x||!VT_ALIENS.includes(x.kind)||!num(x.x,-10,550)||!num(x.y,55,380)||!num(x.vx,-12,12)||!num(x.vy,-12,12)||
   !num(x.health,.01,10000)||!int(x.age,0,4320)||!int(x.hit,0,10)||typeof x.healing!=='boolean'||typeof x.healed!=='boolean'||
   !int(x.phase,0,400)||!int(x.heads,1,2)||!int(x.head,0,1)||!int(x.launch,0,1000)||x.kind!=='bilaterus'&&x.heads!==1)fail();
  a={kind:x.kind,x:x.x,y:x.y,vx:x.vx,vy:x.vy,health:x.health,age:x.age,hit:x.hit,healing:x.healing,healed:x.healed,phase:x.phase,heads:x.heads,head:x.head,launch:x.launch};
 }
 const projectiles=v.projectiles.map(p=>{
  if(!p||!['missile','energy'].includes(p.kind)||!num(p.x,-40,680)||!num(p.y,20,480)||!num(p.vx,-20,20)||!num(p.vy,-20,20)||!int(p.age,0,600)||typeof p.reflected!=='boolean'||p.kind==='missile'&&p.reflected)fail();
  return {kind:p.kind,x:p.x,y:p.y,vx:p.vx,vy:p.vy,age:p.age,reflected:p.reflected};
 });
 if(!a&&projectiles.length)fail();
 return {timer:v.timer,next:v.next,alien:a,projectiles,wins:v.wins,escaped:v.escaped};
}
export const vtAlienSize=(a:VirtualAlien)=>a.kind==='bilaterus'?80:160;
export const isLivePrey=(f:VirtualFood)=>f.diet==='guppy'||f.diet==='oscar'||f.diet==='ultra';
export const preyReady=(f:VirtualFood)=>!f.pickedUp&&(isLivePrey(f)?!f.prey?.delay:
 f.diet==='star'||f.diet==='larva'||f.age>=20);
export const isTemporaryPrey=(f:VirtualFood)=>!f.sheltered&&isLivePrey(f);
const ediblePrey=(f:VirtualFood)=>isTemporaryPrey(f)&&preyReady(f);
const gusSnack=(f:VirtualFood)=>preyReady(f)&&['pellet','chicken','pizza','ice-cream'].includes(f.diet);
export function gusFoodDamage(f:VirtualFood,upgraded:boolean):number{
 return f.diet==='pizza'?30:f.diet==='chicken'?25:f.diet==='ice-cream'?20:f.diet==='pellet'?(upgraded?8:4):15;
}
type Hooks={random:()=>number;sound:(s:string)=>void;reward:(x:number,y:number)=>void;changed:()=>void;warp?:(x:number,y:number,bilaterus:boolean)=>void;chomp?:(f:VirtualFood)=>void;death?:(a:VirtualAlien)=>void};
export function spawnVirtualAlien(kind:VirtualAlienKind,background:number):VirtualAlien{
 const [x,y]=VT_ATTRACTOR_COORDS[background-1];
 return {kind,x:x+(kind==='bilaterus'?1:-39),y:y-180,vx:1,vy:0,health:VT_ALIEN_HP[kind],age:0,hit:0,healing:false,healed:false,phase:200,heads:kind==='bilaterus'?2:1,head:0,launch:0};
}
function damage(d:VirtualTankData,n:number,h:Hooks){
 const a=d.combat.alien;if(!a)return;
 a.health-=n;a.hit=10;
 if(a.health<=0){
  if(a.kind==='bilaterus'&&a.heads===2){a.heads=1;a.head=1;a.health=100;h.sound('EXPLODE');}
  else{h.death?.(a);d.combat.wins=Math.min(9999999,d.combat.wins+1);d.combat.alien=null;d.combat.projectiles=[];d.combat.timer=3000;h.reward(a.x+vtAlienSize(a)/2,a.y+vtAlienSize(a)/2);h.sound('EXPLODE');h.changed();return;}
 }
 if(a.kind==='psychosquid'&&!a.healed&&a.health<100){a.healing=true;a.healed=true;a.phase=0;}
}
export function virtualPetAttack(d:VirtualTankData,power:number,h:Hooks){const a=d.combat.alien;if(a&&!a.healing&&a.kind!=='gus')damage(d,power,h);}
export function virtualShot(d:VirtualTankData,x:number,y:number,h:Hooks):boolean{
 const a=d.combat.alien;if(!a)return false;
 for(const p of [...d.combat.projectiles].reverse()){
  if(Math.abs(x-p.x)<30&&Math.abs(y-p.y)<30){
   if(p.age>=15){if(p.kind==='missile')d.combat.projectiles=d.combat.projectiles.filter(q=>q!==p);
    else {const push=(n:number)=>n>=0?Math.max(1,n):Math.min(-1,n);p.vx=push((p.x-x)/5);p.vy=push((p.y-y)/5);p.reflected=true;}h.changed();}
   h.sound('ZAP');return true;
  }
 }
 if(a.kind==='gus')return false; // Gus is hurt by food, not by the laser.
 const w=vtAlienSize(a);
 if(a.hit||x<=a.x||x>=a.x+w||y<=a.y||y>=a.y+w)return true;
 if(a.kind==='psychosquid'&&a.healing){a.health=Math.min(10000,a.health+24);a.hit=10;}
 else {a.vx=clamp((a.x+w/2-x)/15,-5,5);a.vy=clamp((a.y+w/2-y)/15,-5,5);damage(d,['destructor','ulysees','bilaterus'].includes(a.kind)?18:24,h);}
 h.sound('ZAP');h.changed();return true;
}
export function tickVirtualCombat(d:VirtualTankData,h:Hooks,petForms:readonly number[]){
 const c=d.combat;
 if(!c.alien){
  if(!d.attractorOn)return;
  if(c.timer>0)c.timer--;
  if(c.timer===275)h.sound('AWOOGA');
  if(c.timer===33)h.sound('UNLEASH');
  if(c.timer===0){c.alien=spawnVirtualAlien(c.next,d.background);h.warp?.(c.alien.x,c.alien.y,c.alien.kind==='bilaterus');c.next=VT_ALIENS[Math.floor(h.random()*VT_ALIENS.length)];h.changed();}
  return;
 }
 const a=c.alien,w=vtAlienSize(a);
 a.age++;if(a.hit)a.hit--;
 if(a.age>4320){c.alien=null;c.projectiles=[];c.escaped=Math.min(9999999,c.escaped+1);c.timer=3000;h.changed();return;}
 if(a.kind==='psychosquid'&&++a.phase>=400){a.healing=!a.healing;a.healed||=a.healing;a.phase=Math.floor(h.random()*100);}
 const dist=(f:VirtualFood)=>Math.hypot(f.x-a.x-w/2,f.y-a.y-w/2);
 const target=(a.kind==='gus'?d.food.filter(f=>gusSnack(f)||ediblePrey(f)):d.food.filter(ediblePrey)).sort((a,b)=>dist(a)-dist(b))[0];
 const ground=a.kind==='destructor'||a.kind==='ulysees';
 if(a.age%20===0&&!target&&!ground){a.vx=clamp(a.vx+(h.random()-.5)*2,-2,2);a.vy=clamp(a.vy+(h.random()-.5)*2,-2,2);}
 if(target&&!a.healing&&!ground){const dx=target.x-a.x-w/2,dy=target.y-a.y-w/2,r=Math.hypot(dx,dy)||1;a.vx=clamp(a.vx+dx/r*.2,-2,2);a.vy=clamp(a.vy+dy/r*.2,-2,2);}
 if(ground){a.vy=a.y<280?Math.min(4,a.vy+.4):0;if(a.x<10)a.vx=1.5;if(a.x>470)a.vx=-1.5;if(Math.abs(a.vx)<.2)a.vx=1.5;}
 a.x=clamp(a.x+a.vx,0,640-w);a.y=clamp(a.y+a.vy,65,ground?280:450-w);
 if(a.age>100&&!a.healing&&target&&!ground&&(a.kind!=='gus'||isLivePrey(target)||a.hit<6)&&dist(target)<(a.kind==='bilaterus'?30:55)){
  h.chomp?.(target);h.sound(isLivePrey(target)?'CHOMP':'SLURP');d.food=d.food.filter(f=>f!==target);
  if(a.kind==='gus')damage(d,gusFoodDamage(target,d.foodUpgrade),h);
 }
 if(c.alien!==a)return;
 if(ground&&++a.launch>=160){
  a.launch=0;const prey=d.food.filter(isTemporaryPrey);
  if(prey.length&&c.projectiles.length<10){const x=a.x+w/2,y=a.y+20;c.projectiles.push({kind:a.kind==='ulysees'?'energy':'missile',x,y,vx:0,vy:-1,age:0,reflected:false});h.sound('MISSLE');}
 }
 for(const p of [...c.projectiles]){
  p.age++;const prey=d.food.filter(isTemporaryPrey).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
  const remove=()=>{c.projectiles=c.projectiles.filter(q=>q!==p);};
  if(p.age>=600||!p.reflected&&!prey){remove();continue;}
  if(!p.reflected&&prey){const dx=prey.x-p.x,dy=prey.y-p.y,r=Math.hypot(dx,dy)||1;p.vx=dx/r*2;p.vy=dy/r*2;}
  p.x+=p.vx;p.y+=p.vy;
  if(p.x<0||p.x>640||p.y<40||p.y>440){remove();continue;}
  if(p.reflected){if(!a.healing&&p.x>a.x+10&&p.x<a.x+w-10&&p.y>a.y+10&&p.y<a.y+w-10){remove();damage(d,30,h);if(c.alien!==a)return;}}
  else if(prey&&preyReady(prey)&&Math.hypot(p.x-prey.x,p.y-prey.y)<15){remove();d.food=d.food.filter(f=>f!==prey);}
 }
 // Native combat pets cannot kill permanent virtual fish. Reduced support
 // uses a bounded hit cadence; exact steering/attack animation is pending.
 if(!a.healing&&a.kind!=='gus'&&a.age%20===0){
  const power=petForms.reduce((s,id)=>s+(id===2?1:id===7?2:id===17?4:0),0);
  if(power)damage(d,power,h);
 }
}
