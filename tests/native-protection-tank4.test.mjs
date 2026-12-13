// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Oscar,Ultra,Breeder} from '../dist/gameplay/Tank1Model.js';
import {makeNativeProtectionRandom,makeNativeBilaterusRandom} from '../dist/gameplay/NativeRandom.js';
import {nativeBirthDelay} from '../dist/gameplay/NativeProtection.js';
import {initialPetMotion} from '../dist/gameplay/NativeFishTypePet.js';
import {nativeOscarHunt} from '../dist/gameplay/NativeOscar.js';
import {nativeUltraHunt} from '../dist/gameplay/NativeUltra.js';
import {syncNativeBilaterus} from '../dist/gameplay/NativeBilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(pets=[],old=false)=>new Tank1Model((old?makeNativeBilaterusRandom:makeNativeProtectionRandom)(101,101),4,pets,4);
const fish=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const oscar=(m,x=200,y=200)=>{const f=m.createNativeOscar(x,y);m.oscars.push(f);return f;};
const ultra=(m,x=200,y=200)=>{const f=m.createNativeUltra(x,y);m.ultras.push(f);return f;};
const birth=m=>{const b=m.breeders[0];Object.assign(b,{size:1,birthTicks:b.birthInterval-1,hunger:900});m.updateFish(b);return m.fish.at(-1);};
const sounds=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
function spawnAlien(m,kind,x=160,y=160){m.spawnNativeInvader(kind,x,y);const a=m.aliens.at(-1);a.spawn=0;return a;}

test('source birth rule distinguishes ordinary adventure from VT conditional branch',()=>{
 for(const s of ['breeder','prego'])for(const exotic of [false,true]){
  assert.equal(nativeBirthDelay(false,s,exotic),0);
  assert.equal(nativeBirthDelay(true,s,exotic),s==='breeder'&&!exotic?150:40);
 }
});
test('actual Breeder birth has zero protection, old mode retains historical 150',()=>{
 const m=make(),old=make([],true);
 const b=birth(m),o=birth(old);
 assert.ok(b);assert.equal(b.nativeCanBeEatenDelay,0);assert.equal(b.nativeMissileProtection,undefined);
 assert.equal(o.nativeMissileProtection,150);assert.equal(o.nativeCanBeEatenDelay,undefined);
});
test('actual Prego birth has zero protection, old mode retains historical 40',()=>{
 for(const old of [false,true]){
  const m=make([3],old),p=m.prego;p.birthTicks=p.birthInterval-1;m.tickPrego(p);
  assert.equal(m.fish.length,1);
  const f=m.fish[0];assert.equal(old?f.nativeMissileProtection:f.nativeCanBeEatenDelay,old?40:0);
 }
});
test('purchases do not manufacture protection from bought timer',()=>{
 const m=make();m.money=99999;m.guppyUnlocked=m.breederUnlocked=m.oscarUnlocked=m.ultraUnlocked=true;
 assert.ok(m.buyGuppy());assert.ok(m.buyBreeder());assert.ok(m.buyOscar());assert.ok(m.buyUltra());
 for(const f of m.livestock){assert.equal(m.captureDelay(f),0);assert.equal(f.nativeMissileProtection,undefined);}
 assert.ok(m.fish[0].bought>=45);assert.ok(m.oscars[0].bought>=45);
});
test('capture counter decrements exactly once before each eligible active fish update, not paused',()=>{
 const m=make(),fs=[fish(m),oscar(m,450,120),ultra(m,450,280),m.breeders[0]];
 for(const f of fs){f.nativeCanBeEatenDelay=2;f.hunger=1200;}
 m.paused=true;for(const f of fs)m.updateFish(f);
 assert.ok(fs.every(f=>f.nativeCanBeEatenDelay===2));
 m.paused=false;for(const f of fs)m.updateFish(f);
 assert.ok(fs.every(f=>f.nativeCanBeEatenDelay===1));
 for(const f of fs)m.updateFish(f);assert.ok(fs.every(f=>f.nativeCanBeEatenDelay===0));
 for(const f of fs)m.updateFish(f);assert.ok(fs.every(f=>f.nativeCanBeEatenDelay===0));
});
test('actual Oscar phase ignores protected guppy and removes its missile immediately once delay is zero',()=>{
 const m=make(),f=fish(m),o=oscar(m);f.nativeCanBeEatenDelay=1;o.hunger=250;o.specialTimer=0;
 const q=m.spawnNativeMissile(80,90,f,true);m.drainEvents();m.tickCount=20;
 assert.equal(nativeOscarHunt(o,m.nativeOscarContext(o)),false);
 assert.equal(f.dead,false);assert.equal(m.missiles[0],q);
 f.nativeCanBeEatenDelay=0;
 assert.equal(nativeOscarHunt(o,m.nativeOscarContext(o)),true);
 assert.equal(f.dead,true);assert.equal(m.fish.length,0);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.length,0);
 const s=sounds(m);assert.equal(s[0].startsWith('CHOMP'),true);assert.ok(s.includes('EXPLOSION4'));assert.ok(!s.includes('DIE'));
});
test('actual Ultra phase applies same protection counter to Oscar prey',()=>{
 const m=make(),o=oscar(m),u=ultra(m,160,150);o.nativeCanBeEatenDelay=40;u.hunger=250;u.specialTimer=0;
 const q=m.spawnNativeMissile(100,100,o,false);
 assert.equal(nativeUltraHunt(u,m.nativeUltraContext(u)),false);
 o.nativeCanBeEatenDelay=0;assert.equal(nativeUltraHunt(u,m.nativeUltraContext(u)),true);
 assert.ok(o.dead&&q.removed);assert.equal(m.oscars.length,0);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.length,0);
});
for(const kind of ['gus','balrog','psychosquid'])test(kind+' ordinary capture respects delay, then immediately releases prey ownership',()=>{
 const m=make(),f=fish(m,200,200);m.breeders[0].x=500;m.breeders[0].y=100;
 const a=spawnAlien(m,kind);a.vx=a.vy=0;a.health=100;
 const n=a.nativeGus??a.nativeSwimmer;n.chaseDelay=0;n.movementChange=0;
 if(kind==='psychosquid'){a.healing=false;a.switchTicks=1;}
 f.nativeCanBeEatenDelay=1;const q=m.spawnNativeMissile(80,90,f,false);
 m.tickBoardAlien(a);assert.equal(f.dead,false);assert.equal(q.removed,false);
 f.nativeCanBeEatenDelay=0;m.tickCount++;m.tickBoardAlien(a);
 assert.ok(f.dead);assert.ok(q.removed);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.length,0);
});
test('Bilaterus active head and bone capture use unified delay, not obsolete field',()=>{
 const m=make(),f=fish(m,200,200);m.breeders[0].x=500;m.breeders[0].y=100;
 const b=spawnAlien(m,'bilaterus',200,200);b.active.native.delay=0;b.bones[0].native.delay=0;
 f.nativeCanBeEatenDelay=1;f.nativeMissileProtection=0;
 m.tickBoardAlien(b);assert.equal(f.dead,false);
 f.nativeCanBeEatenDelay=0;f.nativeMissileProtection=150;
 m.tickBoardAlien(b);assert.equal(f.dead,true);assert.equal(m.deadFish.length,0);
});
test('Destructor target selection excludes unified protected fish, launches when delay expires',()=>{
 const m=make(),f=fish(m,500,120);m.breeders[0].nativeCanBeEatenDelay=255;
 const a=spawnAlien(m,'destructor',200,280);a.launchTimer=75;f.nativeCanBeEatenDelay=1;
 m.tickBoardAlien(a);assert.equal(m.missiles.length,0);
 f.nativeCanBeEatenDelay=0;a.launchTimer=a.reload;m.tickBoardAlien(a);
 assert.equal(m.missiles.length,1);assert.equal(m.missiles[0].target,f);
});
test('direct target missile ignores positive capture delay, dies once, removes itself after corpse creation',()=>{
 const m=make(),f=fish(m);f.nativeCanBeEatenDelay=150;const q=m.spawnNativeMissile(200,200,f,false);
 const events=[],remove=m.removeNativeMissile.bind(m),push=m.deadFish.push.bind(m.deadFish);
 m.removeNativeMissile=v=>{events.push('missile');remove(v);};
 m.deadFish.push=(...ds)=>{events.push('corpse');return push(...ds);};
 m.drainEvents();m.tickBoardMissile(q);
 assert.deepEqual(events,['corpse','missile']);assert.ok(f.dead&&q.removed);
 assert.equal(m.missiles.length,0);assert.equal(m.fish.length,0);assert.equal(m.deadFish.length,1);assert.equal(m.feedDelay,36);
 assert.deepEqual(sounds(m).slice(0,2),['DIE','EXPLODE']);
});
test('reflected own-target ball can remove protected fish, finish current Update, and not update again',()=>{
 const m=make(),f=fish(m);f.nativeCanBeEatenDelay=255;const q=m.spawnNativeMissile(200,200,f,true);
 q.reflected=true;q.vx=1.5;q.vy=-.5;q.shield=0;
 m.tickBoardMissile(q);assert.equal(m.missiles.length,0);assert.ok(f.dead);
 assert.deepEqual([q.x,q.y,q.age,q.frame],[201.875,199.375,1,2]);
 m.tickBoardMissile(q);assert.equal(q.age,1);
});
test('Gash ignores prey protection and removes fish before chomp, no corpse',()=>{
 const m=make([17]),f=fish(m),p=m.gash;f.nativeCanBeEatenDelay=255;
 const q=m.spawnNativeMissile(100,100,f,false);
 p.x=p.y=200;p.nativeMotion=initialPetMotion(200,200,0);p.hungerTicks=1571;m.drainEvents();
 m.tickGash(p);assert.ok(f.dead&&q.removed);assert.equal(m.fish.length,0);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.length,0);
 const s=sounds(m);assert.equal(s[0],'EXPLODE');assert.ok(s[1].startsWith('CHOMP'));
});
test('starvation of ordinary four species uses DIE cooldown and immediate removal before corpse',()=>{
 const m=make(),fs=[fish(m,100,120),oscar(m,220,140),ultra(m,350,170),m.breeders[0]];
 for(const f of fs){f.hunger=0;f.nativeCanBeEatenDelay=5;m.spawnNativeMissile(80,95,f,false);}
 m.drainEvents();m.tickCount=50;
 for(const f of fs)m.updateFish(f);
 assert.ok(fs.every(f=>f.dead));assert.equal(m.livestock.length,0);assert.equal(m.missiles.length,0);assert.equal(m.deadFish.length,4);
 const s=sounds(m);assert.equal(s.filter(n=>n==='DIE').length,1);assert.equal(s[0],'DIE');assert.equal(s.filter(n=>n==='EXPLODE').length,1);
 assert.equal(m.feedDelay,36);
});
test('new snapshot preserves all four capture counters and missile identity, rejects old field and bad range',()=>{
 const m=make(),fs=[fish(m),oscar(m,420,120),ultra(m,420,280),m.breeders[0]];
 fs.forEach((f,i)=>{f.nativeCanBeEatenDelay=i+1;f.hunger=1200;});
 m.spawnNativeMissile(80,95,fs[0],false);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));assert.equal(r.missiles[0].target,r.fish[0]);
 assert.deepEqual(captureRun(r),s);
 for(let i=0;i<20;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 for(const alter of [
  x=>x.entities.find(e=>e.tag==='Fish').state.nativeCanBeEatenDelay=256,
  x=>x.entities.find(e=>e.tag==='Oscar').state.nativeCanBeEatenDelay=-1,
  x=>x.entities.find(e=>e.tag==='Fish').state.nativeMissileProtection=40,
  x=>x.rng.algorithm='native-mt-tank4-bilaterus-experiment'
 ]){const b=JSON.parse(JSON.stringify(s));alter(b);assert.throws(()=>restoreRun(b));}
});
