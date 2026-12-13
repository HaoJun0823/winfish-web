import {nativeOscarHunt} from '../../dist/gameplay/NativeOscar.js';
import {nativeUltraHunt} from '../../dist/gameplay/NativeUltra.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Oscar,Ultra,Breeder} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeProtectionRandom,makeNativeShotRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeBirthDelay,tickNativeCaptureDelay} from '../../dist/gameplay/NativeProtection.js';
import {initialPetMotion} from '../../dist/gameplay/NativeFishTypePet.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
const unified=process.argv.includes('--shot-queue'),makeFixtureRandom=unified?makeNativeShotRandom:makeNativeProtectionRandom;
for(const [id,c] of cases.entries()){
 if(c.action===0){
  const f={nativeCanBeEatenDelay:c.delay};
  if(!c.paused)tickNativeCaptureDelay(f);
  console.log(JSON.stringify({case:id,newborn:c.paused?-1:nativeBirthDelay(!!c.vt,c.source===0?'breeder':'prego',!!c.exotic),delay:f.nativeCanBeEatenDelay}));continue;
 }
 const m=new Tank1Model(makeFixtureRandom(1,1,order),4,c.action===9?[17]:[],4);
 m.fish=[];m.oscars=[];m.ultras=[];m.breeders=[];m.aliens=[];m.missiles=[];m.coins=[];m.food=[];
 const make=(kind,x,y)=>{const f=kind===0?m.spawnOrdinaryGuppy(x,y):kind===5?m.createNativeOscar(x,y):kind===6?m.createNativeUltra(x,y):new Breeder(x,y,()=>0);(kind===0?m.fish:kind===5?m.oscars:kind===6?m.ultras:m.breeders).push(f);return f;};
 const f=make(c.kind,c.x,c.y);f.nativeCanBeEatenDelay=c.delay;
 const remote=c.other?make(0,500,95):null,second=c.action===6?make(5,200,200):null;
 if(second)second.nativeCanBeEatenDelay=255;
 const index=x=>x===f?0:x===second?1:x===remote?2:-1;
 if(c.battle)m.spawnNativeInvader('balrog',160,160);
 const own=m.spawnNativeMissile(c.x+(c.kind===6?40:0),c.y+(c.kind===6?40:0),f,!!c.energy);
 const q=c.other?m.spawnNativeMissile(100,110,remote,false):null;
 // Source reference uses energy type for reflected scenarios even when
 // fixture constructor originally selected classic. In Web use EnergyBall
 // prototype and preserve the identical constructor draw schedule.
 if(c.action===5||c.action===6){
  if(c.action===6&&q){q.target=f;own.target=remote;}
  own.reflected=true;own.vx=1.5;own.vy=-.5;own.shield=0;
 }
 if(unified){m.nativeShotList=Array.from({length:c.cap},()=>({x:0,y:0,type:1,age:0,frame:0,delay:0,alpha:50}));}else m.shots=Array.from({length:c.cap},()=>({x:0,y:0,age:0,hit:false}));
 if(!unified){m.nativeGusShots=[];m.nativeOscarShots=[];}m.deadFish=[];m.feedDelay=0;m.tickCount=10;m.drainEvents();
 const r=makeFixtureRandom(c.seed,c.globalSeed,order);m.random=r;
 const seed=[],global=[],events=[];
 r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 const origRemove=m.removeNativeMissile.bind(m);
 m.removeNativeMissile=v=>{if(!v.removed)events.push([5,v===own?10:11,0,0]);origRemove(v);};
 // Observe actual list removal via splice, and actual corpse creation.
 for(const xs of [m.fish,m.oscars,m.ultras,m.breeders]){const splice=xs.splice.bind(xs);xs.splice=(i,n,...rest)=>{if(n)for(const v of xs.slice(i,i+n))if(index(v)>=0)events.push([2,index(v),0,0]);return splice(i,n,...rest);};}
 const push=m.deadFish.push.bind(m.deadFish);m.deadFish.push=(...ds)=>{for(const d of ds)events.push([4,d.x,d.y,0]);return push(...ds);};
 let nearest=-1;
 if(c.action===1)m.nativeRemoveFish(f);
 else if(c.action===2)m.nativeRemoveFish(f,true,true);
 else if(c.action<=6)m.tickBoardMissile(own);
 else if(c.action===7||c.action===8){
  const hunter=c.action===7?new Oscar(c.x,c.y,()=>0,true):new Ultra(c.x-40,c.y-50,()=>0,true);
  hunter.hunger=299;hunter.specialTimer=0;hunter.stateTimer=0;
  hunter.nativeGuppyRate=0;hunter.vx=0;hunter.vy=0;hunter.bought=0;
  // Only compare the capture phase and subsequent removal side effects;
  // unrelated movement/age fields are not in the reference output.
  seed.length=global.length=0;
  nearest=+(c.action===7?nativeOscarHunt(hunter,m.nativeOscarContext(hunter)):nativeUltraHunt(hunter,m.nativeUltraContext(hunter)));
 }else{
  const pet=m.gash;pet.x=c.x;pet.y=c.y;pet.nativeMotion=initialPetMotion(c.x,c.y,0);pet.hungerTicks=1571;pet.hungerInterval=1570;
  m.tickGash(pet);
 }
 const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
 console.log(JSON.stringify({case:id,newborn:-1,delay:-1,dead:+f.dead,feedDelay:m.feedDelay,foundPrey:nearest,own:[own.x,own.y,own.vx,own.vy,own.age,own.shield,own.frame,+own.removed],targets:m.missiles.filter(v=>!v.removed).map(v=>index(v.target)),shots:unified?m.nativeShotList.slice(c.cap).map(s=>[s.x,s.y,s.alpha,s.type]):[...m.nativeOscarShots.map(s=>[s.x,s.y,s.alpha,1]),...m.nativeGusShots.map(s=>[s.x,s.y,s.alpha,s.type])],events,seed,global,sounds:audio}));
}
