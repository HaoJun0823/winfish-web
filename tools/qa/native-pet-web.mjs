// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {NativeMTRand} from '../../dist/gameplay/NativeRandom.js';
import {nativeFishPetInitialFields} from '../../dist/gameplay/NativeTank4Start.js';
import {initialPetMotion,tickNativePet} from '../../dist/gameplay/NativeFishTypePet.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [i,c] of cases.entries()){
 const seed=new NativeMTRand(c.seed),g=new NativeMTRand(c.globalSeed);
 let seedDraws=[],globalDraws=[],events=[],revealed=false;
 seed.trace=d=>seedDraws.push(d.raw);g.trace=d=>globalDraws.push(d.raw);
 const init=nativeFishPetInitialFields(g,c.id);
 const p={id:c.id,x:c.x,y:c.y,vx:init.vx,vy:-.5,prev:init.prev,turn:0,frame:0,age:0,speedMod:init.speedMod,
  motion:initialPetMotion(c.x,c.y,init.state),coinTimer:c.id===16?300:c.id===17?-1550:0,
  coinInterval:c.id===3?930:c.id===16?3000:c.id===17?1570:0,eating:0,pulse:0};
 if(c.override){
  const v=c.override;
  for(const k of ['vx','vy','prev','turn','frame','coinTimer','coinInterval','eating','pulse'])p[k]=v[k];
  for(const k of ['xd','yd','state','direction','specialTimer','stateTimer','vxAbs','swim'])p.motion[k]=v[k];
  p.x=Math.trunc(v.xd);p.y=Math.trunc(v.yd);
 }
 const targets=c.targets.map((t,id)=>({...t,id,removed:false}));
 let forcedBattle=false;
 const list=kind=>targets.filter(t=>!t.removed&&(kind==='fish'?t.kind===0:t.kind!==0)).map(t=>({ref:t,kind:t.kind===0?'fish':t.kind===1?'alien':'bilaterus',x:t.x,y:t.y,healing:t.healing}));
 const output=tick=>{
  const m=p.motion;
  console.log(JSON.stringify({case:i,tick,state:[p.x,p.y,m.xd,m.yd,p.vx,p.vy,p.prev,p.turn,p.frame,p.age,p.speedMod,m.state,m.direction,m.specialTimer,m.stateTimer,m.vxAbs,m.swim,p.coinTimer,p.coinInterval,p.eating,p.pulse],
   seed:seedDraws,global:globalDraws,events,targets:targets.map(t=>[t.id,t.x,t.y,t.hp,t.removed?1:0])}));
 };
 output(0);
 for(let tick=1;tick<=c.frames;tick++){
  seedDraws=[];globalDraws=[];events=[];forcedBattle=tick<=c.battleUntil;
  tickNativePet(p,{gameTick:200+tick,paused:c.paused&&tick%11===0,rand:(n,site)=>seed.pick(n,site),
   battle:()=>forcedBattle||targets.some(t=>t.kind!==0&&!t.removed),
   fish:()=>list('fish'),aliens:()=>list('alien'),
   reveal:()=>{if(!revealed){events.push([1,0,0]);revealed=true;}},
   birth:(x,y)=>{events.push([2,x,y]);targets.push({id:targets.length,kind:0,x,y,hp:100,healing:false,removed:false});},
   ready:()=>events.push([3,0,0]),
   damage:t=>{t.ref.hp-=3;events.push([4,0,0]);if(t.ref.hp<=0)t.ref.removed=true;return t.ref.hp<=0;},
   eat:t=>{t.ref.removed=true;events.push([5,0,0]);}
  });output(tick);
 }
}
