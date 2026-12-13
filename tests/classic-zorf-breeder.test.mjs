// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Breeder,Fish,Food,Zorf,Oscar,Gus,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
const all=Array.from({length:24},(_,i)=>i);
function model(pets=[4],mode='adventure'){
 const m=new Tank1Model(makeRunRandom(17),mode==="adventure"?3:5,pets,4,0,false,all,4,mode);
 m.alienTimer=100000;m.food=[];m.coins=[];
 const b=m.breeders[0];Object.assign(b,{x:400,y:200,hunger:250,specialTimer:0,state:0,stateTimer:0,vx:0,vy:0});
 if(m.zorf)Object.assign(m.zorf,{x:200.9,y:150.9,foodTicks:64,vx:1.5,vy:-1.5,age:0});
 return m;
}
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
test('Zorf sees hungry Breeder in the actual Tank 4 starting livestock list',()=>{
 for(const mode of ['adventure','challenge','time-trial']){
  const m=model([4],mode),before=m.money;
  assert.equal(m.fish.length,0);
  m.tick();
  assert.equal(m.food.length,1,mode);const f=m.food[0];
  assert.deepEqual([f.x,f.y,f.type,f.delay,f.age,f.vx],[215,160,1,0,0,3]);
  assert.equal(m.zorf.foodTicks,-10);assert.equal(m.money,before);
  assert.ok(!m.drainEvents().some(e=>e.kind==='sound'&&e.name==='DROPFOOD'));
 }
});
test('Zorf meal uses published coordinates before integration in either direction',()=>{
 for(const dir of [-1,1]){
  const m=model();m.zorf.x=200.9;m.zorf.y=150.1;m.zorf.vx=dir*1.5;m.zorf.vy=-1.5;
  m.tick();const p=m.food[0];
  assert.deepEqual([p.x,p.y,p.vx,p.delay],[215,160,dir*3,0]);
  assert.notEqual(m.zorf.x,200.9);assert.notEqual(m.zorf.y,150.1);
 }
});
test('Zorf pellet can be consumed on its first subsequent food update',()=>{
 const m=model();m.tick();const p=m.food[0],b=m.breeders[0];
 Object.assign(b,{x:195,y:145,vx:0,vy:0,specialTimer:0,hunger:200,eat:0});
 m.tick();assert.equal(p.removed,true);assert.equal(b.timesFed,1);assert.equal(b.hunger,1000);
 assert.equal(m.food.length,0);
});
test('Zorf ignores dead Breeder and hungry carnivores and retries while not hungry',()=>{
 const m=model(),b=m.breeders[0];b.dead=true;
 const healthy=new Fish(400,200,()=>0);healthy.hunger=900;m.fish=[healthy];
 m.oscars=[new Oscar(350,170,()=>0)];m.oscars[0].hunger=100;
 m.tick();assert.equal(m.food.length,0);assert.equal(m.zorf.foodTicks,65);
 healthy.hunger=300;m.tick();assert.equal(m.zorf.foodTicks,-10);assert.equal(m.food.length,1);
});
test('Zorf threshold is strict after livestock update and timer freezes during invasion',()=>{
 const m=model(),b=m.breeders[0];b.hunger=301;
 m.tick();assert.equal(b.hunger,300);assert.equal(m.food.length,0);assert.equal(m.zorf.foodTicks,65);
 m.aliens=[new Gus(500,100,1)];m.tick();
 assert.equal(m.zorf.foodTicks,65);assert.equal(m.food.length,0);m.aliens=[];
 m.tick();assert.equal(m.food.length,1);assert.equal(m.zorf.foodTicks,-10);
});
test('Zorf waits exactly 75 non-battle updates after a successful drop',()=>{
 const z=new Zorf(200,150),drops=[];
 z.foodTicks=64;
 const tick=(battle=false)=>z.tick(()=>0,true,battle,(...a)=>drops.push(a),{brinkley:false});
 tick();assert.equal(drops.length,1);
 for(let i=0;i<25;i++)tick(true);
 assert.equal(z.foodTicks,-10);
 for(let i=0;i<74;i++)tick();
 assert.equal(drops.length,1);assert.equal(z.foodTicks,64);
 tick();assert.equal(drops.length,2);
});
test('Zorf with Brinkley alternates due checks even when no livestock is hungry',()=>{
 const m=model([4,20]);m.breeders[0].hunger=900;
 // Keep the existing Brinkley movement out of contact with the new pellet.
 Object.assign(m.brinkley,{x:480,y:260});
 m.tick();assert.equal(m.food.length,0);assert.equal(m.zorf.foodTicks,0);
 assert.equal(m.zorf.brinkleyParity,1);
 m.zorf.foodTicks=64;
 m.tick();assert.equal(m.food.length,1);assert.equal(m.zorf.foodTicks,-10);
 assert.equal(m.zorf.brinkleyParity,0);
});
test('Hungry livestock bypasses odd Brinkley skip without skipping its counter',()=>{
 const m=model([4,20]);Object.assign(m.brinkley,{x:480,y:260});
 m.tick();assert.equal(m.food.length,1);assert.equal(m.zorf.brinkleyParity,1);
});
test('Brinkley parity survives JSON checkpoint and older saves default to zero',()=>{
 const m=model([4,20]);m.breeders[0].hunger=900;
 Object.assign(m.brinkley,{x:480,y:260});
 m.tick();const copy=restoreRun(snap(m));assert.equal(copy.zorf.brinkleyParity,1);
 m.zorf.foodTicks=copy.zorf.foodTicks=64;
 for(let i=0;i<100;i++){m.tick();copy.tick();assert.deepEqual(snap(copy),snap(m));}
 assert.deepEqual(m.drainEvents(),copy.drainEvents());
 const old=snap(m);for(const e of old.entities)if(e.tag==='Zorf')delete e.state.brinkleyParity;
 const restored=restoreRun(old);assert.equal(restored.zorf.brinkleyParity,undefined);
 restored.food=[];restored.breeders[0].hunger=900;restored.zorf.foodTicks=64;
 restored.tick();assert.equal(restored.zorf.brinkleyParity,1);assert.equal(restored.zorf.foodTicks,0);
});
test('Presto Zorf copy independently feeds a hungry Breeder',()=>{
 const m=model([19]);assert.equal(m.morphPresto(4),true);
 const z=m.prestoForm;assert.ok(z instanceof Zorf);Object.assign(z,{x:200.9,y:150.9,foodTicks:64,vx:1.5,vy:-1.5,age:0});
 m.tick();assert.equal(m.food.length,1);assert.equal(m.food[0].delay,0);assert.equal(z.foodTicks,-10);
});
