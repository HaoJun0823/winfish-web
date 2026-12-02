// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {VirtualTankModel,newProfile,validateVirtualTank} from '../dist/index.js';
import {newVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
import {gashPreyContact} from '../dist/gameplay/VirtualPetCombat.js';
function fixture(pet){
 const p={...newProfile('PetPrey'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6};
 const sounds=[],m=new VirtualTankModel(p,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime(),s=>sounds.push(s));
 assert.ok(m.setPets([pet]));
 m.data.petRuntime??=Array.from({length:24},newVirtualPetRuntime);
 return {p,m,d:m.data,sounds};
}
const prey=(x,y)=>({x,y,diet:'guppy',age:0,prey:{vx:0,vy:0,hunger:700,delay:150,entry:0}});
test('Gash preparation respects strict rectangles and original list order',()=>{
 const outer={x:125,y:100},inner={x:110,y:100};
 assert.deepEqual(gashPreyContact([outer,inner],100,100,false),{target:outer,kind:'prepare'});
 assert.deepEqual(gashPreyContact([outer,inner],100,100,true),{target:inner,kind:'bite'});
 assert.equal(gashPreyContact([{x:130,y:100}],100,100,false),undefined);
 assert.equal(gashPreyContact([{x:120,y:100}],100,100,true),undefined);
 assert.equal(gashPreyContact([{x:119.9,y:119.9}],100,100,false).kind,'bite');
 assert.equal(gashPreyContact([{x:120,y:120}],100,100,false).kind,'prepare');
});
test('VT Gash prepares a bite before contact, then consumes a protected temporary newborn without removing owned fish',()=>{
 const {m,d,sounds}=fixture(17);assert.ok(m.purchase(0,'Permanent'));d.petTimers[17]=1571;
 Object.assign(m.petRuntime(17),{x:200,y:200});
 const f=prey(269,240);d.food=[f];
 m.tick();assert.ok(d.food.includes(f));assert.equal(m.petRuntime(17).gashBite,10);
 for(let i=0;i<10&&d.food.includes(f);i++)m.tick();
 assert.ok(!d.food.includes(f));assert.ok(f.prey.delay>0);assert.equal(d.fish.length,1);
 assert.ok(sounds.includes('CHOMP'));assert.ok(d.petTimers[17]<10);
});
test('Amp targets protected temporary guppies but not owned fish, matching its separate native eligibility rule',()=>{
 const {m,d,p}=fixture(16);assert.ok(m.purchase(0,'Permanent'));
 d.food=[prey(250,250),{...prey(300,250),diet:'oscar',prey:{vx:0,vy:0,hunger:700,delay:40,entry:0}}];
 d.petTimers[16]=3001;const [x,y]=m.petPosition(16);
 for(let i=0;i<3;i++)assert.ok(m.clickPet(x+30,y+20));
 assert.equal(d.fish.length,1);assert.deepEqual(d.food.map(f=>f.diet),['oscar']);
 assert.ok(d.shells.some(c=>c.value===5));assert.equal(validateVirtualTank(d,p).food.length,1);
});
