// SPDX-License-Identifier: AGPL-3.0-only
// Cosmetic events only. Native Warp.cpp and Shot.cpp (type 1).
// Do not consume the simulation RNG or modify persisted economic state.
export interface WarpEffect {x:number;y:number;start:number;}
export interface ChompEffect {x:number;y:number;start:number;delay:number;alpha:number;}
export interface AlienDeathEffect {x:number;y:number;start:number;art:string;frame:number;mirror:boolean;body:boolean;cell:number;ground:boolean;}
interface EffectState {warps:WarpEffect[];chomps:ChompEffect[];deaths:AlienDeathEffect[];}
const states=new WeakMap<object,EffectState>();
function state(owner:object):EffectState {
 let s=states.get(owner);if(!s){s={warps:[],chomps:[],deaths:[]};states.set(owner,s);}return s;
}
export function activeEffects(owner:object,tick:number):EffectState {
 const s=state(owner);
 s.warps=s.warps.filter(e=>tick>=e.start&&tick-e.start<36);
 s.chomps=s.chomps.filter(e=>tick>=e.start&&tick-e.start-e.delay<12);
 s.deaths=s.deaths.filter(e=>tick>=e.start&&tick-e.start<(e.body?125:40));
 return s;
}
export function spawnWarpEffect(owner:object,tick:number,x:number,y:number,bilaterus=false){
 const s=activeEffects(owner,tick);
 s.warps.push({x:x+(bilaterus?-10:30),y:y-(bilaterus?70:40),start:tick});
}
export function spawnChompEffect(owner:object,tick:number,x:number,y:number,cell=80){
 const s=activeEffects(owner,tick);
 // Independent, deterministic cosmetic entropy; 2–4 splashes, as in Alien::OnFoodAte.
 let seed=(Math.imul(tick+1,2654435761)^Math.imul(Math.trunc(x),1597334677)^Math.trunc(y*97)^s.chomps.length)>>>0;
 const r=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 const count=2+r(3),offset=cell===160?55:15;
 for(let i=0;i<count;i++)s.chomps.push({x:x+offset+r(20),y:y+offset+r(20),start:tick,delay:r(3),alpha:50+r(200)});
}
export function warpFrame(age:number){return age>=1&&age<36?Math.min(16,Math.floor((age-1)/2)):-1;}
export function chompFrame(age:number){return age>=2&&age<12?Math.min(4,Math.floor(age/2)-1):-1;}


// Native DeadAlien.cpp: fixed death cel, 20-tick hold, then opacity -= .02.
// Gus, Bilaterus and mini aliens have special removal paths: bursts only.
export function spawnAlienDeath(owner:object,tick:number,art:string,x:number,y:number,frame:number,mirror:boolean,cell=160){
 const body=['SYLV','BALROG','DESTRUCTOR','ULYSSES','PSYCHOSQUID','BOSS'].includes(art);
 activeEffects(owner,tick).deaths.push({x,y,start:tick,art,frame:Math.max(0,Math.min(9,frame)),mirror,body,cell,ground:art==='DESTRUCTOR'||art==='ULYSSES'});
}
export function deathPose(d:AlienDeathEffect,age:number){
 const t=Math.max(0,Math.min(125,Math.trunc(age)));
 let y=d.y,v=0;
 for(let i=0;i<t;i++){if(d.ground)y=Math.min(280,y);v=Math.min(2,v+.05);y+=v;}
 return {x:Math.max(-10,Math.min(490,d.x))+(t%2)*.03,y,alpha:Math.max(0,Math.round(255*(1-Math.max(0,t-20)*.02)))};
}
export function cosmeticRand(tick:number,salt:number,n:number){
 let x=(Math.imul(tick+1,2654435761)^Math.imul(salt+1,1597334677))>>>0;
 x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;return (x>>>0)%n;
}
