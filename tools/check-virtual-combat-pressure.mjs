// SPDX-License-Identifier: AGPL-3.0-only
// Usage: node tools/check-virtual-combat-pressure.mjs QA-Virtual-Full.json
// Controlled full-capacity combat fixtures, NOT ordinary economic progression.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VirtualTankModel,VT_ALIENS,spawnVirtualAlien,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,namedFishOffer,specialPrice,VT_TRAITS,NAMED_FISH,vtAlienSize} from '../dist/index.js';
const input=JSON.parse(readFileSync(process.argv[2],'utf8'));
assert.equal(input.profile.virtualTank.fish.length,20);
assert.equal(input.profile.bonusItemId,6);
const now=()=>new Date(1970,0,1+input.profile.virtualTank.day,12).getTime();
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const create=backup=>{
 const s=storage();importBackup(JSON.stringify(backup),s);const p=loadProfile(backup.profile.name,s);
 const writes=[];const m=new VirtualTankModel(p,()=>{saveProfile(p,s);writes.push(exportBackup(p.name,s));},undefined,now);
 return {s,p,m,writes};
};
const normalized=o=>validateVirtualTank(o.m.data,o.p);
const snapshots=o=>{saveProfile(o.p,o.s);return exportBackup(o.p.name,o.s);};
const baseline=create(input);
const m=baseline.m,d=m.data;
assert.ok(m.setPets([1,9,10,14,19,22,23]));assert.ok(m.morphPresto(15));
m.setAllFishShown(true);
// Explicit isolated fixture funds and offer selection, separate from
// the earned original inventory and all ordinary care/economy reports.
baseline.p.shells=1000000;
const replace=(offer,name)=>{
 const victim=d.fish.find(f=>!f.specialId&&!f.born&&['guppy','oscar'].includes(f.species)&&!f.traits?.length);
 assert.ok(victim,'Need a replaceable ordinary fish');assert.ok(m.sell(victim.id));
 d.offers[0]=offer;d.bought[0]=false;assert.ok(m.purchase(0,name));
};
for(const id of ['rocky','ludwig','cookie','johnny-v','kilgore'])replace(namedFishOffer(id));
for(const [name,traits] of [['Fast Reverse',['backward','speedy']],['Ghost Singer',['invisible','voracious','singing']]]){
 const offer={kind:'fish',species:'guppy',color:'normal',tint:0xffffff,traits};
 offer.price=specialPrice(25,offer);replace(offer,name);
}
assert.equal(d.fish.length,20);
assert.deepEqual([...new Set(d.fish.map(f=>f.specialId).filter(Boolean))].sort(),[...NAMED_FISH].sort());
assert.deepEqual([...new Set(d.fish.flatMap(f=>f.traits??[]))].sort(),[...VT_TRAITS].sort());
const inventory=d.fish.map(f=>({id:f.id,name:f.name,species:f.species,specialId:f.specialId??null,traits:f.traits??[]}));
const base=snapshots(baseline);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const results=[];
for(const kind of VT_ALIENS){
 const fixture=create(base),state=fixture.m.data;
 state.attractor=true;state.attractorOn=true;state.foodUpgrade=true;
 state.combat.alien=spawnVirtualAlien(kind,state.background);state.combat.alien.age=50;
 state.combat.projectiles=[];delete state.combat.stanleyBall;state.combat.timer=3000;
 state.food=[];state.shells=[];state.corpses=[];
 const ground=kind==='destructor'||kind==='ulysees';
 if(ground){
  // Deliberate worst-case valid input: 32 temporary prey, 11 armed
  // projectiles, and a due reload. The actual launch logic must cap at 12.
  for(let i=0;i<32;i++){
   const diet=i<12?'oscar':i<24?'ultra':'guppy';
   state.food.push({x:100+(i%8)*55,y:175+Math.floor(i/8)*55,diet,age:100,preyId:i+1,
    prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}});
  }
  for(let i=0;i<11;i++)state.combat.projectiles.push({
   kind:kind==='ulysees'?'energy':'missile',x:570-i*7,y:390,vx:0,vy:0,age:30,reflected:false,targetId:i+1});
  state.combat.alien.launch=state.combat.alien.reload;
 }
 let a=create(snapshots(fixture)),b=create(snapshots(fixture));
 const initialWins=a.m.data.combat.wins,initialEscapes=a.m.data.combat.escaped;
 let maxProjectiles=a.m.data.combat.projectiles.length,maxFood=a.m.data.food.length,maxShells=0,
  actualLaunches=0,interceptFrames=0,reflectedFrames=0,stanleyFrames=0,headsOneFrames=0,shelterFrames=0,
  saves=0,restores=0,automaticRestores=0,manualRestores=0,ticks=0,capFrames=0,launchAtCapacity=0;
 const compare=()=>{assert.deepEqual(normalized(b),normalized(a));assert.equal(a.p.shells,b.p.shells);};
 const restore=(backup,automatic)=>{
  b=create(backup);compare();restores++;if(automatic)automaticRestores++;else manualRestores++;
 };
 const player=o=>{
  const m=o.m,d=m.data,e=d.combat.alien;
  // First hold off shooting ground attackers to exercise launch overlap.
  if(!e||!ground||ticks>420){
   for(const c of [...d.shells])if(!c.pickedUp)m.collect(c.x,c.y);
   if(e?.kind==='gus'){
    if(ticks%12===0)m.dropFood(clamp(e.x+80,20,620),clamp(e.y+80,65,405));
    if(ticks%40===0)m.feedSpecial();
   }else{
    for(const p of [...d.combat.projectiles])if(p.age>=15&&!p.reflected&&!p.intercept)m.shoot(p.x,p.y);
    if(e&&!e.hit&&!e.healing){
     const half=vtAlienSize(e)/2;m.shoot(clamp((e.worldX??e.x)+half,20,620),clamp((e.worldY??e.y)+half,65,405));
    }
   }
  }
 };
 for(let i=0;i<4600;i++){
  ticks++;
  for(const o of [a,b]){player(o);o.writes.length=0;o.m.tick();}
  const d=a.m.data,c=d.combat;
  const normalizedA=normalized(a);
  assert.equal(d.fish.length,20);assert.equal(d.pets.length,7);
  assert.ok(d.food.length<=32&&d.shells.length<=100&&c.projectiles.length<=12);
  assert.equal(a.writes.length,b.writes.length);assert.ok(a.writes.length<=1);
  if(a.writes.length){
   saves++;assert.deepEqual(a.writes[0].profile.virtualTank,normalizedA);
   assert.equal(a.writes[0].profile.shells,a.p.shells);
   assert.deepEqual(a.writes[0],b.writes[0]);
   // Restore every actual automatic checkpoint, including those caused
   // by fatal impacts and multiple payouts, rather than a manual save
   // silently taken at a later point.
   restore(b.writes[0],true);
  }else if(i%90===0){compare();restore(snapshots(b),false);}
  const n=c.projectiles.filter(p=>p.age<=1).length;actualLaunches+=n;
  if(n&&c.projectiles.length===12)launchAtCapacity++;
  if(c.projectiles.length===12)capFrames++;
  if(c.projectiles.some(p=>p.intercept))interceptFrames++;
  if(c.projectiles.some(p=>p.reflected))reflectedFrames++;
  if(c.stanleyBall)stanleyFrames++;
  if(c.alien?.kind==='bilaterus'&&c.alien.heads===1)headsOneFrames++;
  if(d.food.some(f=>f.sheltered))shelterFrames++;
  maxProjectiles=Math.max(maxProjectiles,c.projectiles.length);maxFood=Math.max(maxFood,d.food.length);maxShells=Math.max(maxShells,d.shells.length);
  if(!c.alien&&!c.projectiles.length&&!c.stanleyBall&&i>30)break;
 }
 compare();const final=a.m.data;
 assert.equal(final.combat.wins-initialWins,1,`${kind}: win not reached`);
 assert.equal(final.combat.escaped-initialEscapes,0);
 assert.deepEqual(final.fish.map(f=>({id:f.id,name:f.name,species:f.species,specialId:f.specialId??null,traits:f.traits??[]})),inventory);
 if(ground){assert.equal(maxProjectiles,12);assert.ok(actualLaunches>0&&launchAtCapacity>0&&interceptFrames>0);}
 if(kind==='ulysees')assert.ok(reflectedFrames>0);
 results.push({kind,ticks,maxProjectiles,maxFood,maxShells,actualLaunches,launchAtCapacity,capFrames,interceptFrames,reflectedFrames,stanleyFrames,headsOneFrames,shelterFrames,
  saves,restores,automaticRestores,manualRestores,wins:1,escaped:0,finalSha256:hash(snapshots(a))});
 console.error(JSON.stringify(results.at(-1)));
}
console.log(JSON.stringify({status:'passed',scope:'Controlled combat fixtures from an actual earned 20-fish profile, with explicitly granted fixture funds/selected offers for all named fish and traits, seven actual fights, 11 preseeded projectiles plus real launches for two ground encounters. No ordinary economic trajectory claim.',
 inputSha256:hash(input),fish:inventory.length,petSlots:d.pets.length,named:NAMED_FISH,traits:VT_TRAITS,results,
 totals:Object.fromEntries(['ticks','saves','restores','automaticRestores','manualRestores','wins','actualLaunches','launchAtCapacity','capFrames','interceptFrames','reflectedFrames','stanleyFrames','headsOneFrames','shelterFrames'].map(k=>[k,results.reduce((n,r)=>n+r[k],0)])),
 maxProjectiles:Math.max(...results.map(r=>r.maxProjectiles)),maxFood:Math.max(...results.map(r=>r.maxFood)),maxShells:Math.max(...results.map(r=>r.maxShells))}));
