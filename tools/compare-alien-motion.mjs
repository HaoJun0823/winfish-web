// SPDX-License-Identifier: AGPL-3.0-only
// Diagnostic for the staged Adventure motion migration. Compare the
// existing Adventure entity against the source-derived VT implementation,
// with a stationary target and identical initial position/velocity.
import {pathToFileURL} from 'node:url';
import {Sylv,Psychosquid,Fish,newProfile,VirtualTankModel,spawnVirtualAlien} from '../dist/index.js';
import {newAlienMotion} from '../dist/gameplay/AlienMotion.js';
import {tickVirtualCombat,virtualShot} from '../dist/gameplay/VirtualCombat.js';
export function compareAlienMotion(){
 const cases=[];
 for(const kind of ['sylv','psychosquid']){
  const classic=kind==='sylv'?new Sylv(160,120,1,true):new Psychosquid(160,120,1,()=>50);
  Object.assign(classic,{x:160,y:120,vx:1,vy:0,spawn:0,age:200,prev:1,turn:0});
  const prey=new Fish(460,280,()=>0);
  const model=new VirtualTankModel({...newProfile('MotionComparison'),shells:900000},()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
  const d=model.data,native=d.combat.alien=spawnVirtualAlien(kind,1);
  Object.assign(native,{x:160,y:120,vx:1,vy:0,age:200});native.motion=newAlienMotion(native,5);
  d.food=[{x:500,y:320,diet:'guppy',age:200,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}}];
  const h={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
  const trace=[],round=x=>Math.round(x*1e6)/1e6;
  const snap=(x,y,vx,vy,frame,turn,speed,worldX=x,worldY=y)=>({x:round(x),y:round(y),worldX:round(worldX),worldY:round(worldY),vx:round(vx),vy:round(vy),frame,turn,speed});
  for(let i=0;i<40;i++){
   classic.tick([prey]);tickVirtualCombat(d,h,[]);
   trace.push({tick:i+1,adventure:snap(classic.x,classic.y,classic.vx,classic.vy,classic.frame,classic.turn,classic.speedMod,classic.worldX,classic.worldY),virtual:snap(native.x,native.y,native.vx,native.vy,native.motion.frame,native.motion.turn,native.motion.speed,native.worldX,native.worldY)});
  }
  const last=trace.at(-1),maxSeparation=Math.max(...trace.map(t=>Math.hypot(t.adventure.x-t.virtual.x,t.adventure.y-t.virtual.y)));
  const maxWorldSeparation=Math.max(...trace.map(t=>Math.hypot(t.adventure.worldX-t.virtual.worldX,t.adventure.worldY-t.virtual.worldY)));
  const poseMismatchTicks=trace.filter(t=>t.adventure.frame!==t.virtual.frame||t.adventure.turn!==t.virtual.turn).map(t=>t.tick);
  cases.push({kind,initialSpeed:classic.speedMod,maxSeparation:round(maxSeparation),maxWorldSeparation:round(maxWorldSeparation),poseMismatchTicks,last,trace});
 }
 // This fixture explicitly captures the previous release's deliberate
 // Adventure Psychosquid exception. It is not a native parity assertion.
 const a=new Psychosquid(200,180,1,()=>50);a.health=115;a.shot(220,200,8);
 const model=new VirtualTankModel({...newProfile('ShotComparison'),shells:900000},()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 const b=model.data.combat.alien=spawnVirtualAlien('psychosquid',1);
 Object.assign(b,{x:200,y:180,health:115,age:200,vx:3,vy:0});
 virtualShot(model.data,220,200,{random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}});
 return {description:'Adventure vs source-derived virtual adapter; not native executable output',cases,lowHealthShot:{adventure:{health:a.health,vx:a.vx,vy:a.vy,speed:a.speedMod,healing:a.healing},virtual:{health:b.health,vx:b.vx,vy:b.vy,speed:b.motion.speed,healing:b.healing}}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(compareAlienMotion(),null,2));
