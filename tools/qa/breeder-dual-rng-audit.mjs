// SPDX-License-Identifier: AGPL-3.0-only
// Continuous actual Web Board / host audit from archived physical input.
// No adaptive player, no state injection, no native C++ Board claim.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {isDeepStrictEqual as equal} from 'node:util';
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=o=>hash(JSON.stringify(o));
const [parentArg,outArg,...files]=process.argv.slice(2);
assert.ok(parentArg&&outArg&&files.length,'Usage: breeder-dual-rng-audit.mjs <built-parent> <out> <trace.gz>...');
const candidate=resolve(fileURLToPath(new URL('../..',import.meta.url))),parent=resolve(parentArg),out=resolve(outArg);
mkdirSync(out);
const limit=436;
const importAt=(repo,f)=>import(pathToFileURL(join(repo,f)).href);
const stages={};
for(const [name,repo] of [['parent',parent],['candidate',candidate]]){
 const {Tank1Model,Breeder}=await importAt(repo,'dist/gameplay/Tank1Model.js');
 const {makeNativeCrownOrderRandom}=await importAt(repo,'dist/gameplay/NativeRandom.js');
 const {makePhysicalHost}=await importAt(repo,'tools/qa/native-physical-driver.mjs');
 const {makeCommandResources}=await importAt(repo,'tools/qa/native-command-resources.mjs');
 stages[name]={Tank1Model,Breeder,makeNativeCrownOrderRandom,makePhysicalHost,makeCommandResources};
}
const bf=f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,prevVX:f.prevVX,speedMod:f.speedMod,direction:f.direction,hunger:f.hunger,size:f.size,state:f.state,
 specialTimer:f.specialTimer,stateTimer:f.stateTimer,foodAte:f.foodAte,foodNeeded:f.foodNeeded,
 timesFed:f.timesFed,birthTicks:f.birthTicks,birthInterval:f.birthInterval,swimSpeed:f.swimSpeed,
 age:f.age,dead:f.dead,frame:f.frame,eat:f.eat,growth:f.growth});
const food=p=>({x:p.x,y:p.y,ix:Math.trunc(p.x),iy:Math.trunc(p.y),delay:p.delay,age:p.age,fade:p.fade,type:p.type,removed:p.removed});
const project=m=>({tick:m.tickCount,paused:m.paused,won:m.won,money:m.money,food:m.food.map(food),
 breeders:m.breeders.map(bf),fish:m.fish.map(f=>[f.x,f.y,f.hunger,f.size,f.age]),
 corpses:m.deadFish.map(d=>({x:d.x,y:d.y,mirror:d.mirror,age:d.age,species:d.species,size:d.size})),
 aliens:m.aliens.map(a=>a.constructor.name)});
function execute(api,t,boardSeed,globalSeed,order){
 let phase='construct',updates=0,draws=0,inputs=0,m=null;
 const rng=api.makeNativeCrownOrderRandom(boardSeed,globalSeed,order);
 const raw=[],events=[],rows=[],counts={seed:0,global:0};
 for(const stream of ['seed','global']){
  const r=rng.native[stream],pick=r.pick;
  let pending=null;
  r.trace=d=>{
   const event={stream,ordinal:counts[stream]++,phase,updates,tick:m?.tickCount??0,...d,
    bound:pending?.bound??null,value:null};
   raw.push(event);if(pending){assert.equal(pending.event,null);pending.event=event;}
  };
  r.pick=function(n,site){
   assert.equal(pending,null);const record=pending={bound:n,event:null};
   try{
    const v=pick.call(this,n,site);assert.ok(record.event);record.event.value=v;
    assert.equal(v,record.event.raw%n);return v;
   }finally{pending=null;}
  };
 }
 m=new api.Tank1Model(rng,t.spec.level,t.spec.pets,t.spec.tank);
 const initial={state:project(m),seedCalls:counts.seed,globalCalls:counts.global,rngHash:digest(rng.snapshotState())};
 const founder=m.breeders[0];
 const wrap=(key,fn)=>{
  const original=m[key];assert.equal(typeof original,'function',key);
  m[key]=function(...args){return fn(original.bind(this),args);};
 };
 wrap('nativeInputDrop',(orig,args)=>{
  const before=new Set(m.food),ok=orig(...args);
  const added=m.food.filter(p=>!before.has(p)).map(food);
  assert.equal(added.length,Number(ok));
  events.push({kind:'drop',phase,updates,tick:m.tickCount,args:args.slice(0,3),ok,added});return ok;
 });
 wrap('ate',(orig,args)=>{
  const [f,p]=args,before=f instanceof api.Breeder?bf(f):null;
  const result=orig(...args);
  if(before)events.push({kind:'meal',phase,updates,tick:m.tickCount,before,after:bf(f),food:food(p)});
  return result;
 });
 wrap('updateFish',(orig,args)=>{
  const [f]=args,observe=f instanceof api.Breeder;
  const before=observe?bf(f):null,countsBefore=observe?{...counts}:null;
  const result=orig(...args);
  if(observe)events.push({kind:'breeder-update',phase,updates,tick:m.tickCount,before,after:bf(f),
   seedCalls:counts.seed-countsBefore.seed,globalCalls:counts.global-countsBefore.global});
  return result;
 });
 phase='host';const resources=api.makeCommandResources();
 const host=api.makePhysicalHost(m,{resources,renderer:{width:640,height:480,render(){draws++;}}});
 const names={m:'pointermove',d:'pointerdown',u:'pointerup',c:'pointercancel'};
 try{
  rows.push({updates,draws,state:project(m)});
  for(const [op,x,y,b] of t.commands){
   if(updates>=limit)break;
   if(op==='t'){
    for(let i=0;i<x&&updates<limit;i++){
     phase='update';host.events.splice(0);updates++;host.tick();
     rows.push({updates,draws,state:project(m)});
    }
   }else if(op==='r'){phase='draw';host.game.DrawFrame();}
   else{assert.ok(names[op]);phase='input';inputs++;host.send(names[op],x,y,b);}
  }
 }finally{phase='close';host.close();resources.Dispose();}
 const meals=events.filter(e=>e.kind==='meal');
 const death=events.find(e=>e.kind==='breeder-update'&&e.after.dead&&!e.before.dead);
 const drops=events.filter(e=>e.kind==='drop'&&e.ok);
 return {spec:t.spec,boardSeed,globalSeed,order,initial,counts,updates,draws,inputs,raw,events,rows,
  firstMeal:meals[0]?.tick??null,firstDeath:death?.tick??null,firstDrop:drops[0]??null,
  final:project(m),founder:bf(founder),rngHash:digest(rng.snapshotState())};
}
const entries=[],comparisons=[];
for(const file of files){
 const bytes=readFileSync(file),t=JSON.parse(gunzipSync(bytes));
 assert.ok(t.spec.tank===4&&[3,4].includes(t.spec.level));
 // Identical archived physical tape for each independent seed pair/order.
 // The second global seed is fixed, not searched for good outcomes.
 for(const globalSeed of new Set([t.seed,2026]))for(const order of ['rtl','ltr']){
  const runs={};
  for(const [stage,api] of Object.entries(stages)){
   const r=execute(api,t,t.seed,globalSeed,order),name=basename(file,'.json.gz')+'-'+globalSeed+'-'+order+'-'+stage+'.json.gz';
   const payload=gzipSync(JSON.stringify(r)+'\n');writeFileSync(join(out,name),payload,{flag:'wx'});
   entries.push({stage,input:basename(file),inputSha256:hash(bytes),file:name,sha256:hash(payload),
    boardSeed:t.seed,globalSeed,order,initial:r.initial,counts:r.counts,updates:r.updates,draws:r.draws,
    inputs:r.inputs,firstMeal:r.firstMeal,firstDeath:r.firstDeath,firstDrop:r.firstDrop,final:r.final});
   runs[stage]=r;
  }
  const a=runs.parent,b=runs.candidate;
  assert.ok(equal(a.initial,b.initial),'Unexpected constructor change');
  const first=(x,y)=>{for(let i=0;i<Math.max(x.length,y.length);i++)if(!equal(x[i],y[i]))return {index:i,parent:x[i]??null,candidate:y[i]??null};return null;};
  const rowDiff=first(a.rows,b.rows),rngDiff=first(a.raw,b.raw),eventDiff=first(a.events,b.events);
  // Differences are reported, not hidden by substituting parent state.
  comparisons.push({input:basename(file),globalSeed,order,rowDiff,rngDiff,eventDiff,
   firstDeath:[a.firstDeath,b.firstDeath],firstMeal:[a.firstMeal,b.firstMeal],
   finalExact:equal(a.final,b.final),rngExact:a.rngHash===b.rngHash});
 }
}
const report={scope:'Actual fixed physical input Web prefix with synthetic command resources; no native Board execution, no pixel claim',
 limit,entries,comparisons};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({runs:entries.length,comparisons:comparisons.length,
 firstMealDifferences:comparisons.filter(r=>r.firstMeal[0]!==r.firstMeal[1]).length,
 stateDifferences:comparisons.filter(r=>r.rowDiff).length,rawDifferences:comparisons.filter(r=>r.rngDiff).length,
 totalRawDraws:entries.reduce((n,r)=>n+r.counts.seed+r.counts.global,0)},null,2));
