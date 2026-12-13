// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Tank1Model,captureRun,restoreRun} from '../../dist/index.js';
import * as R from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from './native-render-command-trace.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/native-feeding-pet-input-audit.mjs <new-output>');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i),layers=['Visibility','Capture','Modal'],cases=[];
const actions=new Map([[1,[320,110]],[61,[240,105]],[141,[400,125]]]);
function directClick(m,x,y){
 m.pointerMove(x,y);m.pointerDown(x,y);m.pointerUp(x,y);
}
for(const layer of layers)for(const seed of [17,101,2026,65537])for(const order of ['rtl','ltr']){
 const level=seed===17||seed===101?3:4,pets=[4,13,20];
 const make=()=>new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),level,pets,4,0,false,all,4);
 const direct=make(),physical=make(),trace=makeCommandTrace();
 const host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const rows=[];let restored=null;
 const counters=m=>{const c={seed:0,global:0};for(const s of ['seed','global'])m.random.native[s].trace=()=>c[s]++;return c;};
 const a=counters(direct),b=counters(physical);
 try{
  const initial=captureRun(direct);assert.deepEqual(captureRun(physical),initial);
  for(let step=1;step<=252;step++){
   if(step===81){
    if(layer==='Modal')direct.sound('BUTTONCLICK');
    direct.setPaused(true);
    if(layer==='Modal'){host.click(575,17);assert.equal(host.game.modal.constructor.name,'TankMenu');}
    else physical.setPaused(true);
   }
   if(step===85&&layer==='Modal'){host.click(320,365);assert.equal(host.game.modal.constructor.name,'OptionsDialog');}
   if(step===89&&layer==='Modal'){host.click(320,365);assert.equal(host.game.modal.constructor.name,'TankMenu');}
   if(step===93){
    direct.setPaused(false);
    if(layer==='Modal'){host.click(320,220);assert.equal(host.game.modal,null);}
    else physical.setPaused(false);
   }
   const point=actions.get(step);
   if(point){directClick(direct,...point);host.click(...point);if(restored)directClick(restored,...point);}
   const frozen=direct.paused?JSON.stringify([direct.zorf,direct.brinkley,direct.food,direct.coins,direct.random.snapshotState()]):null;
   direct.tick();host.tick();
   if(frozen!==null)assert.equal(JSON.stringify([direct.zorf,direct.brinkley,direct.food,direct.coins,direct.random.snapshotState()]),frozen);
   assert.equal(physical.paused,direct.paused);
   assert.ok(!direct.won&&direct.waiting!=='gameover');
   const events=direct.drainEvents();assert.deepEqual(host.events.splice(0),events,`${layer}/${seed}/${order}/${step} events`);
   assert.deepEqual(a,b);
   const state=captureRun(direct);assert.deepEqual(captureRun(physical),state,`${layer}/${seed}/${order}/${step}`);
   if(step===92){restored=restoreRun(JSON.parse(JSON.stringify(state)));assert.equal(restored.paused,false);}
   else if(step>92){restored.tick();assert.deepEqual(restored.drainEvents(),events);assert.deepEqual(captureRun(restored),state);}
   if(step%12===0||step===81||step===93){
    host.game.DrawFrame();assert.deepEqual(captureRun(physical),state);
   }
   rows.push({step,paused:direct.paused,modal:host.game.modal?.constructor.name??null,tick:direct.tickCount,clock:direct.nativeSoundTick,point:point??null,
    snapshot:hash(state),rng:{...a},visibility:{...direct.nativeVisibility},zorf:[direct.zorf.x,direct.zorf.y,direct.zorf.foodTicks],
    brinkley:[direct.brinkley.x,direct.brinkley.y,direct.brinkley.fed,direct.brinkley.chew],food:direct.food.map(f=>[f.x,f.y,f.age,f.delay]),
    rewards:direct.coins.filter(c=>c.shellTier).map(c=>[c.kind,c.x,c.y,c.age,c.collected]),events});
  }
  assert.equal(direct.tickCount,240);assert.equal(direct.nativeSoundTick,252);
  const file=`${layer}-${seed}-${order}.json.gz`,raw=JSON.stringify({layer,seed,order,pets,level,initial:hash(initial),rows})+'\n';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  cases.push({layer,seed,order,pets,level,file,sha256:hash(raw),updates:252,paused:12,continued:160,
   clicks:3+(layer==='Modal'?4:0),menuClicks:layer==='Modal'?4:0,draws:trace.summary().frames,
   mealCount:direct.brinkley.fed,rewardRows:rows.filter(r=>r.rewards.length>0).length,
   dirtyRows:rows.filter(r=>r.visibility.dirty).length,modalRows:rows.filter(r=>r.modal).length});
 }finally{host.close();}
}
const sum=k=>cases.reduce((n,c)=>n+c[k],0);
const report={scope:'Actual Web pointer host vs direct model and restored checkpoint; Modal uses real menu/options clicks; other layers explicitly setPaused. Synthetic art, not native game or GPU.',
 layers,pairs:cases.length,pairedUpdates:sum('updates'),pausedUpdates:sum('paused'),checkpointContinuationChecks:sum('continued'),physicalClicks:sum('clicks'),actualMenuClicks:sum('menuClicks'),physicalDraws:sum('draws'),dirtyRows:sum('dirtyRows'),rewardRows:sum('rewardRows'),allExact:true,cases};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,cases:undefined},null,2));
