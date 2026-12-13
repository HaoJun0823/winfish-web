// SPDX-License-Identifier: AGPL-3.0-only
// Counterfactual QA, not a native oracle or production parameter search.
// Every cell executes the actual compiled current Board on a frozen
// attempted-click tape. Stable initialization and cursor transplantation,
// deferred Food callbacks, explicit launch modes are labelled interventions.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import {tracePhase,attemptedTape,summarizePhase} from './breeder-phase-audit.mjs';
import {traceFirstMeal} from '../trace-breeder-first-meal.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const json=o=>JSON.stringify(o)+'\n';
export const axes={initial:['current','stable'],cursor:['current','stable'],
 order:['food-first','breeder-first'],launch:['default',0,1,2]};
export function sensitivityCells(){
 return axes.initial.flatMap(initial=>axes.cursor.flatMap(cursor=>axes.order.flatMap(order=>
  axes.launch.map(launch=>({initial,cursor,order,launch})))));
}
// Read actual pre-update observations, without writing model state.
 // In this single-Breeder, pre-invasion prefix, hunger is decremented
 // before the kernel runs. The first eligible strict contact is enough
 // to explain whether the first meal should occur, not subsequent meals.
export function firstContact(r){
 let eligible=0,first=null,closest=null,contact=null;
 for(const e of r.events){
  if(e.kind==='meal')break;
  if(e.kind!=='breeder-begin'||e.fish.dead||e.fish.hunger<=1||e.fish.hunger>500)continue;
  const cx=Math.trunc(e.fish.x+40),cy=Math.trunc(e.fish.y+35);
  for(const p of e.food){
   if(p.removed||p.pickedUp||p.snot||p.delay!==0)continue;
   const dx=cx-p.ix,dy=cy-p.iy;
   // Integer steps needed to enter the strict rectangle, not Euclidean
   // distance to the pellet center. Both axes must be inside.
   const gapX=Math.max(1-dx,dx-39,0),gapY=Math.max(1-dy,dy-34,0);
   const obs={tick:e.tick,id:p.id,cx,cy,px:p.ix,py:p.iy,dx,dy,gapX,gapY,gap:gapX+gapY};
   eligible++;first??=obs;
   if(closest===null||obs.gap<closest.gap)closest=obs;
   if(obs.gap===0){contact??=obs;}
  }
 }
 return {eligible,first,closest,contact,firstContactTick:contact?.tick??null};
}
export function pairedEffects(cells){
 const key=c=>JSON.stringify(['seed','policy','tapeSource',...Object.keys(axes)].map(k=>c[k]));
 const seen=new Set(),groups=new Map();
 for(const c of cells){
  assert.ok(Object.entries(axes).every(([k,v])=>v.includes(c[k])),'Invalid sensitivity axis');
  assert.ok(!seen.has(key(c)),'Duplicate sensitivity cell');seen.add(key(c));
  const group=JSON.stringify([c.seed,c.policy,c.tapeSource]);groups.set(group,(groups.get(group)??0)+1);
 }
 assert.ok(groups.size>0&&[...groups.values()].every(n=>n===sensitivityCells().length),'Incomplete crossed sensitivity matrix');
 const result={};
 for(const [axis,levels] of Object.entries(axes)){
  const comparisons=[];
  for(const from of levels)for(const to of levels){
   if(levels.indexOf(from)>=levels.indexOf(to))continue;
   let pairs=0,changed=0,gained=0,lost=0,timing=0;
   for(const a of cells.filter(c=>c[axis]===from)){
    const b=cells.find(c=>c[axis]===to&&['seed','policy','tapeSource',...Object.keys(axes).filter(k=>k!==axis)].every(k=>c[k]===a[k]));
    assert.ok(b,'Incomplete crossed sensitivity matrix');
    pairs++;
    if(a.firstMealTick!==b.firstMealTick)changed++;
    if(a.firstMealTick===null&&b.firstMealTick!==null)gained++;
    if(a.firstMealTick!==null&&b.firstMealTick===null)lost++;
    if(a.firstMealTick!==null&&b.firstMealTick!==null&&a.firstMealTick!==b.firstMealTick)timing++;
   }
   comparisons.push({from,to,pairs,changed,gained,lost,timing});
  }
  result[axis]=comparisons;
 }
 return result;
}
export async function runSensitivity({stable,current,out,seeds=[17,101,2026,65537]}){
 mkdirSync(out,{recursive:false});
 const cases=[],baselines=[],tapes=[],historicalContacts=[];
 const save=(name,value)=>{
  const raw=Buffer.from(json(value)),file=name+'.json.gz';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  return {file,sha256:hash(raw),bytes:raw.length};
 };
 let defaultParity=0,explicitZeroProjectionParity=0;
 for(const seed of seeds)for(const policy of ['legacy','above']){
  const observed={};
  for(const [stage,dir] of Object.entries({stable,current})){
   const r=await tracePhase(dir,{seed,policy});
   assert.deepEqual(r.projection,await traceFirstMeal(dir,408,{seed,feedingPolicy:policy}));
   observed[stage]=r;
   if(stage==='stable'){
    const meal=r.events.find(e=>e.kind==='meal');
    if(meal){
     const f=meal.before,p=meal.food;
     const cx=Math.trunc(f.x+40),oldCY=Math.trunc(f.y+40),strictCY=Math.trunc(f.y+35);
     const dx=cx-p.ix,dy=strictCY-p.iy;
     historicalContacts.push({seed,policy,tick:meal.tick,fish:{x:f.x,y:f.y},pellet:{x:p.x,y:p.y,delay:p.delay,fade:p.fade},
      oldCenter:[cx,oldCY],strictCenter:[cx,strictCY],oldDelta:[cx-p.x,oldCY-p.y],strictDelta:[dx,dy],
      strictInside:dx>0&&dx<40&&dy>0&&dy<35});
    }
   }
   baselines.push({seed,policy,stage,initial:r.initial,firstMealTick:r.projection.firstMealTick,lastTick:r.projection.lastTick,
    ...save(`${seed}-${policy}-${stage}-adaptive`,r)});
  }
  for(const tapeSource of ['stable','current']){
   const tape=attemptedTape(observed[tapeSource]);
   const frozenCurrent=await tracePhase(current,{seed,policy,tape});
   const frozenStable=await tracePhase(stable,{seed,policy,tape});
   assert.deepEqual(tapeSource==='stable'?frozenStable: frozenCurrent,observed[tapeSource]);
   tapes.push({seed,policy,tapeSource,tape,stableFirstMeal:frozenStable.projection.firstMealTick,
    currentFirstMeal:frozenCurrent.projection.firstMealTick,
    ...save(`${seed}-${policy}-${tapeSource}-frozen-stable`,frozenStable)});
   const defaults=new Map();
   for(const cell of sensitivityCells()){
    const {initial,cursor,order,launch}=cell;
    const r=await tracePhase(current,{seed,policy,tape,probe:{
     initial:initial==='stable'?observed.stable.initial.breeder:null,
     rngState:cursor==='stable'?observed.stable.initial.rngState:null,order,launch
    }});
    const {sensitivity,...trace}=r;
    assert.deepEqual(sensitivity.constructed,observed.current.initial);
    if(initial==='current'&&cursor==='current'&&order==='food-first'&&launch==='default'){
     assert.deepEqual(trace,frozenCurrent);defaultParity++;
    }
    const key=JSON.stringify([initial,cursor,order]);
    if(launch==='default')defaults.set(key,r.projection);
    if(launch===0){assert.deepEqual(r.projection,defaults.get(key));explicitZeroProjectionParity++;}
    const phase=summarizePhase(r);
    assert.equal(phase.duplicateFoodUpdates.length+phase.duplicateMeals.length,0);
    // A consumed pellet deliberately skips its deferred Food callback.
    if(order==='food-first'){
     assert.equal(phase.violations.length+phase.missingFoodUpdates.length+phase.unexpectedFoodUpdates.length,0);
    }
    const first=phase.firstEligibility,contact=firstContact(r);
    assert.equal(contact.firstContactTick,r.projection.firstMealTick,'Observed strict contact does not explain first meal');
    cases.push({seed,policy,tapeSource,...cell,firstMealTick:r.projection.firstMealTick,lastTick:r.projection.lastTick,
     survivingBreeders:r.projection.survivingBreeders,attempts:phase.attempts,accepted:phase.accepted,
     foodUpdates:phase.foodUpdates,breederUpdates:phase.breederUpdates,meals:phase.meals,
     contact,firstEligibility:first??null,firstDrop:phase.firstDrop??null,unusedClicks:r.unusedClicks.length,
     initialState:r.initial,orderViolations:phase.violations.length,missingDeferredFoodUpdates:phase.missingFoodUpdates.length,
     ...save(`${seed}-${policy}-${tapeSource}-${initial}-${cursor}-${order}-${launch}`,r)});
   }
  }
 }
 const expected=seeds.length*2*2*sensitivityCells().length;
 assert.equal(cases.length,expected);
 assert.equal(defaultParity,seeds.length*4);
 assert.equal(explicitZeroProjectionParity,seeds.length*4*8);
 const report={scope:'Historical Web and explicitly intervened current Web; not an original C++ oracle. No production change or seed/driver tuning.',
  axes,caseCount:cases.length,defaultParity,explicitZeroProjectionParity,strictContactParity:cases.length,
  observedUpdates:cases.reduce((n,c)=>n+c.lastTick,0),baselines,tapes,historicalContacts,cases,effects:pairedEffects(cases)};
 writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [out,stable,current=fileURLToPath(new URL('../..',import.meta.url)),...extra]=process.argv.slice(2);
 if(!out||!stable||extra.length)throw Error('Usage: node tools/qa/breeder-first-meal-sensitivity.mjs OUT BUILT_STABLE [BUILT_CURRENT]');
 const r=await runSensitivity({stable,current,out:resolve(out)});
 console.log(JSON.stringify({scope:r.scope,caseCount:r.caseCount,defaultParity:r.defaultParity,explicitZeroProjectionParity:r.explicitZeroProjectionParity,observedUpdates:r.observedUpdates,effects:r.effects},null,2));
}
