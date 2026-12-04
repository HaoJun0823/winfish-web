// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativePetRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeFishPetInitialFields} from '../../dist/gameplay/NativeTank4Start.js';
import {initialPetMotion} from '../../dist/gameplay/NativeFishTypePet.js';
const names={3:'prego',13:'blip',16:'amp',17:'gash'},methods={3:'tickPrego',13:'tickBlip',16:'tickAmp',17:'tickGash'};
for(const [i,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 if(c.override!==null||c.targets.length||c.battleUntil||c.paused)continue;
 // Headless isolated pet fixture in the actual model; constructor prelude
 // belongs to the outer Board. Reset to explicit post-Board fixture inputs.
 const m=new Tank1Model(makeNativePetRandom(c.seed,c.globalSeed),4,[c.id],4),p=m[names[c.id]],r=makeNativePetRandom(c.seed,c.globalSeed);
 m.random=r;
 let seed=[],global=[];
 r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 const init=nativeFishPetInitialFields(r.native.global,c.id);
 Object.assign(p,{x:c.x,y:c.y,vx:init.vx,prev:init.prev,vy:-.5,speedMod:init.speedMod,turn:0,frame:0,age:0,nativeMotion:initialPetMotion(c.x,c.y,init.state)});
 m.drainEvents();
 const output=tick=>{
  const a=p.nativeMotion;
  const events=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name==='SONAR'?[1,0,0]:e.name==='EEL2'?[3,0,0]:[e.name,0,0]);
  console.log(JSON.stringify({case:i,tick,state:[p.x,p.y,a.xd,a.yd,p.vx,p.vy,p.prev,p.turn,p.frame,p.age,p.speedMod,a.state,a.direction,a.specialTimer,a.stateTimer,a.vxAbs,a.swim,
   c.id===3?p.birthTicks:c.id===16?p.chargeTicks:c.id===17?p.hungerTicks:0,c.id===3?p.birthInterval:c.id===16?p.chargeInterval:c.id===17?1570:0,
   c.id===17?p.eatTicks:0,c.id===16?p.pulse:0],seed,global,events,targets:[]}));
 };
 output(0);
 for(let tick=1;tick<=c.frames;tick++){
  seed=[];global=[];m.tickCount=200+tick;m[methods[c.id]](p);output(tick);
 }
}
