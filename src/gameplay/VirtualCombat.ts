import {selectAlienTarget,gusFoodContact,targetDistance} from './AlienTargets.js';
import {advanceStanleyFlight,type StanleyFlight,type StanleyInterceptPose} from './StanleyMotion.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Virtual Tank combat uses its own serializable, reduced encounter state.
// Native target selection excludes ALL objects with a permanent virtual ID.
import {bilaterusKnockback,missileSteer,type CombatPoint} from './CombatGeometry.js';
import {advanceFollower,reverseFollowers,newFollower,newLeader,wanderBilaterus,advanceLeaderAnimation,validateFollower,validateLeader,type BilaterusFollower,type BilaterusLeader} from './VirtualBilaterusMotion.js';
import {newAlienMotion,validateAlienMotion,groundAlien,wanderAlien,chaseAlien,applyAlienGravity,integrateAlien,advanceAlienAnimation,ordinaryAlienCel,alienKnockback,alienLaserDamage,psychosquidFormChange,psychosquidLowHealth,swimmerContact,type AlienMotion,type MovingAlien} from './AlienMotion.js';
import type {VirtualTankData,VirtualFood} from './VirtualTank.js';
export const VT_ALIENS=['sylv','balrog','gus','destructor','ulysees','psychosquid','bilaterus'] as const;
export type VirtualAlienKind=typeof VT_ALIENS[number];
export const VT_ALIEN_HP:Record<VirtualAlienKind,number>={sylv:60,balrog:130,gus:100,destructor:150,ulysees:220,psychosquid:260,bilaterus:100};
export const VT_ALIEN_ART:Record<VirtualAlienKind,string>={sylv:'SYLV',balrog:'BALROG',gus:'GUS',destructor:'DESTRUCTOR',ulysees:'ULYSSES',psychosquid:'PSYCHOSQUID',bilaterus:'BILATERUS'};
export const VT_ATTRACTOR_COORDS=[[267,320],[255,310],[260,310],[270,345],[292,320],[210,352]] as const;
export interface VirtualHead extends CombatPoint{health:number;vx:number;vy:number;hit:number;}
export interface VirtualBilaterus{passive:VirtualHead|null;bones:CombatPoint[];switchTicks:number;followers?:BilaterusFollower[];tailMotion?:BilaterusFollower;leader?:BilaterusLeader;}
export interface VirtualAlien {
 kind:VirtualAlienKind;x:number;y:number;worldX?:number;worldY?:number;vx:number;vy:number;health:number;age:number;hit:number;
 healing:boolean;healed:boolean;phase:number;heads:1|2;head:0|1;launch:number;body?:VirtualBilaterus;reload?:number;launchFlash?:number;motion?:AlienMotion;
}
export type StanleyIntercept=StanleyInterceptPose;
export type StanleyBall=StanleyFlight;
export interface VirtualProjectile{
 kind:'missile'|'energy';x:number;y:number;vx:number;vy:number;age:number;reflected:boolean;targetId?:number;intercept?:StanleyIntercept;
}
export interface VirtualCombatData{timer:number;next:VirtualAlienKind;alien:VirtualAlien|null;projectiles:VirtualProjectile[];wins:number;escaped:number;stanleyBall?:StanleyBall;}
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const int=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const num=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export const hasVirtualThreat=(c:VirtualCombatData)=>!!c.alien||c.projectiles.length>0;
export function newVirtualCombat():VirtualCombatData{return {timer:3000,next:'sylv',alien:null,projectiles:[],wins:0,escaped:0};}
export function validateVirtualCombat(raw:unknown):VirtualCombatData{
 const v=raw as VirtualCombatData,fail=()=>{throw Error('Invalid Virtual Tank combat state');};
 if(!v||!int(v.timer,0,3000)||!VT_ALIENS.includes(v.next)||!int(v.wins,0,9999999)||!int(v.escaped,0,9999999)||!Array.isArray(v.projectiles)||v.projectiles.length>12)fail();
 let a:VirtualAlien|null=null;
 if(v.alien!==null){
  const x=v.alien;
  if(!x||!VT_ALIENS.includes(x.kind)||!num(x.x,x.worldX===undefined?-10:-40,550)||!num(x.y,55,380)||!num(x.vx,-12,12)||!num(x.vy,-12,12)||
   !num(x.health,.01,10000)||!int(x.age,0,4320)||!int(x.hit,0,10)||typeof x.healing!=='boolean'||typeof x.healed!=='boolean'||
   !int(x.phase,0,400)||!int(x.heads,1,2)||!int(x.head,0,1)||!int(x.launch,0,1000)||x.kind!=='bilaterus'&&x.heads!==1)fail();
  if(x.kind!=='bilaterus'&&(x.body!==undefined||x.head!==0)||x.kind==='bilaterus'&&x.health>100)fail();
  if(x.reload!==undefined&&(!['destructor','ulysees'].includes(x.kind)||!(x.reload===75||int(x.reload,150,199))))fail();
  if(x.launchFlash!==undefined&&(!['destructor','ulysees'].includes(x.kind)||!int(x.launchFlash,0,40)))fail();
  if(x.motion!==undefined&&x.kind==='bilaterus')fail();
  if((x.worldX===undefined)!==(x.worldY===undefined))fail();
  if(x.worldX!==undefined&&(
   x.kind==='bilaterus'||!int(x.x,-40,520)||!int(x.y,55,320)||
   !num(x.worldX,-40,520)||!num(x.worldY,55,320)||
   Math.abs(x.worldX-x.x)>9||Math.abs(x.worldY!-x.y)>9))fail();
  const motion=x.motion!==undefined&&x.kind!=='bilaterus'?validateAlienMotion(x.motion,x.kind):undefined;
  let body:VirtualBilaterus|undefined;
  if(x.body!==undefined){
   const b=x.body,point=(p:CombatPoint)=>!!p&&num(p.x,0,550)&&num(p.y,55,380);
   if(!b||!Array.isArray(b.bones)||b.bones.length!==6||!b.bones.every(point)||!int(b.switchTicks,0,1000)||
      (x.heads===2)!==(b.passive!==null))fail();
   const p=b.passive;
   if(p!==null&&(!point(p)||!num(p.health,.01,100)||!num(p.vx,-12,12)||!num(p.vy,-12,12)||!int(p.hit,0,10)))fail();
   if(b.followers!==undefined&&(!Array.isArray(b.followers)||b.followers.length!==6)||b.tailMotion!==undefined&&!p)fail();
   body={passive:p?{x:p.x,y:p.y,health:p.health,vx:p.vx,vy:p.vy,hit:p.hit}:null,bones:b.bones.map(p=>({x:p.x,y:p.y})),switchTicks:b.switchTicks,
    ...(b.followers!==undefined?{followers:b.followers.map(validateFollower)}:{}),...(b.tailMotion!==undefined?{tailMotion:validateFollower(b.tailMotion)}:{}),...(b.leader!==undefined?{leader:validateLeader(b.leader)}:{})};
  }
  a={kind:x.kind,x:x.x,y:x.y,vx:x.vx,vy:x.vy,health:x.health,age:x.age,hit:x.hit,healing:x.healing,healed:x.healed,phase:x.phase,heads:x.heads,head:x.head,launch:x.launch,...(body?{body}:{}),...(motion?{motion}:{}),...(x.worldX!==undefined?{worldX:x.worldX,worldY:x.worldY}:{}),...(x.reload!==undefined?{reload:x.reload}:{}),...(x.launchFlash!==undefined?{launchFlash:x.launchFlash}:{})};
 }
 const projectiles=v.projectiles.map(p=>{
  if(!p||!['missile','energy'].includes(p.kind)||!num(p.x,-40,680)||!num(p.y,20,480)||!num(p.vx,-20,20)||!num(p.vy,-20,20)||!int(p.age,0,600)||typeof p.reflected!=='boolean'||p.kind==='missile'&&p.reflected||p.targetId!==undefined&&!int(p.targetId,1,64))fail();
  const t=p.intercept;
  if(t!==undefined&&(!t||!num(t.x,0,640)||!num(t.y,0,480)||!int(t.duration,1,60)||!int(t.age,0,t.duration-1)||!int(t.variant,0,3)))fail();
  return {kind:p.kind,x:p.x,y:p.y,vx:p.vx,vy:p.vy,age:p.age,reflected:p.reflected,...(t?{intercept:{x:t.x,y:t.y,age:t.age,duration:t.duration,variant:t.variant}}:{}),...(p.targetId!==undefined?{targetId:p.targetId}:{})};
 });
 if(new Set(projectiles.filter(p=>p.targetId!==undefined).map(p=>p.targetId)).size!==projectiles.filter(p=>p.targetId!==undefined).length)fail();
 const b=v.stanleyBall;
 if(b!==undefined&&(!b||!a&&!b.bounced||b.bounced!==undefined&&b.bounced!==true||!num(b.x,-50,690)||!num(b.y,0,480)||!num(b.vx,-8,8)||!num(b.vy,-20,20)||!int(b.age,0,600)||!int(b.variant,0,3)||b.spin!==undefined&&!int(b.spin,0,19)))fail();
 return {timer:v.timer,next:v.next,alien:a,projectiles,wins:v.wins,escaped:v.escaped,...(b?{stanleyBall:{x:b.x,y:b.y,vx:b.vx,vy:b.vy,age:b.age,variant:b.variant,...(b.bounced?{bounced:true as const}:{}),...(b.spin!==undefined?{spin:b.spin}:{})}}:{})};
}
export const vtAlienSize=(a:VirtualAlien)=>a.kind==='bilaterus'?80:160;
export function virtualAlienCel(a:VirtualAlien){
 if(a.kind!=='bilaterus'&&a.motion)return ordinaryAlienCel(a as MovingAlien,a.motion);
 // A point-only legacy save can be rendered before its first update.
 const row=a.kind==='gus'&&a.hit?2:a.kind==='psychosquid'&&a.healing?2:a.kind==='ulysees'&&a.launchFlash?2:0;
 const frame=a.kind==='gus'&&a.hit?Math.min(9,a.hit):a.kind==='ulysees'&&a.launchFlash?Math.max(0,Math.min(9,a.launchFlash>20?9-Math.floor((a.launchFlash-20)/2):Math.floor((a.launchFlash-1)/2))):Math.floor(a.age/3)%10;
 return {row,frame,mirror:a.vx>=0};
}

export const isLivePrey=(f:VirtualFood)=>f.diet==='guppy'||f.diet==='oscar'||f.diet==='ultra';
export const preyReady=(f:VirtualFood)=>!f.pickedUp&&(isLivePrey(f)?!f.prey?.delay:
 f.diet==='star'||f.diet==='larva'||f.age>=20);
export const isTemporaryPrey=(f:VirtualFood)=>!f.sheltered&&isLivePrey(f);
export const whaleProtects=(d:VirtualTankData,f:VirtualFood)=>f.diet==='guppy'&&!!(d.combat.alien||d.combat.projectiles.length)&&d.pets.some(slot=>(slot===19?d.prestoForm:slot)===9);
const ediblePrey=(d:VirtualTankData,f:VirtualFood)=>isTemporaryPrey(f)&&preyReady(f)&&!whaleProtects(d,f);
const gusSnack=(f:VirtualFood)=>preyReady(f)&&['pellet','chicken','pizza','ice-cream'].includes(f.diet);
const alienFoodPoint=(f:VirtualFood)=>{
 const halfSize=f.diet==='ultra'?80:isLivePrey(f)?40:20;
 return {x:Math.trunc(f.x-halfSize),y:Math.trunc(f.y-halfSize),halfSize};
};
export function gusFoodDamage(f:VirtualFood,upgraded:boolean):number{
 return f.diet==='pizza'?30:f.diet==='chicken'?25:f.diet==='ice-cream'?20:f.diet==='pellet'?(upgraded?8:4):15;
}
type Hooks={random:()=>number;sound:(s:string)=>void;reward:(x:number,y:number)=>void;changed:()=>void;warp?:(x:number,y:number,bilaterus:boolean)=>void;chomp?:(f:VirtualFood)=>void;death?:(a:VirtualAlien)=>void;escape?:(a:VirtualAlien)=>void;trail?:(p:VirtualProjectile)=>void;projectileRemoved?:(p:VirtualProjectile)=>void};
export function ensureBilaterusBody(a:VirtualAlien):VirtualBilaterus{
 // Lazy upgrade of old saves: missing segment positions cannot be recovered.
 return a.body??={passive:a.heads===2?{x:clamp(a.x,0,550),y:a.y,health:100,vx:0,vy:0,hit:0}:null,
  bones:Array.from({length:6},()=>({x:clamp(a.x,0,550),y:a.y})),switchTicks:0};
}
function switchHead(a:VirtualAlien,h:Hooks,defeated=false){
 const b=ensureBilaterusBody(a),p=b.passive;if(!p)return;
 b.passive=defeated?null:{x:a.x,y:a.y,health:a.health,vx:0,vy:a.vy,hit:a.hit};
 b.bones.reverse();b.switchTicks=0;
 const oldVY=a.vy,oldRight=b.leader?.right??a.vx>=0;
 a.x=p.x;a.y=p.y;a.health=p.health;a.hit=p.hit;
 a.vx=p.vx<0?-1.5:1.5;a.vy=p.vy;a.head=a.head===0?1:0;
 if(b.followers)reverseFollowers(b.followers,a);
 b.leader=newLeader(a.vx);
 if(defeated){a.heads=1;delete b.tailMotion;}
 else {b.tailMotion=newFollower(oldRight?1.5:-1.5,oldVY);if(b.passive){b.passive.vx=b.tailMotion.vx;b.passive.vy=oldVY;}}

 h.sound('RATTLE');
}
export function spawnVirtualAlien(kind:VirtualAlienKind,background:number,random?:()=>number):VirtualAlien{
 const [x,y]=VT_ATTRACTOR_COORDS[background-1];
 const a:VirtualAlien={kind,x:x+(kind==='bilaterus'?1:-39),y:y-180,vx:1,vy:0,health:VT_ALIEN_HP[kind],age:0,hit:0,healing:false,healed:false,phase:200,heads:kind==='bilaterus'?2:1,head:0,launch:0};
 if(kind==='bilaterus')ensureBilaterusBody(a);
 else if(random){a.vx=random()<.5?-3:3;a.motion=newAlienMotion(a as MovingAlien,Math.floor(random()*10));}
 if(kind==='destructor'||kind==='ulysees')a.reload=75;
 return a;
}
function removeProjectile(d:VirtualTankData,p:VirtualProjectile,h:Hooks){
 if(!d.combat.projectiles.includes(p))return;
 d.combat.projectiles=d.combat.projectiles.filter(q=>q!==p);
 h.projectileRemoved?.(p);
 if(p.kind==='energy')h.sound('EXPLOSION4');
 h.sound('EXPLODE');
}
function damage(d:VirtualTankData,n:number,h:Hooks,flash=true,laser=false){
 const a=d.combat.alien;if(!a)return;
 a.health-=n;if(flash)a.hit=10;
 if(a.health<=0){
  if(a.kind==='bilaterus'&&a.heads===2){h.death?.(a);switchHead(a,h,true);h.sound('EXPLODE');h.sound('EXPLOSION1');}
  else{h.death?.(a);d.combat.wins=Math.min(9999999,d.combat.wins+1);d.combat.alien=null;if(!d.combat.stanleyBall?.bounced)delete d.combat.stanleyBall;d.combat.timer=3000;h.reward(a.x+vtAlienSize(a)/2,a.y+vtAlienSize(a)/2);h.sound('EXPLODE');h.sound('EXPLOSION1');h.changed();return;}
 }
 if(laser&&a.kind==='psychosquid'&&!a.healing&&psychosquidLowHealth(a.health,a.healed)){
  const motion=a.motion??=newAlienMotion(a as MovingAlien);
  const next=psychosquidFormChange(true,motion.speed,n=>Math.floor(h.random()*n),false);
  a.healing=true;a.healed=true;a.phase=next.phase;motion.transition=next.transition;motion.speed=next.speed;
 }
}
export function virtualPetAttack(d:VirtualTankData,power:number,h:Hooks){const a=d.combat.alien;if(a&&!a.healing&&power>0){damage(d,power,h,false);return true;}return false;}
export function virtualShot(d:VirtualTankData,x:number,y:number,h:Hooks):boolean{
 const a=d.combat.alien;
 for(const p of [...d.combat.projectiles].reverse()){
  if(Math.abs(x-p.x)<30&&Math.abs(y-p.y)<30){
   if(p.kind==='missile'&&p.age<15)continue;
   if(p.age>=15){if(p.kind==='missile')removeProjectile(d,p,h);
    else {const push=(n:number)=>n>=0?Math.max(1,n):Math.min(-1,n);p.vx=push((p.x-x)/5);p.vy=push((p.y-y)/5);p.reflected=true;}h.changed();}
   h.sound('ZAP');return true;
  }
 }
 if(!a){if(d.combat.projectiles.length){h.sound('ZAP');return true;}return false;}
 if(a.kind==='gus')return false; // Gus is hurt by food, not by the laser.
 const w=vtAlienSize(a),ax=a.worldX??a.x,ay=a.worldY??a.y;
 if(a.hit||x<=ax||x>=ax+w||y<=ay||y>=ay+w)return true;
 if(a.kind==='bilaterus')bilaterusKnockback(a,x-ax,y-ay);
 else alienKnockback(a as MovingAlien,a.motion??=newAlienMotion(a as MovingAlien),x-ax,y-ay);
 if(a.kind==='psychosquid'&&a.healing){a.health=Math.min(10000,a.health-alienLaserDamage(a.kind,8,true));a.hit=10;}
 else damage(d,alienLaserDamage(a.kind,8),h,true,true);
 h.sound('ZAP');h.changed();return true;
}
function identifyPrey(d:VirtualTankData,f:VirtualFood){
 if(f.preyId!==undefined)return f.preyId;
 const used=new Set([...d.food.map(f=>f.preyId),...d.combat.projectiles.map(p=>p.targetId)]);
 let id=1;while(used.has(id))id++;f.preyId=id;return id;
}
function availableTargets(d:VirtualTankData){
 const used=new Set(d.combat.projectiles.map(p=>p.targetId).filter(id=>id!==undefined));
 return d.food.filter(f=>ediblePrey(d,f)&&(f.preyId===undefined||!used.has(f.preyId)));
}
function consumePrey(d:VirtualTankData,f:VirtualFood,h:Hooks){
 h.chomp?.(f);h.sound('CHOMP');d.food=d.food.filter(q=>q!==f);
}
function tickBilaterus(d:VirtualTankData,a:VirtualAlien,h:Hooks){
 const b=ensureBilaterusBody(a);
 if(a.age<=15)return;
 if(b.passive&&++b.switchTicks>=1000)switchHead(a,h);
 const leader=b.leader??=newLeader(a.vx);
 const dist=(f:VirtualFood)=>Math.hypot(f.x-a.x-40,f.y-a.y-40);
 const f=d.food.filter(f=>ediblePrey(d,f)).sort((a,b)=>dist(a)-dist(b))[0];
 if(f){
  const dx=f.x-(f.diet==='ultra'?40:0)-a.x-40,dy=f.y-(f.diet==='ultra'?40:0)-a.y-40;
  if(dx&&Math.sign(dx)*a.vx<1.8)a.vx+=Math.sign(dx)*.1;
  if(dy&&Math.sign(dy)*a.vy<1.8)a.vy+=Math.sign(dy)*.1;
 }else wanderBilaterus(a,leader,h.random);
 advanceLeaderAnimation(a,leader);
 if(a.x<=10&&a.vx<0){a.vx=0;leader.targetVX=1.5;}
 if(a.x>=540&&a.vx>0){a.vx=0;leader.targetVX=-1.5;}
 if(a.y<=95&&a.vy<0||a.y>=370&&a.vy>0)a.vy=0;
 a.x=clamp(a.x+a.vx/.8,10,540);a.y=clamp(a.y+a.vy/.8,95,370);
 const followers=b.followers??=Array.from({length:6},()=>newFollower());
 let prev={x:a.x,y:a.y,vx:a.vx,vy:a.vy};
 for(let i=0;i<6;i++){
  const part=b.bones[i],motion=followers[i];
  advanceFollower(part,motion,prev,i===0?40:30);
  prev={...part,vx:motion.vx,vy:motion.vy};
 }
 if(b.passive){
  const tail=b.tailMotion??=newFollower(b.passive.vx,b.passive.vy);
  advanceFollower(b.passive,tail,prev,40);
  b.passive.vx=tail.vx;b.passive.vy=tail.vy;if(b.passive.hit)b.passive.hit--;
 }
 // C++ checks the active head and each of the six bones, not the passive head.
 if(a.age>115)for(const part of [a,...b.bones]){
  const prey=d.food.find(f=>ediblePrey(d,f)&&Math.abs(f.x-part.x-40)<(f.diet==='ultra'?70:30)&&Math.abs(f.y-part.y-40)<(f.diet==='ultra'?70:30));
  if(prey)consumePrey(d,prey,h);
 }
}
export function tickVirtualCombat(d:VirtualTankData,h:Hooks,_petForms:readonly number[]){
 const c=d.combat;
 if(!c.alien){
  tickStanleyBall(d,h);
  if(c.projectiles.length){tickVirtualProjectiles(d,h);return;}
  if(!d.attractorOn)return;
  if(c.timer>0)c.timer--;
  if(c.timer===275)h.sound('AWOOGA');
  if(c.timer===33)h.sound('UNLEASH');
  if(c.timer===0){c.alien=spawnVirtualAlien(c.next,d.background,h.random);h.warp?.(c.alien.x,c.alien.y,c.alien.kind==='bilaterus');c.next=VT_ALIENS[Math.floor(h.random()*VT_ALIENS.length)];h.changed();}
  return;
 }
 const a=c.alien,w=vtAlienSize(a),launchOrigin={x:Math.trunc(a.x),y:Math.trunc(a.y)};
 a.age++;if(a.kind==='bilaterus'&&a.hit)a.hit--;
 if(a.age>4320){h.escape?.(a);h.sound('SFX');c.alien=null;if(!c.stanleyBall?.bounced)delete c.stanleyBall;c.escaped=Math.min(9999999,c.escaped+1);c.timer=3000;h.changed();tickVirtualProjectiles(d,h);tickStanleyBall(d,h);return;}
 const ground=a.kind==='destructor'||a.kind==='ulysees';
 if(a.kind==='bilaterus')tickBilaterus(d,a,h);
 else{
  const actor=a as MovingAlien,m=a.motion??=newAlienMotion(actor);
  applyAlienGravity(actor,m);
  // Native spawn timer >8 returns before movement, phase and launch updates.
  if(a.age<7)return;
  const push=a.age<=15?(a.vx<0?-3:3):0;
  let target:VirtualFood|undefined;
  if(!a.healing&&!ground){
   const snacks=a.kind==='gus'?d.food.filter(gusSnack):[];
   const prey=a.kind!=='gus'||a.age>=107?d.food.filter(f=>ediblePrey(d,f)):[];
   const selected=selectAlienTarget(a,snacks,prey,alienFoodPoint);
   target=selected.target;
   if(target){
    const p=alienFoodPoint(target),offset=selected.foodFlag?20:40;
    chaseAlien(actor,p.x+offset-(a.worldX??a.x)-80,p.y+offset-(a.worldY??a.y)-80,selected.foodFlag);
    // Original Gus can eat one snack and one live prey on the same
    // tick. Health is settled after Move/animation, not between them.
    if(a.kind==='gus'&&a.hit<6){
     const snack=snacks.find(f=>gusFoodContact(a,alienFoodPoint(f)));
     if(snack){h.sound('SLURP');d.food=d.food.filter(q=>q!==snack);a.health-=gusFoodDamage(snack,d.foodUpgrade);a.hit=10;}
    }
    if(a.age>=107){
     const victim=prey.find(f=>swimmerContact(a,alienFoodPoint(f)));
     if(victim){consumePrey(d,victim,h);if(a.kind==='gus'){a.health-=15;a.hit=10;}}
    }
   }
  }
  if(c.alien!==a)return;
  if(!target)wanderAlien(actor,m,h.random);
  if(a.kind==='psychosquid'&&++a.phase>=400){
   const next=psychosquidFormChange(!a.healing,m.speed,n=>Math.floor(h.random()*n),true);
   a.healing=next.healing;a.healed||=a.healing;a.phase=next.phase;m.transition=next.transition;m.speed=next.speed;
   if(!a.healing)h.sound('ROAR3');
  }
  integrateAlien(actor,m,push);if(a.hit)a.hit--;
 }
 if(c.alien!==a)return;
 if(ground&&(d.fish.some(f=>!f.hidden)||d.food.some(isTemporaryPrey))){
  const reload=a.reload??75;a.launch++;
  if(a.kind==='ulysees'&&a.launch===reload-15){if(a.motion?.turn)a.launch-=2;else if(availableTargets(d).some(f=>targetDistance(launchOrigin,alienFoodPoint(f))>0))a.launchFlash=40;else a.launch=0;}
  if(a.launch>reload){
   a.launch=0;a.reload=150+Math.floor(h.random()*50);
   const targets=availableTargets(d).map(f=>({f,dist:targetDistance(launchOrigin,alienFoodPoint(f))})).filter(p=>p.dist>0).sort((f,q)=>q.dist-f.dist).slice(0,a.kind==='ulysees'?2:3).map(p=>p.f);
   for(const [i,prey] of targets.entries()){
    if(c.projectiles.length>=12)break;
    const right=a.vx>=0,energy=a.kind==='ulysees',x=launchOrigin.x+40+(energy?(right?70+i*8:10-i*8):(right?90+i*15:-10-i*15)),y=launchOrigin.y+40+(energy?-24+i*8:-35+i*5);
    c.projectiles.push({kind:energy?'energy':'missile',x,y,vx:0,vy:0,age:0,reflected:false,targetId:identifyPrey(d,prey)});
   }
   if(targets.length){h.sound(a.kind==='ulysees'?'UNLEASH':'MISSLE');if(a.kind==='destructor')a.launchFlash=10;}
  }
 }
 if(a.kind!=='bilaterus'&&a.motion)advanceAlienAnimation(a as MovingAlien,a.motion);
 if(a.health<=0)damage(d,0,h,false);
 tickVirtualProjectiles(d,h);
 tickStanleyBall(d,h);
}
export function tickVirtualProjectiles(d:VirtualTankData,h:Hooks){
 const c=d.combat;
 for(const p of [...c.projectiles]){
  p.age++;
  // A legacy projectile lacked identity. Bind once, then preserve that
  // reference through save/load and never silently retarget.
  if(p.targetId===undefined&&!p.reflected){
   const f=availableTargets(d).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
   if(f)p.targetId=identifyPrey(d,f);
  }
  const prey=p.targetId===undefined?undefined:d.food.find(f=>f.preyId===p.targetId&&isLivePrey(f));
  const remove=()=>removeProjectile(d,p,h);
  if(p.age>=600||p.targetId!==undefined&&!prey||!p.reflected&&!prey){remove();continue;}
  if(p.intercept&&++p.intercept.age>=p.intercept.duration){remove();h.sound('SFX');continue;}
  if(!p.reflected&&prey){
   p.vx=missileSteer(p.vx,prey.x-p.x,false,prey.diet==='ultra');p.vy=missileSteer(p.vy,prey.y-p.y,true,prey.diet==='ultra');
   const half=prey.diet==='ultra'?80:40;
   if(!whaleProtects(d,prey)&&preyReady(prey)&&Math.abs(prey.x-p.x)<half-10&&Math.abs(prey.y-p.y)<half-10){remove();consumePrey(d,prey,h);continue;}
   p.x=clamp(p.x,50,590)+p.vx/.8;p.y=clamp(p.y,135,410)+p.vy/.8;
  }else{
   p.x+=p.vx/.8;p.y+=p.vy/.8;
   if(p.x<20||p.x>620||p.y<85||p.y>420){remove();continue;}
   const a=c.alien,w=a?vtAlienSize(a):0;
   if(a&&!a.healing&&p.x>a.x+(a.kind==='bilaterus'?10:30)&&p.x<a.x+w-10-(a.kind==='bilaterus'?0:10)&&p.y>a.y+10&&p.y<a.y+w-10){
    remove();damage(d,30,h);
   }
  }
  if(p.kind==='missile'&&c.projectiles.includes(p))h.trail?.(p);
 }
}


// Shared center-coordinate flight. A fatal hit leaves a targetless
// rebound in the existing VT slot until it exits the tank.
export function tickStanleyBall(d:VirtualTankData,h:Hooks){
 const c=d.combat,b=c.stanleyBall,a=c.alien;if(!b)return;
 const result=advanceStanleyFlight(b,a?{x:a.x,y:a.y,size:vtAlienSize(a)}:undefined);
 if(result.hit){h.sound('SFX');virtualPetAttack(d,15,h);}
 if(!result.alive)delete c.stanleyBall;
}
