// SPDX-License-Identifier: AGPL-3.0-only
// Same fixed physical/update/draw stream. Rendering changes are allowed;
// every game-state checkpoint, RNG/event digest and side-effect count
// must stay equal to the previous production render mode.
import assert from 'node:assert/strict';
import {readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]),results=[];
function withoutPaint(report){
 const {draw,...r}=report,{commands,checkpoints,...d}=draw;
 return {...r,draw:d};
}
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t;
 assert.equal(t.schema,2);
 const m=new Tank1Model(makeNativeHeldDrawRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
 const h=makeHeldTraceHost(m,{record:false,rendered:true});
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.drainEvents();h.tick();}
  else if(op==='r')h.draw();
  else{assert.ok(['d','m','u','c'].includes(op));h.input(op,x,y,b);}
 }
 const actual=h.finish();
 assert.deepEqual(withoutPaint(actual),withoutPaint(t.report),file);
 results.push({file,commands:t.commands.length,gameplayExact:true,oldPaintHash:t.report.draw.commands.sha256,paintChanged:actual.draw.commands.sha256!==t.report.draw.commands.sha256,report:actual});
 writeFileSync(out,JSON.stringify({scope:'Fixed archived input/update/draw stream; exact previous report except paint commands and paint checkpoints.',results},null,2));
 console.log(file,'gameplay exact',actual.draw.draws,'draws',actual.draw.commands.commands,'commands');
}
