// SPDX-License-Identifier: AGPL-3.0-only
// Replays only fixed input plans; never supplies native or observed Web
// per-tick state to either implementation.
import {readFileSync,mkdirSync,openSync,writeSync,closeSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const [manifestFile,outDir,rootArg]=process.argv.slice(2);
if(!manifestFile||!outDir)throw Error('Usage: node replay-web.mjs manifest.json OUT [WinFish Web root]');
const root=rootArg?resolve(rootArg):fileURLToPath(new URL('../../..',import.meta.url));
const {Tank1Model}=await import(pathToFileURL(join(root,'dist/gameplay/Tank1Model.js')).href);
const {makeNativeGuppyRandom,makeNativeOscarRandom,makeNativeUltraRandom,makeNativeCoinRandom,makeNativeInvasionRandom,makeNativeGusRandom,makeNativeSwimmerRandom,makeNativeGroundRandom,makeNativeBilaterusRandom,makeNativeProtectionRandom,makeNativeInputRandom,makeNativeShotRandom,makeNativeDeadFishRandom,makeNativeWarpRandom,makeNativeBoardClockRandom,makeNativeBoardUIRandom,makeNativeSettlementRandom,makeNativeVisibilityRandom,makeNativeCaptureRandom,makeNativeModalRandom}=await import(pathToFileURL(join(root,'dist/gameplay/NativeRandom.js')).href);
const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
mkdirSync(outDir,{recursive:false});
const tr=Math.trunc,num=v=>Number.isFinite(v)?v:null;
const hash=bytes=>{let h=2166136261;for(const b of bytes)h=Math.imul(h^b,16777619)>>>0;return h;};
const summaries=[];
for(const c of manifest.cases)for(const order of ['rtl','ltr'])for(const inputMode of ['api','gui']){
 const path=join(outDir,`${c.id}-${order}-${inputMode}.jsonl`),fd=openSync(path,'wx');
 let seq=0,step=0,phase='startup',ordinal=-1,owner='0',nextAction=0;
 const ids=new WeakMap();let nextId=1;
 const id=o=>{if(!o)return '0';if(!ids.has(o))ids.set(o,String(nextId++));return ids.get(o);};
 const emit=(type,fields={})=>writeSync(fd,JSON.stringify({type,seq:seq++,phase,step,ordinal,...fields})+'\n');
 const r=(process.argv.includes('--modal')?makeNativeModalRandom:process.argv.includes('--capture')?makeNativeCaptureRandom:process.argv.includes('--visibility')?makeNativeVisibilityRandom:process.argv.includes('--settlement')?makeNativeSettlementRandom:process.argv.includes('--board-ui')?makeNativeBoardUIRandom:process.argv.includes('--board-clock')?makeNativeBoardClockRandom:process.argv.includes('--warp')?makeNativeWarpRandom:process.argv.includes('--deadfish')?makeNativeDeadFishRandom:process.argv.includes('--shot')?makeNativeShotRandom:process.argv.includes('--input')?makeNativeInputRandom:process.argv.includes('--protection')?makeNativeProtectionRandom:process.argv.includes('--bilaterus')?makeNativeBilaterusRandom:process.argv.includes('--ground')?makeNativeGroundRandom:process.argv.includes('--swimmer')?makeNativeSwimmerRandom:process.argv.includes('--gus')?makeNativeGusRandom:process.argv.includes('--invasion')?makeNativeInvasionRandom:process.argv.includes('--coin')?makeNativeCoinRandom:process.argv.includes('--ultra')?makeNativeUltraRandom:process.argv.includes('--oscar')?makeNativeOscarRandom:makeNativeGuppyRandom)(c.seed,c.globalSeed,order);
 const rng=()=>Object.fromEntries(['seed','global'].map(stream=>[stream,{index:r.native[stream].snapshot().index,hash:hash(r.native[stream].nativeBytes())}]));
 emit('meta',{schema:1,source:'web',case:c.id,seed:c.seed,globalSeed:c.globalSeed,level:c.level,limit:c.limit,petsMask:c.petsMask,inputCount:c.actions.length,argumentOrder:order,inputMode,...(process.argv.includes('--modal')?{experiment:'native-modal'}:process.argv.includes('--capture')?{experiment:'native-capture'}:process.argv.includes('--visibility')?{experiment:'native-visibility'}:process.argv.includes('--settlement')?{experiment:'native-settlement'}:process.argv.includes('--board-ui')?{experiment:'native-board-ui'}:process.argv.includes('--board-clock')?{experiment:'native-board-clock'}:process.argv.includes('--warp')?{experiment:'native-warp'}:process.argv.includes('--deadfish')?{experiment:'native-deadfish'}:process.argv.includes('--shot')?{experiment:'native-shot'}:process.argv.includes('--input')?{experiment:'native-input'}:process.argv.includes('--protection')?{experiment:'native-protection'}:process.argv.includes('--bilaterus')?{experiment:'native-bilaterus'}:process.argv.includes('--ground')?{experiment:'native-ground'}:process.argv.includes('--swimmer')?{experiment:'native-swimmer'}:process.argv.includes('--gus')?{experiment:'native-gus'}:process.argv.includes('--invasion')?{experiment:'native-invasion'}:process.argv.includes('--coin')?{experiment:'native-coin'}:process.argv.includes('--ultra')?{experiment:'native-ultra'}:process.argv.includes('--oscar')?{experiment:'native-oscar'}:{})});
 emit('stage',{name:'seeded',rng:rng()});
 for(const stream of ['seed','global'])r.native[stream].trace=d=>emit('draw',{stream,...d,owner});
 const m=new Tank1Model(r,c.level,c.pets,4);
 const common=f=>({id:id(f),x:num(f.x),y:num(f.y),ix:tr(f.x),iy:tr(f.y),vx:num(f.vx),vy:num(f.vy),prev:num(f.prevVX),speed:f.speedMod,size:f.size,hunger:f.hunger,
  foodAte:f.foodAte,foodNeeded:f.foodNeeded,state:f.state,direction:f.direction,specialTimer:f.specialTimer,stateTimer:f.stateTimer,swim:f.swim,frame:f.frame,turn:f.turn,eat:f.eat,growth:f.growth,bought:f.bought,age:f.age,speedy:f.speedyTimer,hungerFade:f.hungerFade,hungerShown:+f.hungerWasVisible});
 const pets=()=>[[3,m.prego],[13,m.blip],[16,m.amp],[17,m.gash]].filter(([,p])=>p).map(([pet,p])=>{
  const n=p.nativeMotion;
  return {id:id(p),pet,x:num(n.xd),y:num(n.yd),ix:p.x,iy:p.y,vx:num(p.vx),vy:num(p.vy),prev:num(p.prev),speed:p.speedMod,state:n.state,direction:n.direction,specialTimer:n.specialTimer,stateTimer:n.stateTimer,swim:n.swim,rate:n.vxAbs,frame:p.frame,turn:p.turn,age:p.age,coinTimer:pet===3?p.birthTicks:pet===16?p.chargeTicks:pet===17?p.hungerTicks:0};
 });
 const snapshot=name=>emit('state',{name,tick:m.tickCount,widgetTick:null,managerTick:null,
  board:{money:m.money,foodType:m.foodType,foodLimit:m.foodLimit,feedDelay:m.feedDelay,alienTimer:m.alienTimer,paused:+m.paused},rng:rng(),
  breeders:m.breeders.filter(f=>!f.dead).map(f=>({...common(f),rate:f.swimSpeed??tr(Math.abs(f.vx)),birthTicks:f.birthTicks,birthInterval:f.birthInterval})),
  fish:m.fish.filter(f=>!f.dead).map(f=>({...common(f),rate:f.nativeGuppyRate,coinTicks:f.coinTicks,coinInterval:f.coinInterval})),
  pets:pets(),food:m.food.filter(f=>!f.removed).map(f=>({id:id(f),x:f.x,y:f.y,ix:tr(f.x),iy:tr(f.y),type:f.type,delay:f.delay,frameDelay:f.frameDelay,fade:f.fade,age:f.age,pickedUp:+f.pickedUp})),
  bubbles:m.nativeRuntime.bubbles.map(b=>({...b})),counts:{deadFish:m.deadFish.length,coins:m.coins.filter(c=>!c.removed).length,aliens:m.aliens.length,oscars:m.oscars.filter(f=>!f.dead).length,ultras:m.ultras.filter(f=>!f.dead).length},
  slots:Array.from({length:12},(_,i)=>+m.slotUnlocked(i)),widgetOrder:null});
 snapshot('ready');phase='between';
 // Trace the actual model callback execution. Do not change callback inputs,
 // ordering or random consumption. Board-level effects remain owner '0'.
 for(const name of ['updateFish','tickBoardFood','tickBoardCoin','tickBoardAlien','tickPrego','tickBlip','tickAmp','tickGash','tickBoardMissile','tickBoardDead','updatePenta','updateGrubber']){
  const fn=m[name];if(typeof fn!=='function')continue;
  m[name]=function(obj,...args){const old=owner;owner=id(obj);emit('event',{name:'update',id:owner,modelMethod:name});try{return fn.call(this,obj,...args);}finally{owner=old;}};
 }
 const first=m.breeders[0],summary={case:c.id,order,inputMode,firstMeal:null,firstBirth:null,firstBreederDeath:null,actions:[],ticks:0,reason:null};
 for(;step<c.limit&&!m.paused&&!m.won;){
  m.drainEvents();
  phase='input';
  while(nextAction<c.actions.length&&c.actions[nextAction].tick===m.tickCount){
   const a=c.actions[nextAction];ordinal=nextAction;
   snapshot('before-action');emit('action',{tick:a.tick,x:a.x,y:a.y});
   const beforeFood=m.food.filter(f=>!f.removed).length,beforeMoney=m.money;
   let result=null;
   if(inputMode==='api')result=m.dropFood(a.x,a.y);
   else{m.pointerDown(a.x,a.y);m.pointerUp();}
   summary.actions.push({tick:a.tick,x:a.x,y:a.y,result,foodDelta:m.food.filter(f=>!f.removed).length-beforeFood,moneyDelta:m.money-beforeMoney});
   ++nextAction;snapshot('after-action');
   if(m.paused||m.won)break;
  }
  ordinal=-1;if(m.paused||m.won)break;
  if(nextAction<c.actions.length&&c.actions[nextAction].tick<m.tickCount)throw Error('missed input');
  phase='frame';++step;
  m.tick();snapshot('frame');
  if(summary.firstMeal===null&&first.timesFed)summary.firstMeal=m.tickCount;
  if(summary.firstBirth===null&&m.fish.length)summary.firstBirth=m.tickCount;
  if(summary.firstBreederDeath===null&&first.dead)summary.firstBreederDeath=m.tickCount;
  phase='between';
 }
 summary.ticks=m.tickCount;summary.reason=m.paused?'paused-after-frame':m.won?'won':'limit';
 emit('end',{reason:summary.reason,actionsApplied:nextAction,offThreadDraws:0});closeSync(fd);summaries.push(summary);
 console.log(c.id,order,inputMode,summary.ticks,summary.reason,summary.firstMeal,summary.firstBirth);
}
const fd=openSync(join(outDir,'summary.json'),'wx');writeSync(fd,JSON.stringify({scope:'Actual Web model, fixed input; API vs physical-click sensitivity, not native evidence',results:summaries},null,2));closeSync(fd);
