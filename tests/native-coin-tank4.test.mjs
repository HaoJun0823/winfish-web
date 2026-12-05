// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin} from '../dist/gameplay/Tank1Model.js';
import {makeNativeCoinRandom,makeNativeUltraRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=()=>new Tank1Model(makeNativeCoinRandom(17,17),4,[],4);
const spawn=(m,x=200,y=200,kind='silver')=>{const c=m.createBoardCoin(x,y,kind,20);m.coins.push(c);return c;};
const update=(m,c,n=1)=>{for(let i=0;i<n;i++)m.tickBoardCoin(c);};
const click=(m,c)=>{m.pointerDown(c.displayX+36,c.displayY+36);m.pointerUp();};

test('native Coin ctor truncates inputs; Widget hit box is integer and half-open',()=>{
 const m=make(),c=spawn(m,200.75,201.99,'diamond');
 assert.deepEqual([c.x,c.y,c.displayX,c.displayY],[200,201,200,201]);
 assert.equal(c.hit(200,201),true);assert.equal(c.hit(271.99,272.99),true);assert.equal(c.hit(272,202),false);
 update(m,c);assert.equal(c.y,202.5);assert.equal(c.displayY,202);
 assert.equal(c.hit(200,202.1),true);assert.equal(c.hit(200,274),false);
 click(m,c);assert.equal(c.collected,true);assert.equal(c.hit(200,202),false);
});
test('falling money reaches exact floor before bottom counter; fades then removes',()=>{
 const m=make(),c=spawn(m,200,368.5);
 // Constructor integer coordinate; place the coin at a legitimate half-step.
 c.y=368.5;c.nativeMotion.iy=368;
 update(m,c);assert.equal(c.y,370);assert.equal(c.bottomTicks,0);
 update(m,c,19);assert.equal(c.bottomTicks,19);assert.equal(c.fade,0);
 update(m,c);assert.equal(c.bottomTicks,20);assert.equal(c.fade,5);
 update(m,c,4);assert.equal(c.fade,1);assert.equal(c.removed,false);
 update(m,c);assert.equal(c.removed,true);assert.equal(c.fade,0);assert.equal(m.nativeCoinEarned,0);
});
test('late pickup preserves native fade until Update; origin records integer Widget coordinates',()=>{
 const m=make(),c=spawn(m,200,370,'gold');
 update(m,c,20);assert.equal(c.fade,5);
 click(m,c);assert.equal(c.fade,5);assert.equal(c.collected,true);
 assert.deepEqual([c.nativeMotion.pickupPhase,c.nativeMotion.pickupX,c.nativeMotion.pickupY],[1,200,370]);
 assert.equal(m.pendingMoney,35);const before=m.money;
 update(m,c);assert.equal(c.fade,0);assert.equal(c.removed,false);
 assert.equal(m.money,before);
 while(!c.removed)update(m,c);
 assert.equal(m.money,before+35);assert.equal(m.nativeCoinEarned,35);assert.equal(m.pendingMoney,0);
 update(m,c);assert.equal(m.money,before+35);
});
test('in-flight money is spendable; credit uses previous Widget y and caps cash only',()=>{
 const m=make();m.money=0;const c=spawn(m,550,40,'diamond');
 click(m,c);assert.equal(m.buy(150),true);assert.equal(m.money,-150);
 assert.equal(m.buy(51),false);assert.equal(m.pendingMoney,200);
 update(m,c);assert.equal(c.displayY,38);assert.equal(m.money,-150);
 update(m,c);assert.equal(c.removed,true);assert.equal(c.displayY,38);assert.equal(m.money,50);assert.equal(m.nativeCoinEarned,200);
 m.money=9999990;const d=spawn(m,200,39,'treasure');click(m,d);update(m,d);
 assert.equal(m.money,9999999);assert.equal(m.nativeCoinEarned,2200);
});
test('penta diamond rising branch switches at y<120 without moving on the transition frame',()=>{
 const m=make(),c=spawn(m,200,120,'penta-diamond');
 update(m,c);assert.equal(c.y,119.5);assert.equal(c.nativeMotion.riseFinished,false);
 update(m,c);assert.equal(c.y,119.5);assert.equal(c.nativeMotion.riseFinished,true);
 update(m,c);assert.equal(c.y,121);
});
test('native points RNG and fixed-sample cooldowns are shared across coins, not per coin',()=>{
 const m=make();m.drainEvents();const draws=[];m.random.native.seed.trace=d=>draws.push(d);
 const collect=(kind,x)=>click(m,spawn(m,x,180,kind));
 collect('silver',50);collect('gold',150);collect('diamond',250);collect('penta-diamond',350);collect('treasure',450);
 let audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
 assert.equal(audio.filter(s=>s.startsWith('POINTS')).length,1);
 assert.equal(audio.filter(s=>s==='DIAMOND').length,1);assert.equal(audio.filter(s=>s==='TREASURE').length,1);
 assert.equal(draws.filter(d=>d.site==='Board::PlaypointsSound').length,1);
 m.tickCount=2;collect('star',50);collect('diamond',150);collect('treasure',250);assert.equal(m.drainEvents().length,0);
 m.tickCount=3;collect('star',50);collect('diamond',150);collect('treasure',250);
 audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
 assert.equal(audio.length,3);assert.equal(draws.filter(d=>d.site==='Board::PlaypointsSound').length,2);
 m.money=0;assert.equal(m.buy(9999999),false);assert.equal(m.buy(9999999),false);
 assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['BUZZER']);
});
test('last egg settles pending currency exactly once; terminal credit is not ReceiveMoney earnings',()=>{
 const m=make();m.eggPieces=2;m.eggUnlocked=true;m.money=m.eggPrice-100;
 const c=spawn(m,200,200,'diamond');click(m,c);
 assert.equal(m.buyEgg(),true);assert.equal(m.won,true);assert.equal(m.paused,true);assert.equal(m.money,100);
 assert.equal(m.nativeCoinEarned,0);m.tick();assert.equal(m.buyEgg(),false);assert.equal(m.money,100);
 const dead=make();dead.money=-100;const d=spawn(dead,200,200,'diamond');click(dead,d);dead.breeders=[];dead.tick();
 assert.equal(dead.waiting,'gameover');assert.equal(dead.money,100);assert.equal(dead.nativeCoinEarned,0);
});
test('actual Ultra producer and live widget scheduler initialize and update native treasure',()=>{
 const m=make(),u=m.createNativeUltra(200,200);u.hunger=800;u.coinTicks=u.coinInterval-1;m.ultras.push(u);
 m.tick();assert.equal(m.coins.length,1);const c=m.coins[0];
 assert.equal(c.kind,'treasure');assert.equal(c.value,2000);assert.ok(c.nativeMotion);
 assert.equal(c.age,1);assert.equal(c.nativeMotion.animationTimer,1);
 const s=captureRun(m);const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<30;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
});
test('snapshot preserves fade/pickup and native economy timers; rejects missing or corrupt state',()=>{
 const m=make(),c=spawn(m,200,370,'treasure');update(m,c,20);click(m,c);
 const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-coin-experiment');
 const restored=restoreRun(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<35;i++){m.tick();restored.tick();assert.deepEqual(captureRun(restored),captureRun(m));}
 assert.equal(m.nativeCoinEarned,2000);
 for(const mutate of [
  s=>{delete s.entities.find(e=>e.tag==='Coin').state.nativeMotion;},
  s=>{s.entities.find(e=>e.tag==='Coin').state.nativeMotion.iy++;},
  s=>{s.entities.find(e=>e.tag==='Coin').state.nativeMotion.pickupPhase=0;},
  s=>{delete s.state.nativeCoinEarned;},
  s=>{s.state.nativeCoinSoundAt.TREASURE=s.state.tickCount+1;}
 ]){const bad=JSON.parse(JSON.stringify(s));mutate(bad);assert.throws(()=>restoreRun(bad));}
});
test('previous Ultra and ordinary Coin modes retain fractional hit and immediate fade cancellation',()=>{
 const m=new Tank1Model(makeNativeUltraRandom(17,17),4,[],4);
 const c=spawn(m,200.75,201.5);assert.equal(c.nativeMotion,undefined);assert.equal(c.x,200.75);
 c.fade=4;click(m,c);assert.equal(c.fade,0);assert.equal(m.nativeCoinEarned,undefined);
 assert.equal(captureRun(m).rng.algorithm,'native-mt-tank4-ultra-experiment');
 const a=new Coin(200.75,201.5,'silver');assert.equal(a.hit(200,202),false);
});
