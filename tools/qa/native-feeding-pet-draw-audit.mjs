// SPDX-License-Identifier: AGPL-3.0-only
// Explicit Draw-phase comparison, not a native binary oracle. Actual
// host, direct phase control, and independently restored phase control.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Tank1Model,captureRun,restoreRun} from '../../dist/index.js';
import * as R from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from './native-render-command-trace.mjs';
const out=process.argv[2];if(!out)throw Error('Usage: node tools/qa/native-feeding-pet-draw-audit.mjs <new-output>');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i),layers=['HeldDraw','DynamicDraw','CrownOrder'],cases=[];
const points=new Map([[1,[320,110]],[61,[240,105]],[141,[400,125]]]);
function click(m,p){m.pointerMove(...p);m.pointerDown(...p);m.pointerUp(...p);}
function freeze(m){return JSON.stringify([m.tickCount,m.zorf,m.brinkley,m.food,m.coins,m.nativeDrawTail,m.random.snapshotState()]);}
for(const layer of layers)for(const seed of [17,2026])for(const order of ['rtl','ltr'])for(const scenario of ['natural','preview-boundary']){
 const pets=[4,13,20],level=seed===17?3:4,preview=scenario==='preview-boundary';
 const make=()=>{
  const m=new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),level,pets,4,0,false,all,4);
  if(preview){
   // Explicit preview boundary: neither natural arrival nor forced
   // game win. No aliens are constructed in the short test window.
   m.alienTimer=226;m.nextInvader='destructor-ulysees';
   Object.assign(m,{alienSpawnX:120,alienSpawnY:110,alienSpawnX2:360,alienSpawnY2:155});
   m.nativeInvasion.sonarAt=-1000;
  }
  return m;
 };
 const direct=make(),physical=make(),trace=makeCommandTrace();
 direct.bindNativeDrawHost(true);
 const host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const rows=[];let restored=null;
 const counters=m=>{const c={seed:0,global:0};for(const s of ['seed','global'])m.random.native[s].trace=()=>c[s]++;return c;};
 const a=counters(direct),b=counters(physical);
 const limit=preview?96:252,pauseAt=preview?3:81,resumeAt=pauseAt+12,checkpointAt=resumeAt-1;
 let clicks=0,draws=0,maskedDraws=0,drawMutations=0,drawSonars=0;
 try{
  const initial=captureRun(direct);assert.deepEqual(captureRun(physical),initial);
  for(let step=1;step<=limit;step++){
   if(step===pauseAt){direct.sound('BUTTONCLICK');direct.setPaused(true);host.click(575,17);clicks++;assert.equal(host.game.modal.constructor.name,'TankMenu');}
   if(step===pauseAt+4){host.click(320,365);clicks++;assert.equal(host.game.modal.constructor.name,'OptionsDialog');}
   if(step===pauseAt+8){host.click(320,365);clicks++;assert.equal(host.game.modal.constructor.name,'TankMenu');}
   if(step===resumeAt){direct.setPaused(false);host.click(320,220);clicks++;assert.equal(host.game.modal,null);}
   const point=preview?null:points.get(step);
   if(point){click(direct,point);host.click(...point);clicks++;if(restored)click(restored,point);}
   const frozen=direct.paused?freeze(direct):null;
   direct.tick();host.tick();
   assert.ok(physical.nativeHostDraw);
   if(frozen!==null)assert.equal(freeze(direct),frozen);
   assert.equal(physical.paused,direct.paused);
   assert.ok(!direct.won&&direct.waiting!=='gameover');
   // This audit isolates Board's preview Draw phase. A Bilaterus head
   // draw has a separate delivered side effect, covered by other tests.
   assert.equal(direct.aliens.length,0,'unexpected invasion in preview-only window');
   const updateEvents=direct.drainEvents();
   assert.deepEqual(host.events.splice(0),updateEvents,`${layer}/${scenario}/${seed}/${step} update events`);
   const before=captureRun(direct);assert.deepEqual(captureRun(physical),before);
   if(step>checkpointAt){restored.tick();assert.deepEqual(restored.drainEvents(),updateEvents);assert.deepEqual(captureRun(restored),before);}
   let drawEvents=[],paint=null;
   const deliver=step%12===0||step===1||step===2||step===pauseAt||step===resumeAt;
   const masked=preview&&seed===2026&&step===1;
   if(deliver){
    const original=host.board.mWidgetFlagsMod.mRemoveFlags;
    if(masked)host.board.mWidgetFlagsMod.mRemoveFlags=original|4;
    try{
     const pet=freeze(direct);
     // Direct control invokes only the independently scheduled Board
     // phase (not a state copied from physical Draw).
     if(!masked)direct.deliverNativeBoardDraw();
     host.game.DrawFrame();draws++;maskedDraws+=+masked;
     drawEvents=direct.drainEvents();assert.deepEqual(host.events.splice(0),drawEvents);
     assert.equal(freeze(direct),pet);
     const after=captureRun(direct);assert.deepEqual(captureRun(physical),after);
     if(masked)assert.deepEqual(after,before);
     if(hash(after)!==hash(before))drawMutations++;
     drawSonars+=drawEvents.filter(e=>e.name==='SONAR').length;
     if(restored){if(!masked)restored.deliverNativeBoardDraw();assert.deepEqual(restored.drainEvents(),drawEvents);assert.deepEqual(captureRun(restored),after);}
     paint=trace.digest();
    }finally{host.board.mWidgetFlagsMod.mRemoveFlags=original;}
   }
   assert.deepEqual(a,b);
   const state=captureRun(direct);
   if(step===checkpointAt){restored=restoreRun(JSON.parse(JSON.stringify(state)));assert.equal(restored.paused,false);restored.bindNativeDrawHost(true);}
   rows.push({step,point,paused:direct.paused,modal:host.game.modal?.constructor.name??null,tick:direct.tickCount,clock:direct.nativeSoundTick,
    timer:direct.alienTimer,y:direct.alienSpawnY,y2:direct.alienSpawnY2,masked,paint,updateHash:hash(before),snapshot:hash(state),rng:{...a},
    zorf:[direct.zorf.x,direct.zorf.y,direct.zorf.foodTicks],brinkley:[direct.brinkley.x,direct.brinkley.y,direct.brinkley.fed,direct.brinkley.chew],
    tail:direct.nativeDrawTail.map(e=>e.kind==='slot'?['slot',e.ref.id]:[e.kind]),
    food:direct.food.map(f=>[f.x,f.y,f.age,f.delay]),rewards:direct.coins.filter(c=>c.shellTier).map(c=>[c.kind,c.age,c.x,c.y]),updateEvents,drawEvents});
  }
  assert.equal(direct.tickCount,limit-12);assert.equal(direct.nativeSoundTick,limit);
  if(preview){assert.equal(rows[0].timer,225);assert.equal(rows[0].y,seed===2026?110:280);
   assert.equal(rows[1].timer,224);assert.equal(rows[1].y,280);
   assert.equal(drawSonars,seed===2026?0:1);assert.equal(drawMutations,1);}
  const file=`${layer}-${seed}-${order}-${scenario}.json.gz`,raw=JSON.stringify({layer,seed,order,scenario,pets,level,initial:hash(initial),rows})+'\n';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  cases.push({layer,seed,order,scenario,pets,level,file,sha256:hash(raw),updates:limit,paused:12,continued:limit-checkpointAt,
   clicks,menuClicks:4,draws,maskedDraws,drawMutations,drawSonars,render:trace.summary()});
 }finally{host.close();}
}
const sum=k=>cases.reduce((n,c)=>n+c[k],0);
const report={scope:'Actual Web host vs explicitly delivered direct/restored Draw phases; normal startup and controlled preview fixtures; synthetic-resource commands, no original game or GPU.',
 layers,pairs:cases.length,pairedUpdates:sum('updates'),pausedUpdates:sum('paused'),checkpointContinuationChecks:sum('continued'),physicalClicks:sum('clicks'),actualMenuClicks:sum('menuClicks'),
 physicalDraws:sum('draws'),maskedDraws:sum('maskedDraws'),drawMutations:sum('drawMutations'),drawSonars:sum('drawSonars'),allExact:true,cases};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,cases:undefined},null,2));
