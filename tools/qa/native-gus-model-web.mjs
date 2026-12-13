// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Fish,Oscar,Ultra,Breeder,Food} from '../../dist/gameplay/Tank1Model.js';
import {Gus} from '../../dist/gameplay/Level2Entities.js';
import {makeNativeGusRandom} from '../../dist/gameplay/NativeRandom.js';
import {tickGusShot} from '../../dist/gameplay/NativeGus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
const keys=['x','y','vx','vy','prev','health','age','spawn','hitFlash','turn','frame','swim','worldX','worldY','chaseDelay','movementState','movementChange','steerCounter','targetVX','targetVY','special','foundFood'];
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeGusRandom(1,1,order),3,[],4),r=makeNativeGusRandom(c.seed,c.globalSeed,order);
 const a=new Gus(0,0,1);
 Object.assign(a,Object.fromEntries(keys.slice(0,14).map(k=>[k,c.state[k]])));
 a.nativeGus=Object.fromEntries(keys.slice(14).map(k=>[k,k==='foundFood'?!!c.state[k]:c.state[k]]));
 m.fish=[];m.oscars=[];m.ultras=[];m.breeders=[];m.aliens=[a];m.food=[];m.coins=[];
 const fs=c.foods.map(([x,y,type,delay,snot])=>Object.assign(new Food(x,y,delay,4,type),{snot:!!snot}));
 m.food=fs.slice();
 const prey=c.fish.map(([x,y,kind])=>{
  const f=kind===0?new Fish(x,y,()=>0,true):kind===5?new Oscar(x,y,()=>0,true):kind===6?new Ultra(x,y,()=>0,true):new Breeder(x,y,()=>0);
  (kind===0?m.fish:kind===5?m.oscars:kind===6?m.ultras:m.breeders).push(f);return f;
 });
 m.nativeRuntime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 m.shots=Array.from({length:c.other},()=>({x:0,y:0,age:0,hit:false}));
 m.nativeGusShots=[];m.random=r;m.feedDelay=0;m.drainEvents();
 let seed=[],global=[];r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 for(let t=0;t<c.frames;t++){
  m.tickCount=t+1;m.paused=c.paused;seed=[];global=[];
  const beforeF=fs.map(f=>f.removed),beforeP=prey.map(f=>f.dead),beforeC=m.coins.length;
  if(m.aliens.includes(a))m.tickBoardAlien(a);
  if(!m.paused)for(const shot of [...m.nativeGusShots])if(tickGusShot(shot))m.nativeGusShots.splice(m.nativeGusShots.indexOf(shot),1);
  const events=[];
  for(const [i,f] of fs.entries())if(f.removed&&!beforeF[i])events.push([1,i,0,0]);
  for(const [i,f] of prey.entries())if(f.dead&&!beforeP[i])events.push([2,i,0,0]);
  for(const coin of m.coins.slice(beforeC))events.push([3,coin.x,coin.y,4]);
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  console.log(JSON.stringify({case:id,tick:t+1,state:keys.map((k,i)=>i<14?a[k]:k==='foundFood'?+a.nativeGus[k]:a.nativeGus[k]),removed:+!m.aliens.includes(a),feedDelay:m.feedDelay,events,shots:m.nativeGusShots.map(s=>[s.x,s.y,s.age,s.alpha,s.type]),bubbles:m.nativeRuntime.bubbles.slice(c.cap).map(b=>[b.type,b.x,b.y,b.vy,b.shake]),seed,global,sounds:audio}));
 }
}
