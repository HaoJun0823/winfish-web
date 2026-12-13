// SPDX-License-Identifier: AGPL-3.0-only
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runLevelMatrix,levelSeeds} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),temp=mkdtempSync(join(tmpdir(),'guppy-prefix-'));
const results=[];
try{
 for(const mode of ['pet','guppy'])for(const order of ['rtl','ltr']){
  const dir=join(temp,mode+'-'+order);mkdirSync(join(dir,'dist'),{recursive:true});
  const barrel=pathToFileURL(join(root,'dist/index.js')).href;
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');
  writeFileSync(join(dir,'dist/index.js'),`export * from ${JSON.stringify(barrel)};
import {makeNativePetRandom,makeNativeGuppyRandom} from ${JSON.stringify(barrel)};
export const makeRunRandom=seed=>${mode==='pet'?'makeNativePetRandom':'makeNativeGuppyRandom'}(seed,seed,${JSON.stringify(order)});`);
  for(const policy of ['legacy','above']){
   for(const spec0 of breederCases)for(const seed of levelSeeds){
    const spec={...spec0,limit:1200};
    let audit;
    const rows=await runLevelMatrix(dir,[spec],[seed],{feedingPolicy:policy,observe:({model:m})=>{
     const b=m.breeders[0];
     audit={mode,order,policy,case:spec.id,seed,initialBreeder:{x:b.x,y:b.y,hunger:b.hunger,state:b.state},
      firstMeal:null,firstBirth:null,firstFood:null,firstBreederDeath:null,firstGuppyGlobalDraw:null,firstGuppyStateDraw:null};
     const recordInputs=mode==='guppy'&&order==='rtl'&&[17,101,2026].includes(seed);
     let depth=0,inTick=false;
     if(recordInputs){
      audit.actions=[];
      for(const name of ['dropFood','buyBreeder','buyGuppy','buyFoodQuality','buyFoodQuantity','buyOscar','buyUltra','buyWeapon','buyEgg','shoot','pointerDown','pointerUp','acceptWarning','acceptLoan','acceptRescue']){
       const orig=m[name];m[name]=function(...args){
        const outer=depth++===0&&!inTick;
        try{
         const value=orig.apply(this,args);
         if(outer)audit.actions.push({tick:this.tickCount,method:name,args,result:typeof value==='boolean'?value:null});
         return value;
        }finally{depth--;}
       };
      }
     }
     m.random.native.global.trace=d=>{
      if(d.site.startsWith('Fish::Init')&&audit.firstGuppyGlobalDraw===null)audit.firstGuppyGlobalDraw={tick:m.tickCount,...d};
      if(d.site==='Fish::Update/stateChance'&&audit.firstGuppyStateDraw===null)audit.firstGuppyStateDraw={tick:m.tickCount,...d};
     };
     return {
      before:model=>{inTick=true;if(!audit.firstFood&&model.food.length){const f=model.food[0];audit.firstFood={tick:model.tickCount,x:f.x,y:f.y,delay:f.delay};}},
      after:model=>{
       inTick=false;
       if(!audit.firstMeal&&b.timesFed)audit.firstMeal={tick:model.tickCount,hunger:b.hunger,x:b.x,y:b.y};
       if(!audit.firstBirth&&model.fish.length){const f=model.fish[0];audit.firstBirth={tick:model.tickCount,age:f.age,x:f.x,y:f.y,vx:f.vx,hunger:f.hunger,state:f.state};}
       if(audit.firstBreederDeath===null&&b.dead)audit.firstBreederDeath=model.tickCount;
      },
      finish:(model,outcome)=>{audit.prefixOutcome=outcome;audit.ticks=model.tickCount;audit.breeders=model.breeders.length;audit.fish=model.fish.length;}
     };
    }});
    audit.coverage=rows[0].coverage;results.push(audit);
   }
  }
 }
 console.log(JSON.stringify({scope:'First 1200 ticks of unchanged normal-action driver; timeout means prefix completed, not full game failure. Web differential, not native Board trace.',results},null,2));
}finally{rmSync(temp,{recursive:true,force:true});}
