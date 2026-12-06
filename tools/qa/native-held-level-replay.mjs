// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]),results=[];
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t;
 const m=new Tank1Model(makeNativeModalRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
 const h=makeHeldTraceHost(m,{record:false});
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.drainEvents();h.tick();}
  else h.input(op,x,y,b);
 }
 const actual=h.finish();assert.deepEqual(actual,t.report,file);
 results.push({file,commands:t.commands.length,frames:actual.tally.frames,checkpoints:actual.checkpoints.length,exact:true,rngHash:actual.rngHash,eventHash:actual.eventHash});
 console.log(file,actual.tally.frames,'exact');
 writeFileSync(out,JSON.stringify({scope:'Independent fixed physical event stream replay, no policy decisions; exact recorded report, checkpoints, RNG trace digest and event trace digest.',results},null,2));
}
