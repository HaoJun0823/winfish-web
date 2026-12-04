// SPDX-License-Identifier: AGPL-3.0-only
import {makeNativeRunRandom,makeNativeRuntimeRandom} from '../../dist/gameplay/NativeRandom.js';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
const seeds=[17,101,2026,65537],results=[];
for(const seed of seeds)for(const order of ['rtl','ltr']){
 for(const level of [3,4]){
  const pets=level===3?[3,13,16]:[3,13,17],modes={};
  for(const mode of ['startup','runtime']){
   const r=(mode==='startup'?makeNativeRunRandom:makeNativeRuntimeRandom)(seed,seed,order);
   const m=new Tank1Model(r,level,pets,4);
   const before=captureRun(m),draws=[];
   for(const stream of ['seed','global'])r.native[stream].trace=d=>draws.push({stream,...d});
   m.tick();
   const after=captureRun(m);
   modes[mode]={before:{seedIndex:before.rng.seed.index,globalIndex:before.rng.global.index,
    ...(before.state.nativeRuntime?{runtime:before.state.nativeRuntime}:{})},
    draws,after:{seedIndex:after.rng.seed.index,globalIndex:after.rng.global.index,
     ...(after.state.nativeRuntime?{runtime:after.state.nativeRuntime}:{})}};
  }
  results.push({seed,order,level,pets,modes});
 }
}
console.log(JSON.stringify({scope:'Actual Web model, first active tick, previous vs new experiment; NOT a full native Board trace.',results},null,2));
