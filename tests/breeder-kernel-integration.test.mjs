// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Breeder,Fish,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Gus,Sylv} from '../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../dist/gameplay/Bilaterus.js';
import {Gumbo} from '../dist/gameplay/Tank1Pets.js';
const model=()=>new Tank1Model(makeRunRandom(17),3,[],4);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('Breeder constructor uses exactly six bounded rolls in native order',()=>{
 const calls=[],tape=[0,1,199,1,9,399];
 const b=new Breeder(200,150,n=>{calls.push(n);return tape[calls.length-1]%n;});
 assert.deepEqual(calls,[2,3,200,2,10,400]);
 assert.equal(b.vx,-.1);assert.equal(b.prevVX,-1);assert.equal(b.speedMod,1.8);
 assert.equal(b.hunger,599);assert.equal(b.foodNeeded,5);assert.equal(b.state,9);
 assert.equal(b.birthInterval,1399);assert.equal(b.swimSpeed,0);
});
test('Ordinary Fish constructor RNG order stays unchanged',()=>{
 const calls=[];new Fish(200,150,n=>{calls.push(n);return 0;});
 assert.deepEqual(calls,[2,3,200,3,10,200]);
});
test('Actual chase uses integer food origins and distinct contact center',()=>{
 const m=model(),b=new Breeder(200.9,150.8,()=>0);
 Object.assign(b,{hunger:400,vx:0,vy:0,specialTimer:3});
 m.breeders=[b];m.fish=[];m.food=[new Food(220.99,188.99,0,3)];
 assert.ok(m.chase(b));assert.equal(b.vx,0);assert.equal(b.vy,1);
 assert.equal(b.timesFed,0);assert.equal(b.eat,20);
});
test('Actual meal applies native hunger floor before growth, hunger fade, sound and removal',()=>{
 const m=model(),b=new Breeder(200,150,()=>0);
 Object.assign(b,{hunger:200,foodAte:b.foodNeeded-1,hungerWasVisible:true,vx:0,vy:0});
 m.breeders=[b];m.fish=[];m.food=[new Food(220,170,0,3)];m.aliens=[];
 // Food/Board coupling migration: Unk02(false) raises the post-decrement
 // hunger (199) to 300 before the tier-0 +500. See 37c46e0 and its
 // recorded scoped native oracle; 699 was the pre-migration calculation.
 const pellet=m.food[0];m.tick();assert.equal(b.size,1);assert.equal(b.hunger,800);assert.equal(b.hungerFade,5);
 assert.equal(b.hungerWasVisible,false);assert.equal(b.foodAte,0);assert.equal(b.eat,7);
 assert.equal(pellet.removed,true);assert.equal(pellet.age,1);
 assert.equal(b.growth,9);assert.equal(b.birthTicks,901);assert.equal(b.timesFed,1);
 assert.equal(m.food.length,0);
 const sounds=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
 assert.deepEqual(sounds,['SLURP','GROW']);
});
test('Actual multiple-food traversal skips the element shifted into the removed slot',()=>{
 const m=model(),b=new Breeder(180,185,()=>0);b.hunger=200;
 const foods=[0,1,2].map(()=>new Food(200,200,0,3));
 m.breeders=[b];m.fish=[];m.food=[...foods];
 assert.ok(m.chase(b));assert.equal(b.timesFed,2);
 assert.deepEqual(m.food,[foods[1]]);assert.ok(foods[0].removed&&foods[2].removed);
 assert.equal(foods[1].removed,false);assert.equal(b.hunger,800);
});
test('Delay, snot and picked-up states cannot be ordinary Breeder meals',()=>{
 const m=model(),b=new Breeder(180,185,()=>0);b.hunger=200;
 const a=new Food(200,200,1,3),s=new Food(200,200,0,3),p=new Food(200,200,0,3);
 s.snot=true;p.pickedUp=true;m.food=[a,s,p];
 assert.equal(m.chase(b),false);assert.equal(b.timesFed,0);assert.equal(m.food.length,3);
});
test('Actual ordinary birth uses published integer origin, resets timer and creates live fish',()=>{
 const m=model(),b=new Breeder(200.25,150.75,()=>0);
 Object.assign(b,{size:1,birthTicks:b.birthInterval-1,hunger:900});
 m.breeders=[b];m.fish=[];m.aliens=[];
 m.updateFish(b);assert.equal(m.fish.length,1);assert.equal(b.birthTicks,0);
 close(m.fish[0].x,205);close(m.fish[0].y,160);
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='BABY'));
});
test('Gus and lone Bilaterus do not trigger hungry Breeder pursuit',()=>{
 for(const alien of [new Gus(200,180,true,false),new Bilaterus(200,180,true)]){
  const m=model(),b=new Breeder(180,185,()=>0);b.hunger=200;
  m.breeders=[b];m.fish=[];m.aliens=[alien];m.food=[new Food(200,200,0,3)];
  m.updateFish(b);assert.equal(b.hunger,200);assert.equal(b.timesFed,0);
 }
});
test('Independent animation speed survives JSON checkpoint and continuation',()=>{
 const m=model(),b=new Breeder(200.25,150.75,()=>0);
 Object.assign(b,{swimSpeed:4,vx:.1,vy:0,hunger:900,specialTimer:0});
 m.breeders=[b];m.fish=[];m.aliens=[];m.alienTimer=10000;
 const s=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(copy),s);
 for(let i=0;i<80;i++){
  m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));
 }
});
test('Legacy snapshot without animation speed is readable and migrates deterministically',()=>{
 const m=model(),b=new Breeder(200,150,()=>0);
 m.breeders=[b];m.fish=[];m.aliens=[];m.alienTimer=10000;
 const old=JSON.parse(JSON.stringify(captureRun(m)));
 for(const e of old.entities)if(e.tag==='Breeder')delete e.state.swimSpeed;
 const a=restoreRun(old),c=restoreRun(JSON.parse(JSON.stringify(old)));
 assert.deepEqual(captureRun(a),old);
 a.tick();c.tick();assert.deepEqual(captureRun(a),captureRun(c));
 assert.equal(typeof a.breeders[0].swimSpeed,'number');
});
