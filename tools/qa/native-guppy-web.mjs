// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {makeNativeGuppyRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeGuppyInitialFields,tickNativeGuppy} from '../../dist/gameplay/NativeGuppy.js';
import {createNativeRuntime,spawnNativeBubble} from '../../dist/gameplay/NativeTank4Runtime.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),order=process.argv[3];
for(const [id,c] of cases.entries()){
 const rng=makeNativeGuppyRandom(1,c.seed,order),streams=rng.native;
 let draws=[],events=[],dead=false;
 streams.global.trace=d=>draws.push(d.raw);
 const pick=(n,site)=>streams.global.pick(n,site);
 const f={x:c.x,y:c.y,vy:-.5,size:0,foodAte:0,coinTicks:0,direction:1,specialTimer:40,stateTimer:0,swim:0,frame:0,turn:0,eat:0,growth:0,bought:0,age:0,speedyTimer:0,hungerFade:0,hungerWasVisible:false,...nativeGuppyInitialFields(pick)};
 if(c.override)Object.assign(f,c.override);
 const food=c.food.map((v,i)=>({...v,ref:i,removed:false,snot:false}));
 const runtime=createNativeRuntime([]);
 runtime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 const emit=(...e)=>events.push(e);
 const output=(tick,before)=>console.log(JSON.stringify({case:id,tick,state:[Math.trunc(f.x),Math.trunc(f.y),f.x,f.y,f.vx,f.vy,f.prevVX,f.speedMod,f.hunger,f.size,f.foodAte,f.foodNeeded,f.coinTicks,f.coinInterval,f.state,f.direction,f.specialTimer,f.stateTimer,f.nativeGuppyRate,f.swim,f.frame,f.turn,f.eat,f.growth,f.bought,f.age,f.speedyTimer,f.hungerFade,+f.hungerWasVisible,+dead],draws,events,foods:food.map(p=>+p.removed),bubbles:runtime.bubbles.slice(before).map(b=>[b.type,b.x,b.y,b.vy])}));
 output(0,c.cap);
 for(let tick=1;tick<=c.frames&&!dead;tick++){
  draws=[];events=[];const before=runtime.bubbles.length;
  tickNativeGuppy(f,{paused:c.paused&&tick%11===0,invasion:c.battle!==0,firstAlien:c.battle===1?'gus':c.battle===3?'other':'none',
   order,global:pick,foods:()=>food.filter(p=>!p.removed),
   slurp:()=>emit(1,0,0,0),removeFood:i=>{food[i].removed=true;emit(2,i,0,0);},
   grow:()=>{emit(3,f.size,0,0);emit(4,0,0,0);},crowned:()=>emit(7,0,0,0),
   coin:(x,y,s)=>emit(5,x,y,s),bubble:(x,y)=>spawnNativeBubble(runtime,streams,x,y),die:(x,y)=>{dead=true;emit(6,x,y,0);}
  });output(tick,before);
 }
}
