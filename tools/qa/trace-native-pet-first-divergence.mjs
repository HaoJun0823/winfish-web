// SPDX-License-Identifier: AGPL-3.0-only
// Real model + existing fixed diagnostic driver, prefix only. This is
// Web-to-Web differential evidence, not a native Board replay.
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runLevelMatrix} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),temp=mkdtempSync(join(tmpdir(),'pet-prefix-'));
const results={};
try{
 for(const mode of ['widget','pet']){
  const dir=join(temp,mode);mkdirSync(join(dir,'dist'),{recursive:true});
  const barrel=pathToFileURL(join(root,'dist/index.js')).href;
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');
  writeFileSync(join(dir,'dist/index.js'),`export * from ${JSON.stringify(barrel)};
import {makeNativeWidgetRandom,makeNativePetRandom} from ${JSON.stringify(barrel)};
export const makeRunRandom=seed=>${mode==='widget'?'makeNativeWidgetRandom':'makeNativePetRandom'}(seed,seed,'ltr');`);
  const trace=[],draws=[];
  const capture=m=>({
   tick:m.tickCount,seedIndex:m.random.native.seed.snapshot().index,globalIndex:m.random.native.global.snapshot().index,
   pets:[m.prego,m.blip,m.amp,m.gash].filter(Boolean).map(p=>({type:p.constructor.name,x:p.x,y:p.y,vx:p.vx,vy:p.vy,frame:p.frame,age:p.age,motion:p.nativeMotion?{...p.nativeMotion}:undefined})),
   breeders:m.breeders.map(f=>({x:f.x,y:f.y,hunger:f.hunger,vx:f.vx,vy:f.vy})),
   food:m.food.map(f=>({x:f.x,y:f.y,delay:f.delay})),fish:m.fish.map(f=>({x:f.x,y:f.y,hunger:f.hunger})),
  });
  const spec={...breederCases.find(c=>c.id==='4-4-ground'),limit:80};
  await runLevelMatrix(dir,[spec],[101],{feedingPolicy:'legacy',observe:({model:m})=>{
   trace.push({...capture(m),draws:[]});
   for(const stream of ['seed','global'])m.random.native[stream].trace=d=>draws.push({stream,...d});
   return {after:m=>trace.push({...capture(m),draws:draws.splice(0)})};
  }});
  results[mode]=trace;
 }
 const a=results.widget,b=results.pet;
 const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 const seedRaw=x=>x.draws.filter(d=>d.stream==='seed').map(d=>d.raw);
 const first=predicate=>a.findIndex((x,i)=>b[i]&&!predicate(x,b[i]));
 console.log(JSON.stringify({scope:'Tank4-4 seed101 LTR, first 80 ticks, unchanged legacy driver; prefix-only Web differential',firstPetPositionDifference:first((x,y)=>same(x.pets.map(p=>[p.x,p.y]),y.pets.map(p=>[p.x,p.y]))),
  firstSeedDrawDifference:first((x,y)=>same(seedRaw(x),seedRaw(y))),firstBreederDifference:first((x,y)=>same(x.breeders,y.breeders)),results},null,2));
}finally{rmSync(temp,{recursive:true,force:true});}
