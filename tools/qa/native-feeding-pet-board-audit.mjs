// SPDX-License-Identifier: AGPL-3.0-only
// Compare actual Web model callbacks with the real Web input/WidgetManager
// host. Fixed click coordinates; never inject observed state or force hunger.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {Tank1Model,captureRun,restoreRun} from '../../dist/index.js';
import {makeNativePetRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from './native-render-command-trace.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/native-feeding-pet-board-audit.mjs <new-output>');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i);
const actions=new Map([[1,[320,110]],[61,[240,105]],[121,[400,125]]]);
const make=(seed,global,order,pets,level)=>new Tank1Model(makeNativePetRandom(seed,global,order),level,pets,4,0,false,all,4);
function observe(seed,global,order,pets,level){
 const direct=make(seed,global,order,pets,level),physical=make(seed,global,order,pets,level);
 const trace=makeCommandTrace(),host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const rows=[];let checkpoint=null,draws=0;
 const counters=m=>{
  const counts={seed:0,global:0};
  for(const stream of ['seed','global'])m.random.native[stream].trace=()=>counts[stream]++;
  return counts;
 };
 const a=counters(direct),b=counters(physical);
 try{
  const initial=captureRun(direct);assert.deepEqual(captureRun(physical),initial);
  for(let step=1;step<=180;step++){
   const point=actions.get(step);
   if(point){direct.pointerDown(...point);direct.pointerUp(...point);host.click(...point);}
   direct.tick();host.tick();
   assert.equal(physical.paused,direct.paused);assert.equal(physical.won,direct.won);
   const events=direct.drainEvents();assert.deepEqual(host.events.splice(0),events);
   assert.deepEqual(a,b);assert.ok(!direct.paused&&!direct.won,'fixed test unexpectedly ended');
   const expected=captureRun(direct),actual=captureRun(physical);
   assert.deepEqual(actual,expected,`state mismatch at ${step}`);
   if(step===60)checkpoint=restoreRun(JSON.parse(JSON.stringify(expected)));
   else if(step>60){
    if(point){checkpoint.pointerDown(...point);checkpoint.pointerUp(...point);}
    checkpoint.tick();assert.deepEqual(checkpoint.drainEvents(),events);
    assert.deepEqual(captureRun(checkpoint),expected);
   }
   if(step%20===0){
    host.game.DrawFrame();draws++;
    assert.deepEqual(captureRun(physical),actual,'draw changed logical state or MT state');
   }
   rows.push({step,point:point??null,checkpoint:hash(expected),seedDraws:a.seed,globalDraws:a.global,
    mother:[direct.breeders[0]?.x??null,direct.breeders[0]?.y??null,direct.breeders[0]?.hunger??null],
    zorf:[direct.zorf.x,direct.zorf.y,direct.zorf.foodTicks],brinkley:[direct.brinkley.x,direct.brinkley.y,direct.brinkley.fed,direct.brinkley.chew],
    food:direct.food.map(f=>[f.x,f.y,f.age,f.delay,f.type]),events});
  }
  return {seed,global,order,pets,level,initial:hash(initial),updates:rows.length,inputs:actions.size,
   continuationChecks:rows.length-60,draws,render:trace.summary(),rngDraws:{...a},rows};
 }finally{host.close();}
}
const cases=[];
for(const seed of [17,101,2026,65537])for(const order of ['rtl','ltr'])
 for(const pets of [[4,20],[3,4,20]]){
  const global=seed===17?101:17,level=pets.length===2?3:4;
  const a=observe(seed,global,order,pets,level);
  const raw=JSON.stringify(a)+'\n',file=`${seed}-${order}-${pets.join('-')}.json.gz`;
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  const {rows,...summary}=a;cases.push({...summary,file,sha256:hash(raw)});
 }
const report={scope:'Web model vs actual AppBase/WidgetManager input, UpdateFrame and synthetic-resource DrawFrame; not original Board or GPU',cases,
 pairs:cases.length,pairedUpdates:cases.reduce((n,c)=>n+c.updates,0),physicalClicks:cases.reduce((n,c)=>n+c.inputs,0),
 checkpointContinuationChecks:cases.reduce((n,c)=>n+c.continuationChecks,0),physicalDraws:cases.reduce((n,c)=>n+c.draws,0),allExact:true};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,cases:undefined},null,2));
