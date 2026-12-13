// SPDX-License-Identifier: AGPL-3.0-only
// Fixed archived replay against Widget-Clip, with independent sampling metadata coverage.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldTraceHost,readHeldTrace} from './native-held-level-driver.mjs';
const dir=resolve(process.argv[2]),out=resolve(process.argv[3]);
const prior=new Map(JSON.parse(readFileSync(process.argv[4],'utf8')).map(r=>[r.file,r]));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parentMode='native-mt-tank4-crown-order-experiment';
const oldMode='native-mt-tank4-held-draw-experiment';
const results=[];
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json.gz')).sort()){
 const t=readHeldTrace(join(dir,file)),{spec,seed,order}=t,parent=prior.get(file);
 assert.ok(parent,file);assert.equal(t.schema,2);
 const m=new Tank1Model(makeNativeCrownOrderRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
 const fullSnapshots=[];
 const snapshotHash=s=>{
  const fullHash=hash(s),pending=m.fish.filter(f=>f.nativeCrownPending).length;
  const bil=m.aliens.filter(a=>a.nativeBilOrder).map(a=>a.nativeBilOrder);
  s.rng.algorithm=parentMode;
  const parentHash=hash(s);
  s.rng.algorithm=oldMode;delete s.state.nativeDrawOrder;
  for(const slot of s.state.nativeMenu)delete slot.drawRank;
  for(const node of s.entities){delete node.state.nativeCrownPending;delete node.state.nativeCrosshairTimer;if(node.state.nativeMissile)delete node.state.nativeMissile.drawRank;}
  for(const f of s.state.nativeBilFragments)delete f.nativeMissile.drawRank;
  const projectedHash=hash(s);
  fullSnapshots.push({tick:m.tickCount,fullHash,parentHash,projectedHash,pending,bil});
  return projectedHash;
 };
 const sampling={nearest:0,linear:0,missing:0,scaled:0,mirrored:0,additive:0,linearByArt:{}};
 const h=makeHeldTraceHost(m,{record:false,rendered:true,snapshotHash,onDraw(commands){
  for(const q of commands){
   if(q.kind!=='image')continue;
   if(q.sampling==='nearest'||q.sampling==='linear')sampling[q.sampling]++;
   else sampling.missing++;
   if(q.src.mWidth!==q.dest.mWidth||q.src.mHeight!==q.dest.mHeight)sampling.scaled++;
   if(q.mirror)sampling.mirrored++;
   if(q.mode===1)sampling.additive++;
   if(q.sampling==='linear')sampling.linearByArt[q.image.mFilePath]=(sampling.linearByArt[q.image.mFilePath]??0)+1;
  }
 }});
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.drainEvents();h.tick();}
  else if(op==='r')h.draw();
  else{assert.ok(['d','m','u','c'].includes(op));h.input(op,x,y,b);}
 }
 const actual=h.finish(),rng=m.random.snapshotState();rng.algorithm=parentMode;
 const normalized={...actual,final:{...actual.final,rng:hash(rng)}};
 const fields=[];
 for(const [k,v] of Object.entries(normalized)){
  try{assert.deepEqual(v,parent.report[k]);}catch{fields.push(k);}
 }
 const previousFull=parent.fullSnapshots;
 const fullExact=fullSnapshots.length===previousFull.length&&fullSnapshots.every((s,i)=>s.tick===previousFull[i].tick&&s.parentHash===previousFull[i].fullHash);
 const firstDifference=fullSnapshots.findIndex((s,i)=>s.tick!==previousFull[i]?.tick||s.parentHash!==previousFull[i]?.fullHash);
 const gameplayProjectionExact=fields.length===0&&fullExact;
 results.push({file,commands:t.commands.length,gameplayProjectionExact,fullExact,firstDifference,changedFields:fields,sampling,oldPaintHash:parent.report.draw.commands.sha256,paintChanged:actual.draw.commands.sha256!==parent.report.draw.commands.sha256,fullSnapshots,report:actual});
 writeFileSync(out,JSON.stringify({scope:'Fixed input/update/draw; exact direct-parent full checkpoints and existing command hashes. New sampling metadata measured separately (not included in historical paint hashes).',results},null,2));
 console.log(file,'exact',gameplayProjectionExact,'changed',fields,'full',fullExact,'first',firstDifference,'draws',actual.draw.draws);
}
