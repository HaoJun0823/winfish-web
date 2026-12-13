// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Oscar} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeUltraRandom} from '../../dist/gameplay/NativeRandom.js';
import {Gus,Sylv} from '../../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),order=process.argv[3];
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeUltraRandom(1,1,order),4,[],4),rng=makeNativeUltraRandom(c.seed,c.globalSeed,order);
 m.random=rng;let draws=[],seedDraws=[],events=[];
 rng.native.global.trace=d=>draws.push(d.raw);rng.native.seed.trace=d=>seedDraws.push(d.raw);
 let f;
 if(c.purchase){m.money=100000;m.ultraUnlocked=true;if(!m.buyUltra())throw Error('purchase failed');f=m.ultras[0];}
 else{f=m.createNativeUltra(c.x,c.y);m.ultras=[f];}
 if(c.override)Object.assign(f,c.override,{hungerWasVisible:!!c.override.hungerWasVisible});
 const prey=c.prey.map(([x,y,size])=>Object.assign(new Oscar(x,y,()=>0,true),{size:0}));m.oscars=prey.slice();
 m.aliens=c.battle===1?[new Gus(100,100,1)]:c.battle===2?[new Bilaterus(100,100,1)]:c.battle===3?[new Sylv(100,100,1)]:[];
 m.nativeRuntime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 m.shots=Array.from({length:c.otherShots},()=>({x:0,y:0,age:0,hit:false}));
 const rs=m.runtimeSound;m.runtimeSound=function(kind,...args){if(kind==='chomp')events.push([1,0,0,0]);return rs.call(this,kind,...args);};
 const die=m.die;m.die=function(v){events.push([6,Math.trunc(v.x),Math.trunc(v.y),0]);return die.call(this,v);};
 const splice=m.oscars.splice;m.oscars.splice=function(i,n,...args){if(n===1)events.push([2,prey.indexOf(this[i]),0,0]);return splice.call(this,i,n,...args);};
 const push=m.coins.push;m.coins.push=function(...coins){for(const c of coins)events.push([5,c.x,c.y,7]);return push.apply(this,coins);};
 const output=(tick,before)=>console.log(JSON.stringify({case:id,tick,state:[Math.trunc(f.x),Math.trunc(f.y),f.x,f.y,f.vx,f.vy,f.prevVX,f.speedMod,f.hunger,6,f.foodAte,f.foodNeeded,f.coinTicks,f.coinInterval,f.state,f.direction,f.specialTimer,f.stateTimer,f.nativeGuppyRate,f.swim,f.frame,f.turn,f.eat,f.growth,f.bought,f.age,f.speedyTimer,f.hungerFade,+f.hungerWasVisible,+f.dead],draws,seedDraws,events,prey:prey.map(p=>+p.dead),bubbles:m.nativeRuntime.bubbles.slice(before).map(b=>[b.type,b.x,b.y,b.vy]),shots:m.nativeOscarShots.map(s=>[s.x,s.y,s.age,s.alpha])}));
 output(0,c.cap);
 for(let tick=1;tick<=c.frames&&!f.dead;tick++){
  draws=[];seedDraws=[];events=[];m.tickCount=tick;m.paused=c.paused&&tick%11===0;
  const before=m.nativeRuntime.bubbles.length;m.updateFish(f);
  // Fixture updates exactly the mapped shot subset; full live scheduling
  // is exercised by separate actual tick/round-trip regressions.
  if(!m.paused)m.nativeOscarShots=m.nativeOscarShots.filter(s=>++s.age<=10);
  output(tick,before);
 }
}
