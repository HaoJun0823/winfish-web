// SPDX-License-Identifier: AGPL-3.0-only
// Compare complete prior report except rendering and the sole new clock
// field. Record unprojected full snapshot hashes separately.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]);
const prior=new Map(JSON.parse(readFileSync(process.argv[4],'utf8')).map(r=>[r.file,r.report]));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function withoutPaint(report){
 const {draw,...r}=report,{commands,checkpoints,...d}=draw;
 return {...r,draw:d};
}
const results=[];
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t,baseline=prior.get(file);
 assert.ok(baseline,file);assert.equal(t.schema,2);
 const m=new Tank1Model(makeNativeHeldDrawRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
 const fullSnapshots=[];
 const snapshotHash=s=>{
  const fullHash=hash(s),phases=[];
  for(const [id,node] of s.entities.entries()){
   if(Object.hasOwn(node.state,'nativeCrosshairTimer')){
    phases.push([id,node.tag,node.state.nativeCrosshairTimer]);
    delete node.state.nativeCrosshairTimer;
   }
  }
  fullSnapshots.push({tick:m.tickCount,fullHash,projectedHash:hash(s),phases});
  return fullSnapshots.at(-1).projectedHash;
 };
 const h=makeHeldTraceHost(m,{record:false,rendered:true,snapshotHash});
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.drainEvents();h.tick();}
  else if(op==='r')h.draw();
  else{assert.ok(['d','m','u','c'].includes(op));h.input(op,x,y,b);}
 }
 const actual=h.finish();
 assert.deepEqual(withoutPaint(actual),withoutPaint(baseline),file);
 results.push({file,commands:t.commands.length,gameplayProjectionExact:true,oldPaintHash:baseline.draw.commands.sha256,paintChanged:actual.draw.commands.sha256!==baseline.draw.commands.sha256,fullSnapshots,report:actual});
 writeFileSync(out,JSON.stringify({scope:'Fixed archived physical/update/draw stream; compare full previous report except paint requests/checkpoints and exactly nativeCrosshairTimer in snapshot digests. Store full snapshot digests and clock values separately.',results},null,2));
 console.log(file,'projected gameplay exact',actual.draw.draws,'draws',fullSnapshots.reduce((n,s)=>n+s.phases.length,0),'nonzero clocks in snapshots');
}
