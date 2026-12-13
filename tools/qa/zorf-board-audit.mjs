// SPDX-License-Identifier: AGPL-3.0-only
// Deterministic, no-player-input Web observation. Not a native oracle.
import {writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const [parent,current,out]=process.argv.slice(2);
if(!parent||!current||!out)throw Error('Usage: node tools/qa/zorf-board-audit.mjs <built-parent> <built-current> <new-report.json>');
async function observe(repo,seed,pets){
 const {Tank1Model,makeRunRandom}=await import(pathToFileURL(join(resolve(repo),'dist/index.js')));
 const m=new Tank1Model(makeRunRandom(seed),3,pets,4,0,false,Array.from({length:24},(_,i)=>i),4,'adventure');
 const b=m.breeders[0], seen=new Set(), drops=[], meals=[];
 let step=0,previousFed=b.timesFed, firstGrowth=null;
 const start={x:b.x,y:b.y,hunger:b.hunger,money:m.money,fish:m.fish.length};
 while(step<1200&&!m.paused&&!m.won){
  m.tick();step++;
  for(const f of m.food)if(!seen.has(f)){
   seen.add(f);drops.push({step,x:f.x,y:f.y,type:f.type,delay:f.delay,age:f.age});
  }
  if(b.timesFed!==previousFed){meals.push({step,count:b.timesFed-previousFed,hunger:b.hunger});previousFed=b.timesFed;}
  if(firstGrowth===null&&b.size>0)firstGrowth=step;
 }
 return {seed,pets,start,steps:step,paused:m.paused,won:m.won,alive:m.breeders.includes(b)&&!b.dead,finalHunger:b.hunger,finalMoney:m.money,firstGrowth,fish:m.fish.length,drops,meals};
}
const cases=[];
for(const seed of [17,101,2026,65537])for(const pets of [[4],[4,20]]){
 const a=await observe(parent,seed,pets),b=await observe(current,seed,pets);
 if(!isDeepStrictEqual(a,await observe(parent,seed,pets))||!isDeepStrictEqual(b,await observe(current,seed,pets)))throw Error('Non-deterministic observation');
 if(!isDeepStrictEqual(a.start,b.start))throw Error('Starting state changed');
 cases.push({seed,pets,parent:a,current:b});
}
writeFileSync(out,JSON.stringify({scope:'Web no-input observation, no forced hunger, money, timer, or player actions; natural pauses stop observation; not native or win certification',cases},null,2)+'\n',{flag:'wx'});
console.table(cases.map(({seed,pets,parent:a,current:b})=>({seed,pets:pets.join('+'),oldDrops:a.drops.length,newDrops:b.drops.length,oldMeals:a.meals.length,newMeals:b.meals.length,oldSteps:a.steps,newSteps:b.steps,oldAlive:a.alive,newAlive:b.alive})));
