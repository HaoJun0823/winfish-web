// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {snapshotDigest} from './campaign-random-trace.mjs';
// Original normal-action driver. Victory and coverage assertions stay in caller.
export function playBreederTank({game,manager,renderer,Board,PetsScreen,Bilaterus,level,click,mark,observe}) {
 const wm=game.mWidgetManager;
 const clickOriginal=click;
   const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
   click(70,329); // Prego
   if(level===1){click(70,163);click(470,412);} // Niko + Rhubarb
   else{click(470,329);click(564,80);} // Blip + Nimbus
   click(318,264);game.Step(28);
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);
   const m=board.model;assert.equal(m.tank,4);assert.equal(m.level,level);
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   observe?.entry(m);
   if(observe?.pointer)click=(x,y)=>observe.pointer(m,x,y,()=>clickOriginal(x,y));
   assert.equal(m.breeders.length,1);assert.equal(m.fish.length,0);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM5')));
   let oscarBought=false,ultraBought=false,treasures=0,heads=0,bred=false,defeated=false;
   let breederDrawn=false,ultraDrawn=false,bilaterusDrawn=false,petDrawn=false,treasureDrawn=false,bounceSeen=false;
   for(let i=0;i<350000&&!m.won;i++){
    if(m.paused){if(!m.livestock.length){defeated=true;break;}throw Error('Unexpected Tank 4 pause');}
    for(const a of [...m.aliens])if(!a.hitFlash){
     const half=a instanceof Bilaterus?40:80;
     const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
     const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6);
     const y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
     const was=a instanceof Bilaterus&&a.firstHeadDefeated;
     click(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){
     bounceSeen||=c.bounced;click(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;
    }
    if(m.breederUnlocked&&m.breeders.length<(level===1?3:6)&&m.money>=350)click(45,32);
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)click(115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<(level===1?4:8)&&m.money>=600)click(170,32);
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<(level===1?1:m.ultras.length*2+2)&&m.fish.filter(f=>f.size===0).length>=2){click(245,32);oscarBought||=m.oscars.length>0;}
    if(level===2&&m.ultraUnlocked&&m.money>=12500&&m.ultras.length<3&&m.oscars.length>=2){click(318,32);ultraBought||=m.ultras.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<8&&m.money>=6500)click(390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&(level===1||ultraBought&&treasures))click(465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
      const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
      const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
      if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
    }
    observe?.beforeStep(m);
    game.Step(28);
    observe?.afterStep(m);
    bred||=m.breeders.some(f=>f.size>=1)&&m.fish.length>0;
    bounceSeen||=m.food.some(f=>f.bounced)||m.coins.some(c=>c.bounced);
    for(const c of renderer.commands)if(c.kind==='image'){
      breederDrawn||=c.image===manager.GetImage('IMAGE_BREEDER');
      ultraDrawn||=c.image===manager.GetImage('IMAGE_ULTRA');
      bilaterusDrawn||=c.image===manager.GetImage('IMAGE_BILATERUS');
      treasureDrawn||=c.image===manager.GetImage('IMAGE_MONEY')&&c.src.mY===4*72;
      petDrawn||=c.image===manager.GetImage('IMAGE_'+(level===1?'RHUBARB':'NIMBUS'));
    }
   }
 return {m,defeated,oscarBought,ultraBought,treasures,heads,bred,breederDrawn,ultraDrawn,bilaterusDrawn,petDrawn,treasureDrawn,bounceSeen};
}

export function breederTankResult(result,level){
 const {m,defeated,oscarBought,ultraBought,treasures,heads,bred,breederDrawn,ultraDrawn,bilaterusDrawn,petDrawn,treasureDrawn,bounceSeen}=result;
 const coverage=!!(bred&&oscarBought&&breederDrawn&&petDrawn&&(level!==2||ultraBought&&treasures&&heads&&ultraDrawn&&bilaterusDrawn&&treasureDrawn));
 return {outcome:m.won?'win':defeated?'gameover':'timeout',coverage,ticks:m.tickCount,treasures,heads,bred,oscarBought,ultraBought,breederDrawn,ultraDrawn,bilaterusDrawn,petDrawn,treasureDrawn,bounceSeen};
}
// Scalar entity fields in their original array order, not a complete save graph.
export function breederProjection(m){
 const rows=items=>items.map(item=>[item.constructor.name,...Object.keys(item).sort().flatMap(key=>{
  const value=item[key];
  return value===null||['number','boolean','string'].includes(typeof value)?[[key,value===0?0:value]]:[];
 })]);
 return {
  board:[m.tickCount,m.money,m.eggPieces,m.foodLimit,m.foodType,m.weaponLevel,m.alienTimer,m.feedDelay,m.paused,m.won],
  fish:rows(m.fish),breeders:rows(m.breeders),oscars:rows(m.oscars),ultras:rows(m.ultras),
  food:rows(m.food),coins:rows(m.coins),aliens:rows(m.aliens),missiles:rows(m.missiles),
  pets:rows(['prego','blip','nimbus','niko','rhubarb'].map(k=>m[k]).filter(Boolean))
 };
}
export const breederTraceColumns=['tick','phase','rng','draws','projectionHash','money','fish','breeders','oscars','ultras','food','coins','meals','newFish'];
export function makeBreederTankObserver({captureRun,randomState,drawCount,detailTick,detailTicks=detailTick===undefined?[]:[detailTick]}){
 if(!Array.isArray(detailTicks)||detailTicks.some(t=>!Number.isInteger(t)||t<1||t>350000)||new Set(detailTicks).size!==detailTicks.length)throw Error('Invalid detail ticks');
 const inDetail=tick=>detailTicks.some(t=>Math.abs(tick-t)<=1);
 const rows=[],checkpoints=[],details=[],fishUpdates=[],pointerInputs=[];
 let undoStep;
 let initial,baseDraws,newFish=0;
 const seen=new WeakSet();
 const terminal=m=>m.won||m.trialFinished||m.waiting==='gameover';
 const sample=(m,phase,tick=m.tickCount)=>{
  const projection=breederProjection(m);
  for(const f of m.fish)if(!seen.has(f)){seen.add(f);newFish++;}
  rows.push([tick,phase,randomState(),drawCount()-baseDraws,snapshotDigest(projection),m.money,m.fish.length,m.breeders.length,m.oscars.length,m.ultras.length,m.food.length,m.coins.length,m.livestock.reduce((n,f)=>n+f.timesFed,0),newFish]);
  if(inDetail(tick))details.push({tick,phase,rng:randomState(),draws:drawCount()-baseDraws,projection,snapshot:terminal(m)?null:captureRun(m)});
 };
 return {
  entry(m){
   baseDraws=drawCount();
   for(const f of m.fish)seen.add(f);
   initial={tick:m.tickCount,rng:randomState(),snapshot:snapshotDigest(captureRun(m))};
   sample(m,'entry');
  },
  pointer(m,x,y,invoke){
   if(!inDetail(m.tickCount+1))return invoke();
   const state=()=>({rng:randomState(),draws:drawCount()-baseDraws,money:m.money,food:m.food.length,coins:m.coins.length,fish:m.fish.length,breeders:m.breeders.length});
   const before=state(),result=invoke();
   pointerInputs.push({tick:m.tickCount+1,x,y,before,after:state()});
   return result;
  },
  beforeStep(m){
   sample(m,'input',m.tickCount+1);
   if(!inDetail(m.tickCount+1))return;
   // Observe only the already-existing calls. Preserve object identity
   // and call order; do not advance or replace the RNG.
   const ownUpdate=Object.getOwnPropertyDescriptor(m,'updateFish'),ownRand=Object.getOwnPropertyDescriptor(m,'rand');
   const update=m.updateFish,rand=m.rand;let active=null;
   m.rand=function(n){
    const before=randomState(),value=rand.call(this,n);
    if(active)active.random.push({n,value,before,after:randomState()});
    return value;
   };
   m.updateFish=function(f){
    const group=['fish','breeders','oscars','ultras','pentas','grubbers','gekkos'].find(k=>this[k].includes(f));
    const scalar=()=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,hunger:f.hunger,size:f.size,state:f.state,stateTimer:f.stateTimer,timesFed:f.timesFed,coinTicks:f.coinTicks,birthTicks:f.birthTicks});
    const row={tick:m.tickCount,group:group??null,index:group?this[group].indexOf(f):-1,species:f.constructor.name,before:scalar(),random:[]};
    const prev=active;active=row;
    try{return update.call(this,f);}
    finally{row.after=scalar();fishUpdates.push(row);active=prev;}
   };
   undoStep=()=>{
    if(ownUpdate)Object.defineProperty(m,'updateFish',ownUpdate);else delete m.updateFish;
    if(ownRand)Object.defineProperty(m,'rand',ownRand);else delete m.rand;
   };
  },
  afterStep(m){if(undoStep){undoStep();undoStep=undefined;}sample(m,'step');if(m.tickCount%600===0&&!terminal(m))checkpoints.push({tick:m.tickCount,rng:randomState(),snapshot:snapshotDigest(captureRun(m))});},
  finish(m){return {schema:1,columns:breederTraceColumns,initial,rows,checkpoints,details,fishUpdates,pointerInputs,final:{tick:m.tickCount,rng:randomState(),draws:drawCount()-baseDraws,projectionHash:snapshotDigest(breederProjection(m))}};}
 };
}
// First unequal paired rows, not proof of equivalence outside the projection.
export function compareBreederTraces(a,b){
 const check=t=>t?.schema===1&&JSON.stringify(t.columns)===JSON.stringify(breederTraceColumns)&&Array.isArray(t.rows);
 if(!check(a)||!check(b))throw Error('Expected matching breeder trace schema');
 const result={rows:[a.rows.length,b.rows.length],firstProjectionDifference:null,firstRandomDifference:null,firstBoundaryDifference:null,unpairedRows:Math.abs(a.rows.length-b.rows.length)};
 for(let i=0;i<Math.min(a.rows.length,b.rows.length);i++){
  const x=a.rows[i],y=b.rows[i];
  const pair={index:i,tick:x[0],phase:x[1],before:x,after:y};
  if(x[0]!==y[0]||x[1]!==y[1]){result.firstBoundaryDifference=pair;break;}
  if(!result.firstProjectionDifference&&x[4]!==y[4])result.firstProjectionDifference=pair;
  if(!result.firstRandomDifference&&(x[2]!==y[2]||x[3]!==y[3]))result.firstRandomDifference=pair;
  if(result.firstProjectionDifference&&result.firstRandomDifference)break;
 }
 return result;
}
