// SPDX-License-Identifier: AGPL-3.0-only
// Independent controlled Web encounters; not a native executable oracle.
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const seeds=[1,17,101,2026,65537,90125,314159,4294967295];
export const cases=[
 {id:'destructor',kind:'destructor',weapon:4,pets:[]},
 {id:'ulysees',kind:'ulysees',weapon:4,pets:[]},
 {id:'ground-dual',kind:'destructor-ulysees',weapon:4,pets:[]},
 {id:'ground-whale',kind:'destructor-ulysees',weapon:4,pets:[9]},
 {id:'psycho',kind:'psychosquid',weapon:4,pets:[]},
 {id:'psycho-dual',kind:'psycho-balrog',weapon:4,pets:[]},
 {id:'gus',kind:'gus',weapon:4,pets:[]},
 {id:'ground-challenge',kind:'destructor-ulysees',weapon:4,pets:[],mode:'challenge'}
];
export const stressCases=[
 {id:'weak-destructor',kind:'destructor',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:3},
 {id:'weak-ulysees',kind:'ulysees',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:3},
 {id:'weak-ground-dual',kind:'destructor-ulysees',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:5},
 {id:'weak-ground-whale',kind:'destructor-ulysees',weapon:2,pets:[9],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:5},
 {id:'weak-psycho',kind:'psychosquid',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:3},
 {id:'weak-psycho-dual',kind:'psycho-balrog',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:5},
 {id:'weak-gus',kind:'gus',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:3},
 {id:'weak-challenge',kind:'destructor-ulysees',weapon:2,pets:[],fishCount:3,breeder:false,funds:50,foodLimit:1,foodType:0,actionPeriod:5,mode:'challenge'}
];
const MAX=1800;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export async function runBattleMatrix(directory,selectedCases=cases,selectedSeeds=seeds){
 const {Tank1Model,Fish,Breeder,Psychosquid,Bilaterus,Gus,EnergyBall,makeRunRandom,captureRun,restoreRun}=await import(pathToFileURL(resolve(directory,'dist/index.js')).href);
 function initialize(spec,seed){
  const rng=makeRunRandom(seed),m=new Tank1Model(rng,5,spec.pets,4,0,false,Array.from({length:24},(_,i)=>i),3,spec.mode??'adventure');
  // Controlled starting state, not a normal campaign start.
  m.fish=[];m.breeders=[];m.oscars=[];m.ultras=[];
  const r=n=>m.rand(n);
  for(const [x,y,size] of [[65,105,0],[465,120,0],[100,215,2],[440,245,2],[265,160,1],[185,280,1]].slice(0,spec.fishCount??6)){
   const f=new Fish(x,y,r);f.size=size;f.hunger=900;m.fish.push(f);
  }
  if(spec.breeder!==false){const b=new Breeder(330,200,r);b.size=1;b.hunger=900;m.breeders.push(b);}
  m.money=spec.funds??10000;m.weaponLevel=spec.weapon;m.foodLimit=spec.foodLimit??5;m.foodType=spec.foodType??2;
  m.alienSpawnX=240;m.alienSpawnY=170;m.alienSpawnX2=330;m.alienSpawnY2=190;
  m.nextInvader=spec.kind;m.alienTimer=1;m.tick();m.drainEvents();
  assert.ok(m.aliens.length>0,spec.id+' failed to spawn');
  return m;
 }
 function act(m,stats){
  if(m.alien instanceof Gus){
   if(m.food.length<m.foodLimit){
    const a=m.alien;
    if(m.dropFood(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55))))stats.food++;
   }
   return;
  }
  for(const p of [...m.missiles]){
   if(p.removed||p.shield)continue;
   if(p instanceof EnergyBall){
    if(p.reflected)continue;
    const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
    const half=a instanceof Bilaterus?40:80,dx=a?a.x+half-p.x-40:0,dy=a?a.y+half-p.y-40:1,len=Math.hypot(dx,dy)||1;
    m.shoot(p.x+40-dx/len*25,p.y+40-dy/len*25);
    if(p.reflected)stats.reflections++;
   }else if(m.shoot(p.x+40,p.y+40))stats.interceptions++;
  }
  for(const a of [...m.aliens]){
   if(a.hitFlash||a instanceof Psychosquid&&a.healing)continue;
   const half=a instanceof Bilaterus?40:80;
   const f=m.alienTargets.slice().sort((p,q)=>Math.hypot(p.x+p.halfSize-a.x-half,p.y+p.halfSize-a.y-half)-Math.hypot(q.x+q.halfSize-a.x-half,q.y+q.halfSize-a.y-half))[0];
   const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6);
   const y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
   if(m.shoot(x,y))stats.shots++;
  }
 }
 const results=[];
 for(const spec of selectedCases)for(const seed of selectedSeeds){
  const m=initialize(spec,seed),stats={shots:0,food:0,reflections:0,interceptions:0};
  const initial=m.livestock.length,trace=[],peak={missiles:0,aliens:m.aliens.length};
  let outcome='timeout',checkpointCount=0,continuationTicks=0,mirror=null;
  const mirrorStats={...stats};
  for(let t=0;t<MAX;t++){
   const actNow=t%(spec.actionPeriod??1)===0;
   if(actNow)act(m,stats);m.tick();const events=m.drainEvents();
   if(mirror){
    if(actNow)act(mirror,mirrorStats);mirror.tick();
    assert.deepEqual(mirror.drainEvents(),events,spec.id+'/'+seed+' events '+t);
    assert.deepEqual(captureRun(mirror),captureRun(m),spec.id+'/'+seed+' continuation '+t);
    assert.deepEqual(mirrorStats,stats,spec.id+'/'+seed+' action counters '+t);continuationTicks++;
   }
   if(t%60===0){
    const snap=captureRun(m);mirror=restoreRun(JSON.parse(JSON.stringify(snap)));
    assert.deepEqual(captureRun(mirror),snap);Object.assign(mirrorStats,stats);checkpointCount++;
    trace.push([t+1,m.livestock.length,m.aliens.map(a=>a.health),m.missiles.length,hash(snap)]);
   }
   peak.missiles=Math.max(peak.missiles,m.missiles.length);
   peak.aliens=Math.max(peak.aliens,m.aliens.length);
   if(!m.livestock.length){outcome='gameover';break;}
   if(!m.aliens.length&&!m.missiles.length){outcome='clear';break;}
   if(m.paused||m.won){outcome='terminal';break;}
  }
  results.push({case:spec.id,seed,outcome,ticks:m.tickCount-1,initial,survivors:m.livestock.length,remainingAliens:m.aliens.length,remainingMissiles:m.missiles.length,peak,stats,checkpointCount,continuationTicks,traceHash:hash(trace)});
 }
 return results;
}
export function summarizeBattleMatrix(results){
 return [...new Set(results.map(r=>r.case))].map(id=>{
  const rows=results.filter(r=>r.case===id),cleared=rows.filter(r=>r.outcome==='clear');
  return {case:id,trials:rows.length,cleared:cleared.length,gameover:rows.filter(r=>r.outcome==='gameover').length,timeout:rows.filter(r=>r.outcome==='timeout').length,terminal:rows.filter(r=>r.outcome==='terminal').length,totalSurvivors:rows.reduce((n,r)=>n+r.survivors,0),meanClearTicks:cleared.length?Math.round(cleared.reduce((n,r)=>n+r.ticks,0)/cleared.length*100)/100:null,checkpointCount:rows.reduce((n,r)=>n+r.checkpointCount,0),continuationTicks:rows.reduce((n,r)=>n+r.continuationTicks,0)};
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),selected=args.includes('--stress')?stressCases:cases;
 const dirs=args.filter(a=>a!=='--stress');if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const runs=[];
 for(const dir of dirs){const results=await runBattleMatrix(dir,selected);runs.push({directory:resolve(dir),summary:summarizeBattleMatrix(results),results});}
 console.log(JSON.stringify({schema:1,seeds,cases:selected,maxTicks:MAX,runs},null,2));
}
