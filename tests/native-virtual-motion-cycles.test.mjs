import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,validateVirtualTank,virtualFishPrice,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {feedingBounds,advanceSwimState,steerVirtualFeeding,wanderVirtualFish,integrateBottomFish,beginFishLift,finishFishLift,validateSwimState} from '../dist/gameplay/VirtualFishMotion.js';
import {newVirtualPetRuntime,validateVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(pets=[],rng=()=>.5){
 const p={...newProfile('Motion'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6,cyraxWins:1};
 const m=new VirtualTankModel(p,()=>{},rng,now);assert.ok(m.setPets(pets));
 return {p,m,d:m.data};
}
function buy(m,species,extra={}){
 m.data.offers[5]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal'),...extra};
 m.data.bought[5]=false;assert.ok(m.purchase(5,'Fish '+species));return m.data.fish.at(-1);
}
const food=(diet,x=300,y=250)=>({diet,x,y,age:100});
test('Native mouth rectangles differ by species, with strict boundaries and approach frames',()=>{
 assert.equal(feedingBounds('guppy',food('pellet'),14,19),1);
 assert.equal(feedingBounds('guppy',food('pellet'),15,0),2);
 assert.equal(feedingBounds('guppy',food('pellet'),0,-15),2);
 assert.equal(feedingBounds('oscar',food('guppy'),29,22),1);
 assert.equal(feedingBounds('oscar',food('guppy'),30,0),2);
 assert.equal(feedingBounds('ultra',food('oscar'),79,49),1);
 assert.equal(feedingBounds('ultra',food('oscar'),80,0),2);
 assert.equal(feedingBounds('breeder',food('pellet'),19,-19),1);
 assert.equal(feedingBounds('gekko',food('larva'),17,17),1);
 assert.equal(feedingBounds('penta',food('star'),19,-29),1);
 assert.equal(feedingBounds('grubber',food('guppy'),39,-100),2);
 assert.equal(feedingBounds('sylvester',food('ultra'),69,-95,false,2),1);
 assert.equal(feedingBounds('guppy',food('pizza'),-300,20,true),0);
});
test('Shared steering uses three ticks for swimmers and five for bottom species',()=>{
 const f={vx:0,vy:0,hunger:250,motion:{state:1,change:0,steer:2,right:true}};
 steerVirtualFeeding(f,'guppy',40,40);assert.equal(f.vx,0);
 advanceSwimState(f,()=>.5);steerVirtualFeeding(f,'guppy',40,40);
 assert.equal(f.vx,.65);assert.equal(f.vy,.65);assert.equal(f.motion.steer,0);
 const g={vx:0,vy:0,hunger:250,motion:{state:1,change:0,steer:4,right:true}};
 steerVirtualFeeding(g,'penta',40,100);assert.equal(g.vx,0);
 advanceSwimState(g,()=>.5,true);steerVirtualFeeding(g,'penta',40,100);
 assert.equal(g.vx,1.25);assert.equal(g.vy,0);
});
test('Bottom species descend to the original floor and cannot freely swim upward',()=>{
 for(const [species,floor] of [['penta',359],['grubber',355]]){
  const f={x:250,y:180,vx:0,vy:0,hunger:1000};
  for(let i=0;i<200;i++){advanceSwimState(f,()=>.5,true,species==='grubber');wanderVirtualFish(f,species,f.x,f.y);integrateBottomFish(f,species);}
  assert.equal(f.y,floor);assert.equal(f.vy,0);
 }
});
test('Permanent Starcatcher approaches along the ground and eats a star at the native rectangle',()=>{
 const {m,d}=fixture();const f=buy(m,'penta');f.x=260;f.y=359;f.vx=0;f.vy=0;f.hunger=100;
 d.food=[food('star',315,406)];
 for(let i=0;i<180&&d.food.length;i++)m.tick();
 assert.equal(d.food.length,0);assert.equal(f.pentaMeals,1);assert.equal(f.y,359);
});
test('Guppycruncher jumps toward prey above it and lands under gravity',()=>{
 const {m,d}=fixture();const f=buy(m,'grubber');f.x=260;f.y=355;f.vx=0;f.vy=0;f.hunger=100;
 d.food=[{...food('guppy',300,300),prey:{vx:0,vy:0,hunger:700,delay:0,entry:0}}];
 m.tick();assert.ok(f.y<355);assert.ok(f.vy<0);
 for(let i=0;i<160;i++)m.tick();
 assert.ok(f.y>=95&&f.y<=355);assert.equal(d.fish.length,1);
});
test('Owned and temporary fish share native mouth bounds without allowing purchased prey consumption',()=>{
 const {m,d}=fixture();const a=buy(m,'oscar'),b=buy(m,'guppy');a.x=b.x=240;a.y=b.y=210;
 a.hunger=100;a.vx=a.vy=0;d.food=[{...food('guppy',307,267),prey:{vx:0,vy:0,hunger:700,delay:0,entry:0}}];
 m.tick();assert.equal(d.food.length,0);assert.equal(d.fish.length,2);
});
test('Rhubarb launch is not overwritten by normal swim state on the next tick',()=>{
 const f={vx:0,vy:0,hunger:700};beginFishLift(f,-6);
 const vy=f.vy;wanderVirtualFish(f,'guppy',250,330);finishFishLift(f,vy);
 assert.equal(f.vy,-5.4);assert.equal(f.motion.lift,49);
 assert.equal(validateSwimState(f.motion).lift,49);
});
test('Pet random intervals span native 1080–1279 range, persist across drops, and are resampled for a new instance',()=>{
 for(const r of [0,.999999]){
  const {m,d}=fixture([6,11,21],()=>r),expected=r===0?1080:1279;
  for(const slot of [6,11,21]){
   assert.equal(m.petOutputInterval(slot),expected);
   d.petTimers[slot]=expected-1;
  }
  m.tick();for(const slot of [6,11,21]){assert.equal(d.petTimers[slot],0);assert.equal(m.petOutputInterval(slot),expected);}
  assert.ok(d.shells.some(c=>c.value===2));assert.ok(d.shells.some(c=>c.bomb));assert.ok(d.food.some(f=>f.diet==='snot'));
 }
 let r=.25;const {m,d}=fixture([6],()=>r);assert.equal(m.petOutputInterval(6),1130);r=.75;
 assert.equal(m.petOutputInterval(6),1130);assert.ok(m.setPets([]));assert.ok(m.setPets([6]));assert.equal(m.petOutputInterval(6),1230);assert.equal(d.petTimers[6],0);
});
test('Presto production forms each choose an interval and invalid cycles are rejected',()=>{
 const {m,d}=fixture([19]);
 for(const id of [6,11,21]){assert.ok(m.morphPresto(id));assert.equal(m.petOutputInterval(19),1180);assert.equal(d.petTimers[19],0);}
 const bad=structuredClone(d.petRuntime);bad[19].outputInterval=1280;assert.throws(()=>validateVirtualPetRuntime(bad));
});
test('Motion, launch impulse and pet interval survive backup; old records remain valid without new fields',()=>{
 const {m,d,p}=fixture([6]);const f=buy(m,'guppy');const legacy=structuredClone(d);
 assert.deepEqual(validateVirtualTank(legacy,p),legacy);m.petOutputInterval(6);
 beginFishLift(f,-5);d.food=[{...food('guppy'),prey:{vx:1,vy:0,hunger:600,delay:0,entry:0}}];m.tick();
 const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);
 const restored=new VirtualTankModel(loadProfile(p.name,b),()=>{},()=>.5,now);
 for(let i=0;i<40;i++){m.tick();restored.tick();}
 assert.deepEqual(restored.data,d);
 for(const patch of [{state:10},{change:22},{steer:41},{right:0},{lift:51}]){
  const bad=structuredClone(d);Object.assign(bad.fish[0].motion,patch);assert.throws(()=>validateVirtualTank(bad,p));
 }
});
