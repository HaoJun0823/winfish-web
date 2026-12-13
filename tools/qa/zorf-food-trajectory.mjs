// SPDX-License-Identifier: AGPL-3.0-only
// Observational Web audit; no forced input, no native execution claim.
// Hook only existing callbacks and keep original arguments and returns.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const [parent,current,out]=process.argv.slice(2);
if(!parent||!current||!out)throw new Error('Usage: node tools/qa/zorf-food-trajectory.mjs <built-parent> <built-current> <new-directory>');
const {mkdirSync}=await import('node:fs');mkdirSync(out);
const hash=b=>createHash('sha256').update(b).digest('hex');
async function observe(repo,seed,pets,instrument=true){
 const {Tank1Model,makeRunRandom,captureRun}=await import(pathToFileURL(join(resolve(repo),'dist/index.js')));
 const m=new Tank1Model(makeRunRandom(seed),3,pets,4,0,false,Array.from({length:24},(_,i)=>i),4,'adventure');
 const mother=m.breeders[0],ids=new Map(),foods=[],rows=[];
 let step=0,row=null;
 const bstate=()=>({x:mother.x,y:mother.y,vx:mother.vx,vy:mother.vy,hunger:mother.hunger,size:mother.size,
  fed:mother.timesFed,dead:mother.dead,special:mother.specialTimer,state:mother.state});
 const zstate=()=>({x:m.zorf.x,y:m.zorf.y,vx:m.zorf.vx,vy:m.zorf.vy,age:m.zorf.age,foodTicks:m.zorf.foodTicks,
  parity:m.zorf.brinkleyParity??null,motion:m.zorf.nativeMotion?{...m.zorf.nativeMotion}:null});
 const brinkstate=()=>m.brinkley?{x:m.brinkley.x,y:m.brinkley.y,vx:m.brinkley.vx,vy:m.brinkley.vy,
  age:m.brinkley.age,fed:m.brinkley.fed,chew:m.brinkley.chew,frame:m.brinkley.frame,turn:m.brinkley.turn,
  motion:m.brinkley.nativeMotion?{...m.brinkley.nativeMotion}:null}:null;
 const fstate=f=>({id:ids.get(f)??null,x:f.x,y:f.y,vx:f.vx,age:f.age,delay:f.delay,fade:f.fade,removed:f.removed});
 const wrap=(obj,key,fn)=>{if(!instrument)return;
  const old=obj[key];assert.equal(typeof old,'function',key);
  obj[key]=function(...args){return fn(old.bind(this),args);};
 };
 const terminal=(f,reason)=>{
  const id=ids.get(f);if(id===undefined)return;
  const q=foods[id];if(!q.terminal)q.terminal={step,reason,...fstate(f)};
 };
 wrap(m.zorf,'tick',(orig,args)=>{
  const before=new Set(m.food),z=zstate(),calls=[];
  const actualDrop=args[3];args[3]=(...a)=>{calls.push(a);return actualDrop(...a);};
  const ret=orig(...args);
  for(const f of m.food)if(!before.has(f)){
   const id=foods.length;ids.set(f,id);
   foods.push({id,createdAt:step,initial:fstate(f),terminal:null,nearest:null,eligibleContactChecks:0});
   row.drops.push({food:fstate(f),before:z,after:zstate(),args:calls});
  }
  assert.equal(row.drops.length,calls.length);
  return ret;
 });
 wrap(m,'tickBoardFood',(orig,args)=>{
  const f=args[0],before=fstate(f),ret=orig(...args);
  if(ids.has(f)){
   row.foodUpdates.push({before,after:fstate(f)});
   if(!before.removed&&f.removed)terminal(f,'expired-in-food-update');
  }
  return ret;
 });
 wrap(m,'updateFish',(orig,args)=>{
  if(args[0]!==mother)return orig(...args);
  const before=bstate();
  for(const f of m.food){
   if(!ids.has(f)||f.removed||f.pickedUp||f.delay!==0||mother.hunger>=501)continue;
   // Reconstruct the actual strict rectangle input before the callback.
   // Geometric observation only: hunger gate, starvation, invasion and
   // kernel iteration can still prevent a meal.
   const x=Math.trunc(mother.x+40)-Math.trunc(f.x),y=Math.trunc(mother.y+35)-Math.trunc(f.y);
   const missX=Math.max(1-x,x-39,0),missY=Math.max(1-y,y-34,0);
   const metric=missX*missX+missY*missY,q=foods[ids.get(f)];
   if(q.nearest===null||metric<q.nearest.metric)q.nearest={step,dx:x,dy:y,metric,hunger:mother.hunger};
   if(metric===0)q.eligibleContactChecks++;
  }
  const ret=orig(...args);row.motherUpdate={before,after:bstate()};return ret;
 });
 wrap(m,'ate',(orig,args)=>{
  const [fish,f]=args,ret=orig(...args);
  if(ids.has(f))terminal(f,fish===mother?'mother-meal':'other-fish-meal');
  return ret;
 });
 if(m.brinkley)wrap(m.brinkley,'tick',(orig,args)=>{
  const before=brinkstate(),live=m.food.filter(f=>ids.has(f)&&!f.removed),ret=orig(...args);
  const after=brinkstate();
  for(const f of live)if(f.removed){terminal(f,'brinkley-meal');row.brinkleyMeals.push(fstate(f));}
  row.brinkleyUpdate={before,after,battle:args[1]};
  return ret;
 });
 const initial={rng:m.random.snapshotState(),mother:bstate(),zorf:zstate(),brinkley:brinkstate(),money:m.money};
 while(step<1200&&!m.paused&&!m.won){
  step++;row={step,drops:[],foodUpdates:[],motherUpdate:null,brinkleyMeals:[],brinkleyUpdate:null};
  m.tick();row.end={mother:bstate(),zorf:zstate(),food:m.food.filter(f=>ids.has(f)).map(fstate)};
  rows.push(row);
 }
 for(const [f,id] of ids)if(!foods[id].terminal)terminal(f,m.food.includes(f)&&!f.removed?'still-active-at-end':'unclassified-removal');
 assert.ok(foods.every(f=>f.terminal&&f.terminal.reason!=='unclassified-removal'),'unclassified food lifecycle');
 return {initial,rows,foods,terminal:{step,mother:bstate(),zorf:zstate(),brinkley:brinkstate(),rng:m.random.snapshotState(),money:m.money,paused:m.paused,won:m.won,checkpointSha256:m.won||m.trialFinished||m.waiting==='gameover'?null:hash(JSON.stringify(captureRun(m)))}};
}
const reports=[];
for(const seed of [17,2026])for(const pets of [[4],[4,20]])for(const [version,repo] of [['parent',parent],['candidate',current]]){
 const a=await observe(repo,seed,pets),b=await observe(repo,seed,pets);
 assert.deepEqual(a,b,'repeat divergence');
 const bare=await observe(repo,seed,pets,false);
 assert.deepEqual(a.initial,bare.initial,'observer changed initial state');
 assert.deepEqual(a.terminal,bare.terminal,'observer changed terminal state');
 const raw=Buffer.from(JSON.stringify(a)+'\n');
 const name=`${version}-${seed}-${pets.join('-')}.json.gz`;
 writeFileSync(join(out,name),gzipSync(raw),{flag:'wx'});
 const counts={};for(const f of a.foods)counts[f.terminal.reason]=(counts[f.terminal.reason]??0)+1;
 const mealUpdates=a.rows.filter(r=>r.brinkleyUpdate&&r.brinkleyUpdate.after.fed>r.brinkleyUpdate.before.fed);
 const gaps=mealUpdates.slice(1).map((r,i)=>r.step-mealUpdates[i].step);
 const cooldown={mealSteps:mealUpdates.map(r=>r.step),minimumGap:gaps.length?Math.min(...gaps):null,
  shortGaps:gaps.filter(n=>n<45).length,
  mealsWhileCooling:mealUpdates.filter(r=>r.brinkleyUpdate.before.chew>1).length,
  mealsInBattle:mealUpdates.filter(r=>r.brinkleyUpdate.battle).length};

 reports.push({seed,pets,version,trace:name,sha256:hash(raw),steps:a.rows.length,drops:a.foods.length,
  motherAlive:!a.terminal.mother.dead,repeatExact:true,uninstrumentedTerminalExact:true,counts,cooldown,foods:a.foods});
}
const report={scope:'Actual Web callback observation. Geometric contact is only an observation, not an independent native oracle.',reports};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(reports.map(({foods,...r})=>r),null,2));
