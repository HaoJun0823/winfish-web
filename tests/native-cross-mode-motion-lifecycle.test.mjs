import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,VirtualTankModel,newProfile,makeRunRandom,captureRun,restoreRun,Sylv,Gus,Psychosquid,Destructor,spawnVirtualAlien,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {advanceAlienPose,newAlienMotion,advanceAlienAnimation} from '../dist/gameplay/AlienMotion.js';
import {hasVirtualThreat,tickVirtualCombat,virtualPetAttack,virtualShot,validateVirtualCombat} from '../dist/gameplay/VirtualCombat.js';
const now=()=>new Date(2026,0,15,12).getTime(),unlocked=Array.from({length:24},(_,i)=>i);
function board(){return new Tank1Model(makeRunRandom(2026),5,[],3,0,true,unlocked,3);}
function vt(pets=[],kind='destructor'){
 const p={...newProfile('Lifecycle'),shells:900000,finishedGame:true,cyraxWins:1,unlockedPets:unlocked,bonusItemId:6};
 const sounds=[],m=new VirtualTankModel(p,()=>{},()=>.5,now,s=>sounds.push(s)),d=m.data;
 d.attractor=d.attractorOn=true;m.setPets(pets);
 const a=d.combat.alien=spawnVirtualAlien(kind,1);Object.assign(a,{x:200,y:180,age:200,vx:0,vy:0});
 const h={random:()=>.5,sound:s=>sounds.push(s),reward:()=>{},changed:()=>{}};
 return {p,m,d,a,h,sounds};
}
const prey=(x=500,y=260)=>({x,y,diet:'guppy',age:100,preyId:1,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}});
const missile=(x=300,y=230)=>({x,y,kind:'missile',vx:0,vy:0,age:20,reflected:false,targetId:1});
function copyProfile(p){
 const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=storage(),b=storage();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
test('Shared native pose transition is independent of coordinates and returns the fast swim displacement multiplier',()=>{
 const s={turn:0,swim:0,frame:0,right:true};
 const factors=[],frames=[];
 for(let i=0;i<51;i++){factors.push(advanceAlienPose('sylv',2,s));frames.push(s.frame);}
 assert.deepEqual(factors.slice(0,6),Array(6).fill(.75));
 assert.deepEqual(factors.slice(6,10),Array(4).fill(1.75));
 assert.deepEqual(factors.slice(10,50),Array(40).fill(1.5));
 assert.equal(s.swim,0);assert.equal(s.frame,0);assert.equal(factors[50],1);
 assert.equal(frames[11],6);
});
test('Ordinary Adventure swimmers share native ten-tick turning and pose sequence with class-specific position adapters',()=>{
 for(const a of [new Sylv(200,150,1),new Sylv(200,150,1,true,true),new Gus(200,150,1),new Psychosquid(200,150,1,()=>50)]){
  Object.assign(a,{spawn:0,age:200,vx:-2,vy:0,prev:1});
  if(a instanceof Psychosquid){a.vx=-1.5;a.idleMotion={state:5,change:0,targetVX:-1.5,targetVY:0};}
  const x=a.x,step=a.vx/a.speedMod;a.tick([]);
  assert.equal(a.turn,9);assert.equal(a.frame,0);assert.equal(a.x,Math.trunc(x+step));
  for(let i=0;i<9;i++)a.tick([]);
  assert.equal(a.turn,0);
  assert.equal(a.prev,a instanceof Psychosquid?-1.5:-2);
 }
});
test('With identical velocity and no turn, Sylv pose matches VT and defers the animation correction to the next Move',()=>{
 const a=new Sylv(200,150,1,true),v=spawnVirtualAlien('sylv',1);
 Object.assign(a,{spawn:0,age:200,vx:2,vy:0,prev:1});
 Object.assign(v,{x:200,y:150,age:200,vx:2,vy:0});
 const m=newAlienMotion(v);m.frame=0;
 for(let i=0;i<40;i++){
  const x=a.worldX??a.x;a.tick([]);const factor=advanceAlienAnimation(v,m);
  assert.equal(a.frame,m.frame);assert.equal(a.swim,m.swim);assert.equal(a.turn,m.turn);
  assert.equal(a.x,Math.trunc(x+2/a.speedMod));
  assert.ok(Math.abs(a.worldX-(x+2/a.speedMod*factor))<1e-8);
 }
 assert.ok(a.frame===5||a.frame===6);
});
test('Psychosquid and Destructor special animation preserve native frame choice and reset swim after the special ends',()=>{
 const a=new Psychosquid(200,150,1,()=>50);
 Object.assign(a,{spawn:0,age:200,vx:0,vy:0,swim:11,healing:true,transition:10});
 a.tick([]);assert.equal(a.transition,9);assert.equal(a.frame,1);
 for(let i=0;i<9;i++)a.tick([]);
 assert.equal(a.transition,0);assert.equal(a.swim,1);assert.equal(a.frame,0);
 const d=new Destructor(200,1);Object.assign(d,{spawn:0,age:200,vx:0,swim:11,launchFlash:10});
 d.tickWithMissiles([],[],()=>0,()=>{});assert.equal(d.launchFlash,9);assert.equal(d.frame,9);
 for(let i=0;i<9;i++)d.tickWithMissiles([],[],()=>0,()=>{});
 assert.equal(d.launchFlash,0);assert.equal(d.swim,1);assert.equal(d.frame,0);
});
test('Pose phase is checkpointed; old records without swim migrate lazily and invalid new counters are rejected',()=>{
 const m=board(),a=new Sylv(200,150,1,true);a.spawn=0;m.aliens=[a];
 for(let i=0;i<20;i++)a.tick([]);
 const snap=captureRun(m),copy=restoreRun(snap);assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<30;i++){a.tick([]);copy.aliens[0].tick([]);assert.deepEqual(captureRun(copy),captureRun(m));}
 const old=structuredClone(snap);const node=old.entities.find(e=>e.tag==='Sylv');delete node.state.swim;node.state.turn=18;
 const legacy=restoreRun(old).aliens[0];assert.equal(legacy.swim,undefined);legacy.tick([]);
 assert.ok(legacy.swim>=0&&legacy.swim<=50);assert.ok(Math.abs(legacy.turn)<=10);
 for(const [key,value] of [['swim',51],['swim',1.5],['turn',11]]){
  const bad=structuredClone(snap);bad.entities.find(e=>e.tag==='Sylv').state[key]=value;assert.throws(()=>restoreRun(bad));
 }
});
test('Final alien death preserves incoming missiles, pauses invasion countdown and allows shots with no alien',()=>{
 const {d,a,h,sounds}=vt();d.food=[prey()];d.combat.projectiles=[missile()];a.health=1;
 virtualPetAttack(d,15,h);assert.equal(d.combat.alien,null);assert.equal(d.combat.wins,1);assert.equal(d.combat.projectiles.length,1);
 assert.ok(hasVirtualThreat(d.combat));assert.equal(d.combat.timer,3000);
 tickVirtualCombat(d,h,[]);assert.equal(d.combat.timer,3000);assert.ok(d.combat.projectiles[0].x>300);
 const p=d.combat.projectiles[0];assert.ok(virtualShot(d,p.x,p.y,h));
 assert.equal(d.combat.projectiles.length,0);assert.ok(!hasVirtualThreat(d.combat));assert.ok(sounds.includes('EXPLODE'));
 tickVirtualCombat(d,h,[]);assert.equal(d.combat.timer,2999);
});
test('The last monster escaping does not delete projectiles or award a win',()=>{
 const {d,a,h}=vt();a.age=4320;d.food=[prey()];d.combat.projectiles=[missile()];
 tickVirtualCombat(d,h,[]);
 assert.equal(d.combat.alien,null);assert.equal(d.combat.escaped,1);assert.equal(d.combat.wins,0);assert.ok(d.combat.projectiles.length);
 assert.equal(d.combat.projectiles[0].age,21);assert.equal(d.combat.timer,3000);
});
test('A surviving missile can consume live temporary prey, but never an owned fish',()=>{
 const {d,a,h,m}=vt();assert.ok(m.purchase(0,'Permanent'));
 d.food=[prey(400,260)];d.combat.projectiles=[missile(400,260)];a.health=1;
 virtualPetAttack(d,15,h);tickVirtualCombat(d,h,[]);
 assert.equal(d.food.length,0);assert.equal(d.combat.projectiles.length,0);assert.equal(d.fish.length,1);assert.equal(d.combat.wins,1);
});
test('Remaining reflected ball leaves the tank without an alien target; countdown waits for its removal',()=>{
 const {d,a,h}=vt([],'ulysees');d.food=[prey()];a.health=1;
 d.combat.projectiles=[{...missile(600,220),kind:'energy',reflected:true,vx:4}];
 virtualPetAttack(d,15,h);
 for(let i=0;i<10&&d.combat.projectiles.length;i++){tickVirtualCombat(d,h,[]);assert.equal(d.combat.timer,3000);}
 assert.equal(d.combat.projectiles.length,0);assert.equal(d.food.length,1);
});
test('Missile-only encounter is saveable and resumes deterministically even with the attractor switched off',()=>{
 const {p,m,d,a}=vt();d.food=[prey()];d.combat.projectiles=[missile()];a.health=1;
 m.shoot(a.x+80,a.y+80);assert.equal(d.combat.alien,null);assert.ok(d.combat.projectiles.length);
 m.setAttractor(false);const copy=new VirtualTankModel(copyProfile(p),()=>{},()=>.5,now);
 assert.deepEqual(copy.data.combat,d.combat);
 for(let i=0;i<80;i++){m.tick();copy.tick();assert.deepEqual(copy.data.combat,d.combat);assert.deepEqual(copy.data.food,d.food);}
 assert.equal(d.combat.timer,3000);
});
test('Missile-only battle keeps Wadsworth protection and Stanley interception, with actual backup continuation',()=>{
 const {m,d,a,p}=vt([9,22]);d.food=[prey()];d.combat.projectiles=[missile()];a.health=1;
 m.shoot(a.x+80,a.y+80);assert.equal(d.combat.alien,null);
 m.tick();assert.ok(d.petRuntime[9].guarding);assert.ok(d.combat.projectiles[0].intercept);
 const copy=new VirtualTankModel(copyProfile(p),()=>{},()=>.5,now);
 for(let i=0;i<70;i++){m.tick();copy.tick();}
 assert.equal(d.combat.projectiles.length,0);assert.equal(d.food.length,1);assert.equal(d.petRuntime[9].guarding,false);
 assert.deepEqual(copy.data.combat,d.combat);assert.deepEqual(copy.data.petRuntime,d.petRuntime);
});
test('Orphan missiles release after their prey disappears, while duplicate target locks remain invalid',()=>{
 const {d,h,a}=vt();d.food=[prey()];d.combat.projectiles=[missile()];a.health=1;
 virtualPetAttack(d,15,h);assert.deepEqual(validateVirtualCombat(d.combat),d.combat);
 const invalid=structuredClone(d.combat);invalid.projectiles.push({...invalid.projectiles[0]});
 assert.throws(()=>validateVirtualCombat(invalid));
 d.food=[];tickVirtualCombat(d,h,[]);assert.equal(d.combat.projectiles.length,0);
});
