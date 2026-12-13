// SPDX-License-Identifier: AGPL-3.0-only
// New four-layer integration. Real Web host vs direct model and saved
// continuation. Normal initialization except for separately marked warp
// boundary fixtures; no claim of native binary or GPU equivalence.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Tank1Model,captureRun,restoreRun} from '../../dist/index.js';
import * as R from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from './native-render-command-trace.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/native-feeding-pet-clock-audit.mjs <new-output>');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i),layers=['Warp','BoardClock','BoardUI','Settlement'];
const actions=new Map([[1,[320,110]],[61,[240,105]],[141,[400,125]]]);
const cases=[];
for(const layer of layers)for(const seed of [17,2026])for(const order of ['rtl','ltr'])for(const scenario of ['natural','warp-boundary']){
 const pets=[4,13,20],level=seed===17?3:4;
 const make=()=>{
  const m=new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),level,pets,4,0,false,all,4);
  if(scenario==='warp-boundary'){
   // Force only the invasion boundary, far from the livestock. This is
   // a controlled fixture, not a naturally reached encounter.
   m.nextInvader='bilaterus';m.alienTimer=1;m.alienSpawnX=20;m.alienSpawnY=150;
   m.breeders[0].nativeCanBeEatenDelay=150;
  }
  return m;
 };
 const direct=make(),physical=make();
 const trace=makeCommandTrace(),host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const limit=scenario==='natural'?252:72;
 const pauseAt=scenario==='natural'?81:2,resumeAt=pauseAt+12,checkpointAt=resumeAt-1;
 const rows=[];let restored=null;
 const counters=m=>{
  const c={seed:0,global:0};
  for(const stream of ['seed','global'])m.random.native[stream].trace=()=>c[stream]++;
  return c;
 };
 const a=counters(direct),b=counters(physical);
 try{
  const initial=captureRun(direct);assert.deepEqual(captureRun(physical),initial);
  for(let step=1;step<=limit;step++){
   if(step===pauseAt){direct.setPaused(true);physical.setPaused(true);}
   if(step===resumeAt){direct.setPaused(false);physical.setPaused(false);}
   const point=scenario==='natural'?actions.get(step):null;
   if(point){direct.pointerDown(...point);direct.pointerUp(...point);host.click(...point);if(restored){restored.pointerDown(...point);restored.pointerUp(...point);}}
   const frozen=direct.paused?JSON.stringify({z:direct.zorf,p:direct.brinkley,warps:direct.nativeWarps,shadows:direct.nativeShadows,food:direct.food,coins:direct.coins,rng:direct.random.snapshotState(),tick:direct.tickCount}):null;
   direct.tick();host.tick();
   if(frozen!==null)assert.equal(JSON.stringify({z:direct.zorf,p:direct.brinkley,warps:direct.nativeWarps,shadows:direct.nativeShadows,food:direct.food,coins:direct.coins,rng:direct.random.snapshotState(),tick:direct.tickCount}),frozen);
   assert.equal(physical.paused,direct.paused);assert.equal(physical.won,direct.won);
   const events=direct.drainEvents();assert.deepEqual(host.events.splice(0),events,`${layer} ${scenario} events ${step}`);
   assert.deepEqual(a,b);assert.ok(!direct.won&&direct.waiting!=='gameover',`${layer} ${scenario} ended at ${step}`);
   const expected=captureRun(direct),actual=captureRun(physical);assert.deepEqual(actual,expected);
   // Ordinary UI pause is transient, not serialized. Restore on the
   // paused boundary, then explicitly resume the original at next step.
   if(step===checkpointAt){restored=restoreRun(JSON.parse(JSON.stringify(expected)));assert.equal(restored.paused,false);}
   else if(step>checkpointAt){restored.tick();assert.deepEqual(restored.drainEvents(),events);assert.deepEqual(captureRun(restored),expected);}
   if(step%12===0||step===1||step===pauseAt||step===resumeAt){
    host.game.DrawFrame();assert.deepEqual(captureRun(physical),actual,'draw changed state');
   }
   rows.push({step,paused:direct.paused,tick:direct.tickCount,clock:direct.nativeSoundTick,point:point??null,snapshot:hash(expected),rng:{...a},
    zorf:[direct.zorf.x,direct.zorf.y,direct.zorf.foodTicks,direct.zorf.age],
    brinkley:[direct.brinkley.x,direct.brinkley.y,direct.brinkley.fed,direct.brinkley.chew,direct.brinkley.age],
    warps:direct.nativeWarps.map(w=>({...w})),menu:direct.nativeMenu?.map(s=>({...s}))??null,
    economy:direct.nativeEconomy?{...direct.nativeEconomy}:null,food:direct.food.map(f=>[f.x,f.y,f.age,f.delay]),events});
  }
  assert.equal(direct.tickCount,limit-12);
  assert.equal(direct.nativeSoundTick,layer==='Warp'?limit-12:limit);
  if(scenario==='warp-boundary'){
   assert.equal(rows[0].warps[0]?.remaining,35);
   assert.ok(rows.slice(pauseAt-1,resumeAt-1).every(r=>r.warps[0]?.remaining===35));
   assert.ok(rows.some(r=>r.warps[0]?.remaining===0));assert.equal(direct.nativeWarps.length,0);
  }
  const file=`${layer}-${seed}-${order}-${scenario}.json.gz`;
  const raw=JSON.stringify({layer,seed,order,scenario,level,pets,initial:hash(initial),rows})+'\n';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  cases.push({layer,seed,order,scenario,level,pets,file,sha256:hash(raw),updates:rows.length,active:direct.tickCount,pausedUpdates:12,
   inputs:scenario==='natural'?actions.size:0,continuations:rows.length-checkpointAt,draws:trace.summary().frames,
   menuObserved:rows.some(r=>r.menu?.length>0),warpObserved:rows.some(r=>r.warps.length>0),rngDraws:{...a}});
 }finally{host.close();}
}
const report={scope:'Actual Web host vs direct model and restored model. Natural and explicitly controlled invasion boundary cases. Synthetic resources; not native game or GPU.',
 cases,layers,pairs:cases.length,pairedUpdates:cases.reduce((n,c)=>n+c.updates,0),activeUpdates:cases.reduce((n,c)=>n+c.active,0),
 pausedUpdates:cases.reduce((n,c)=>n+c.pausedUpdates,0),physicalClicks:cases.reduce((n,c)=>n+c.inputs,0),
 checkpointContinuationChecks:cases.reduce((n,c)=>n+c.continuations,0),physicalDraws:cases.reduce((n,c)=>n+c.draws,0),allExact:true};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,cases:undefined},null,2));
