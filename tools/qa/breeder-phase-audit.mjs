// SPDX-License-Identifier: AGPL-3.0-only
// Historical WEB execution audit, not a native C++ oracle. Compare adaptive
// player and frozen attempted-click tapes across separately built revisions.
// All game state transitions use that revision's actual compiled model.
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {isDeepStrictEqual as equal} from 'node:util';
import {feedingPolicies,diagnosticFeedingPoint} from '../bonus-adventure-replay.mjs';
import {singleBreederFoodPlacement,traceFirstMeal} from '../trace-breeder-first-meal.mjs';

const seeds=[17,101,2026,65537],policies=['legacy','above'];
const hash=b=>createHash('sha256').update(b).digest('hex');
const coords=o=>({x:o.x,y:o.y,ix:Math.trunc(o.x),iy:Math.trunc(o.y)});
const fish=f=>({...coords(f),vx:f.vx,vy:f.vy,hunger:f.hunger,age:f.age,
 timesFed:f.timesFed,size:f.size,specialTimer:f.specialTimer,stateTimer:f.stateTimer,
 state:f.state,speedMod:f.speedMod,prevVX:f.prevVX,foodNeeded:f.foodNeeded,
 foodAte:f.foodAte,eat:f.eat,bought:f.bought,birthTicks:f.birthTicks,
 birthInterval:f.birthInterval,swimSpeed:f.swimSpeed??null,dead:f.dead});
const row=(m,i)=>({i,tick:m.tickCount,money:m.money,foodLimit:m.foodLimit,
 food:m.food.map(p=>({x:p.x,y:p.y,delay:p.delay,age:p.age,removed:p.removed})),
 breeders:m.breeders.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,hunger:f.hunger,eat:f.eat,
 bought:f.bought,timesFed:f.timesFed,size:f.size})),fish:m.fish.length,
 aliens:m.aliens.map(a=>a.constructor.name)});

export function validateClickTape(tape,limit=408){
 if(!Array.isArray(tape))throw Error('Expected an attempted-click tape');
 let last=-1;
 return tape.map(a=>{
  if(!a||!Number.isInteger(a.tick)||a.tick<=last||a.tick<0||a.tick>=limit||
     !Number.isFinite(a.x)||!Number.isFinite(a.y)||a.x<31||a.x>586||a.y<61||a.y>399)
   throw Error('Invalid or non-increasing first-meal click tape');
  last=a.tick;return {tick:a.tick,x:a.x,y:a.y};
 });
}

export async function tracePhase(directory,{seed=2026,policy='legacy',limit=408,tape=null,probe=null}={}){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||
    !Number.isInteger(limit)||limit<1||limit>10000||!Object.hasOwn(feedingPolicies,policy))
  throw Error('Invalid first-meal audit options');
 const frozen=tape===null?null:validateClickTape(tape,limit);
 // Import the revision's model directly. The original trace imports its
 // public index; parity against the original trace is checked by audit().
 const {Tank1Model,Breeder}=await import(pathToFileURL(resolve(directory,'dist/gameplay/Tank1Model.js')).href);
 let state=seed>>>0,phase='construct',tick=0,raw=[];
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;
  raw.push({phase,tick,state});return state/4294967296;};
 // LCG sequence is identical to the unchanged historical driver.
 const m=new Tank1Model(random,3,[3,13,16],4);
 const constructed={breeder:fish(m.breeders[0]),rngCalls:raw.length,rngState:state};
 // The sensitivity observer is QA-only. It records the original
 // constructor before applying explicitly labelled interventions.
 if(probe){
  if(frozen===null)throw Error('Sensitivity probe requires a frozen attempted-click tape');
  if(!['food-first','breeder-first'].includes(probe.order)||
     !['default',0,1,2].includes(probe.launch))throw Error('Invalid sensitivity probe');
  if(probe.initial){
   const allowed=['x','y','vx','vy','hunger','age','timesFed','size','specialTimer','stateTimer','state','speedMod','prevVX','foodNeeded','foodAte','eat','bought','birthTicks','birthInterval','swimSpeed','dead'];
   for(const key of allowed){
    const value=probe.initial[key];
    if(key==='swimSpeed'&&value===null){m.breeders[0].swimSpeed=undefined;continue;}
    if(key==='dead'?typeof value!=='boolean':!Number.isFinite(value))throw Error('Invalid sensitivity constructor field '+key);
    m.breeders[0][key]=value;
   }
  }
  if(probe.rngState!==null){
   if(!Number.isInteger(probe.rngState)||probe.rngState<0||probe.rngState>0xffffffff)throw Error('Invalid sensitivity cursor');
   state=probe.rngState>>>0;
  }
 }
 const initial={breeder:fish(m.breeders[0]),rngCalls:raw.length,rngState:state};
 const ids=new Map(),id=p=>{if(!ids.has(p))ids.set(p,ids.size+1);return ids.get(p);};
 const pellet=p=>({id:id(p),...coords(p),age:p.age,delay:p.delay,fade:p.fade,
  removed:p.removed,pickedUp:p.pickedUp,snot:p.snot,type:p.type});
 const active=()=>m.food.map(pellet);
 const events=[],attempts=[],drops=[],rows=[];
 let eventTick=0,firstMealTick=null,cursor=0,stop='limit';
 const trace=(kind,data)=>events.push({kind,tick:eventTick,...data});
 // Instrument this model instance and each accepted pellet only. No
 // prototype mutation, RNG draws, game-state writes or added updates.
 function observeFood(p){
  id(p);
  const fn=p.tick;
  p.tick=function(...args){
   const before=pellet(this),result=fn.apply(this,args);
   trace('food-update',{before,after:pellet(this)});return result;
  };
 }
 const oldUpdate=m.updateFish,oldAte=m.ate;
 const deferred=[];
 let flushSensitivityFood=()=>{};
 if(probe?.order==='breeder-first'){
  const oldFood=m.tickBoardFood;
  if(typeof oldFood!=='function')throw Error('Sensitivity order requires current model adapter');
  m.tickBoardFood=function(p){deferred.push(p);};
  // Flush once, after the initial mother's actual update callback.
  // The prefix stops before a second mother or offspring can be active.
  flushSensitivityFood=()=>{
   for(const p of deferred.splice(0))oldFood.call(m,p);
  };
 }
 if(typeof oldUpdate!=='function'||typeof oldAte!=='function'||!m.breeders[0])
  throw Error('Unsupported compiled model audit interface');
 m.updateFish=function(f,...args){
  if(!(f instanceof Breeder))return oldUpdate.call(this,f,...args);
  const before=fish(f);
  trace('breeder-begin',{fish:before,food:active()});
  const result=oldUpdate.call(this,f,...args);
  trace('breeder-end',{fish:fish(f),food:active()});
  if(probe?.order==='breeder-first')flushSensitivityFood();return result;
 };
 m.ate=function(f,p,...args){
  const before=fish(f),food=pellet(p);
  const result=oldAte.call(this,f,p,...args);
  if(f instanceof Breeder)trace('meal',{before,after:fish(f),food,removed:p.removed});
  return result;
 };
 // Deliberately retain the original diagnostic's stop conditions. Fixed
 // tapes do not alter the model when a click is refused or a run ends.
 for(let i=0;i<=limit;i++){
  const a=m.breeders[0];
  rows.push(row(m,i));
  if(firstMealTick===null&&a?.timesFed)firstMealTick=m.tickCount;
  if(i===limit){stop='limit';break;}
  if(!a||m.paused||m.won||m.alien||m.missiles.length){stop='model-boundary';break;}
  m.drainEvents();
  if(m.fish.length||m.breeders.length!==1||m.breederUnlocked||m.oscarUnlocked){stop='prefix-boundary';break;}
  tick=m.tickCount;eventTick=tick;phase='input';
  let click=null;
  if(frozen!==null){
   if(frozen[cursor]?.tick<tick)throw Error('Missed frozen click before model stop');
   if(frozen[cursor]?.tick===tick){const {x,y}=frozen[cursor++];click={x,y};}
  }else if(m.food.length<m.foodLimit&&a.hunger<feedingPolicies[policy].threshold)
   click=diagnosticFeedingPoint(a,policy);
  if(click){
   const {x,y}=click,{widget,...reference}=singleBreederFoodPlacement(x,y,a);
   const before=new Set(m.food);
   const accepted=m.dropFood(x,y);
   const added=m.food.filter(p=>!before.has(p));
   if(accepted!==true&&accepted!==false||added.length!==Number(accepted))
    throw Error('Unexpected first-meal drop result');
   const actual=accepted?{x:added[0].x,y:added[0].y,delay:added[0].delay}:null;
   attempts.push({tick,x,y,accepted,widget,reference,actual,breeder:fish(a)});
   if(accepted){
    if(probe&&probe.launch!=='default')added[0].configureReferenceLaunch(0,probe.launch);
    observeFood(added[0]);
    drops.push({tick,click:{x,y},nativeReference:reference,referenceWidget:widget,actual});
   }
  }
  phase='update';tick=m.tickCount+1;eventTick=tick;
  trace('board-begin',{food:active()});
  m.tick();
  if(deferred.length)throw Error('Sensitivity probe left food updates queued');
  trace('board-end',{food:active()});
 }
 const projection={firstMealTick,lastTick:m.tickCount,survivingBreeders:m.breeders.length,drops,rows};
 return {seed,policy,initial,projection,attempts,events,raw,stop,
  unusedClicks:frozen===null?[]:frozen.slice(cursor),...(probe?{sensitivity:{constructed,order:probe.order,launch:probe.launch,initialOverride:probe.initial!==null,rngOverride:probe.rngState!==null}}:{})};
}

export function attemptedTape(run){return run.attempts.map(({tick,x,y})=>({tick,x,y}));}

// Actual call order, not an inference from frame snapshots. A Food update
// occurring after the first Breeder begin in the same tick is a violation.
export function summarizePhase(r){
 const byTick=new Map();
 for(const event of r.events){
  if(!byTick.has(event.tick))byTick.set(event.tick,[]);
  byTick.get(event.tick).push(event);
 }
 const violations=[],duplicateFoodUpdates=[],duplicateMeals=[],missingFoodUpdates=[],unexpectedFoodUpdates=[],seenMeals=new Set();
 let foodUpdates=0,breederUpdates=0,meals=0,firstEligibility=null,firstDropId=null;
 for(const [tick,events] of byTick){
  let seenBreeder=false;
  const foodIds=new Set();
  const start=events.find(e=>e.kind==='board-begin');
  if(!start||events.filter(e=>e.kind==='board-begin').length!==1||events.filter(e=>e.kind==='board-end').length!==1)
   throw Error(`Invalid Board phase boundaries at tick ${tick}`);
  const expectedIds=new Set(start.food.filter(p=>!p.removed).map(p=>p.id));
  for(const e of events){
   if(e.kind==='food-update'){
    foodUpdates++;
    if(seenBreeder)violations.push({tick,id:e.before.id});
    if(foodIds.has(e.before.id))duplicateFoodUpdates.push({tick,id:e.before.id});
    foodIds.add(e.before.id);
    if(!expectedIds.has(e.before.id))unexpectedFoodUpdates.push({tick,id:e.before.id});
    if(firstDropId===null)firstDropId=e.before.id;
    if(e.before.id===firstDropId&&firstEligibility===null&&e.after.delay===0&&!e.after.removed){
     firstEligibility={tick,food:e.after};
    }
   }else if(e.kind==='breeder-begin'){
    seenBreeder=true;breederUpdates++;
    if(firstEligibility?.tick===tick&&!firstEligibility.breeder){
     const b=e.fish,p=firstEligibility.food;
     const cx=Math.trunc(b.x+40),cy=Math.trunc(b.y+35);
     firstEligibility.breeder=b;
     // The migrated kernel's contact test, not a claimed stable/native
     // contact rule. The actual meal callback is recorded separately.
     firstEligibility.candidateContact={cx,cy,dx:cx-p.ix,dy:cy-p.iy,
      inside:cx-p.ix>0&&cx-p.ix<40&&cy-p.iy>0&&cy-p.iy<35};
    }
   }else if(e.kind==='meal'){
    meals++;
    if(seenMeals.has(e.food.id))duplicateMeals.push({tick,id:e.food.id});
    seenMeals.add(e.food.id);
   }
  }
  for(const id of expectedIds)if(!foodIds.has(id))missingFoodUpdates.push({tick,id});
 }
 const accepted=r.attempts.filter(a=>a.accepted);
 const placementMismatches=accepted.filter(a=>!equal(a.reference,{...a.actual,allowed:true}));
 return {firstMealTick:r.projection.firstMealTick,lastTick:r.projection.lastTick,
  attempts:r.attempts.length,accepted:accepted.length,rejected:r.attempts.length-accepted.length,
  firstDrop:accepted[0]??null,initial:r.initial,firstEligibility,
  foodUpdates,breederUpdates,meals,violations,duplicateFoodUpdates,duplicateMeals,
  missingFoodUpdates,unexpectedFoodUpdates,placementMismatches,unusedClicks:r.unusedClicks.length};
}

function changed(a,b){
 const keys=new Set([...Object.keys(a??{}),...Object.keys(b??{})]);
 return [...keys].filter(k=>!equal(a?.[k],b?.[k])).map(k=>({field:k,before:a?.[k]??null,after:b?.[k]??null}));
}
export function firstDivergence(a,b){
 const initial=changed(a.initial.breeder,b.initial.breeder);
 const ar=a.projection.rows,br=b.projection.rows;
 let rowDiff=null;
 for(let i=0;i<Math.min(ar.length,br.length);i++)if(!equal(ar[i],br[i])){
  rowDiff={tick:ar[i].tick,fields:changed(ar[i],br[i])};break;
 }
 if(!rowDiff&&ar.length!==br.length)rowDiff={tick:Math.min(ar.length,br.length),lengths:[ar.length,br.length]};
 let rawDiff=null;
 for(let i=0;i<Math.max(a.raw.length,b.raw.length);i++)if(!equal(a.raw[i],b.raw[i])){
  rawDiff={index:i,before:a.raw[i]??null,after:b.raw[i]??null};break;
 }
 return {initial,initialRngCalls:[a.initial.rngCalls,b.initial.rngCalls],rowDiff,rawDiff};
}

export async function audit(stages,out){
 mkdirSync(out,{recursive:false});
 const entries=[],comparisons=[];
 const names=Object.keys(stages);
 if(names.join(',')!=='stable,breeder,coupled,current')throw Error('Expected four ordered stages');
 function save(name,r,meta){
  const bytes=gzipSync(JSON.stringify(r)+'\n');
  writeFileSync(join(out,name+'.json.gz'),bytes,{flag:'wx'});
  entries.push({...meta,...summarizePhase(r),file:name+'.json.gz',sha256:hash(bytes)});
 }
 for(const seed of seeds)for(const policy of policies){
  const adaptive={};
  for(const stage of names){
   const r=await tracePhase(stages[stage],{seed,policy});
   const original=await traceFirstMeal(stages[stage],408,{seed,feedingPolicy:policy});
   const parity=equal(r.projection,original);
   if(!parity)throw Error(`Observer changed historical driver projection ${stage}/${seed}/${policy}`);
   adaptive[stage]=r;
   save(`${seed}-${policy}-${stage}-adaptive`,r,{stage,seed,policy,mode:'adaptive',parity});
  }
  // Replay every attempted click, including refused inputs, not just the
  // clicks that created pellets. No target tracking or policy recalculation.
  for(const source of ['stable','current']){
   const tape=attemptedTape(adaptive[source]);
   for(const stage of names){
    const r=await tracePhase(stages[stage],{seed,policy,tape});
    const self=stage===source?equal(r,adaptive[source]):null;
    if(self===false)throw Error(`Frozen self-replay mismatch ${stage}/${seed}/${policy}`);
    save(`${seed}-${policy}-${stage}-fixed-${source}`,r,{stage,seed,policy,mode:`fixed-${source}`,self});
   }
  }
  for(let i=1;i<names.length;i++){
   const from=names[i-1],to=names[i];
   comparisons.push({seed,policy,from,to,...firstDivergence(adaptive[from],adaptive[to])});
  }
 }
 const current=entries.filter(e=>e.stage==='current');
 const historical=entries.filter(e=>e.stage==='current'&&e.mode==='adaptive'&&e.seed===2026);
 const checks={
  driverParity:entries.filter(e=>e.mode==='adaptive'&&e.parity).length,
  frozenSelf:entries.filter(e=>e.self===true).length,
  currentOrder:current.every(e=>!e.violations.length),
  currentNoDuplicates:current.every(e=>!e.duplicateFoodUpdates.length&&!e.duplicateMeals.length),
  currentFoodCoverage:current.every(e=>!e.missingFoodUpdates.length&&!e.unexpectedFoodUpdates.length),
  currentPlacement:current.every(e=>!e.placementMismatches.length)
 };
 const diagnosticPassed=checks.driverParity===32&&checks.frozenSelf===16&&
  checks.currentOrder&&checks.currentNoDuplicates&&checks.currentFoodCoverage&&checks.currentPlacement;
 const historicalGates=[['legacy',66],['above',9]].map(([policy,expected])=>{
  const e=historical.find(e=>e.policy===policy);
  return {policy,expected,actual:e.firstMealTick,lastTick:e.lastTick,passed:e.firstMealTick===expected&&e.lastTick===201};
 });
 const report={scope:'Historical Web model only; raw LCG and actual callbacks, no independent native Board',
  diagnosticPassed,historicalGates,checks,entries,comparisons};
 writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [out,stable,breeder,coupled,current=fileURLToPath(new URL('../..',import.meta.url)),...extra]=process.argv.slice(2);
 if(!out||!stable||!breeder||!coupled||extra.length)
  throw Error('Usage: node tools/qa/breeder-phase-audit.mjs OUT STABLE BREEDER COUPLED [CURRENT]');
 const report=await audit({stable,breeder,coupled,current},resolve(out));
 console.log(JSON.stringify({scope:report.scope,checks:report.checks,diagnosticPassed:report.diagnosticPassed,
  historicalGates:report.historicalGates,entries:report.entries.length,comparisons:report.comparisons.length},null,2));
 // Keep historic incompatibility visible; diagnostic errors are distinct.
 process.exitCode=!report.diagnosticPassed?2:report.historicalGates.every(g=>g.passed)?0:1;
}
