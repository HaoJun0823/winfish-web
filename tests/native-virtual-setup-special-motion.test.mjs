import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,validateVirtualTank,virtualFishPrice,saveProfile,loadProfile,exportBackup,importBackup,spawnVirtualAlien,namedFishOffer} from '../dist/index.js';
import {ownedFishBounds,steerVirtualFeeding} from '../dist/gameplay/VirtualFishMotion.js';
import {fishAnimation,advanceOwnedFishAnimation} from '../dist/gameplay/VirtualFishAnimation.js';
import {validateVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(pets=[]){
 const p={...newProfile('Setup'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6,cyraxWins:1};
 const m=new VirtualTankModel(p,()=>{},()=>.5,now);assert.ok(m.setPets(pets));
 return {p,m,d:m.data};
}
function buy(m,species,extra={}){
 m.data.offers[5]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal'),...extra};
 m.data.bought[5]=false;assert.ok(m.purchase(5,'Fish '+species));return m.data.fish.at(-1);
}
function backup(p){
 const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);
 return loadProfile(p.name,b);
}
test('Bubbulator ownership and visibility are independent, capacity survives hiding and old saves default to visible',()=>{
 const {m,d,p}=fixture();
 assert.equal(m.bubbulatorVisible,false);assert.equal(m.setBubbulatorShown(true),false);
 assert.ok(m.purchase(2));assert.equal(m.capacity,20);assert.ok(m.bubbulatorVisible);
 for(let i=0;i<11;i++)buy(m,'guppy');
 assert.ok(m.setBubbulatorShown(false));assert.equal(m.capacity,20);
 assert.equal(d.fish.length,11);assert.equal(d.bubbulator,true);
 assert.equal(backup(p).virtualTank.bubbulatorShown,false);
 const legacy=structuredClone(d);delete legacy.bubbulatorShown;
 const copy=new VirtualTankModel({...p,virtualTank:validateVirtualTank(legacy,p)},()=>{},()=>.5,now);
 assert.ok(copy.bubbulatorVisible);
 assert.ok(m.setBubbulatorShown(true));assert.ok(m.bubbulatorVisible);
});
test('Shell drop preference suppresses ordinary fish and Starcatcher rewards, not already dropped shells or feeding',()=>{
 const {m,d,p}=fixture();const a=buy(m,'oscar'),b=buy(m,'penta');
 a.hunger=700;a.coinTicks=a.coinInterval-1;b.pentaMeals=2;
 d.shells=[{x:300,y:250,value:2,age:0,bottom:0}];
 m.setAllowShellDrops(false);m.feedFish(b);m.tick();
 assert.equal(b.pentaMeals,0);assert.equal(b.fedToday,1);assert.equal(d.shells.length,1);
 assert.ok(m.collect(300,250));const balance=p.shells;
 for(let i=0;i<50;i++)m.tick();assert.equal(p.shells,balance+2);assert.equal(d.shells.length,0);
 assert.equal(backup(p).virtualTank.allowShellDrops,false);
 m.setAllowShellDrops(true);a.hunger=700;m.tick();assert.equal(d.shells.length,1);
});
test('No-drop mode retains native Shrapnel and Niko rewards and Nostradamus food, but suppresses Vert',()=>{
 const {m,d}=fixture([1,6,11,21]);m.setAllowShellDrops(false);
 d.petTimers[1]=1232;
 for(const id of [6,11,21])d.petTimers[id]=m.petOutputInterval(id)-1;
 m.tick();assert.equal(d.shells.length,2);
 assert.ok(d.shells.some(c=>c.nikoSlot===1));assert.ok(d.shells.some(c=>c.bomb));
 assert.ok(!d.shells.some(c=>c.value===2));assert.ok(d.food.some(f=>f.diet==='snot'));
 for(const id of [6,11,21])assert.equal(d.petTimers[id],0);
});
test('No-drop mode preserves Cookie food and Breeder births, suppresses Grubber natural larva',()=>{
 const {m,d}=fixture();m.setAllowShellDrops(false);
 d.offers[5]=namedFishOffer('cookie');assert.ok(m.purchase(5));
 const cookie=d.fish[0],oscar=buy(m,'oscar'),grubber=buy(m,'grubber'),breeder=buy(m,'breeder');
 cookie.coinTicks=540;grubber.coinTicks=grubber.coinInterval;grubber.hunger=1000;
 breeder.size=2;breeder.birthTicks=599;breeder.hunger=800;
 m.tick();assert.ok(d.food.some(f=>f.diet==='guppy'));assert.equal(d.food.some(f=>f.naturalLarva),false);
 assert.equal(breeder.births,1);assert.equal(d.fish.filter(f=>f.born).length,1);
});
test('Disabling attractor resets countdown but retains an active encounter',()=>{
 const {m,d}=fixture();d.attractor=true;d.attractorOn=true;d.combat.timer=12;
 assert.ok(m.setAttractor(false));assert.equal(d.combat.timer,3000);
 const a=d.combat.alien=spawnVirtualAlien('sylv',1);
 assert.ok(m.setAttractor(false));assert.equal(d.combat.alien,a);
 assert.ok(m.setAttractor(true));assert.equal(d.combat.timer,3000);
});
test('Normal fish production and fish-type pet production are suspended during combat',()=>{
 const {m,d}=fixture([3,6,11,21]);const f=buy(m,'oscar');
 d.attractor=true;d.attractorOn=true;d.combat.alien=spawnVirtualAlien('sylv',1);
 f.coinTicks=f.coinInterval-1;f.hunger=700;
 d.petTimers[3]=929;for(const id of [6,11,21])d.petTimers[id]=m.petOutputInterval(id)-1;
 const before=d.petTimers.slice();m.tick();
 assert.equal(f.coinTicks,f.coinInterval-1);assert.equal(d.shells.length,0);assert.equal(d.food.length,0);
 for(const id of [3,6,11,21])assert.equal(d.petTimers[id],before[id]);
 d.combat.alien=null;m.tick();assert.ok(d.shells.some(c=>c.value===2));assert.ok(d.food.some(f=>f.diet==='snot'));
});
test('Monster defeat reward obeys the shell drop switch without suppressing victory',()=>{
 const {m,d}=fixture();m.setAllowShellDrops(false);d.attractor=true;d.attractorOn=true;
 const a=d.combat.alien=spawnVirtualAlien('sylv',1);a.age=200;a.health=1;
 assert.ok(m.shoot(a.x+80,a.y+80));assert.equal(d.combat.alien,null);assert.equal(d.combat.wins,1);assert.equal(d.shells.length,0);
});
test('Ball Fish retains its 50px centered sprite bounds, native diet sequence and raw velocity frame cadence',()=>{
 const {m}=fixture();const f=buy(m,'ball');assert.equal(f.diet,'ice-cream');
 assert.deepEqual(ownedFishBounds(f),{left:0,right:525,top:90,bottom:345});
 f.x=550;f.y=370;f.vx=.6;f.vy=0;const a=fishAnimation(f);a.swim=0;
 advanceOwnedFishAnimation(f);assert.equal(a.swim,3);m.tick();
 assert.ok(f.x<=525&&f.y<=345);
 f.growth=f.growthNeeded-1;m.feedFish(f);assert.equal(f.size,1);assert.equal(f.diet,'chicken');
 a.swim=0;f.vx=.6;for(let i=0;i<4;i++)advanceOwnedFishAnimation(f);assert.equal(f.frame,1);
 f.fedToday=0;f.growth=f.growthNeeded-1;m.feedFish(f);assert.equal(f.size,2);assert.equal(f.diet,'pizza');
});
test('Sylvester growth preserves its visual center and switches to the 160px bounds and Ultravore diet',()=>{
 const {m}=fixture();const f=buy(m,'sylvester');f.x=200;f.y=220;f.growth=f.growthNeeded-1;
 m.feedFish(f);assert.equal(f.size,2);assert.equal(f.diet,'ultra');assert.equal(f.x,160);assert.equal(f.y,180);
 assert.deepEqual(ownedFishBounds(f),{left:0,right:480,top:75,bottom:310});
 const v={vx:0,vy:0,hunger:250,motion:{state:1,change:0,steer:3,right:true}};
 steerVirtualFeeding(v,'sylvester',0,0,{x:300,y:250,diet:'ultra',age:10},2);
 assert.ok(v.vx<0&&v.vy<0);
});
test('Sylvester fast swimming actually applies all three native lunge displacement phases',()=>{
 const {m}=fixture();const f=buy(m,'sylvester');f.vx=1.2;f.vy=0;
 const a=fishAnimation(f);a.swim=0;a.right=true;
 const factors=Array.from({length:51},()=>advanceOwnedFishAnimation(f));
 assert.deepEqual(factors.slice(0,6),Array(6).fill(.75));assert.deepEqual(factors.slice(6,10),Array(4).fill(1.75));
 assert.deepEqual(factors.slice(10,50),Array(40).fill(1.5));assert.equal(factors[50],1);assert.equal(a.swim,0);
 f.vx=.6;assert.equal(advanceOwnedFishAnimation(f),1);
 // In the real model, not just the animation helper, displacement follows the phase.
 f.x=200;f.y=200;f.vx=1.2;a.swim=6;f.motion={state:1,change:0,steer:0,right:true};
 m.tick();assert.ok(Math.abs(f.x-202.1)<1e-9);
});
test('Presto changes form without native adventure cooldown, keeps its origin, and saves the 20-tick transformation',()=>{
 const {m,d,p}=fixture([19]);const origin=m.petPosition(19);assert.ok(m.morphPresto(6));
 assert.deepEqual(m.petPosition(19),origin);assert.equal(m.petRuntime(19).morph.ticks,20);
 assert.equal(m.morphPresto(6),false);assert.ok(m.morphPresto(4));
 const clone=backup(p),copy=new VirtualTankModel(clone,()=>{},()=>.5,now);
 assert.deepEqual(copy.petRuntime(19).morph,m.petRuntime(19).morph);
 for(let i=0;i<20;i++){m.tick();copy.tick();}
 assert.equal(m.petRuntime(19).morph,undefined);assert.deepEqual(copy.data,d);
 assert.ok(m.morphPresto(1));assert.deepEqual(m.petPosition(19).slice(0,2),[95,253]);
});
test('New setup flags and transformation fields reject invalid checkpoints',()=>{
 const {m,d,p}=fixture([19]);assert.ok(m.morphPresto(6));
 const bad=structuredClone(d);bad.bubbulatorShown=true;assert.throws(()=>validateVirtualTank(bad,p));
 bad.bubbulatorShown=false;bad.allowShellDrops=1;assert.throws(()=>validateVirtualTank(bad,p));
 const rt=structuredClone(d.petRuntime);rt[19].morph.ticks=21;assert.throws(()=>validateVirtualPetRuntime(rt));
 rt[19].morph.ticks=20;rt[6].morph=rt[19].morph;assert.throws(()=>validateVirtualPetRuntime(rt));
});
