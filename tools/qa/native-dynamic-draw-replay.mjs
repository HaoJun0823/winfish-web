// SPDX-License-Identifier: AGPL-3.0-only
// Fixed archived input/update/draw. The only allowed snapshot projection
// removes dynamic draw ranks and normalizes the derived mode label.
// Also compare the preceding full checkpoint hashes (including clock).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeDynamicDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]);
const prior=new Map(JSON.parse(readFileSync(process.argv[4],'utf8')).map(r=>[r.file,r]));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const oldMode='native-mt-tank4-held-draw-experiment';
function withoutPaint(report){
 const {draw,...r}=report,{commands,checkpoints,...d}=draw;
 return {...r,draw:d};
}
function normalize(s){
 s.rng.algorithm=oldMode;delete s.state.nativeDrawOrder;
 for(const slot of s.state.nativeMenu)delete slot.drawRank;
 for(const node of s.entities)if(node.state.nativeMissile)delete node.state.nativeMissile.drawRank;
 for(const f of s.state.nativeBilFragments)delete f.nativeMissile.drawRank;
 return s;
}
const results=[];
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t,parent=prior.get(file);
 assert.ok(parent,file);assert.equal(t.schema,2);
 const m=new Tank1Model(makeNativeDynamicDrawRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
 const fullSnapshots=[];
 const snapshotHash=s=>{
  const fullHash=hash(s),tail=m.nativeDrawTail.map(e=>[e.kind,e.rank.drawRank,e.kind==='slot'?e.ref.id:e.kind==='overlay'?null:[e.ref.x,e.ref.y]]);
  const oldFullHash=hash(normalize(s));
  for(const node of s.entities)delete node.state.nativeCrosshairTimer;
  const projectedHash=hash(s);
  fullSnapshots.push({tick:m.tickCount,fullHash,oldFullHash,projectedHash,tail});
  return projectedHash;
 };
 const h=makeHeldTraceHost(m,{record:false,rendered:true,snapshotHash});
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.drainEvents();h.tick();}
  else if(op==='r')h.draw();
  else{assert.ok(['d','m','u','c'].includes(op));h.input(op,x,y,b);}
 }
 const actual=h.finish();
 const rng=m.random.snapshotState();rng.algorithm=oldMode;
 const normalized={...actual,final:{...actual.final,rng:hash(rng)}};
 const fields=[];
 for(const [k,v] of Object.entries(withoutPaint(normalized))){
  try{assert.deepEqual(v,withoutPaint(parent.report)[k]);}catch{fields.push(k);}
 }
 const previousFull=parent.fullSnapshots;
 const fullExact=fullSnapshots.length===previousFull.length&&fullSnapshots.every((s,i)=>s.tick===previousFull[i].tick&&s.oldFullHash===previousFull[i].fullHash);
 const gameplayProjectionExact=fields.length===0&&fullExact;
 results.push({file,commands:t.commands.length,gameplayProjectionExact,fullExact,changedFields:fields,oldPaintHash:parent.report.draw.commands.sha256,paintChanged:actual.draw.commands.sha256!==parent.report.draw.commands.sha256,fullSnapshots,report:actual});
 writeFileSync(out,JSON.stringify({scope:'Fixed physical/update/draw stream. Exact parent gameplay report and previous full snapshots after removing only new order fields and normalizing experiment label; inherited crosshair projection also checked. All deviations retained.',results},null,2));
 console.log(file,'exact',gameplayProjectionExact,'changed',fields,'full',fullExact,'draws',actual.draw.draws);
}
