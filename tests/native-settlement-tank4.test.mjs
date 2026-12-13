// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeSettlementRandom,makeNativeBoardUIRandom} from '../dist/gameplay/NativeRandom.js';
import {nativeMoneyFlashVisible,refreshNativeMoneyLabel,drawNativeMoneyLabel,drawNativeMoneyFlash} from '../dist/gameplay/NativeSettlement.js';
import {pickupNativeCoin} from '../dist/gameplay/NativeCoin.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Graphics} from '../node_modules/poplib-web/dist/graphics.js';
import {Image} from '../node_modules/poplib-web/dist/image.js';
import {Color} from '../node_modules/poplib-web/dist/math.js';
import {Font} from '../node_modules/poplib-web/dist/font.js';
const make=(pets=[],level=4,old=false)=>new Tank1Model((old?makeNativeBoardUIRandom:makeNativeSettlementRandom)(101,101),level,pets,4);
const cash=(m,n)=>{m.money=n;refreshNativeMoneyLabel(m.nativeEconomyWorld());};
const add=(m,kind='diamond',x=210,y=250,picked=false)=>{const c=m.createBoardCoin(x,y,kind);m.coins.push(c);if(picked)pickupNativeCoin(c);return c;};
const arrive=(m,c)=>{c.y=39;c.nativeMotion.iy=39;m.tickBoardCoin(c);};
const labelTrace=m=>{let v=m.nativeEconomy.label;const log=[];Object.defineProperty(m.nativeEconomy,'label',{get:()=>v,set:x=>{v=x;log.push(x);},enumerable:true});return log;};
test('ordinary initial cash, label, source save flag and counters',()=>{
 const m=make();assert.equal(m.money,200);assert.deepEqual(m.nativeEconomy,{label:'200',flash:0,saveEligible:false});
 assert.equal(m.nativeEnd,undefined);assert.equal(m.nativeCoinEarned,0);
});
test('actual manual feed failure starts flash and throttles buzzer, without RNG',()=>{
 const m=make();cash(m,0);m.drainEvents();const state=m.random.snapshotState();
 assert.equal(m.dropFood(31,61),false);assert.equal(m.nativeEconomy.flash,70);
 assert.equal(nativeMoneyFlashVisible(m.nativeEconomy),false);
 assert.equal(m.dropFood(31,61),false);assert.deepEqual(m.drainEvents().map(e=>e.name),['BUZZER']);
 assert.deepEqual(m.random.snapshotState(),state);assert.equal(m.nativeEconomy.saveEligible,false);
 m.tick();assert.equal(m.nativeEconomy.flash,69);assert.equal(nativeMoneyFlashVisible(m.nativeEconomy),true);
 m.dropFood(31,61);assert.equal(m.nativeEconomy.flash,70);assert.ok(!m.drainEvents().some(e=>e.name==='BUZZER'));
});
test('actual held input uses silent buy before decrementing the flash',()=>{
 const m=make();cash(m,0);m.tickCount=15;m.nativeBoardClock.updateTick=15;
 m.hold={x:31,y:61,since:0,feed:true};m.nativeInput.foodAt=0;m.drainEvents();
 m.tick();assert.equal(m.tickCount,16);assert.equal(m.nativeEconomy.flash,69);
 assert.equal(m.food.length,0);assert.ok(!m.drainEvents().some(e=>e.name==='BUZZER'));
 for(let i=0;i<15;i++)m.tick();assert.equal(m.nativeEconomy.flash,54);
});
test('silent failure preserves an existing flash; audible failure always restarts it',()=>{
 const m=make();cash(m,0);m.nativeEconomy.flash=19;const w=m.nativeInputWorld();m.drainEvents();
 assert.equal(w.buyFood(false),false);assert.equal(m.nativeEconomy.flash,19);assert.equal(m.drainEvents().length,0);
 assert.equal(w.buyFood(true),false);assert.equal(m.nativeEconomy.flash,70);
 m.nativeEconomy.flash=0;assert.equal(w.buyFood(false),false);assert.equal(m.nativeEconomy.flash,70);
});
test('delivered paused updates freeze flash but advance Board sound clock',()=>{
 const m=make();cash(m,0);m.dropFood(31,61);m.drainEvents();m.setPaused(true);
 for(let i=0;i<4;i++)m.tick();assert.equal(m.tickCount,0);assert.equal(m.nativeSoundTick,4);
 assert.equal(m.nativeEconomy.flash,70);m.setPaused(false);
 m.dropFood(31,61);assert.equal(m.drainEvents().filter(e=>e.name==='BUZZER').length,1);
 m.tick();assert.equal(m.nativeEconomy.flash,69);
});
test('actual coin pickup supplies buying power without crediting cash or earning',()=>{
 const m=make();m.revealBlip();cash(m,0);const c=add(m);
 m.pointerDown(230,270);m.pointerUp();
 assert.equal(c.collected,true);assert.equal(m.pendingMoney,200);assert.equal(m.money,0);assert.equal(m.nativeEconomy.label,'0');
 assert.equal(m.nativeCoinEarned,0);assert.equal(m.nativeEconomy.saveEligible,false);
 assert.ok(m.buyBreeder());assert.equal(m.money,-200);assert.equal(m.nativeEconomy.label,'-200');assert.equal(m.pendingMoney,200);
 assert.equal(m.nativeEconomy.saveEligible,false);
 arrive(m,c);assert.equal(m.money,0);assert.equal(m.nativeCoinEarned,200);assert.equal(m.pendingMoney,0);
 assert.equal(m.nativeEconomy.saveEligible,true);assert.equal(m.nativeEconomy.label,'0');assert.ok(!m.coins.includes(c));
});
test('actual coin removal precedes label refresh and cannot credit twice',()=>{
 const m=make(),c=add(m,'gold',220,39,true);let value=m.nativeEconomy.label,seen=[];
 Object.defineProperty(m.nativeEconomy,'label',{get:()=>value,set:v=>{value=v;seen.push({v,listed:m.coins.includes(c),pending:m.pendingMoney,earned:m.nativeCoinEarned});}});
 m.tickBoardCoin(c);
 assert.deepEqual(seen,[{v:'235',listed:false,pending:0,earned:35}]);
 m.tickBoardCoin(c);assert.equal(m.money,235);assert.equal(seen.length,1);
});
test('upper money clamp preserves full receipt earnings, without lower clamp',()=>{
 const m=make();cash(m,9999990);arrive(m,add(m,'treasure',220,39,true));
 assert.equal(m.money,9999999);assert.equal(m.nativeCoinEarned,2000);assert.equal(m.nativeEconomy.label,'9999999');
 cash(m,-200);arrive(m,add(m,'silver',220,39,true));
 assert.equal(m.money,-185);assert.equal(m.nativeCoinEarned,2015);assert.equal(m.nativeEconomy.label,'-185');
});
test('ordinary uncollected fade removes a coin without receipt or label change',()=>{
 const m=make(),c=add(m,'silver');c.fade=1;const log=labelTrace(m);m.tickBoardCoin(c);
 assert.equal(c.removed,true);assert.ok(!m.coins.includes(c));assert.equal(m.nativeCoinEarned,0);
 assert.deepEqual(log,[]);assert.equal(m.nativeEconomy.saveEligible,false);
});
test('actual full-food-cap path debits then refunds, no RNG and no credit earnings',()=>{
 const m=make();m.food.push(new Food(220,200,0,4));const state=m.random.snapshotState(),log=labelTrace(m);
 m.drainEvents();assert.equal(m.dropFood(31,61),false);
 assert.deepEqual(log,['195','200']);assert.equal(m.money,200);assert.equal(m.nativeCoinEarned,0);assert.equal(m.food.length,1);
 assert.deepEqual(m.random.snapshotState(),state);assert.equal(m.drainEvents().length,0);
});
test('capacity rejection refreshes the label even if potion or alien prevents refund',()=>{
 for(const [potion,alien] of [[true,false],[false,true],[false,false]]){
  const m=make();m.food.push(new Food(220,200,0,4));m.potionArmed=potion;if(alien)m.aliens=[{}];const log=labelTrace(m);
  assert.equal(m.nativeInputDrop(200,200,0),false);assert.deepEqual(log,[potion||alien?'200':'205']);
  assert.equal(m.nativeCoinEarned,0);assert.equal(m.nativeEconomy.saveEligible,false);
 }
});
test('successful feed and purchase do not mark save eligibility until a real meal or receipt',()=>{
 const m=make();assert.ok(m.dropFood(31,61));assert.equal(m.money,195);assert.equal(m.nativeEconomy.saveEligible,false);
 const f=m.breeders[0];m.ate(f,new Food(220,220,0,4));assert.equal(m.nativeEconomy.saveEligible,true);
 assert.equal(m.nativeCoinEarned,0);
});
test('actual native guppy meal marks source GameObject save flag',()=>{
 const m=make(),f=m.spawnOrdinaryGuppy(200,200);m.fish.push(f);
 f.hunger=101;f.specialTimer=0;m.food.push(new Food(220,220,0,4));m.updateFish(f);
 assert.equal(f.timesFed,1);assert.equal(m.nativeEconomy.saveEligible,true);
});
test('actual Oscar and Ultra meals mark save eligibility separately from alien/pet chomp',()=>{
 const m=make(),f=m.createNativeOscar(200,200),prey=m.createOrdinaryGuppy(200,200);
 m.oscars.push(f);m.fish.push(prey);f.hunger=100;f.specialTimer=0;
 m.updateFish(f);assert.equal(f.timesFed,1);assert.equal(m.nativeEconomy.saveEligible,true);
 const u=make(),big=u.createNativeUltra(200,200),a=u.createNativeOscar(240,250);
 Object.assign(big,{hunger:100,vx:0,vy:0,specialTimer:0,stateTimer:0});u.ultras.push(big);u.oscars.push(a);
 u.updateFish(big);assert.equal(big.timesFed,1);assert.equal(u.nativeEconomy.saveEligible,true);
 const other=make();other.runtimeSound('chomp','CHOMP');assert.equal(other.nativeEconomy.saveEligible,false);
});
test('actual last egg purchase settles pending exactly once, freezes source score and invalidates live save',()=>{
 const m=make([],3);m.revealBlip();m.eggPieces=2;m.tickCount=12345;m.nativeBoardClock.updateTick=12400;
 cash(m,m.eggPrice-100);const c=add(m,'diamond',220,250,true);m.nativeEconomy.saveEligible=true;
 const log=labelTrace(m);m.drainEvents();
 assert.ok(m.buyEgg());assert.equal(m.eggPieces,3);assert.equal(m.won,true);assert.equal(m.paused,true);
 assert.deepEqual(log,['-100','100']);assert.deepEqual(m.nativeEnd,{reason:'won',tick:12345,scoreSeconds:345,cashBefore:-100,pendingAtEnd:200,cashAfter:100,arrivedEarned:0});
 assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.pendingMoney,200);assert.equal(c.removed,false);assert.equal(m.nativeCoinEarned,0);
 assert.deepEqual(m.drainEvents().map(e=>e.kind==='sound'?e.name:e.kind),['BUY','won']);
 for(let i=0;i<20;i++)m.tick();assert.equal(m.money,100);assert.equal(m.buyEgg(),false);assert.equal(m.tickCount,12345);
 assert.equal(m.nativeEnd.scoreSeconds,345);assert.throws(()=>captureRun(m));
});
test('Board game-over before sibling receipt settles only picked coins, no double earnings',()=>{
 const m=make([3]);m.breeders=[];m.nativeShadows=[];cash(m,-5);m.nativeEconomy.saveEligible=true;
 const c=add(m,'silver',220,39,true),unpicked=add(m,'treasure',220,39,false);
 m.tick();assert.equal(m.waiting,'gameover');assert.equal(m.paused,true);assert.equal(m.money,10);
 assert.equal(c.age,0);assert.equal(unpicked.age,0);assert.equal(m.nativeCoinEarned,0);assert.equal(m.pendingMoney,15);
 assert.deepEqual(m.nativeEnd,{reason:'gameover',tick:1,scoreSeconds:null,cashBefore:-5,pendingAtEnd:15,cashAfter:10,arrivedEarned:0});
 assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.drainEvents().filter(e=>e.kind==='gameover').length,1);
 for(let i=0;i<5;i++)m.tick();assert.equal(m.money,10);assert.equal(m.drainEvents().filter(e=>e.kind==='gameover').length,0);
 assert.throws(()=>captureRun(m));m.setPaused(false);assert.equal(m.paused,true);
});
test('terminal lower and upper clamps differ from ordinary receipt',()=>{
 for(const [start,picked,end] of [[-200,false,0],[9999990,true,9999999]]){
  const m=make();m.breeders=[];m.nativeShadows=[];cash(m,start);add(m,'silver',220,39,picked);m.tick();
  assert.equal(m.money,end);assert.equal(m.nativeEconomy.label,String(end));assert.equal(m.nativeCoinEarned,0);
 }
});
test('active checkpoint round trip retains pending debt, label, flash and save flag',()=>{
 const m=make();m.revealBlip();cash(m,0);add(m,'diamond',220,250,true);assert.ok(m.buyBreeder());
 m.dropFood(31,61);assert.equal(m.nativeEconomy.flash,70);
 m.setPaused(true);m.tick();m.tick();m.setPaused(false);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));assert.deepEqual(captureRun(r),s);
 for(let i=0;i<55;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
});
test('strict economy snapshot validation rejects missing or stale state and cross-mode mixing',()=>{
 const m=make();m.tick();const s=captureRun(m);
 for(const change of [v=>delete v.state.nativeEconomy,v=>v.state.nativeEconomy.label='201',v=>v.state.nativeEconomy.flash=71,v=>v.state.nativeEconomy.flash=-1,v=>v.state.nativeEconomy.flash=.5,v=>v.state.nativeEconomy.saveEligible=1,v=>v.rng.algorithm='native-mt-tank4-board-ui-experiment']){
  const v=JSON.parse(JSON.stringify(s));change(v);assert.throws(()=>restoreRun(v));
 }
 const old=make([],4,true);assert.equal(old.nativeEconomy,undefined);const q=captureRun(old);assert.deepEqual(captureRun(restoreRun(q)),q);
});
test('production money painters use actual Graphics and native RGB/position/flash bounds',()=>{
 const m=make();cash(m,-200);const g=new Graphics(640,480),im=new Image(80,30),font=new Font(),calls=[];
 font.StringWidth=s=>s.length*6;font.mAscent=12;font.DrawString=(_g,x,y,t,c)=>calls.push([x,y,t,c.mRed,c.mGreen,c.mBlue]);
 drawNativeMoneyLabel(g,m.nativeEconomy,font,rgb=>new Color(rgb));
 assert.deepEqual(calls,[[591,52,'-200',180,255,90]]);
 for(const [flash,visible] of [[70,false],[69,true],[60,true],[59,false],[20,true],[10,false],[9,true],[1,true],[0,false]]){
  m.nativeEconomy.flash=flash;const before=g.commands.length;
  assert.equal(nativeMoneyFlashVisible(m.nativeEconomy),visible);
  drawNativeMoneyFlash(g,m.nativeEconomy,()=>im);assert.equal(g.commands.length-before,+visible);
  if(visible)assert.equal(g.commands.at(-1).image,im);
 }
});
