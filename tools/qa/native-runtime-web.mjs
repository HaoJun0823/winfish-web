// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {makeNativeRuntimeRandom} from '../../dist/gameplay/NativeRandom.js';
import {createNativeRuntime,spawnNativeBubble,updateNativeBubbles,nativeAmbientBubbles,nativeSound} from '../../dist/gameplay/NativeTank4Runtime.js';
import {nativePair} from '../../dist/gameplay/NativeTank4Start.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const c of cases){
 const r=makeNativeRuntimeRandom(c.seed,c.globalSeed,c.order),s=createNativeRuntime([]);
 let draws=[],sounds=[];
 for(const [stream,k] of ['seed','global'].entries())r.native[k].trace=d=>draws.push([stream,d.before,d.after,d.raw]);
 const emit=tick=>{
  console.log(JSON.stringify({id:c.id,tick,bubbles:s.bubbles.map(b=>[b.type,b.x,b.y,b.vy,b.shake]),sounds,draws,
   timers:[s.slurpAt,s.chompAt,s.pointsAt,s.zapAt,s.zzamAt,s.ricochetAt,s.bubblesAt]}));
  draws=[];sounds=[];
 };
 for(let i=0;i<c.initial;i++){
  const [x,y]=nativePair(r.native,22,150,6,400);spawnNativeBubble(s,r.native,x,y,50);
 }
 emit(0);
 for(let tick=1;tick<=c.ticks;tick++){
  updateNativeBubbles(s,r.native);
  sounds.push(...nativeAmbientBubbles(s,r.native,tick));
  if(tick%17===0)spawnNativeBubble(s,r.native,200,85);
  if(tick%23===0)spawnNativeBubble(s,r.native,220,400);
  for(const kind of ['slurp','chomp','points','splash','zap']){
   if(tick%({slurp:2,chomp:3,points:4,splash:7,zap:5}[kind])===0){
    const flag=kind==='points'?tick%8===0:kind==='slurp'?tick%4===0:tick%2===0;
    sounds.push(...nativeSound(s,r.native,tick,kind,flag));
    sounds.push(...nativeSound(s,r.native,tick,kind,flag)); // repeated event
   }
  }
  emit(tick);
 }
}
