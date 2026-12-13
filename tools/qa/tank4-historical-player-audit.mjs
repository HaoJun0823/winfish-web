// SPDX-License-Identifier: AGPL-3.0-only
// The historical player and its original assertions are the immutable
// input to this QA tool. "above" is an explicit independent control,
// preserved as diagnostic evidence, not an active release gate or a native oracle.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {compileFunction} from 'node:vm';
import * as game from '../../dist/index.js';
import {diagnosticFeedingPoint} from '../bonus-adventure-replay.mjs';

export const PLAYER_SHA='08163e783059de20f3515f62e59083784f55e636788d6a631ebd4dbfe50955ca';
const hash=s=>createHash('sha256').update(s).digest('hex');
const sourcePath=fileURLToPath(new URL('./fixtures/tank4-final.historical.mjs.txt',import.meta.url));
export const cases=Object.freeze([{level:3,pets:[3,13,16]},{level:4,pets:[3,13,17]},{level:5,pets:[3,13,18]}]);
export const seeds=Object.freeze([17,101,2026,65537]);
export function playerSource(bytes,policy){
 assert.equal(hash(bytes),PLAYER_SHA,'historical player pin mismatch');
 assert.ok(['legacy','above'].includes(policy),'unknown control');
 const text=bytes.toString('utf8');
 const start=text.indexOf('function play(level,pets,seed){');
 const end=text.indexOf("test('Tank 4-3 normal-action win",start);
 assert.ok(start>=0&&end>start,'historical player anchors');
 const original=text.slice(start,end).trimEnd();
 const aim='Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18))';
 assert.equal(original.split(aim).length,2,'ambiguous historical aim');
 const source=policy==='above'?original.replace(aim,"...aimAbove(f)"):original;
 return {source,originalSha256:hash(original),executedSha256:hash(source),changedAim:policy==='above'};
}
const compact=m=>({
 tick:m.tickCount,won:m.won,paused:m.paused,money:m.money,eggs:m.eggPieces,
 fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,
 aliens:m.aliens.map(a=>a.constructor.name),waiting:m.waiting??null,
 foodType:m.foodType,foodLimit:m.foodLimit,weapon:m.weaponLevel
});
const fishState=f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,hunger:f.hunger,size:f.size,timesFed:f.timesFed,dead:f.dead});
const foodState=f=>({x:f.x,y:f.y,delay:f.delay,fade:f.fade,age:f.age});
export function auditPlayer(level,seed,policy,{classes=game,bytes=readFileSync(sourcePath)}={}){
 const spec=cases.find(c=>c.level===level);assert.ok(spec,'unknown level');
 assert.ok(seeds.includes(seed),'seed outside declared matrix');
 const extracted=playerSource(bytes,policy),rows=[],drops=[],first={},checkpoints=[],counts={updates:0,foodAttempts:0,foodAccepted:0,meals:0,babies:0,kills:0,heals:0,ampActivations:0,eggPurchases:0};
 const actionHash=createHash('sha256'),stateHash=createHash('sha256');
 let m,initial,initialBreeder,draws=0,randomState=seed>>>0,peakFish=0,peakBreeders=0;
 const random=()=>{draws++;randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;};
 const note=(key,value)=>{if(!Object.hasOwn(first,key))first[key]=value;};
 const track=(name,args,result)=>actionHash.update(JSON.stringify([m.tickCount,name,args,result])+'\n');
 const model=(l,pets,s)=>{
  assert.equal(l,level);assert.deepEqual(pets,spec.pets);assert.equal(s,seed);assert.ok(!m);
  m=new classes.Tank1Model(random,l,pets,4);initial=compact(m);initialBreeder=m.breeders[0];
  assert.ok(initialBreeder,'missing initial breeder');
  const wrap=(name,fn)=>{const original=m[name].bind(m);m[name]=(...args)=>fn(original,args);};
  for(const name of ['pointerDown','shoot','buyBreeder','buyFoodQuality','buyFoodQuantity','buyOscar','buyUltra','buyWeapon','buyEgg']){
   wrap(name,(original,args)=>{
    const interval=m.amp?.chargeInterval,before=m.eggPieces;
    const result=original(...args);track(name,args,result??null);
    if(interval!==undefined&&m.amp.chargeInterval!==interval){counts.ampActivations++;note('amp',{tick:m.tickCount,intervalBefore:interval,intervalAfter:m.amp.chargeInterval});}
    if(m.eggPieces>before){counts.eggPurchases++;note('egg',{tick:m.tickCount,pieces:m.eggPieces});}
    return result;
   });
  }
  wrap('dropFood',(original,args)=>{
   const prior=new Set(m.food),result=original(...args);counts.foodAttempts++;
   if(result)counts.foodAccepted++;
   const added=m.food.filter(f=>!prior.has(f)).map(foodState);
   track('dropFood',args,{result,added});
   if(m.tickCount<=408)drops.push({tick:m.tickCount,click:args,accepted:result,food:added});
   if(result)note('drop',{tick:m.tickCount,click:args,food:added});
   return result;
  });
  wrap('drainEvents',(original,args)=>{
   const events=original(...args);
   for(const e of events){
    if(e.kind==='sound'){
     if(e.name==='BABY'){counts.babies++;note('birth',{tick:m.tickCount});}
     if(e.name==='EXPLOSION1'){counts.kills++;note('kill',{tick:m.tickCount});}
     if(e.name==='HEAL'){counts.heals++;note('heal',{tick:m.tickCount});}
    }else if(e.kind==='gameover')note('gameover',{tick:m.tickCount});
   }
   return events;
  });
  wrap('tick',(original,args)=>{
   const before=m.livestock.map(f=>[f,f.timesFed]);
   const result=original(...args);counts.updates++;
   for(const [f,fed] of before)if(f.timesFed>fed){
    counts.meals+=f.timesFed-fed;note('meal',{tick:m.tickCount,species:f.constructor.name,...fishState(f)});
   }
   if(initialBreeder.timesFed)note('initialBreederMeal',{tick:m.tickCount,...fishState(initialBreeder)});
   if(initialBreeder.dead||!m.breeders.includes(initialBreeder))note('initialBreederLoss',{tick:m.tickCount,...fishState(initialBreeder)});
   peakFish=Math.max(peakFish,m.fish.length);peakBreeders=Math.max(peakBreeders,m.breeders.length);
   const row={...compact(m),randomState,draws,initialBreeder:fishState(initialBreeder),pellets:m.food.map(foodState)};
   if(m.tickCount<=408)rows.push(row);
   stateHash.update(JSON.stringify(row)+'\n');
   if(counts.updates%600===0)checkpoints.push({tick:m.tickCount,...compact(m),randomState,draws});
   return result;
  });
  rows.push({...compact(m),randomState,draws,initialBreeder:fishState(initialBreeder),pellets:m.food.map(foodState)});
  return m;
 };
 // Bind exactly the dependencies of the pinned function, including the
 // unmodified historic assertions. No production sources are rewritten.
 const deps=['assert','model','Ulysees','Destructor','Bilaterus','Gus','Psychosquid','EnergyBall','aimAbove'];
 const fn=compileFunction(extracted.source+'\nreturn play;',deps,{filename:'pinned-tank4-normal-action-player.js'});
 const play=fn(assert,model,...deps.slice(2,-1).map(k=>classes[k]),f=>{
  const p=diagnosticFeedingPoint(f,'above');return [p.x,p.y];
 });
 let result=null,failure=null;
 try{result=play(level,[...spec.pets],seed);}catch(e){
  // Only actual historical assertions or the original gameover sentinel
  // are expected outcomes; unexpected runtime/observer bugs must fail QA.
  if(e?.code!=='ERR_ASSERTION'&&!/^Game over Tank 4-[345] @ \d+$/.test(e?.message??''))throw e;
  failure={code:e.code??'gameover',message:e.message};
 }
 assert.ok(m);
 const terminal=compact(m);
 const outcome=terminal.won?'win':first.gameover||terminal.waiting==='gameover'||terminal.paused&&!m.livestock.some(f=>!f.dead)?'gameover':'timeout';
 return {level,pets:spec.pets,seed,policy,playerSha256:PLAYER_SHA,...Object.fromEntries(Object.entries(extracted).filter(([k])=>k!=='source')),
  assertionPassed:failure===null,outcome,result,failure,initial,terminal,counts,first,peakFish,peakBreeders,
  rng:{draws,randomState},actionSha256:actionHash.digest('hex'),stateSha256:stateHash.digest('hex'),drops,rows,checkpoints};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [outArg,...args]=process.argv.slice(2);assert.ok(outArg,'output directory required');
 const policy=args[0]??'legacy';assert.ok(['legacy','above'].includes(policy));
 const selected=args[1]===undefined?seeds:[Number(args[1])];assert.ok(selected.every(s=>seeds.includes(s)));
 assert.ok(args.length<=2);
 const out=resolve(outArg);mkdirSync(out,{recursive:false});
 const runs=[];
 for(const seed of selected)for(const {level} of cases){
  const a=auditPlayer(level,seed,policy);
  const file=`4-${level}-${seed}-${policy}.json`,data=JSON.stringify(a,null,2)+'\n';
  writeFileSync(join(out,file),data,{flag:'wx'});
  const {rows,drops,checkpoints,...summary}=a;
  runs.push({...summary,file,sha256:hash(data),observedPrefixRows:rows.length,observedDrops:drops.length});
  console.log(JSON.stringify({level,seed,policy,outcome:a.outcome,passed:a.assertionPassed,tick:a.terminal.tick,firstMeal:a.first.initialBreederMeal?.tick??null,amp:a.counts.ampActivations}));
 }
 const report={scope:'Pinned historical LCG player; legacy exact; above changes only feeding coordinates; not native execution or historical gate replacement',policy,playerSha256:PLAYER_SHA,runs};
 writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}
