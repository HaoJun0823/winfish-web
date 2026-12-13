// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {Tank1Model,captureRun,restoreRun} from '../../dist/index.js';
import * as randoms from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from './native-render-command-trace.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/native-feeding-pet-layer-audit.mjs <new-output>');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i);
const layers=['Pet','Guppy','Oscar','Ultra','Coin','Invasion','Gus','Swimmer','Ground','Bilaterus','Protection','Input','Shot','DeadFish'];
const actions=new Map([[1,[320,110]],[61,[240,105]],[121,[400,125]]]);
const cases=[];
for(const layer of layers)for(const seed of [17,2026])for(const order of ['rtl','ltr']){
 const pets=[3,4,20],level=seed===17?3:4;
 const make=()=>new Tank1Model(randoms[`makeNative${layer}Random`](seed,101,order),level,pets,4,0,false,all,4);
 const direct=make(),physical=make();
 const trace=makeCommandTrace(),host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const rows=[];let checkpoint=null;
 const counters=m=>{
  const c={seed:0,global:0};
  for(const stream of ['seed','global'])m.random.native[stream].trace=()=>c[stream]++;
  return c;
 };
 const a=counters(direct),b=counters(physical);
 try{
  const initial=captureRun(direct);assert.deepEqual(captureRun(physical),initial);
  for(let step=1;step<=180;step++){
   const point=actions.get(step);
   if(point){direct.pointerDown(...point);direct.pointerUp(...point);host.click(...point);}
   direct.tick();host.tick();
   assert.equal(physical.paused,direct.paused);assert.equal(physical.won,direct.won);
   const events=direct.drainEvents();assert.deepEqual(host.events.splice(0),events,`${layer} events at ${step}`);
   assert.deepEqual(a,b);assert.ok(!direct.paused&&!direct.won,`${layer} fixed test unexpectedly ended`);
   const expected=captureRun(direct),actual=captureRun(physical);
   assert.deepEqual(actual,expected,`${layer} state at ${step}`);
   if(step===60)checkpoint=restoreRun(JSON.parse(JSON.stringify(expected)));
   else if(step>60){
    if(point){checkpoint.pointerDown(...point);checkpoint.pointerUp(...point);}
    checkpoint.tick();assert.deepEqual(checkpoint.drainEvents(),events);
    assert.deepEqual(captureRun(checkpoint),expected);
   }
   if(step%20===0){
    host.game.DrawFrame();assert.deepEqual(captureRun(physical),actual,'draw changed logical or MT state');
   }
   rows.push({step,point:point??null,checkpoint:hash(expected),rng:{...a},money:direct.money,
    zorf:[direct.zorf.x,direct.zorf.y,direct.zorf.foodTicks],
    brinkley:[direct.brinkley.x,direct.brinkley.y,direct.brinkley.fed,direct.brinkley.chew],
    food:direct.food.map(f=>[f.x,f.y,f.age,f.delay,f.type]),
    reward:direct.coins.filter(c=>c.shellTier).map(c=>[c.kind,c.x,c.y,c.age,c.fade,c.nativeMotion?{...c.nativeMotion}:null]),
    shadows:direct.nativeShadows?.map(s=>({...s}))??null,events});
  }
  const file=`${layer}-${seed}-${order}.json.gz`,raw=JSON.stringify({layer,seed,order,pets,level,initial:hash(initial),rows})+'\n';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  cases.push({layer,seed,order,pets,level,file,sha256:hash(raw),updates:rows.length,inputs:actions.size,
   continuationChecks:rows.length-60,draws:trace.summary().frames,render:trace.summary(),rngDraws:{...a}});
 }finally{host.close();}
}
const report={scope:'Actual Web model vs Web AppBase/WidgetManager input and Update; synthetic resource command Draw; not original WinFish Board or GPU',
 layers,pairs:cases.length,pairedUpdates:cases.reduce((n,c)=>n+c.updates,0),
 physicalClicks:cases.reduce((n,c)=>n+c.inputs,0),checkpointContinuationChecks:cases.reduce((n,c)=>n+c.continuationChecks,0),
 physicalDraws:cases.reduce((n,c)=>n+c.draws,0),allExact:true,cases};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,cases:undefined},null,2));
