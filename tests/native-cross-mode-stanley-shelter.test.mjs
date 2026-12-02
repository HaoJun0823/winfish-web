import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,VirtualTankModel,newProfile,makeRunRandom,captureRun,restoreRun,Sylv,Destructor,EnergyBall,HomingMissile,Oscar,Bilaterus,spawnVirtualAlien,Stanley} from '../dist/index.js';
import {advanceStanleyFlight,interceptionDuration,interceptBallPosition,selectStanleyIntercept,stanleyFrame} from '../dist/gameplay/StanleyMotion.js';
import {tickStanleyBall} from '../dist/gameplay/VirtualCombat.js';
import {chaseShelter,renewShelter,shouldGuardGuppies} from '../dist/gameplay/WadsworthRules.js';
const unlocked=Array.from({length:24},(_,i)=>i);
const model=(pets=[],mode='adventure')=>new Tank1Model(makeRunRandom(2026),5,pets,3,0,true,unlocked,3,mode);
const resume=m=>restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
const center=b=>({x:b.x+25,y:b.y+25});
const hooks={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
function virtual(kind='sylv'){
 const p={...newProfile('CrossMode'),shells:900000};
 const m=new VirtualTankModel(p,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 const a=m.data.combat.alien=spawnVirtualAlien(kind,1);Object.assign(a,{x:220,y:180,age:200,vx:0,vy:0,health:50});
 return {d:m.data,a};
}
test('Adventure and virtual tank share the same flight, rebound, rotation and one-time damage across coordinate adapters',()=>{
 const m=model(),{d,a}=virtual();const enemy=new Sylv(220,180,1);enemy.spawn=0;enemy.health=50;m.aliens=[enemy];
 const b={x:95,y:155,target:enemy,vx:0,vy:0,age:0,variant:2,spin:0};
 m.stanleyBalls.push(b);d.combat.stanleyBall={x:120,y:180,vx:0,vy:0,age:0,variant:2,spin:0};
 let bounced=false;
 for(let i=0;i<200;i++){
  m.tickStanleyBalls();tickStanleyBall(d,hooks);
  const adv=m.stanleyBalls[0],vt=d.combat.stanleyBall;
  assert.equal(!!adv,!!vt);
  assert.equal(enemy.health,a.health);
  if(!adv)break;
  assert.ok(Math.abs(center(adv).x-vt.x)<1e-8);
  assert.ok(Math.abs(center(adv).y-vt.y)<1e-8);
  for(const k of ['vx','vy','age','spin','bounced'])assert.equal(adv[k],vt[k]);
  bounced||=!!adv.bounced;
  if(adv.bounced)assert.equal(adv.target,undefined);
 }
 assert.ok(bounced);assert.equal(enemy.health,35);assert.equal(m.stanleyBalls.length,0);
});
test('Fatal Stanley contact removes the alien but preserves a targetless rebound and a valid run snapshot',()=>{
 const m=model(),a=new Sylv(200,180,1);a.spawn=0;a.health=10;m.aliens=[a];
 m.stanleyBalls.push({x:235,y:215,target:a,vx:1,vy:-1,age:20,variant:1,spin:8});
 m.tickStanleyBalls();assert.equal(m.aliens.length,0);assert.equal(m.stanleyBalls.length,1);
 assert.equal(m.stanleyBalls[0].bounced,true);assert.equal(m.stanleyBalls[0].target,undefined);
 assert.ok(m.coins.some(c=>c.kind==='diamond'));
 const snap=captureRun(m);assert.ok(!snap.entities.some(e=>e.tag==='Sylv'));const copy=resume(m);
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<200&&m.stanleyBalls.length;i++){
  m.tickStanleyBalls();copy.tickStanleyBalls();assert.deepEqual(captureRun(copy),captureRun(m));
 }
 assert.equal(m.stanleyBalls.length,0);
});
test('Legacy homing ball initializes velocity only on update, keeping the target reference and top-left save format',()=>{
 const m=model(),a=new Sylv(320,200,1);m.aliens=[a];
 m.stanleyBalls.push({x:150,y:150,target:a,age:3,variant:1});
 const copy=resume(m);assert.equal(copy.stanleyBalls[0].target,copy.aliens[0]);assert.equal(copy.stanleyBalls[0].vx,undefined);
 m.tickStanleyBalls();copy.tickStanleyBalls();
 assert.equal(typeof m.stanleyBalls[0].vx,'number');assert.deepEqual(captureRun(copy),captureRun(m));
});
test('Timed missile interception persists across save/restore and removes exactly its selected missile at the deadline',()=>{
 const m=model(),a=new Destructor(300,1);a.spawn=0;m.aliens=[a];
 const target=m.fish[0],missile=new HomingMissile(300,180,target),other=new EnergyBall(340,220,target);
 m.missiles=[missile,other];
 m.stanleyBalls.push({x:100,y:100,age:0,variant:1,intercept:missile,duration:10});
 for(let i=0;i<4;i++)m.tickStanleyBalls();
 const copy=resume(m);assert.equal(copy.stanleyBalls[0].intercept,copy.missiles[0]);
 for(let i=0;i<5;i++){m.tickStanleyBalls();copy.tickStanleyBalls();}
 assert.equal(missile.removed,false);assert.equal(m.stanleyBalls[0].age,9);
 m.tickStanleyBalls();copy.tickStanleyBalls();
 assert.equal(missile.removed,true);assert.equal(other.removed,false);
 assert.equal(m.stanleyBalls.length,0);assert.deepEqual(captureRun(copy),captureRun(m));
});
test('Shared interception ranks reflected energy first, then incoming energy, then classic; nearest threat breaks ties',()=>{
 const candidates=[{rank:0,distance:0},{rank:1,distance:2},{rank:2,distance:100},{rank:2,distance:50},{rank:2,distance:50}];
 assert.equal(selectStanleyIntercept(candidates,x=>x),candidates[3]);
 assert.equal(selectStanleyIntercept(candidates,x=>x.rank===2?undefined:x),candidates[1]);
 assert.equal(interceptionDuration(0,0,160,0),10);
 assert.equal(interceptionDuration(0,0,0,0),1);assert.equal(interceptionDuration(0,0,1600,0),60);
 assert.deepEqual(interceptBallPosition({x:100,y:200,age:5,duration:10,variant:0},300,200),{x:250,y:200});
});
test('Stanley can still intercept after the last alien dies, and direct firing establishes a 50-tick cooldown',()=>{
 const p=new Stanley(200,180);let interceptions=0,launches=0;
 p.tick(()=>0,false,()=>{launches++;return true;},()=>{interceptions++;return true;});
 assert.equal(interceptions,1);assert.equal(launches,0);assert.equal(p.interceptCooldown,30);
 p.interceptCooldown=0;p.launchTicks=100;
 p.tick(()=>0,true,()=>{launches++;return true;},()=>false);
 assert.equal(launches,1);assert.equal(p.interceptCooldown,50);assert.equal(p.attackTicks,10);
});
test('Actual Adventure Stanley chooses an incoming threatened projectile with no live alien, and saves its reference',()=>{
 const m=model([22]),p=m.stanley,f=m.fish[0];m.aliens=[];m.alienTimer=3000;
 const normal=new HomingMissile(300,200,f),energy=new EnergyBall(350,210,f);normal.shield=0;energy.shield=0;energy.reflected=true;
 m.missiles=[normal,energy];p.interceptCooldown=0;Object.assign(p,{x:100,y:100});
 m.tickBonusPets();
 assert.equal(m.stanleyBalls.length,1);assert.equal(m.stanleyBalls[0].intercept,energy);
 assert.equal(m.stanleyBalls[0].target,undefined);assert.ok(m.stanleyBalls[0].duration>1);
 assert.equal(resume(m).stanleyBalls[0].intercept.constructor,EnergyBall);
});
test('Ball save validation rejects orphan homing, invalid bounce, partial velocity, invalid phase and expired timed flight',()=>{
 const m=model();m.aliens=[new Sylv(200,180,1)];
 m.stanleyBalls.push({x:150,y:150,age:3,variant:1,target:m.aliens[0]});
 const snap=captureRun(m);
 for(const mutate of [
  b=>delete b.target,b=>{b.bounced=true;},b=>{b.vx=0;},b=>{b.spin=20;},b=>{b.duration=10;},b=>{b.age=601;}
 ]){
  const v=structuredClone(snap);mutate(v.state.stanleyBalls[0]);assert.throws(()=>restoreRun(v));
 }
});
test('Native shelter correction has a five-pixel dead zone and strict eight-pixel arrival test',()=>{
 assert.deepEqual(chaseShelter(100,100,160,160),{x:105,y:104,arrived:false});
 assert.deepEqual(chaseShelter(100,100,106,106),{x:103,y:103,arrived:true});
 assert.deepEqual(chaseShelter(100,100,105,95),{x:100,y:100,arrived:true});
 assert.equal(chaseShelter(100,100,111,100).arrived,false);
});
test('Wadsworth renews only for one active guard and a small live fish outside both ten-pixel axes',()=>{
 const f={x:120,y:120,size:0};
 assert.ok(renewShelter(1,100,100,[f]));assert.equal(renewShelter(2,100,100,[f]),false);
 assert.equal(renewShelter(1,100,100,[{...f,y:110}]),false);
 assert.equal(renewShelter(1,100,100,[{...f,size:2}]),false);
 assert.equal(renewShelter(1,100,100,[{...f,dead:true}]),false);
});
test('Challenge releases the all-small-guppy shelter after two waves, but Adventure and tanks with other livestock retain protection',()=>{
 const fish=[{x:200,y:200,size:0},{x:220,y:200,size:1}];
 assert.equal(shouldGuardGuppies(true,true,2,fish,0),false);
 assert.equal(shouldGuardGuppies(true,true,1,fish,0),true);
 assert.equal(shouldGuardGuppies(true,false,2,fish,0),true);
 assert.equal(shouldGuardGuppies(true,true,2,fish,1),true);
 assert.equal(shouldGuardGuppies(true,true,2,[...fish,{...fish[0],size:2}],0),true);
 const m=model([9],'challenge');m.aliens=[new Sylv(440,100,1)];m.challengeWaves=1;
 m.oscars=[];m.gekkos=[];m.ultras=[];m.grubbers=[];m.pentas=[];m.breeders=[];m.fish.forEach(f=>{f.size=0;f.hunger=800;});
 m.tick();assert.ok(m.wadsworth.protecting);
 m.challengeWaves=2;m.tick();assert.equal(m.wadsworth.protecting,false);assert.equal(m.wadsworth.mouthTimer,30);
 const copy=resume(m);assert.equal(copy.wadsworth.protecting,false);
 m.oscars.push(new Oscar(250,200,()=>0));m.tick();assert.ok(m.wadsworth.protecting);
});
test('With real Wadsworth and Presto-Wadsworth, last active provider is used; morphing away retains the real guard',()=>{
 const m=model([9,19]);assert.ok(m.morphPresto(9));
 const a=m.wadsworth,b=m.prestoForm;
 a.protecting=true;b.protecting=true;assert.equal(m.activeWadsworth,b);
 m.prestoCooldown=0;assert.ok(m.morphPresto(13));assert.equal(m.activeWadsworth,a);
 assert.equal(m.protectedGuppy(m.fish[0]),m.fish[0].size<2);
});

test('Motion migration diagnostic matches fixed pursuit and preserves the documented shot compatibility boundary',async()=>{
 const {compareAlienMotion}=await import('../tools/compare-alien-motion.mjs');
 const a=compareAlienMotion(),b=compareAlienMotion();assert.deepEqual(a,b);
 assert.equal(a.cases.length,2);assert.ok(a.cases.every(c=>c.trace.length===40&&c.trace.every(t=>Number.isFinite(t.adventure.x)&&Number.isFinite(t.virtual.y))));
 assert.deepEqual(a.lowHealthShot.adventure,{health:91,vx:1.25,vy:1.25,speed:2,healing:true});
 assert.deepEqual(a.lowHealthShot.virtual,{health:91,vx:1.75,vy:1.75,speed:.5,healing:true});
 assert.ok(a.cases.every(c=>c.maxSeparation===0&&c.maxWorldSeparation===0&&c.poseMismatchTicks.length===0));
});
