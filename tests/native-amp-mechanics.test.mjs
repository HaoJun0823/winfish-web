// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Breeder,Oscar,Food,Nostradamus,Amp,VirtualTankModel,newProfile,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {ampPointerHit} from '../dist/gameplay/PetPointer.js';
const all=Array.from({length:24},(_,i)=>i);
const model=(pets=[16,21])=>new Tank1Model(makeRunRandom(17),3,pets,4,0,true,all,4);
const ready=(p,x=200.9,y=150.9)=>Object.assign(p,{x,y,chargeTicks:p.chargeInterval,clicks:0});
const click=(m,p)=>m.pointerDown(Math.trunc(p.x)+60,Math.trunc(p.y)+30);
test('Amp uses the native integer 160x55 inset rectangle in Adventure',()=>{
 const p=ready(new Amp(0,0)),sound=()=>{},discharge=()=>{};
 for(const [x,y,expected] of [[200,150,true],[359,204,true],[199,150,false],[360,150,false],[200,149,false],[200,205,false],[200,209,false]]){
  assert.equal(ampPointerHit(p.x,p.y,x,y),expected);
  assert.equal(p.click(x,y,sound,discharge),expected);
 }
 assert.equal(p.clicks,2);
});
test('Virtual Tank uses the same Amp bottom inset without changing charge or ownership',()=>{
 const profile=newProfile('Player');profile.unlockedPets=all;profile.finishedGame=true;profile.bonusItemId=6;
 const m=new VirtualTankModel(profile,()=>{},makeRunRandom(17),()=>new Date(2026,0,15,12).getTime());
 assert.ok(m.setPets([16]));m.data.petTimers[16]=3001;
 const [x,y]=m.petPosition(16);
 assert.equal(m.clickPet(Math.trunc(x)+30,Math.trunc(y)+55),false);
 assert.equal(m.clickPet(Math.trunc(x)+30,Math.trunc(y)+54),true);
 assert.equal(m.petRuntime(16).ampClicks,1);
});
test('Actual snot conversion is removed on third Amp click; regular Nose and Presto Nose survive',()=>{
 const m=model([16,21,19]),p=ready(m.amp);
 assert.ok(m.morphPresto(21));const regular=m.nostradamus,morph=m.prestoForm;
 m.breeders=[new Breeder(400,200,()=>0)];m.fish=[new Fish(300,220,()=>0)];
 const f=m.fish[0];Object.assign(f,{hunger:100,vx:0,vy:0,bought:0});
 const snot=new Food(320,240,0,3);snot.snot=true;m.food=[snot];
 m.tick();assert.equal(m.convertedNoses.length,1);
 m.coins=[];m.shots=[];ready(p);m.drainEvents();
 click(m,p);click(m,p);assert.equal(m.convertedNoses.length,1);
 click(m,p);assert.equal(m.convertedNoses.length,0);assert.equal(m.nostradamus,regular);assert.equal(m.prestoForm,morph);
 assert.deepEqual(m.petCopies('nostradamus'),[regular,morph]);
 assert.equal(m.deadFish.length,0);assert.equal(m.coins.length,1);
 assert.deepEqual([m.coins[0].kind,m.coins[0].x,m.coins[0].y],['penta-diamond',215,160]);
 assert.equal(m.shots.length,1);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='DIE').length,1);
});
test('Converted noses receive uncapped additional diamonds at the discharging Amp',()=>{
 const m=model(),p=ready(m.amp);m.fish=Array.from({length:45},()=>new Fish(400,220,()=>0));
 m.breeders=[new Breeder(400,250,()=>0)];m.oscars=[new Oscar(400,260,()=>0)];
 m.convertedNoses.push(new Nostradamus(300,200,300),new Nostradamus(350,200,300));
 m.coins=[];m.shots=[];
 click(m,p);click(m,p);click(m,p);
 assert.equal(m.coins.length,42);assert.equal(m.convertedNoses.length,0);
 assert.equal(m.deadFish.length,45);assert.equal(m.shots.length,47);
 assert.deepEqual(m.coins.slice(-2).map(c=>[c.x,c.y]),[[215,160],[215,160]]);
 assert.ok(!m.breeders[0].dead&&!m.oscars[0].dead);
});
test('A Presto Amp uses its own position for converted-nose rewards',()=>{
 const m=model([19,21]);assert.ok(m.morphPresto(16));const p=ready(m.prestoForm,330.9,170.9);
 m.fish=[];m.breeders=[new Breeder(400,230,()=>0)];
 m.convertedNoses.push(new Nostradamus(200,200,300));
 m.coins=[];click(m,p);click(m,p);click(m,p);
 assert.equal(m.amp,null);assert.equal(m.convertedNoses.length,0);
 assert.deepEqual(m.coins.map(c=>[c.x,c.y]),[[345,180]]);
 assert.equal(p.chargeInterval,3200);assert.ok(m.nostradamus);
});
test('Converted-nose discharge and partial clicks restore deterministically, including emergency fish',()=>{
 const m=model([16]),p=ready(m.amp);m.fish=[];m.breeders=[];m.oscars=[];m.ultras=[];
 m.convertedNoses.push(new Nostradamus(300,200,300));m.coins=[];
 click(m,p);click(m,p);
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 click(m,p);click(copy,copy.amp);
 assert.deepEqual(captureRun(copy),captureRun(m));assert.equal(m.convertedNoses.length,0);
 assert.equal(m.fish.filter(f=>!f.dead).length,1);
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
