// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,spawnVirtualAlien,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const now=()=>new Date(2026,0,15,12).getTime();
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
function fixture(){
 const p={...newProfile('CombatQA'),shells:200000,finishedGame:true,tank:5,level:2,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i)},s=storage(),writes=[];
 let m=new VirtualTankModel(p,()=>{saveProfile(p,s);writes.push(exportBackup(p.name,s));},undefined,now);
 m.purchase(0,'Owned');
 m.data.attractor=true;m.data.attractorOn=true;m.data.foodUpgrade=true;
 writes.length=0;
 return {p,m,s,writes,d:m.data};
}
function prey(x,y,id){return {x,y,diet:'guppy',age:100,preyId:id,prey:{vx:0,vy:0,hunger:700,delay:0,entry:0}};}
function missile(x,y,id){return {kind:'missile',x,y,vx:0,vy:0,age:30,reflected:false,targetId:id};}
function checkFinal(p,writes){
 assert.equal(writes.length,1,'Exactly one checkpoint for a completed dirty update');
 assert.deepEqual(writes[0].profile.virtualTank,validateVirtualTank(p.virtualTank,p));
 assert.equal(writes[0].profile.shells,p.shells);
 const next=storage();importBackup(JSON.stringify(writes[0]),next);
 return loadProfile(p.name,next);
}
test('Combat victory checkpoint includes surviving missile and rebound movement from the same tick',()=>{
 const {p,m,d,writes}=fixture();
 d.combat.alien=spawnVirtualAlien('ulysees',1);Object.assign(d.combat.alien,{x:200,y:200,health:20,age:50});
 d.food=[prey(560,150,1),prey(540,180,2)];
 d.combat.projectiles=[{kind:'energy',x:280,y:270,vx:0,vy:1,age:20,reflected:true,targetId:1},missile(100,300,2)];
 d.combat.stanleyBall={x:110,y:190,vx:1,vy:-1,age:20,variant:0,bounced:true};
 m.tick();
 assert.equal(d.combat.wins,1);assert.equal(d.combat.alien,null);assert.equal(d.combat.projectiles.length,1);
 assert.equal(d.combat.projectiles[0].age,31);assert.equal(d.combat.stanleyBall.age,21);
 const restored=checkFinal(p,writes),copy=new VirtualTankModel(restored,()=>{},undefined,now);
 for(let i=0;i<80;i++){m.tick();copy.tick();}
 assert.deepEqual(validateVirtualTank(copy.data,restored),validateVirtualTank(d,p));assert.equal(restored.shells,p.shells);
});
test('Several payouts in one update commit once after pet, projectile and RNG updates',()=>{
 const {p,m,d,writes}=fixture();
 d.combat.alien=spawnVirtualAlien('destructor',1);d.combat.alien.age=50;
 d.food=[prey(550,150,1)];d.combat.projectiles=[missile(100,300,1)];
 d.shells=[{x:586,y:73,value:2,age:30,bottom:0,pickedUp:true},{x:586,y:73,value:5,age:30,bottom:0,pickedUp:true}];
 const balance=p.shells;m.tick();
 assert.equal(p.shells,balance+7);assert.equal(d.shells.length,0);assert.equal(d.combat.projectiles[0].age,31);
 checkFinal(p,writes);
});
test('Dirty periodic update and normal manual save outside update retain the correct boundary',()=>{
 const {p,m,d,writes}=fixture();d.tick=179;
 d.shells=[{x:586,y:73,value:5,age:10,bottom:0,pickedUp:true}];
 m.tick();checkFinal(p,writes);writes.length=0;
 assert.ok(m.rename(d.fish[0].id,'New name'));assert.equal(writes.length,1);
 assert.equal(writes[0].profile.virtualTank.fish[0].name,'New name');
});
test('Failed update does not publish a partial checkpoint after a payout',()=>{
 const {m,d,writes}=fixture();
 d.shells=[{x:586,y:73,value:5,age:10,bottom:0,pickedUp:true}];
 // Explicit injected exception after the payout, before the final commit.
 m.combatHooks=()=>{throw Error('controlled frame fault');};
 assert.throws(()=>m.tick(),/controlled frame fault/);assert.equal(writes.length,0);
});
