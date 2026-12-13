// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,newVirtualTank,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,virtualDay,makeRunRandom,ClassicGame,VirtualTankScreen} from '../dist/index.js';
import {ResourceManager,Image,Font} from 'poplib-web';
const DAY=86400000,START=new Date(2026,0,15,12).getTime();
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const completed=()=>({...newProfile('VirtualQA'),tank:5,level:2,finishedGame:true,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6,shells:200000});
function roundTrip(p){
 const a=storage(),b=storage();saveProfile(p,a);const backup=exportBackup(p.name,a);importBackup(JSON.stringify(backup),b);
 assert.deepEqual(exportBackup(p.name,b),backup);return loadProfile(p.name,b);
}
test('Default Virtual Tank owns a persisted 32-bit random stream and restores it instead of reseeding',()=>{
 const p=completed(),m=new VirtualTankModel(p,()=>{},undefined,()=>START);
 assert.ok(Number.isInteger(m.data.randomState));const initial=m.data.randomState;
 assert.ok(m.purchase(0,'Nemo'));assert.notEqual(m.data.randomState,initial);
 assert.ok(m.purchase(1,'Oscar'));assert.ok(m.setPets([1,3,4,6,15,19,20]));assert.ok(m.morphPresto(6));
 for(let i=0;i<1400;i++){if(i%120===0)m.feedSpecial();m.tick();}
 const q=roundTrip(p),copy=new VirtualTankModel(q,()=>{},()=>{throw Error('Do not reseed a saved RNG');},()=>START);
 assert.deepEqual(copy.data,m.data);
 for(let i=0;i<3600;i++){
  for(const n of [m,copy]){
   if(i%75===0){for(const f of n.activeFish)if(f.diet==='pellet')n.dropFood(Math.max(20,Math.min(620,f.x+40)),Math.max(65,Math.min(405,f.y+40)));n.feedSpecial();}
   for(const c of [...n.data.shells])n.collect(c.x,c.y);
   n.tick();
  }
  if(i%300===0){assert.deepEqual(copy.data,m.data);assert.equal(q.shells,p.shells);}
 }
 assert.deepEqual(q,p);assert.deepEqual(roundTrip(p),p);
});
test('Legacy saves remain readable, acquire the default stream on entry, and keep stock unchanged',()=>{
 const p=completed();p.virtualTank=newVirtualTank(p,START);
 const legacy=structuredClone(p.virtualTank);assert.equal(legacy.randomState,undefined);
 const m=new VirtualTankModel(roundTrip(p),()=>{},undefined,()=>START);
 assert.ok(Number.isInteger(m.data.randomState));
 const clone=structuredClone(m.data);delete clone.randomState;assert.deepEqual(clone,legacy);
 const copy=new VirtualTankModel(roundTrip(p),()=>{},undefined,()=>START);
 assert.equal(copy.data.randomState,m.data.randomState);
 for(const invalid of [-1,4294967296,1.5,'7',null]){
  const bad={...m.data,randomState:invalid};assert.throws(()=>validateVirtualTank(bad,p),/Invalid Virtual Tank checkpoint/);
 }
 // Explicit non-stateful injected random sources remain supported for fixtures.
 const external=new VirtualTankModel(completed(),()=>{},()=>.5,()=>START);assert.equal(external.data.randomState,undefined);
 assert.ok(external.purchase(0,'Injected'));assert.equal(external.data.fish[0].growthNeeded,16);
});
test('A collected Nostradamus drop cannot be eaten by Brinkley during its payout flight',()=>{
 const p=completed(),m=new VirtualTankModel(p,()=>{},()=>.5,()=>START);
 assert.ok(m.setPets([20,21]));
 m.tick();Object.assign(m.petRuntime(20),{x:200,y:200,right:true});
 const food={x:(7*240-570)/6,y:(7*240-50)/6,diet:'snot',age:21};
 m.data.food.push(food);const balance=p.shells;assert.ok(m.collect(food.x,food.y));
 m.tick();assert.ok(m.data.food.includes(food));assert.equal(m.petRuntime(20).brinkMeals,0);
 for(let i=0;i<50;i++)m.tick();
 assert.equal(p.shells,balance+1);assert.equal(m.data.food.includes(food),false);
});
test('Removing and readding Niko does not revive an abandoned pearl; collected pearls still pay once',()=>{
 const p=completed(),m=new VirtualTankModel(p,()=>{},()=>.5,()=>START);
 assert.ok(m.setPets([1]));for(let i=0;i<1233;i++)m.tick();assert.equal(m.data.shells.length,1);
 assert.ok(m.setPets([]));assert.equal(m.data.shells.length,0);
 assert.ok(m.setPets([1]));assert.equal(m.data.shells.length,0);
 for(let i=0;i<1233;i++)m.tick();assert.equal(m.data.shells.length,1);
 const c=m.data.shells[0],before=p.shells;assert.ok(m.collect(c.x,c.y));assert.ok(m.setPets([]));assert.ok(m.setPets([1]));
 assert.ok(m.data.shells.includes(c));for(let i=0;i<50;i++)m.tick();assert.equal(p.shells,before+10);assert.equal(m.data.shells.length,0);
});
test('Presto Niko retirement leaves an actual Niko pearl and never resurrects its old pearl',()=>{
 const p=completed(),m=new VirtualTankModel(p,()=>{},()=>.5,()=>START);
 assert.ok(m.setPets([1,19]));assert.ok(m.morphPresto(1));
 for(let i=0;i<1233;i++)m.tick();
 assert.deepEqual(m.data.shells.map(c=>c.nikoSlot),[1,19]);
 assert.ok(m.morphPresto(6));assert.deepEqual(m.data.shells.map(c=>c.nikoSlot),[1]);
 assert.ok(m.morphPresto(1));assert.deepEqual(m.data.shells.map(c=>c.nikoSlot),[1]);
 assert.deepEqual(roundTrip(p),p);
});
