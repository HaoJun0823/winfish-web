// SPDX-License-Identifier: AGPL-3.0-only
// Scoped FishTypePet.cpp ordinary Adventure Prego / Blip / Amp / Gash.
// No VT, Presto morph, Wadsworth modifier, fish song or native GUI events.
// Coordinates x/y are the last Widget::Move(int,int) position;
// xd/yd preserve double precision across frames.
export type NativePetId=3|13|16|17;
export interface NativePetMotion {
 xd:number;yd:number;state:number;direction:number;specialTimer:number;stateTimer:number;vxAbs:number;swim:number;
}
export function initialPetMotion(x:number,y:number,state:number):NativePetMotion{
 return {xd:x,yd:y,state,direction:1,specialTimer:40,stateTimer:0,vxAbs:0,swim:0};
}
export interface NativePetFrame{
 id:NativePetId;x:number;y:number;vx:number;vy:number;prev:number;turn:number;frame:number;age:number;speedMod:number;
 motion:NativePetMotion;coinTimer:number;coinInterval:number;eating:number;pulse:number;
}
export interface PetTarget<T> {ref:T;kind:'fish'|'alien'|'bilaterus';x:number;y:number;healing?:boolean}
export interface NativePetWorld<T>{
 gameTick:number;paused:boolean;rand:(n:number,site:string)=>number;
 battle:()=>boolean;fish:()=>PetTarget<T>[];aliens:()=>PetTarget<T>[];
 reveal:()=>void;birth:(x:number,y:number)=>void;ready:()=>void;
 // For bilaterus, returns whether the attacked head died, not whether
 // the entire alien was removed. External damage/removal remains Board-owned.
 damage:(target:PetTarget<T>)=>boolean;eat:(target:PetTarget<T>)=>void;
}
const tr=Math.trunc;
function stepTowards(v:number,t:number){return v<t?v+1:v>t?v-1:v;}
function half<T>(t:PetTarget<T>){return t.kind==='alien'?80:40;}
function distance<T>(p:NativePetFrame,t:PetTarget<T>){
 const dx=tr(p.motion.xd+40-(t.x+half(t))),dy=tr(p.motion.yd+40-(t.y+half(t)));
 return tr(Math.sqrt(dx*dx+dy*dy));
}
function gashHungry<T>(p:NativePetFrame,w:NativePetWorld<T>):boolean{
 const battle=w.battle(),fish=battle?[]:w.fish();
 if(!battle&&!(p.coinTimer>p.coinInterval&&fish.length))return false;
 const aliens=battle?w.aliens():[];
 const bil=aliens.filter(a=>a.kind==='bilaterus'),ordinary=aliens.filter(a=>a.kind==='alien');
 // Native nearest loops: guppies (only if no invasion), bilaterus, aliens;
 // truncation before sqrt, strict <, healing psychosquid excluded.
 let nearest:PetTarget<T>|undefined,best=10000;
 for(const t of [...fish,...bil,...ordinary.filter(t=>!t.healing)]){
  const d=distance(p,t);if(d<best){nearest=t;best=d;}
 }
 if(!nearest)return true; // Hungry() true even if no eligible target.
 const m=p.motion;
 if(m.specialTimer>=5){
  m.specialTimer=0;
  const cx=m.xd+40,cy=m.yd+40,tx=nearest.x+half(nearest),ty=nearest.y+half(nearest);
  const limit=battle?9:8;
  if(cx<tx&&p.vx<limit)p.vx+=2.5;else if(cx>tx&&p.vx>-limit)p.vx-=2.5;
  if(cy<ty&&p.vy<4)p.vy+=1.5;else if(cy>ty&&p.vy>-4)p.vy-=1.5;
  if(m.vxAbs<5)m.vxAbs++;
 }
 const within=(t:PetTarget<T>,d:number)=>Math.abs(m.xd+40-(t.x+half(t)))<d&&Math.abs(m.yd+40-(t.y+half(t)))<d;
 if(battle){
  // Source checks ALL nearby heads first, then ordinary aliens, not just
  // the nearest steering target. Branch precedence and breaks matter.
  for(const t of bil){
   if(within(t,20)){if(w.damage(t))break;}
   else if(within(t,30)&&p.eating===0){p.eating=10;break;}
  }
  for(const t of ordinary){
   if(within(t,20)&&!t.healing){w.damage(t);break;}
   if(within(t,30)&&p.eating===0){p.eating=10;break;}
  }
 }else{
  for(const t of fish){
   if(within(t,20)){w.eat(t);p.coinTimer=0;break;}
   if(within(t,30)&&p.eating===0){p.eating=10;break;}
  }
 }
 return true;
}
function ordinary(p:NativePetFrame){
 const m=p.motion,s=m.state;
 if(s===0){
  p.vy=.5;
  if(m.specialTimer>=40){
   m.specialTimer=0;if(p.vx<-.5)p.vx+=.5;else if(p.vx>.5)p.vx-=.5;
   m.vxAbs=tr(Math.abs(p.vx));
  }
  m.yd-=.25/p.speedMod;
 }else if(s===1||s===2){
  p.vy=-.5;
  if(m.specialTimer>=40){m.specialTimer=0;p.vx=stepTowards(p.vx,s===1?1:-1);m.vxAbs=tr(Math.abs(p.vx));}
  m.yd-=.5/p.speedMod;
 }else if(s===3||s===4){
  if(m.specialTimer>=40){
   m.specialTimer=0;p.vx=stepTowards(p.vx,s===3?-1:1);p.vy=stepTowards(p.vy,3);
   if(m.vxAbs<5){if(p.vy<4)m.vxAbs++;}else m.vxAbs--;
  }
  if(m.yd>240)m.state=0;
 }else if(s<0){
  if(s===-1)p.vy=-10;
 }else{
  p.vy=m.yd<115?-.1:-.5;
  if(m.specialTimer>=40){
   m.specialTimer=0;
   if(m.direction===1){p.vx+=p.vx<0?2:1;m.vxAbs=tr(Math.abs(p.vx));if(m.xd>250){m.direction=-1;p.vx-=2;}}
   else if(m.direction===-1){p.vx-=p.vx>0?2:1;m.vxAbs=tr(Math.abs(p.vx));if(m.xd<175){m.direction=1;p.vx+=2;}}
  }
 }
}
function animation(p:NativePetFrame){
 const m=p.motion;
 if((p.prev<0&&p.vx>0)||(p.prev>0&&p.vx<0)){
  if(p.id===3&&p.coinInterval-220<p.coinTimer)p.vx=0;
  else p.turn=p.prev<0?-20:20;
 }
 if(p.turn!==0){
  p.turn+=p.turn>0?-1:1;if(p.turn===0)p.eating=0;
 }
 if(p.turn!==0)p.frame=9-tr(Math.abs(p.turn)/2);
 else if(p.id===17&&p.eating>=1){p.eating--;p.frame=p.eating;}
 else{
  m.swim+=p.id===16?1:m.vxAbs>1?2:1;if(m.swim>19)m.swim=0;
  p.frame=tr(m.swim/2);
  if(p.id===16){p.pulse+=p.coinTimer<p.coinInterval?.5:.1;if(p.pulse>=1)p.pulse=-1;}
 }
 if(p.prev!==p.vx&&p.prev!==0&&p.vx!==0)p.prev=p.vx;
}
export function tickNativePet<T>(p:NativePetFrame,w:NativePetWorld<T>):void{
 if(w.paused)return;
 p.age++;
 if(p.id===13&&w.gameTick>200)w.reveal();
 if(p.id!==17||!gashHungry(p,w))ordinary(p);
 const m=p.motion;
 m.specialTimer++;m.stateTimer++;
 if(m.stateTimer>20){
  m.stateTimer=0;
  if(w.rand(10,'FishTypePet::Update/stateChance')===0)m.state=w.rand(9,'FishTypePet::Update/state')+1;
 }
 if(!w.battle()){
  if(p.id===3&&++p.coinTimer>=p.coinInterval){
   p.coinTimer=0;w.birth(p.x+7,p.y+25);
   const n=w.fish().length;p.coinInterval=n>10?2000:n>5?1230:930;
  }else if(p.id===17)p.coinTimer++;
  else if(p.id===16){if(++p.coinTimer===p.coinInterval)w.ready();}
 }
 if(p.id!==16){
  if(p.vx===0)m.yd+=1/p.speedMod;
  if(p.vx===1)m.yd+=.75/p.speedMod;
  if(p.vx===2)m.yd+=.5/p.speedMod;
  if(p.vx===3)m.yd+=.25/p.speedMod;
 }else p.vy=Math.max(-.5,Math.min(.5,p.vy));
 const xmax=p.id===16?460:540,ymax=p.id===3?360:370;
 m.xd=Math.max(10,Math.min(xmax,m.xd));m.yd=Math.max(95,Math.min(ymax,m.yd));
 if(m.yd<=95&&m.state===-1)m.state=w.rand(9,'FishTypePet::Update/topState')+1;
 if(xmax-5<m.xd&&p.vx>.1)p.vx-=.1;
 if(m.xd<15&&p.vx<-.1)p.vx+=.1;
 animation(p);
 m.xd+=p.vx/p.speedMod;m.yd+=p.vy/p.speedMod;
 p.x=tr(m.xd);p.y=tr(m.yd);
}
