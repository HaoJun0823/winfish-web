// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeInputRandom,makeNativeProtectionRandom} from '../dist/gameplay/NativeRandom.js';
import {nativeBoardMouseDown,nativeHeldInput} from '../dist/gameplay/NativeInput.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';

const make=(old=false)=>{
 const m=new Tank1Model((old?makeNativeProtectionRandom:makeNativeInputRandom)(101,101),4,[],4);
 m.breeders[0].x=510;m.breeders[0].y=110;m.money=200;
 return m;
};
const spawn=(m,kind,x=200,y=200)=>{m.spawnNativeInvader(kind,x,y);const a=m.aliens.at(-1);a.spawn=0;return a;};
const coin=(m,x,y,kind='diamond')=>{const c=m.createBoardCoin(x,y,kind);m.coins.push(c);return c;};
const sounds=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
const tap=(m,x,y)=>{m.pointerDown(x,y);m.pointerUp();};

test('actual overlapping coin forwards local rather than world coordinates before pickup',()=>{
 const m=make(),a=spawn(m,'balrog'),c=coin(m,220,220);m.drainEvents();
 const hp=a.health;tap(m,256,275);
 assert.ok(c.collected);assert.equal(a.health,hp);
 assert.deepEqual(m.shots.map(s=>[s.x,s.y,s.nativeLaser]),[[-4,15,true]]);
 assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[36,55]);
 const s=sounds(m);assert.equal(s[0],'ZAP');assert.equal(s.at(-1),'DIAMOND');
 assert.equal(m.money,200);assert.equal(m.pendingMoney,200);
});
test('coin overlap uses integer Widget coordinates and half-open Contains, not hit geometry',()=>{
 for(const [x,y,yes] of [[199,250,false],[200,250,true],[359,250,true],[360,250,false]]){
  const m=make();spawn(m,'balrog');const c=coin(m,x-36,y-55);
  tap(m,x,y);assert.equal(c.collected,true);assert.equal(m.shots.length,+yes);
 }
});
test('coin overlap at local y=40 makes no laser, y=41 does',()=>{
 for(const dy of [40,41]){
  const m=make();spawn(m,'balrog');const c=coin(m,200,200);
  tap(m,235,200+dy);assert.ok(c.collected);assert.equal(m.shots.length,dy===41?1:0);
 }
});
test('coin reentry guard suppresses forwarding but retains normal pickup',()=>{
 const m=make();spawn(m,'balrog');const c=coin(m,200,200);
 m.nativeCoinForwarding=true;tap(m,236,255);
 assert.ok(c.collected);assert.equal(m.shots.length,0);assert.equal(m.nativeCoinForwarding,true);
});
test('negative coin click calls CheckMouseDown even at y<=40 and does not collect',()=>{
 const m=make(),c=coin(m,200,0);m.drainEvents();
 m.rightClick(235,20);assert.equal(c.collected,false);assert.deepEqual(sounds(m),['TAPGLASS']);
 m.rightClick(100,40);assert.deepEqual(sounds(m),[]);
 m.rightClick(100,41);assert.deepEqual(sounds(m),['TAPGLASS']);
 assert.equal(m.shots.length,0);assert.equal(m.food.length,0);
});
test('two overlapping ordinary nonlethal enemies both take damage; one laser',()=>{
 const m=make(),a=spawn(m,'balrog'),b=spawn(m,'balrog');a.health=b.health=100;
 assert.equal(m.shoot(240,240),true);assert.equal(a.health,94);assert.equal(b.health,94);
 assert.equal(m.shots.length,1);assert.equal(m.nativeGusShots.filter(s=>s.type===2).length,2);
});
test('lethal ordinary shot stops ordinary list but still scans List1 missiles',()=>{
 const m=make(),a=spawn(m,'balrog'),b=spawn(m,'balrog');a.health=1;b.health=100;
 const q=m.spawnNativeMissile(200,200,m.breeders[0],false);q.shield=0;
 assert.ok(m.shoot(240,240));assert.ok(!m.aliens.includes(a));assert.equal(b.health,100);
 assert.ok(q.removed);assert.equal(m.missiles.length,0);assert.equal(m.shots.length,1);
});
test('only Bilaterus plus missile uses Bilaterus branch, not List1',()=>{
 const m=make(),b=spawn(m,'bilaterus');b.active.health=100;b.health=100;
 const q=m.spawnNativeMissile(200,200,m.breeders[0],false);q.shield=0;
 assert.ok(m.shoot(240,240));assert.equal(b.health,94);assert.equal(q.removed,false);
 assert.equal(m.shots.length,1);
});
test('mixed Bilaterus ordinary and missile attack makes two lasers but one Zap request',()=>{
 const m=make(),b=spawn(m,'bilaterus'),a=spawn(m,'balrog');a.health=b.health=b.active.health=100;
 const q=m.spawnNativeMissile(200,200,m.breeders[0],true);q.shield=0;
 const draw=[];m.random.native.seed.trace=d=>draw.push(d.site);
 assert.ok(m.shoot(240,240));assert.equal(b.health,94);assert.equal(a.health,94);assert.ok(q.reflected);
 assert.equal(m.shots.length,2);assert.equal(draw.filter(s=>s==='Board::PlayzapSound').length,2);
});
test('missile-only click generates laser, and destroys unshielded missile',()=>{
 const m=make(),q=m.spawnNativeMissile(200,200,m.breeders[0],false);q.shield=0;
 assert.ok(m.shoot(240,240));assert.ok(q.removed);assert.equal(m.shots.length,1);assert.equal(m.feedDelay,36);
});
test('Gus free drop uses asymmetric strict center reach and y<=379',()=>{
 for(const [x,delay] of [[205,0],[206,20],[314,20],[315,0]]){
  const m=make();spawn(m,'gus');assert.ok(m.dropFood(x,280));assert.equal(m.money,200);
  assert.deepEqual([m.food[0].x,m.food[0].y,m.food[0].delay],[x-10,270,delay]);assert.equal(m.shots.length,0);
 }
 const m=make();spawn(m,'gus');assert.equal(m.dropFood(280,380),false);
});
test('Gus as first ordinary Alien is independent of earlier Bilaterus list position',()=>{
 const m=make(),b=spawn(m,'bilaterus'),gus=spawn(m,'gus');b.health=b.active.health=100;
 const hp=gus.health;m.pointerDown(240,240);
 assert.equal(b.health,94);assert.equal(gus.health,hp);assert.equal(m.food.length,1);assert.equal(m.money,200);
 assert.ok(m.hold.feed&&m.hold.laser);assert.equal(m.shots.length,1);
});
test('Board delay reset uses strictly greater than 50px radius; fish receiver bypasses delay',()=>{
 const m=make();m.feedDelay=36;m.nativeInput.lastLaserX=240;m.nativeInput.lastLaserY=240;
 assert.equal(m.dropFood(270,280),false);assert.equal(m.feedDelay,36);
 assert.equal(m.dropFood(291,240),true);assert.equal(m.feedDelay,0);
 const n=make(),b=n.breeders[0];b.x=200.25;b.y=200.75;n.feedDelay=36;n.nativeInput.lastLaserX=240;n.nativeInput.lastLaserY=240;
 assert.ok(n.dropFood(240,240));assert.equal(n.feedDelay,36);
 assert.deepEqual([n.food[0].x,n.food[0].y,n.food[0].delay],[240,230,15]);
});
test('full food limit refunds paid peace click, arms feed latch, does not draw RNG',()=>{
 const m=make();m.foodLimit=1;m.food.push(new Food(200,200,0,3,0));
 const draws=[];m.random.native.seed.trace=d=>draws.push(d.raw);m.drainEvents();
 m.pointerDown(240,240);assert.equal(m.money,200);assert.equal(m.food.length,1);assert.ok(m.hold.feed);
 assert.equal(draws.length,0);assert.deepEqual(sounds(m),[]);
});
test('paid board food can use pending coin value, and DropFood sound has 3-tick cooldown',()=>{
 const m=make();m.foodLimit=9;m.money=0;const c=coin(m,500,300,'silver');c.collected=true;m.tickCount=20;m.drainEvents();
 for(let i=0;i<3;i++)assert.ok(m.dropFood(240+i,240));
 assert.equal(m.money,-15);assert.equal(m.pendingMoney,15);assert.equal(m.food.length,3);
 assert.deepEqual(sounds(m),['DROPFOOD']);
 assert.equal(m.dropFood(250,240),false);assert.deepEqual(sounds(m),['BUZZER']);
});
test('laser ignores ordinary particle cap, but capped type2 impact consumes no alpha draw',()=>{
 const m=make(),a=spawn(m,'balrog');a.health=100;
 m.shots=Array.from({length:20},()=>({x:0,y:0,age:0,hit:false,nativeLaser:true}));
 const draws=[];m.random.native.seed.trace=d=>draws.push(d.site);m.shoot(240,240);
 assert.equal(m.shots.length,21);assert.equal(m.nativeGusShots.length,0);assert.equal(a.health,94);
 assert.deepEqual(draws,['Board::PlayzapSound','Board::PlayzapSound']);
});
test('held feed uses preincrement Board game count and 200ms strict boundary',()=>{
 const m=make();m.foodLimit=8;m.pointerDown(240,240);assert.equal(m.food.length,1);
 for(let i=0;i<8;i++)m.tick();
 assert.equal(m.food.length,1);
 m.tick();assert.equal(m.food.length,2);assert.equal(m.food[1].delay,19);
 m.pointerUp();const count=m.food.length;for(let i=0;i<8;i++)m.tick();assert.equal(m.food.length,count);
});
test('held laser starts on preincrement count 5 after 100ms, and release ends it',()=>{
 const m=make();m.weaponLevel=12;const a=spawn(m,'balrog');a.health=5000;m.pointerDown(240,240);
 assert.equal(m.shots.length,1);for(let i=0;i<5;i++)m.tick();assert.equal(m.shots.length,1);
 m.tick();assert.equal(m.shots.length,2);m.pointerUp();const before=m.shots.length;
 for(let i=0;i<5;i++)m.tick();assert.equal(m.shots.length,before);
});
test('held laser scans Bilaterus then missiles then ordinary, unlike direct clicks',()=>{
 const m=make(),b=spawn(m,'bilaterus'),a=spawn(m,'balrog');m.weaponLevel=12;a.health=b.health=b.active.health=100;
 const q=m.spawnNativeMissile(200,200,m.breeders[0],false);q.shield=0;m.tickCount=20;
 const sequence=[],bh=m.shootNativeBoardBilaterus.bind(m),ah=m.shootNativeBoardSwimmer.bind(m),rm=m.removeNativeMissile.bind(m);
 m.shootNativeBoardBilaterus=(...args)=>{sequence.push('B');return bh(...args);};
 m.shootNativeBoardSwimmer=(...args)=>{sequence.push('A');return ah(...args);};
 m.removeNativeMissile=v=>{sequence.push('M');rm(v);};
 m.hold={x:240,y:240,since:0,laser:true};nativeHeldInput(m.nativeInputWorld(),m.hold);
 assert.deepEqual(sequence,['B','M','A']);assert.equal(m.shots.length,1);
});
test('new input state survives snapshot, physical hold is released on restore, bad state rejected',()=>{
 const m=make(),a=spawn(m,'balrog');a.health=5000;m.tickCount=10;m.pointerDown(240,240);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(r.nativeInput,m.nativeInput);assert.equal(r.hold,null);assert.deepEqual(captureRun(r),s);
 m.pointerUp();for(let i=0;i<25;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 for(const alter of [x=>delete x.state.nativeInput,x=>x.state.nativeInput.foodAt=x.state.tickCount+1,x=>x.state.nativeInput.lastLaserX=.5,x=>x.rng.algorithm='native-mt-tank4-protection-experiment']){
  const bad=JSON.parse(JSON.stringify(s));alter(bad);assert.throws(()=>restoreRun(bad));
 }
});
test('old protection mode has no new input state and retains no overlap forwarding',()=>{
 const m=make(true);spawn(m,'balrog');const c=coin(m,200,200);tap(m,236,255);
 assert.equal(c.collected,true);assert.equal(m.shots.length,0);assert.equal(m.nativeInput,undefined);
 const s=captureRun(m);assert.equal(s.state.nativeInput,undefined);assert.deepEqual(captureRun(restoreRun(s)),s);
});
