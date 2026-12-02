// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Destructor,Ulysees,EnergyBall,HomingMissile,Fish,VirtualTankModel,newProfile,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup,validateVirtualTank} from '../dist/index.js';
import {advanceGroundLaunch,groundLaunchTargets,groundLaunchOffset} from '../dist/gameplay/AlienTargets.js';
import {advanceUlyseesStep} from '../dist/gameplay/AlienMotion.js';
import {tickVirtualCombat,preyReady} from '../dist/gameplay/VirtualCombat.js';
const now=()=>new Date(2026,0,15,12).getTime();
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function breeder(exotic=false){
 const p={...newProfile('GroundBirth'),shells:900000},sounds=[];
 const m=new VirtualTankModel(p,()=>{},()=>.5,now,s=>sounds.push(s));
 m.data.offers[5]={kind:'fish',species:'breeder',color:'normal',price:5000,tint:0xffffff};
 assert.ok(m.purchase(5,'Mama'));const mom=m.data.fish[0];
 Object.assign(mom,{size:2,births:1,birthTicks:599,birthInterval:600,hunger:500});
 if(exotic){mom.exoticDiet=true;mom.diet='chicken';}
 return {p,m,d:m.data,mom,sounds};
}
function backup(p){
 const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);importBackup(JSON.stringify(raw),b);
 assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
test('Ground launch helper uses strict reload, preexisting turn, and empty target cancellation without extra random draws',()=>{
 let calls=0;const rand=n=>{calls++;assert.equal(n,50);return 49;};
 const s={timer:59,reload:75,special:0};
 assert.equal(advanceGroundLaunch(s,true,true,1,2,rand),false);assert.equal(s.timer,58);
 s.timer=59;assert.equal(advanceGroundLaunch(s,true,true,0,0,rand),false);assert.equal(s.timer,0);
 s.timer=59;advanceGroundLaunch(s,true,true,0,2,rand);assert.equal(s.special,40);
 s.timer=75;assert.ok(advanceGroundLaunch(s,true,true,0,2,rand));assert.equal(s.timer,0);assert.equal(s.reload,199);assert.equal(calls,1);
 s.timer=199;assert.equal(advanceGroundLaunch(s,false,true,0,0,rand),false);assert.equal(s.reload,199);assert.equal(s.timer,0);assert.equal(calls,2);
 assert.equal(advanceGroundLaunch(s,false,false,0,2,rand),false);assert.equal(s.timer,0);assert.equal(calls,2);
});
test('Ground target selection preserves stable farthest ties, excludes zero distance, and offsets mirror exactly',()=>{
 const o={x:200,y:280},left={x:140,y:320,halfSize:40},right={x:340,y:320,halfSize:40},center={x:240,y:320,halfSize:40};
 assert.deepEqual(groundLaunchTargets(o,[left,center,right],f=>f,3),[left,right]);
 assert.deepEqual(groundLaunchOffset(false,true,2),{x:120,y:-25});
 assert.deepEqual(groundLaunchOffset(false,false,2),{x:-40,y:-25});
 assert.deepEqual(groundLaunchOffset(true,true,1),{x:78,y:-16});
 assert.deepEqual(groundLaunchOffset(true,false,1),{x:2,y:-16});
});
test('Adventure Destructor launches from pre-Move display position, ignores locked target and does not select a zero-distance fish',()=>{
 const a=new Destructor(200,1);Object.assign(a,{spawn:0,age:200,launchTimer:75});
 const left=new Fish(140,320,()=>0),right=new Fish(342,320,()=>0),center=new Fish(240,320,()=>0),locked=new Fish(500,100,()=>0);
 const existing=new HomingMissile(80,80,locked),missiles=[existing];
 a.tickWithMissiles([left,right,center,locked],missiles,()=>0,m=>missiles.push(m));
 assert.ok(a.x>200);assert.deepEqual(missiles.slice(1).map(m=>m.target),[right,left]);
 assert.deepEqual(missiles.slice(1).map(m=>[m.x,m.y]),[[290,245],[305,250]]);
 assert.equal(a.launchFlash,10);assert.equal(a.reload,150);
});
test('Native shared Ulysees step and Adventure pre-Move launch coordinates',()=>{
 const a={vx:2};advanceUlyseesStep(a,1,0);close(a.vx,2.55);advanceUlyseesStep(a,4,0);close(a.vx,1.75);advanceUlyseesStep(a,2,10);close(a.vx,.1);
 a.vx=0;advanceUlyseesStep(a,1,0);assert.equal(a.vx,0);
 const b=new Ulysees(200,1);Object.assign(b,{spawn:0,age:200,launchTimer:59});
 const f=new Fish(460,300,()=>0),ms=[];
 b.tickWithMissiles([f],ms,()=>0,m=>ms.push(m));assert.equal(b.launchFlash,40);assert.equal(b.frame,0);
 b.launchTimer=75;const oldX=b.x;b.tickWithMissiles([f],ms,()=>0,m=>ms.push(m));
 assert.equal(ms.length,1);assert.ok(ms[0] instanceof EnergyBall);assert.equal(ms[0].x,Math.trunc(oldX)+70);assert.equal(b.launchFlash,39);assert.equal(b.reload,150);
});
test('Temporary breeder fallback uses 150 or 40 ticks protection, independent from purchase entry',()=>{
 for(const exotic of [false,true]){
  const {m,d,mom,sounds}=breeder(exotic);
  m.tick();assert.equal(d.fish.length,1);assert.equal(mom.birthInterval,2160);
  const f=d.food.find(f=>f.diet==='guppy');assert.ok(f);
  // Food stage occurs later in the same model tick, decrementing once.
  assert.equal(f.prey.delay,exotic?39:149);assert.equal(f.prey.entry,0);assert.equal(preyReady(f),false);
  assert.ok(sounds.includes('BABY'));
  const delay=f.prey.delay;for(let i=0;i<delay-1;i++){m.tick();assert.equal(preyReady(f),false);}
  m.tick();assert.equal(f.prey.delay,0);assert.ok(preyReady(f));
 }
});
test('Breeder fallback allows one surplus guppy but no second beyond demand plus one',()=>{
 const {m,d,mom}=breeder();m.tick();assert.equal(d.food.filter(f=>f.diet==='guppy').length,1);
 mom.birthTicks=2159;mom.hunger=500;m.tick();assert.equal(d.food.filter(f=>f.diet==='guppy').length,1);
});
test('Protected breeder offspring remain unselectable for aliens and missiles; backup preserves remaining countdown',()=>{
 const {p,m,d}=breeder();m.tick();const f=d.food.find(f=>f.diet==='guppy');assert.ok(f.prey.delay>40);
 const copy=new VirtualTankModel(backup(p),()=>{},()=>.5,now);
 assert.deepEqual(copy.data.food,d.food);
 for(let i=0;i<50;i++){m.tick();copy.tick();assert.deepEqual(copy.data.food,d.food);}
 d.combat.alien=spawnVirtualAlien('destructor',1);Object.assign(d.combat.alien,{x:200,y:280,age:200,launch:75});
 const h={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
 tickVirtualCombat(d,h,[]);assert.equal(d.combat.projectiles.length,0);
 d.combat.alien.launch=199;f.prey.delay=0;tickVirtualCombat(d,h,[]);assert.equal(d.combat.projectiles.length,1);
 const bad=structuredClone(d);bad.food[0].prey.delay=151;assert.throws(()=>validateVirtualTank(bad,p));
});
