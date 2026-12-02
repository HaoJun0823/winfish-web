import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {newProfile,VirtualTankModel,spawnVirtualAlien,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,VT_ALIENS} from '../dist/index.js';
import {newAlienMotion,advanceAlienAnimation,ordinaryAlienCel,integrateAlien,applyAlienGravity,alienKnockback,wanderAlien} from '../dist/gameplay/AlienMotion.js';
import {virtualShot,tickVirtualCombat,virtualPetAttack} from '../dist/gameplay/VirtualCombat.js';
import {missileFrame,missileSteer} from '../dist/gameplay/CombatGeometry.js';
import {drawVirtualAlien} from '../dist/screens/VirtualAlienDrawing.js';
import {combatEffects,spawnProjectileTrail,spawnProjectileBurst,burstPose} from '../dist/gameplay/VirtualCombatEffects.js';
import {drawVirtualCombatEffects} from '../dist/screens/VirtualCombatEffectsDrawing.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(kind='sylv',random=()=>.5){
 const p={...newProfile('AlienMotion'),shells:900000,finishedGame:true,cyraxWins:1,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6},sounds=[];
 const m=new VirtualTankModel(p,()=>{},random,now,s=>sounds.push(s)),d=m.data;
 d.attractor=d.attractorOn=true;const a=d.combat.alien=spawnVirtualAlien(kind,1,random);
 a.x=200;a.y=180;a.age=200;a.vx=0;a.vy=0;a.motion=newAlienMotion(a);
 const h={random,sound:s=>sounds.push(s),reward:()=>{},changed:()=>{}};
 return {p,m,d,a,h,sounds};
}
function backup(p){
 const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
const prey=(x=300,y=260,diet='guppy')=>({x,y,diet,age:100,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}});
test('Native ordinary alien initialization samples direction and movement state; first six ticks hold its position and phase',()=>{
 for(const r of [0,.9999]){
  const a=spawnVirtualAlien('psychosquid',1,()=>r);
  assert.equal(a.vx,r===0?-3:3);assert.equal(a.motion.state,r===0?0:9);
 }
 const {d,h}=fixture('psychosquid');d.combat.alien=spawnVirtualAlien('psychosquid',1,()=>.9);
 const a=d.combat.alien,x=a.x,y=a.y;
 for(let i=0;i<6;i++)tickVirtualCombat(d,h,[]);
 assert.equal(a.x,x);assert.equal(a.y,y);assert.equal(a.phase,200);
 tickVirtualCombat(d,h,[]);assert.equal(a.phase,201);assert.ok(a.x>x);
});
test('Idle steering uses persistent targets and only samples a new state once every 21 idle ticks',()=>{
 const {a}=fixture();const m=a.motion;m.state=2;m.change=0;m.targetVX=1.5;
 let calls=0;const rng=()=>{calls++;return 0;};
 for(let i=0;i<20;i++)wanderAlien(a,m,rng);
 assert.equal(calls,0);assert.equal(m.targetVY,-1.5);assert.ok(a.vx>1.3&&a.vy< -1.3);
 wanderAlien(a,m,rng);assert.equal(calls,2);assert.equal(m.change,0);assert.equal(m.state,0);
});
test('Ordinary monster turn animation uses ten ticks, Ulysees twenty, with native rows and direction',()=>{
 for(const kind of ['sylv','balrog','gus','destructor','ulysees','psychosquid']){
  const {a}=fixture(kind),m=a.motion;m.right=true;a.vx=-1;
  advanceAlienAnimation(a,m);assert.equal(m.turn,kind==='ulysees'?19:9);
  assert.deepEqual(ordinaryAlienCel(a,m),{row:1,frame:0,mirror:true});
  a.vx=0;for(let i=0;i<(kind==='ulysees'?19:9);i++)advanceAlienAnimation(a,m);
  assert.equal(m.turn,0);assert.equal(m.right,false);
 }
});
test('Fast Sylv and Balrog displacement follows native 51-tick lunge, including final return frames',()=>{
 for(const kind of ['sylv','balrog']){
  const {a}=fixture(kind),m=a.motion;a.vx=2;a.vy=0;m.swim=0;
  const factors=[],frames=[];
  for(let i=0;i<51;i++){factors.push(advanceAlienAnimation(a,m));frames.push(m.frame);}
  assert.deepEqual(factors.slice(0,6),Array(6).fill(.75));
  assert.deepEqual(factors.slice(6,10),Array(4).fill(1.75));
  assert.deepEqual(factors.slice(10,50),Array(40).fill(1.5));
  assert.deepEqual(frames.slice(39,50),[5,4,4,3,3,2,2,1,1,0,0]);
  assert.equal(m.swim,0);assert.equal(factors[50],1);
  m.swim=34;a.vx=1;advanceAlienAnimation(a,m);assert.equal(m.swim,0);
 }
});
test('Native ground descent uses the species divisor and Ulysees waits for a completed turn to begin firing',()=>{
 for(const kind of ['destructor','ulysees']){
  const {a}=fixture(kind);a.y=200;a.vy=0;
  applyAlienGravity(a,a.motion);assert.equal(a.vy,a.motion.speed*.4);
  integrateAlien(a,a.motion);assert.equal(a.y,200);assert.ok(Math.abs(a.worldY-200.4)<1e-9);
 }
 const {a,d,h}=fixture('ulysees');a.launch=59;a.motion.turn=8;d.food=[prey(500,150)];
 tickVirtualCombat(d,h,[]);assert.equal(a.launch,58);assert.equal(a.launchFlash,undefined);
 a.motion.turn=0;a.launch=59;tickVirtualCombat(d,h,[]);
 assert.equal(a.launchFlash,39);assert.equal(a.motion.frame,0);assert.equal(ordinaryAlienCel(a,a.motion).row,2);
});
test('Psychosquid timed transition slows movement, uses row four, then healing row two and restores attack speed with roar',()=>{
 const {a,d,h,sounds}=fixture('psychosquid');a.phase=399;a.motion.change=0;
 tickVirtualCombat(d,h,[]);
 assert.equal(a.healing,true);assert.equal(a.healed,true);assert.equal(a.motion.speed,2);assert.equal(a.phase,50);
 assert.equal(a.motion.transition,9);assert.equal(ordinaryAlienCel(a,a.motion).row,4);
 for(let i=0;i<9;i++)tickVirtualCombat(d,h,[]);
 assert.equal(a.motion.transition,0);assert.equal(ordinaryAlienCel(a,a.motion).row,2);
 a.phase=399;tickVirtualCombat(d,h,[]);assert.equal(a.healing,false);assert.equal(a.motion.speed,.5);
 assert.ok(sounds.includes('ROAR3'));assert.equal(a.motion.transition,9);
});
test('First low-health laser switch retains original divisor and randomized phase; pet damage alone does not trigger it',()=>{
 const {a,d,h}=fixture('psychosquid');a.health=115;a.phase=300;
 virtualShot(d,a.x+80,a.y+80,h);assert.equal(a.health,91);assert.ok(a.healing);assert.equal(a.motion.speed,.5);
 assert.equal(a.motion.transition,10);assert.equal(a.phase,50);
 a.hit=0;virtualShot(d,a.x+80,a.y+80,h);assert.equal(a.health,115);
 const other=fixture('psychosquid');other.a.health=101;virtualPetAttack(other.d,3,other.h);
 assert.equal(other.a.health,98);assert.equal(other.a.healing,false);
});
test('Native nine-zone knockback is fixed-strength per species, not a radial distance vector',()=>{
 const {a}=fixture('sylv');a.vx=0;a.vy=0;
 alienKnockback(a,a.motion,20,20);assert.deepEqual([a.vx,a.vy],[4,4]);
 alienKnockback(a,a.motion,40,40);assert.deepEqual([a.vx,a.vy],[4,4]);
 alienKnockback(a,a.motion,140,80);assert.ok(Math.abs(a.vx+4.8)<1e-9);assert.equal(a.vy,4);
 const p=fixture('psychosquid');alienKnockback(p.a,p.a.motion,20,20);assert.deepEqual([p.a.vx,p.a.vy],[1.75,1.75]);
});
test('Gus does not chase protected live prey during the initial feeding delay and uses its gulp row',()=>{
 const {a,d,h}=fixture('gus');a.age=50;a.motion.state=5;a.motion.change=0;
 d.food=[prey(300,260)];tickVirtualCombat(d,h,[]);
 assert.equal(a.vx,0);assert.equal(d.food.length,1);
 d.food.push({x:a.x+80,y:a.y+80,diet:'pizza',age:20});tickVirtualCombat(d,h,[]);
 assert.equal(a.health,70);assert.equal(a.hit,9);assert.equal(ordinaryAlienCel(a,a.motion).row,2);assert.equal(ordinaryAlienCel(a,a.motion).frame,9);
});
test('Ordinary alien checkpoint preserves speed, direction, transition and frame; legacy point-only save stays readable',()=>{
 const {p,m,d,a}=fixture('psychosquid');a.phase=399;m.tick();
 const copy=new VirtualTankModel(backup(p),()=>{},()=>.5,now);
 assert.deepEqual(copy.data.combat,d.combat);
 for(let i=0;i<100;i++){m.tick();copy.tick();assert.deepEqual(copy.data.combat,d.combat);}
 const old=structuredClone(d);delete old.combat.alien.motion;
 assert.equal(validateVirtualTank(old,p).combat.alien.motion,undefined);
 for(const change of [{state:10},{turn:11},{speed:1},{transition:11},{swim:51},{right:1}]){
  const bad=structuredClone(d);Object.assign(bad.combat.alien.motion,change);assert.throws(()=>validateVirtualTank(bad,p));
 }
});
test('Shared 16-direction missile thresholds and large prey steering agree with native branch boundaries',()=>{
 assert.equal(missileFrame(.79,-1),4);assert.equal(missileFrame(.79,1),12);
 assert.equal(missileFrame(1,-2.5),4);assert.equal(missileFrame(1,2.5),13);
 assert.equal(missileFrame(-1,1.6),10);assert.equal(missileFrame(1,-1.6),2);
 assert.equal(missileFrame(1,1.1),15);assert.equal(missileFrame(-1,-1.1),7);
 assert.equal(missileSteer(1.5,60),1.7);assert.equal(missileSteer(1.5,60,false,true),1.5);
});
test('Missile removal emits 2–4 explosion records and a deterministic stationary tail, no gameplay RNG usage',()=>{
 const {m,d,a,sounds}=fixture('destructor');d.combat.projectiles=[{kind:'missile',x:300,y:220,vx:1,vy:0,age:15,reflected:false}];
 m.shoot(300,220);assert.equal(d.combat.projectiles.length,0);
 const e=combatEffects(m,d.tick);assert.ok(e.bursts.length>=2&&e.bursts.length<=4);assert.ok(sounds.includes('EXPLODE'));
 const p={kind:'missile',x:300,y:220,vx:1,vy:-1,age:20,reflected:false},owner={},copy={};
 for(let t=1;t<=120;t++){spawnProjectileTrail(owner,t,p);spawnProjectileTrail(copy,t,p);}
 const trail=combatEffects(owner,120).bursts;assert.ok(trail.length>0&&trail.every(b=>b.kind===8));
 assert.deepEqual(trail,combatEffects(copy,120).bursts);
 const b=trail[0],pose=burstPose(b,b.delay+4);assert.equal(pose.y,b.y);
 assert.equal(combatEffects(owner,200).bursts.length,0);
});
test('Native alien appearance grows from the center; Gus and healing Psychosquid do not get white hit overlays',()=>{
 const sizes={SYLV:[1600,320,10,2],GUS:[1600,480,10,3],PSYCHOSQUID:[1600,800,10,5],DESTRUCTOR:[1600,320,10,2],SMOKEMISSILE:[800,40,20,1],EXPLOSION:[800,80,10,1],EXPLOSIONSMALL:[600,60,10,1],EXPLOSIONTINY:[400,40,10,1]};
 const images=new Map(),res={GetImageThrow(id){if(!images.has(id)){const [w,h,c,r]=sizes[id.slice(6)],im=new Image(w,h);im.mNumCols=c;im.mNumRows=r;images.set(id,im);}return images.get(id);}};
 const {a}=fixture();a.age=5;let g=new Graphics(640,480);drawVirtualAlien(g,res,a,false);assert.equal(g.commands.length,0);
 a.age=10;g=new Graphics(640,480);drawVirtualAlien(g,res,a,false);assert.equal(g.commands[0].dest.mWidth,80);assert.equal(g.commands[0].dest.mX,a.x+40);
 for(const kind of ['gus','psychosquid','destructor']){
  const {a}=fixture(kind);a.hit=kind==='destructor'?0:10;
  if(kind==='psychosquid')a.healing=true;if(kind==='destructor')a.launchFlash=5;
  g=new Graphics(640,480);drawVirtualAlien(g,res,a,false);
  assert.equal(g.commands.filter(c=>c.kind==='image').length,kind==='destructor'?2:1);
  if(kind==='gus')assert.equal(g.commands[0].src.mY,320);
  assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);
 }
 const owner={},p={kind:'missile',x:300,y:220,vx:1,vy:1,age:20,reflected:false};
 for(let t=1;t<=12;t++)spawnProjectileTrail(owner,t,p);
 spawnProjectileBurst(owner,12,p);g=new Graphics(640,480);drawVirtualCombatEffects(g,res,owner,17);
 assert.ok(g.commands.some(c=>c.kind==='image'));assert.equal(g.GetColorizeImages(),false);
});
test('All six ordinary opponents maintain valid motion checkpoints in multi-direction long-run simulations',()=>{
 let count=0;
 for(const kind of VT_ALIENS.filter(k=>k!=='bilaterus'))for(let seed0=1;seed0<=4;seed0++){
  let seed=seed0,random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const {p,d,h}=fixture(kind,random);
  const a=d.combat.alien=spawnVirtualAlien(kind,1,random);
  for(let i=0;i<4321&&d.combat.alien;i++){
   if(i%200===0)d.food=[prey(100+random()*420,140+random()*200)];
   if(i%100===15&&kind!=='gus'){virtualShot(d,a.x+20,a.y+20,h);if(d.combat.alien)a.health=260;}
   tickVirtualCombat(d,h,[]);validateVirtualTank(d,p);count++;
  }
 }
 assert.ok(count>50000,count);
});
