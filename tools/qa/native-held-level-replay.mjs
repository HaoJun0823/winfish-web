// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom,makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]),results=[];
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t;
 assert.ok(t.schema===1||t.schema===2,'trace schema');
 const rendered=t.schema===2;
 const m=new Tank1Model((rendered?makeNativeHeldDrawRandom:makeNativeModalRandom)(seed,seed,order),spec.level,spec.pets,spec.tank);
 const h=makeHeldTraceHost(m,{record:false,rendered});
 for(const instruction of t.commands){
  const [op,x,y,b]=instruction;
  if(op==='t'){assert.ok(instruction.length===2&&Number.isInteger(x)&&x>0&&x<=spec.limit+100,'update count');for(let i=0;i<x;i++){h.drainEvents();h.tick();}}
  else if(op==='r'){assert.ok(rendered&&instruction.length===1,'draw instruction');h.draw();}
  else{assert.ok(['m','d','u','c'].includes(op)&&instruction.length===4&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isInteger(b)&&b>=0&&b<=7,'pointer instruction');h.input(op,x,y,b);}
 }
 const actual=h.finish();assert.deepEqual(actual,t.report,file);
 results.push({file,commands:t.commands.length,frames:actual.tally.frames,checkpoints:actual.checkpoints.length,exact:true,rngHash:actual.rngHash,eventHash:actual.eventHash,...(rendered?{draws:actual.draw.draws,paintCommands:actual.draw.commands.commands,drawHash:actual.draw.commands.sha256,drawCheckpoints:actual.draw.checkpoints.length}:{})});
 console.log(file,actual.tally.frames,'exact');
 writeFileSync(out,JSON.stringify({scope:'Independent fixed physical event stream replay, no policy decisions; exact recorded report, checkpoints, RNG trace digest and event trace digest.',results},null,2));
}
