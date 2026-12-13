// SPDX-License-Identifier: AGPL-3.0-only
// Sensitivity analysis, not a choice of the unknown constructor mode.
// Modify only newly created Zorf pellets at their actual drop callback.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Tank1Model,makeRunRandom,captureRun} from '../../dist/index.js';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/food-launch-policy-audit.mjs <new-output>');
mkdirSync(out);
const hash=b=>createHash('sha256').update(b).digest('hex');
function observe(seed,pets,policy){
 const m=new Tank1Model(makeRunRandom(seed),3,pets,4,0,false,Array.from({length:24},(_,i)=>i),4,'adventure');
 const initial=hash(JSON.stringify(captureRun(m))),mother=m.breeders[0],z=m.zorf,original=z.tick;
 const rows=[],drops=[],meals=[],ids=new Map();let tick=0,lastFed=mother.timesFed;
 z.tick=function(rand,hungry,battle,drop,classic){
  return original.call(this,rand,hungry,battle,(...args)=>{
   const old=new Set(m.food),rng=m.random.snapshotState();
   drop(...args);
   const made=m.food.filter(f=>!old.has(f));assert.equal(made.length,1);
   const f=made[0],post=m.random.snapshotState(),direction=args[2]<0?1:2;
   if(policy!=='legacy')f.configureReferenceLaunch(direction,policy==='zero'?0:policy==='direction'?direction:3-direction);
   assert.equal(m.random.snapshotState(),post,'mode selection must not consume RNG');
   ids.set(f,drops.length);
   drops.push({tick,id:ids.get(f),x:f.x,y:f.y,vx:f.vx,delay:f.delay,frameDelay:f.frameDelay,launch:f.nativeLaunch?{...f.nativeLaunch}:null,rngBefore:rng,rngAfter:post});
  },classic);
 };
 while(tick<1200&&!m.paused&&!m.won){
  tick++;m.tick();
  if(mother.timesFed!==lastFed){meals.push({tick,count:mother.timesFed-lastFed,hunger:mother.hunger});lastFed=mother.timesFed;}
  rows.push({tick,mother:[mother.x,mother.y,mother.hunger,mother.timesFed,mother.dead],
   zorf:[z.x,z.y,z.foodTicks],brinkley:m.brinkley?[m.brinkley.x,m.brinkley.y,m.brinkley.chew,m.brinkley.fed]:null,
   food:m.food.filter(f=>ids.has(f)).map(f=>({id:ids.get(f),x:f.x,y:f.y,vx:f.vx,delay:f.delay,fade:f.fade,launch:f.nativeLaunch?{...f.nativeLaunch}:null})),
   rng:m.random.snapshotState()});
 }
 return {seed,pets,policy,initial,ticks:tick,alive:!mother.dead&&m.breeders.includes(mother),drops,meals,rows};
}
const cases=[];
for(const seed of [17,101,2026,65537])for(const pets of [[4],[4,20]]){
 let initial;
 for(const policy of ['legacy','zero','direction','opposite']){
  const a=observe(seed,pets,policy),b=observe(seed,pets,policy);assert.deepEqual(a,b);
  if(initial===undefined)initial=a.initial;else assert.equal(a.initial,initial);
  const trace=`${seed}-${pets.join('-')}-${policy}.json.gz`,raw=JSON.stringify(a)+'\n';
  writeFileSync(join(out,trace),gzipSync(raw));
  cases.push({seed,pets,policy,initial,ticks:a.ticks,alive:a.alive,drops:a.drops.length,meals:a.meals.reduce((n,m)=>n+m.count,0),trace,sha256:hash(raw)});
 }
}
const summary=['legacy','zero','direction','opposite'].map(policy=>{
 const c=cases.filter(t=>t.policy===policy);
 return {policy,cases:c.length,survived:c.filter(t=>t.alive).length,steps:c.reduce((n,t)=>n+t.ticks,0),drops:c.reduce((n,t)=>n+t.drops,0),meals:c.reduce((n,t)=>n+t.meals,0)};
});
writeFileSync(join(out,'report.json'),JSON.stringify({scope:'Explicit Web launch hypotheses only. Same natural initialization, no player input, no hunger tuning, no native constructor evidence. No winning-policy selection.',runs:cases.length*2,summary,cases},null,2)+'\n');
console.table(summary);
