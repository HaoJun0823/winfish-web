import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,spawnVirtualAlien,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {contactPetDamage,chooseStanleyIntercept,chaseShelter} from '../dist/gameplay/VirtualPetCombat.js';
import {tickVirtualCombat,whaleProtects,validateVirtualCombat} from '../dist/gameplay/VirtualCombat.js';
import {newVirtualPetRuntime,validateVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
import {virtualPetPose} from '../dist/screens/VirtualPetDrawing.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(pets,kind='sylv'){
 const p={...newProfile('ContactPets'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6};
 const m=new VirtualTankModel(p,()=>{},()=>.5,now),d=m.data;
 assert.ok(m.setPets(pets));d.attractor=true;d.attractorOn=true;
 const a=d.combat.alien=spawnVirtualAlien(kind,1);a.age=200;a.x=200;a.y=280;a.vx=0;a.vy=0;
 d.petRuntime=Array.from({length:24},newVirtualPetRuntime);
 return {p,m,d,a};
}
function position(d,id,x,y){
 Object.assign(d.petRuntime[id],{x,y,right:true,vx:0,vy:0,chaseTicks:0});
}
const prey=(x,y,diet='guppy',preyId=1)=>({x,y,diet,age:100,preyId,prey:{vx:0,vy:0,hunger:700,delay:0,entry:0}});
const hooks={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
test('Native contact predicates and damage factors include Gus, Destructor, Ulysees and active Bilaterus head',()=>{
 for(const [kind,itchy,gash,rufus] of [['sylv',1,3,2],['gus',.25,.5,.5],['destructor',.25,.5,.25],['ulysees',1,3,.5],['bilaterus',1,3,2]]){
  const a=spawnVirtualAlien(kind,1);a.age=200;a.x=200;a.y=240;
  const x=kind==='bilaterus'?200:240,y=kind==='bilaterus'?240:280;
  assert.deepEqual([2,17,7].map(id=>contactPetDamage(id,a,x,y)),[itchy,gash,rufus]);
  for(const id of [2,17,7])assert.equal(contactPetDamage(id,a,10,65),0);
  a.healing=true;assert.equal(contactPetDamage(2,a,x,y),0);
 }
});
test('No more remote 20-tick pet damage; Itchy accelerates toward the enemy and damages only after contact',()=>{
 const {m,d,a}=fixture([2]);position(d,2,20,80);a.age=219;
 const health=a.health;m.tick();assert.equal(a.health,health);assert.ok(m.petPosition(2)[0]>20||d.petRuntime[2].chaseTicks>0);
 for(let i=0;i<300&&a.health===health;i++)m.tick();
 assert.ok(a.health<health);assert.ok(d.petRuntime[2].x>20);
 const raw=validateVirtualTank(d,m.profile);assert.deepEqual(raw.petRuntime,d.petRuntime);
});
test('Gash and Rufus do reduced damage to Gus at contact, and healing Psychosquid cannot be hurt',()=>{
 const {m,d,a}=fixture([7,17],'gus');position(d,7,240,365);position(d,17,240,320);
 const hp=a.health;m.tick();assert.equal(a.health,hp-1);assert.ok(d.petRuntime[17].gashBite>0);
 a.kind='psychosquid';a.healing=true;a.phase=0;const before=a.health;
 for(let i=0;i<5;i++)m.tick();assert.equal(a.health,before);
});
test('Wadsworth protects during visible approach; temporary carnivores stay exposed and owned small guppies travel',()=>{
 const {m,d,a}=fixture([9]);position(d,9,450,190);
 assert.ok(m.purchase(0,'Owned'));const own=d.fish[0];own.x=100;own.y=230;
 const baby=prey(a.x+80,a.y+80),oscar=prey(a.x+80,a.y+80,'oscar',2);
 d.food=[baby,oscar];
 assert.ok(whaleProtects(d,baby));assert.equal(whaleProtects(d,oscar),false);
 const x=baby.x;m.tick();assert.ok(baby.x>x&&baby.x-x<=5);assert.equal(baby.sheltered,false);
 assert.equal(own.x,105);assert.ok(d.food.includes(baby));assert.ok(!d.food.includes(oscar));
 assert.equal(d.petRuntime[9].guardTicks,120);
 for(let i=0;i<100&&!baby.sheltered;i++)m.tick();
 assert.ok(baby.sheltered);assert.ok(Math.abs(baby.x-490)<8);
 assert.ok(m.setPets([]));assert.ok(!baby.sheltered);assert.equal(whaleProtects(d,baby),false);
 assert.equal(d.fish.length,1);
});
test('Wadsworth removal or Presto transformation releases all sheltered guppies',()=>{
 const {m,d}=fixture([19]);assert.ok(m.morphPresto(9));d.food=[{...prey(250,260),sheltered:true}];
 assert.ok(whaleProtects(d,d.food[0]));assert.ok(m.morphPresto(2));assert.equal(d.food[0].sheltered,undefined);
 assert.equal(whaleProtects(d,d.food[0]),false);assert.ok(m.morphPresto(17));assert.equal(d.petTimers[19],1520);
});
test('Gumbo moves away from the alien and non-feeding guppies pursue the pet, not the alien vector',()=>{
 const {m,d,a}=fixture([12]);position(d,12,320,190);a.x=400;a.y=250;
 const f=prey(140,160);f.age=101;d.food=[f];const x=f.x;
 for(let i=0;i<9;i++)m.tick();
 assert.ok(d.petRuntime[12].x<320);assert.ok(f.x>x);
});
test('Stanley selects threatened prey using native priority rather than missile array order',()=>{
 const {d}=fixture([22],'ulysees');
 d.food=[prey(400,200,'guppy',1),prey(300,200,'guppy',2),prey(500,200,'guppy',3)];
 d.combat.projectiles=[
  {kind:'missile',x:399,y:200,vx:0,vy:0,age:20,reflected:false,targetId:1},
  {kind:'energy',x:220,y:200,vx:0,vy:0,age:20,reflected:false,targetId:2},
  {kind:'energy',x:100,y:200,vx:0,vy:0,age:20,reflected:true,targetId:3}
 ];
 assert.equal(chooseStanleyIntercept(d.combat,d.food),d.combat.projectiles[2]);
 d.combat.projectiles[2].intercept={x:100,y:100,age:0,duration:10,variant:0};
 assert.equal(chooseStanleyIntercept(d.combat,d.food),d.combat.projectiles[1]);
});
test('Stanley interception flies for a finite duration, survives checkpoint validation, and is not a remote laser hit',()=>{
 const {m,d,a,p}=fixture([22],'destructor');position(d,22,100,80);
 d.food=[prey(550,160)];
 d.combat.projectiles=[{kind:'missile',x:350,y:300,vx:0,vy:0,age:30,reflected:false,targetId:1}];
 m.tick();const shot=d.combat.projectiles[0],intercept=shot.intercept;assert.ok(intercept.duration>1);
 assert.equal(intercept.age,1);assert.equal(a.health,150);
 const restored=validateVirtualTank(d,p);assert.deepEqual(restored.combat.projectiles,d.combat.projectiles);
 for(let i=0;i<intercept.duration-1;i++)m.tick();
 assert.equal(d.combat.projectiles.length,0);assert.equal(d.food.length,1);assert.equal(a.health,150);
});
test('Stanley launches a 15-damage ball that must hit the alien; no instant damage at launch',()=>{
 const {m,d,a}=fixture([22]);position(d,22,40,180);d.petTimers[22]=100;
 m.tick();assert.equal(a.health,60);assert.ok(d.combat.stanleyBall);
 for(let i=0;i<200&&d.combat.stanleyBall;i++)m.tick();
 assert.equal(a.health,45);assert.equal(d.combat.stanleyBall,undefined);
});
test('Rhubarb winds up only near low eligible fish and launches them when the attack animation reaches tick five',()=>{
 const {m,d}=fixture([14]);d.combat.alien=null;position(d,14,200,355);assert.ok(m.purchase(0,'Low'));const f=d.fish[0];
 f.x=210;f.y=335;f.vx=0;f.vy=0;
 m.tick();assert.equal(d.petRuntime[14].skillPose,20);assert.equal(f.vy,0);
 assert.equal(virtualPetPose(m,14).row,1);
 for(let i=0;i<15;i++)m.tick();
 assert.ok(f.vy<=-5);
});
test('Invalid pet velocities, skill timers and Stanley flight records are rejected',()=>{
 const {d}=fixture([22]);
 const bad=structuredClone(d.petRuntime);bad[22].skillCooldown=91;assert.throws(()=>validateVirtualPetRuntime(bad));
 bad[22].skillCooldown=0;bad[22].vx=1;assert.throws(()=>validateVirtualPetRuntime(bad));
 d.combat.stanleyBall={x:200,y:200,vx:0,vy:0,age:0,variant:4};assert.throws(()=>validateVirtualCombat(d.combat));
 d.combat.stanleyBall.variant=0;assert.deepEqual(validateVirtualCombat(d.combat).stanleyBall,d.combat.stanleyBall);
});

test('Combat-pet skill progress and an active Stanley interception survive a portable backup and continue deterministically',()=>{
 const {m,d,p}=fixture([22],'destructor');position(d,22,100,80);
 p.cyraxWins=1;p.tank=1;p.level=1;
 d.food=[prey(550,160)];d.combat.projectiles=[{kind:'missile',x:350,y:300,vx:0,vy:0,age:30,reflected:false,targetId:1}];
 m.tick();assert.ok(d.combat.projectiles[0].intercept);
 const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);
 const copy=new VirtualTankModel(loadProfile(p.name,b),()=>{},()=>.5,now);
 for(let i=0;i<40;i++){m.tick();copy.tick();}
 assert.deepEqual(copy.data.combat,d.combat);assert.deepEqual(copy.data.food,d.food);assert.deepEqual(copy.data.petRuntime,d.petRuntime);
});
