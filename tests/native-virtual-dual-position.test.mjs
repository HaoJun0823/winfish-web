// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sylv,Fish,newProfile,VirtualTankModel,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {newAlienMotion,integrateAlien,applyAlienGravity,advanceAlienAnimation} from '../dist/gameplay/AlienMotion.js';
import {selectAlienTarget,gusFoodContact} from '../dist/gameplay/AlienTargets.js';
import {tickVirtualCombat,virtualShot,validateVirtualCombat} from '../dist/gameplay/VirtualCombat.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(kind='sylv'){
 const p={...newProfile('DualPosition'),shells:900000,finishedGame:true,cyraxWins:1,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6};
 const sounds=[],rewards=[],m=new VirtualTankModel(p,()=>{},()=>.5,now,s=>sounds.push(s)),d=m.data;
 d.attractor=d.attractorOn=true;
 const a=d.combat.alien=spawnVirtualAlien(kind,1);Object.assign(a,{x:160,y:120,age:200,vx:0,vy:0});a.motion=newAlienMotion(a);
 const h={random:()=>.5,sound:s=>sounds.push(s),reward:(x,y)=>rewards.push([x,y]),changed:()=>{}};
 return {p,m,d,a,h,sounds,rewards};
}
const food=(x,y,diet='pizza',age=20)=>({x,y,diet,age});
const prey=(x,y,diet='guppy')=>({x,y,diet,age:100,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}});
function backup(p){
 const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('Sylv and Balrog now share world, display, velocity and pose for a fixed pursuit across 80 ticks',()=>{
 for(const kind of ['sylv','balrog']){
  const {d,a,h}=fixture(kind);
  const classic=new Sylv(160,120,1,true,kind==='balrog');Object.assign(classic,{spawn:0,age:200,vx:1,vy:0});
  a.vx=1;const f=new Fish(480,290,()=>0);d.food=[prey(520,330)];
  for(let i=0;i<80;i++){
   classic.tick([f]);tickVirtualCombat(d,h,[]);
   for(const k of ['x','y','vx','vy','worldX','worldY'])near(classic[k],a[k]);
   assert.equal(classic.frame,a.motion.frame);assert.equal(classic.swim,a.motion.swim);assert.equal(classic.turn,a.motion.turn);
  }
 }
});
test('Virtual six ordinary kinds publish integer coordinates, then keep animation correction in the world position',()=>{
 for(const kind of ['sylv','balrog','gus','psychosquid','destructor','ulysees']){
  const {d,a}=fixture(kind);a.vx=2;a.vy=.8;const m=a.motion;
  integrateAlien(a,m,0);const x=a.x,y=a.y,wx=a.worldX,wy=a.worldY,vx=a.vx,vy=a.vy;
  const factor=advanceAlienAnimation(a,m);assert.equal(a.x,x);assert.equal(a.y,y);
  near(a.worldX,wx+vx/m.speed*(factor-1));near(a.worldY,wy+vy/m.speed*(factor-1));
  assert.deepEqual(validateVirtualCombat(d.combat),d.combat);
 }
});
test('Ground monster may cross y=280 during Move and is brought back on the next gravity update',()=>{
 const {a}=fixture('destructor');Object.assign(a,{y:279,vy:2});
 applyAlienGravity(a,a.motion);integrateAlien(a,a.motion,0);
 assert.ok(a.worldY>280);assert.ok(a.y>=280);
 applyAlienGravity(a,a.motion);assert.equal(a.worldY,280);assert.equal(a.vy,0);
 integrateAlien(a,a.motion,0);assert.equal(a.y,280);assert.equal(a.worldY,280);
});
test('Spawn push is determined before chase changes horizontal sign',()=>{
 const {a,d,h}=fixture('sylv');a.age=6;a.vx=-.05;a.motion.right=false;
 d.food=[prey(500,300)];tickVirtualCombat(d,h,[]);
 near(a.vx,.05);assert.equal(a.x,157);near(a.worldX,157.03125);
});
test('Food selection keeps ordered 2500 squared-distance bias and reference food flag even when a fish wins',()=>{
 const a={x:160,y:120},p=(cx,cy,halfSize=20)=>({x:cx-halfSize,y:cy-halfSize,halfSize});
 const first=p(340,200),nearer=p(330,200),fish=p(240,200,40),tie=p(340,200);
 assert.equal(selectAlienTarget(a,[first,nearer],[],x=>x).target,first);
 assert.equal(selectAlienTarget(a,[first,tie],[],x=>x).target,first);
 const q=selectAlienTarget(a,[first],[fish],x=>x);assert.equal(q.target,fish);assert.equal(q.foodFlag,true);
 assert.equal(selectAlienTarget(a,[],[fish],x=>x).foodFlag,false);
 // Exact tie does not replace the existing candidate.
 const close=p(270,240);assert.equal(selectAlienTarget(a,[close],[fish],x=>x).target,close);
});
test('Gus food contact uses strict float boundaries, independent from display position',()=>{
 const a={x:160,y:120,worldX:160.75,worldY:120},p={x:176,y:180,halfSize:20};
 assert.equal(gusFoodContact(a,p),true);
 a.worldX=161;assert.equal(gusFoodContact(a,p),false);
 a.worldX=160.75;a.worldY=75;assert.equal(gusFoodContact(a,p),false);
});
test('Gus can consume a ready snack and a live fish on the same tick before settling death',()=>{
 const {d,a,h,sounds,rewards}=fixture('gus');a.health=25;
 d.food=[food(240,200),prey(240,200),food(240,200,'chicken',19)];
 tickVirtualCombat(d,h,[]);
 assert.equal(d.combat.alien,null);assert.equal(d.combat.wins,1);
 assert.equal(d.food.length,1);assert.equal(d.food[0].age,19);
 assert.equal(a.health,-20);assert.equal(a.hit,9);
 assert.equal(rewards.length,1);assert.ok(sounds.includes('SLURP'));assert.ok(sounds.includes('CHOMP'));
 assert.ok(Number.isInteger(a.x));
});
test('Gus ready-food filter excludes collected or not-yet-ready food and protects permanent fish',()=>{
 const {d,a,h,m}=fixture('gus');assert.ok(m.purchase(0,'Owned'));
 d.food=[food(240,200,'pizza',19),{...food(240,200),pickedUp:true},food(240,200,'snot',100)];
 tickVirtualCombat(d,h,[]);
 assert.equal(a.health,100);assert.equal(d.food.length,3);assert.equal(d.fish.length,1);
});
test('Laser edges use floating position in VT and preserve the normal damage and hit cooldown',()=>{
 const {d,a,h}=fixture();Object.assign(a,{worldX:160.75,worldY:120.25});
 virtualShot(d,160.5,200,h);assert.equal(a.health,60);assert.equal(a.hit,0);
 virtualShot(d,240,200,h);assert.equal(a.health,36);assert.equal(a.hit,10);
});
test('New dual-coordinate VT save round-trips all ordinary kinds, old positions migrate lazily, and invalid pairs are rejected',()=>{
 for(const kind of ['sylv','balrog','gus','psychosquid','destructor','ulysees']){
  const {p,m,d,a}=fixture(kind);for(let i=0;i<8;i++)m.tick();
  assert.ok(Number.isInteger(a.x)&&Number.isInteger(a.y));
  const copy=new VirtualTankModel(backup(p),()=>{},()=>.5,now);
  assert.deepEqual(copy.data.combat,d.combat);
  for(let i=0;i<40;i++){m.tick();copy.tick();assert.deepEqual(copy.data.combat,d.combat);}
  for(const mutate of [a=>delete a.worldY,a=>{a.worldX=a.x+100;},a=>{a.worldX=Infinity;},a=>{a.x+=.25;}]) {
   const bad=structuredClone(d.combat);mutate(bad.alien);assert.throws(()=>validateVirtualCombat(bad));
  }
  const old=structuredClone(d.combat);delete old.alien.worldX;delete old.alien.worldY;
  d.combat=validateVirtualCombat(old);assert.equal(d.combat.alien.worldX,undefined);m.tick();
  assert.ok(Number.isFinite(d.combat.alien.worldX));
 }
 const bad=fixture('bilaterus').d.combat;bad.alien.worldX=bad.alien.x;bad.alien.worldY=bad.alien.y;
 assert.throws(()=>validateVirtualCombat(bad));
});
