// SPDX-License-Identifier: AGPL-3.0-only
// Independent normal-action levels; no forced growth, money, invasions,
// unlocks or retries. Report outcome separately from feature coverage.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {feedingPolicies,diagnosticFeedingPoint} from './bonus-adventure-replay.mjs';
export const levelSeeds=[17,101,2026,65537];
export const levelCases=[
 {id:'1-1',tank:1,level:1,pets:[],limit:24000},
 {id:'1-2',tank:1,level:2,pets:[0],limit:48000},
 {id:'4-1',tank:4,level:1,pets:[1,3,14],limit:100000},
 {id:'bonus-1-1',tank:1,level:1,pets:[0,1,2],bonus:true,limit:48000}
];
export const ultraLevelCases=[
 {id:'4-2-ultra',tank:4,level:2,pets:[3,13,15],limit:100000,ultra:true}
];
export const groundLevelCases=[
 {id:'4-4-ground',tank:4,level:4,pets:[3,13,17],limit:180000,ultra:true,ground:true}
];
export const gekkoLevelCases=[
 {id:'3-2-gekko',tank:3,level:2,pets:[1,3,10],limit:240000,gekko:true},
 {id:'3-3-gekko',tank:3,level:3,pets:[1,3,9],limit:240000,gekko:true}
];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function runLevelMatrix(directory,selectedCases=levelCases,selectedSeeds=levelSeeds,{feedingPolicy='legacy',observe,makeDriver,randomFactory,weaponGoal=8}={}){
 if(!Object.hasOwn(feedingPolicies,feedingPolicy))throw Error('Unknown feeding policy');
 const {Tank1Model,makeRunRandom,captureRun,restoreRun,Gus,Psychosquid,Bilaterus,EnergyBall}=await import(pathToFileURL(resolve(directory,'dist/index.js')).href);
 const results=[];
 for(const spec of selectedCases)for(const seed of selectedSeeds){
  const m=new Tank1Model((randomFactory??makeRunRandom)(seed),spec.level,spec.pets,spec.tank,0,!!spec.bonus,
   spec.bonus?Array.from({length:24},(_,i)=>i):undefined);
  const coverage={births:0,oscarBought:false,breederAndGuppy:false,coins:0,shots:0,food:0,kills:0,warnings:0,loans:0,rescues:0};
  if(spec.ultra)Object.assign(coverage,{ultraBought:false,treasures:0,ultraMeals:0});
  if(spec.gekko)Object.assign(coverage,{grubberBought:false,gekkoBought:false,larvaeSold:0,gekkoMeals:0,pearls:0});
  const observer=observe?.({spec,seed,model:m});
  const act=makeDriver?await makeDriver({spec,seed,model:m}):m;
  const start={money:m.money,fish:m.fish.length,breeders:m.breeders.length,weapon:m.weaponLevel};
  const trace=[],seen=new Set();
  let outcome='timeout',checkpointCount=0,iterations=0;
  for(;iterations<spec.limit;iterations++){
   for(const e of act.drainEvents()){
    if(e.kind==='warning'){coverage.warnings++;act.acceptWarning();}
    if(e.kind==='loan'){coverage.loans++;act.acceptLoan();}
    if(e.kind==='rescue'){coverage.rescues++;act.acceptRescue();}
    if(e.kind==='sound'&&e.name==='BABY')coverage.births++;
    if(e.kind==='sound'&&e.name==='EXPLOSION1')coverage.kills++;
   }
   if(m.won){outcome='win';break;}
   if(spec.ground)for(const a of m.aliens)seen.add(a.constructor.name);
   if(m.paused){outcome=m.livestock.length?'paused':'gameover';break;}
   if(m.alien instanceof Gus){
    if(m.food.length<m.foodLimit&&act.dropFood(clamp(m.alien.x+80,31,586),clamp(m.alien.y+55,61,379)))coverage.food++;
   }else{
    for(const b of [...m.missiles])if(!b.shield&&!b.removed){
     if(b instanceof EnergyBall){
      if(b.reflected)continue;
      const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
      const h=a instanceof Bilaterus?40:80,dx=a?a.x+h-b.x-40:0,dy=a?a.y+h-b.y-40:1,l=Math.hypot(dx,dy)||1;
      act.shoot(b.x+40-dx/l*25,b.y+40-dy/l*25);
     }else act.shoot(b.x+40,b.y+40);
    }
    for(const a of [...m.aliens])if(!a.hitFlash&&!(a instanceof Psychosquid&&a.healing)){
     const h=a instanceof Bilaterus?40:80;
     const f=[...m.alienTargets].sort((p,q)=>Math.hypot(p.x+p.halfSize-a.x-h,p.y+p.halfSize-a.y-h)-Math.hypot(q.x+q.halfSize-a.x-h,q.y+q.halfSize-a.y-h))[0];
     const x=spec.tank===1?a.x+h:a.x+(a.x<100||a.x>440||!f?h:f.x+f.halfSize<a.x+h?h*.4:h*1.6);
     const y=spec.tank===1?a.y+h:a.y+(f&&f.y+f.halfSize<a.y+h?h*.4:h*1.6);
     if(act.shoot(x,y))coverage.shots++;
    }
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed){
    if(spec.gekko&&c.kind==='larva'&&m.gekkos.length)continue;
    act.pointerDown(c.x+36,c.y+36);act.pointerUp();
    if(c.collected){
     coverage.coins++;if(spec.ultra&&c.kind==='treasure')coverage.treasures++;
     if(spec.gekko&&c.kind==='larva')coverage.larvaeSold++;
     if(spec.gekko&&c.kind==='gekko-pearl')coverage.pearls++;
    }
   }
   if(spec.tank===4){
    if(m.breederUnlocked&&m.breeders.length<(spec.ultra?6:3)&&m.money>=350)act.buyBreeder();
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)act.buyFoodQuality();
    if(m.foodQuantityUnlocked&&m.foodLimit<(spec.ultra?8:4)&&m.money>=600)act.buyFoodQuantity();
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<(spec.ultra?m.ultras.length*2+2:1)&&m.fish.filter(f=>f.size===0).length>=2)coverage.oscarBought=act.buyOscar()||coverage.oscarBought;
    if(spec.ultra&&m.ultraUnlocked&&m.money>=12500&&m.ultras.length<3&&m.oscars.length>=2)coverage.ultraBought=act.buyUltra()||coverage.ultraBought;
    if(m.weaponUnlocked&&m.weaponLevel<weaponGoal&&m.money>=6500)act.buyWeapon();
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&coverage.oscarBought&&(!spec.ultra||coverage.ultraBought&&coverage.treasures>0))act.buyEgg();
   }else if(spec.gekko){
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)act.buyFoodQuality();
    if(m.foodQuantityUnlocked&&m.foodLimit<5&&m.money>=550)act.buyFoodQuantity();
    if(m.guppyUnlocked&&m.money>=250&&(m.fish.length<3||m.grubbers.length&&m.fish.length<6&&m.fish.filter(f=>f.size===0).length<2))act.buyGuppy();
    if(m.grubberUnlocked&&!m.grubbers.length&&m.money>=1000)coverage.grubberBought=act.buyGrubber()||coverage.grubberBought;
    if(m.gekkoUnlocked&&!m.gekkos.length&&m.money>=2300&&m.grubbers.length)coverage.gekkoBought=act.buyGekko()||coverage.gekkoBought;
    if(m.weaponUnlocked&&m.weaponLevel<7&&m.money>=2500)act.buyWeapon();
    if(m.eggUnlocked&&m.money>=m.eggPrice+500&&coverage.grubberBought&&coverage.gekkoBought&&coverage.larvaeSold&&coverage.pearls&&coverage.gekkoMeals)act.buyEgg();
   }else{
    if(m.foodQualityUnlocked&&m.foodType===0&&m.money>=205)act.buyFoodQuality();
    if(m.foodQuantityUnlocked&&m.foodLimit===1&&m.money>=305)act.buyFoodQuantity();
    if(m.eggUnlocked&&m.money>=m.eggPrice+(spec.level===1?0:10))act.buyEgg();
   }
   if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
    const pool=spec.tank===4?[...m.breeders,...m.fish.filter(f=>f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8)]:spec.gekko?m.fish.filter(f=>f.size>0||!m.grubbers.length||m.fish.length<=2):m.fish;
    const f=[...pool].sort((a,b)=>a.hunger-b.hunger)[0];
    const threshold=feedingPolicy==='legacy'?(spec.level===1&&spec.tank===1?480:490):feedingPolicies[feedingPolicy].threshold;
    if(f&&f.hunger<threshold){
     const {x,y}=diagnosticFeedingPoint(f,feedingPolicy);
     if(act.dropFood(x,y))coverage.food++;
    }
   }
   observer?.before?.(m);
   const meals=spec.ultra?m.ultras.map(f=>[f,f.timesFed]):[];
   const gekkoMeals=spec.gekko?m.gekkos.map(f=>[f,f.timesFed]):[];
   act.tick();
   observer?.after?.(m);
   if(spec.gekko)for(const [f,before] of gekkoMeals)coverage.gekkoMeals+=Math.max(0,f.timesFed-before);
   if(spec.ultra)for(const [f,before] of meals)coverage.ultraMeals+=Math.max(0,f.timesFed-before);
   coverage.breederAndGuppy||=m.breeders.some(f=>f.size>=1)&&m.fish.length>0;
   if(iterations%600===0){
    const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
    assert.deepEqual(captureRun(copy),snap,spec.id+'/'+seed+' @ '+m.tickCount);
    checkpointCount++;trace.push([m.tickCount,hash(snap)]);
   }
  }
  if(m.won)outcome='win';
  else if(m.paused&&!m.livestock.length)outcome='gameover';
  if(spec.ground)coverage.seen=[...seen].sort();
  observer?.finish?.(m,outcome);
  if(makeDriver)act.finish?.(outcome);
  results.push({case:spec.id,seed,outcome,iterations,ticks:m.tickCount,start,end:{money:m.money,fish:m.fish.length,breeders:m.breeders.length,eggs:m.eggPieces,weapon:m.weaponLevel},coverage,checkpointCount,traceHash:hash(trace)});
 }
 return results;
}
export function summarizeLevels(rows){
 return [...new Set(rows.map(r=>r.case))].map(id=>{
  const group=rows.filter(r=>r.case===id);
  return {case:id,trials:group.length,wins:group.filter(r=>r.outcome==='win').length,gameovers:group.filter(r=>r.outcome==='gameover').length,timeouts:group.filter(r=>r.outcome==='timeout').length,paused:group.filter(r=>r.outcome==='paused').length,birthCoverage:group.filter(r=>r.coverage.births>0).length,breederAndGuppy:group.filter(r=>r.coverage.breederAndGuppy).length,checkpointCount:group.reduce((s,r)=>s+r.checkpointCount,0)};
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),selected=args.includes('--gekko')?gekkoLevelCases:args.includes('--ground')?groundLevelCases:args.includes('--ultra')?ultraLevelCases:levelCases;
 const dirs=args.filter(a=>a!=='--ultra'&&a!=='--ground'&&a!=='--gekko');if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const runs=[];
 for(const dir of dirs){const results=await runLevelMatrix(dir,selected);runs.push({directory:resolve(dir),summary:summarizeLevels(results),results});}
 console.log(JSON.stringify({schema:1,seeds:levelSeeds,cases:selected,runs},null,2));
}
