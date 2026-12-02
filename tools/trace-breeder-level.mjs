// SPDX-License-Identifier: AGPL-3.0-only
// Reproduce the archived Tank4-3 failure using the same independent
// economic player. Observation is optional and never mutates the model.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix} from './compare-level-matrix.mjs';
import {breederCases} from './compare-breeder-feeding.mjs';
export function makeBreederLevelObserver(){
 const ids=new WeakMap(),events=[],samples=[];let next=0,prior=[],aliens=[];
 const id=f=>{if(!ids.has(f))ids.set(f,++next);return ids.get(f);};
 const fish=f=>({id:id(f),species:f.constructor.name,x:f.x,y:f.y,hunger:f.hunger,size:f.size,fed:f.timesFed,dead:f.dead});
 const counts=m=>Object.fromEntries(['fish','breeders','oscars','ultras'].map(k=>[k,m[k].length]));
 const sample=m=>({tick:m.tickCount,money:m.money,pending:m.pendingMoney,foodLimit:m.foodLimit,foodType:m.foodType,weapon:m.weaponLevel,livestock:counts(m),aliens:m.aliens.map(a=>a.constructor.name),eggPieces:m.eggPieces,eggUnlocked:m.eggUnlocked});
 let lastCounts='',lastAliens='';
 return {
  before(m){prior=m.livestock.map(f=>[f,fish(f)]);aliens=m.aliens.map(a=>a.constructor.name);},
  after(m){
   for(const [f,p] of prior){
    if(!p.dead&&f.dead)events.push({kind:'death',tick:m.tickCount,before:p,after:fish(f),aliens});
    else if(f.timesFed>p.fed&&p.species==='Breeder')events.push({kind:'breeder-meal',tick:m.tickCount,before:p,after:fish(f)});
   }
   const row=sample(m),c=JSON.stringify(row.livestock),a=JSON.stringify(row.aliens);
   if(m.tickCount%100===0||c!==lastCounts||a!==lastAliens||m.paused||m.won){
    samples.push(row);lastCounts=c;lastAliens=a;
   }
  },
  finish(m,outcome){samples.push({...sample(m),outcome});},
  result(){return {events,samples};}
 };
}
export async function traceBreederLevel(directory,seed=17,feedingPolicy='above'){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Expected uint32 seed');
 const observer=makeBreederLevelObserver();
 const [result]=await runLevelMatrix(directory,[breederCases[0]],[seed],{feedingPolicy,observe:()=>observer});
 return {seed,feedingPolicy,result,...observer.result()};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),dirs=[];
 let seed=17,feedingPolicy='above';
 for(let i=0;i<args.length;i++){
  if(args[i]==='--seed')seed=Number(args[++i]);
  else if(args[i]==='--feeding-policy')feedingPolicy=args[++i];
  else if(args[i].startsWith('--'))throw Error('Unknown argument '+args[i]);
  else dirs.push(args[i]);
 }
 if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const runs=[];
 for(const directory of dirs)runs.push({directory:resolve(directory),...await traceBreederLevel(directory,seed,feedingPolicy)});
 console.log(JSON.stringify({schema:1,runs},null,2));
}
