// SPDX-License-Identifier: AGPL-3.0-only
// Independent C++ standard MT arithmetic + explicit startup projection.
// No original WinFish executable or uninitialized heap assumptions.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {makeNativePetRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeTank4Prelude,nativeFishPetConstructorProjection} from '../../dist/gameplay/NativeTank4Start.js';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
const [exe,out]=process.argv.slice(2);
if(!exe||!out)throw Error('Usage: node tools/qa/native-feeding-pet-startup-audit.mjs <compiled-cpp> <new-output>');
mkdirSync(out);
const hash=b=>createHash('sha256').update(b).digest('hex'),fields=p=>[p.prev,Math.round(p.vx*10),Math.round(p.speedMod*10),p.state];
const inputs=[],rows=[],actual=[];
const all=Array.from({length:24},(_,i)=>i);
const combos=[[4],[20],[20,4],[20,3,4],[16,4,13],[17,20,4,3],[3,13,16,17],[]];
let id=0,constructorCases=0,boardCases=0,seedDraws=0,globalDraws=0;
for(const seed of [0,17,101,2026,65537,0xffffffff])for(const global of [17,101,2026])for(const order of ['rtl','ltr']){
 for(const pets of [...combos,null]){
  const r=makeNativePetRandom(seed,global,order);
  let sc=0,gc=0;r.native.seed.trace=()=>sc++;r.native.global.trace=()=>gc++;
  const serial=++id,n=pets===null?-1:pets.length;
  inputs.push([serial,seed,global,order==='rtl'?1:0,n,...(pets??[])].join(' '));
  let row=[serial];
  if(pets===null){
   const p=nativeFishPetConstructorProjection(r.native,21);
   row.push(...fields(p),p.dropInterval);constructorCases++;
  }else{
   const start=nativeTank4Prelude(r.native,pets);
   row.push(...start.lighting,start.bubbles.length,...start.bubbles.flatMap(b=>[b.type,b.x,b.y,b.speed]),pets.length,
     ...start.pets.flatMap(p=>[p.id,p.x,p.y,...fields(p),p.shadowY]),start.x,start.y);
   const m=new Tank1Model(makeNativePetRandom(seed,global,order),3,pets,4,0,false,all,4);
   for(const p of start.pets){
    const q=({3:m.prego,4:m.zorf,13:m.blip,16:m.amp,17:m.gash,20:m.brinkley})[p.id];
    assert.deepEqual([q.x,q.y,q.prev,q.vx,q.speedMod,q.nativeMotion.state],[p.x,p.y,p.prev,p.vx,p.speedMod,p.state]);
   }
   assert.deepEqual([m.breeders[0].x,m.breeders[0].y],[start.x,start.y]);
   // Breeder's six seed-stream initialization rolls plus Shadow.
   // Neither actual construction nor this verification consumes extra GLOBAL.
   const control=makeNativePetRandom(r.snapshotState());
   for(const bound of [2,3,200,2,10,400,5])control.bounded(bound);
   assert.deepEqual(captureRun(m).rng,control.snapshotState());
   actual.push({serial,seed,global,order,pets,seedIndex:control.native.seed.snapshot().index,globalIndex:control.native.global.snapshot().index});
   boardCases++;
  }
  seedDraws+=sc;globalDraws+=gc;
  row.push(sc,gc,r.native.seed.next(),r.native.global.next());rows.push(row.join(' '));
 }
}
const input=inputs.join('\n')+'\n',web=rows.join('\n')+'\n';
const proc=spawnSync(resolve(exe),[],{input,maxBuffer:16*1024*1024,timeout:30000});
assert.equal(proc.status,0,`${proc.error??''} ${proc.stderr}`);
const cpp=proc.stdout.toString('utf8').replace(/\r\n/g,'\n');
assert.equal(cpp,web,'C++/Web startup projection mismatch');
const report={scope:'Independent std::mt19937 and public-source projection; explicit pet-layer Board startup; not original WinFish execution',cases:id,boardCases,constructorOnlyCases:constructorCases,
 seedDraws,globalDraws,actualBoardChecks:actual.length,allExact:true,inputSha256:hash(input),cppSha256:hash(cpp),webSha256:hash(web)};
for(const [name,text] of [['inputs.txt',input],['cpp-output.txt',cpp],['web-output.txt',web],['actual-board-checks.json',JSON.stringify(actual,null,2)+'\n'],['report.json',JSON.stringify(report,null,2)+'\n']])writeFileSync(join(out,name),text);
console.log(JSON.stringify(report,null,2));
