// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,captureRun,restoreRun} from '../dist/index.js';
import * as R from '../dist/gameplay/NativeRandom.js';
import {nativeBilParts} from '../dist/gameplay/NativeBilaterus.js';
import {refreshNativeMoneyLabel} from '../dist/gameplay/NativeSettlement.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from '../tools/qa/native-render-command-trace.mjs';
import {Image,Graphics} from 'poplib-web';
const all=Array.from({length:24},(_,i)=>i);
const make=(layer='Settlement',pets=[4,20],seed=17,order='rtl')=>new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),4,pets,4,0,false,all,4);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const freeze=m=>JSON.parse(JSON.stringify({tick:m.tickCount,food:m.food,zorf:m.zorf,brinkley:m.brinkley,fish:m.breeders,coins:m.coins,warps:m.nativeWarps,shadows:m.nativeShadows,
 lighting:m.nativeBoardClock?.lighting,bubbles:m.nativeBubbleOverlay,money:m.money,earned:m.nativeCoinEarned,flash:m.nativeEconomy?.flash,messageTicks:m.messageTicks,rng:m.random.snapshotState()}));
const reward=(m,kind='bonus-shell2',x=200,y=200)=>{const c=m.createBoardCoin(x,y,kind,20);m.coins.push(c);return c;};
const ready=m=>{
 const z=m.zorf,p=m.brinkley,b=m.breeders[0];
 Object.assign(b,{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});
 Object.assign(z,{x:205,y:160,vx:0,vy:0,foodTicks:64});Object.assign(z.nativeMotion,{xd:205,yd:160,state:0});
 Object.assign(p,{x:200,y:150,vx:0,vy:0,chew:0,fed:2});Object.assign(p.nativeMotion,{xd:200,yd:150,state:0});
};
const cash=(m,n)=>{m.money=n;refreshNativeMoneyLabel(m.nativeEconomyWorld());};
test('Four new layers retain identical startup RNG and pet fields; unsupported lower layers remain rejected',()=>{
 for(const seed of [17,2026])for(const order of ['rtl','ltr']){
  const old=make('DeadFish',[4,20],seed,order);
  for(const layer of ['Warp','BoardClock','BoardUI','Settlement']){
   const m=make(layer,[4,20],seed,order);
   assert.deepEqual(m.random.snapshotState().seed,old.random.snapshotState().seed);
   assert.deepEqual(m.random.snapshotState().global,old.random.snapshotState().global);
   assert.deepEqual(m.zorf,old.zorf);assert.deepEqual(m.brinkley,old.brinkley);
   assert.deepEqual(m.nativeShadows,old.nativeShadows);assert.deepEqual(snap(restoreRun(snap(m))),snap(m));
  }
 }
 assert.throws(()=>make('Widget'),/Native RNG experiment/);
});
test('Paused native feeding callbacks cannot consume, drop, steer or advance random streams even when directly delivered',()=>{
 for(const layer of ['Pet','DeadFish','Settlement']){
  const m=make(layer);ready(m);m.food=[new Food(220,170,0,3)];
  m.setPaused(true);const before=freeze(m);
  m.tickZorf(m.zorf);m.tickBrinkley(m.brinkley);
  assert.deepEqual(freeze(m),before);
  m.setPaused(false);m.tickZorf(m.zorf);m.tickBrinkley(m.brinkley);
  assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
  assert.equal(m.brinkley.fed,3);assert.equal(m.coins.length,1);
 }
});
test('Warp created on the active invasion tick; feeding gates freeze Zorf timer but decrement Brinkley cooldown',()=>{
 for(const layer of ['Warp','BoardClock','BoardUI','Settlement']){
  const m=make(layer);ready(m);m.brinkley.chew=4;
  m.alienTimer=1;m.nextInvader='destructor-ulysees';
  Object.assign(m,{alienSpawnX:60,alienSpawnY:100,alienSpawnX2:340,alienSpawnY2:150});
  m.tick();
  assert.deepEqual(m.nativeWarps.map(w=>w.remaining),[35,35]);
  assert.equal(m.aliens.length,2);assert.equal(m.zorf.foodTicks,64);
  assert.equal(m.brinkley.chew,3);assert.equal(m.brinkley.fed,2);assert.equal(m.food.length,0);
  assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
 }
});
test('Delivered paused updates freeze pets, live food, reward fade, shadows and warp; only mapped clock/UI/base counters advance',()=>{
 for(const layer of ['Warp','BoardClock','BoardUI','Settlement']){
  const m=make(layer);ready(m);m.feedDelay=36;m.food=[new Food(220,170,0,3)];
  m.spawnNativeInvader('bilaterus',60,150);const c=reward(m);
  c.fade=3;c.nativeMotion.riseFinished=true;
  if(m.nativeMenu){m.revealBlip();m.showBoardMessage('paused fixture',false);}
  if(m.nativeEconomy)m.nativeEconomy.flash=70;
  m.setPaused(true);const before=freeze(m),base=m.nativeSoundTick,menu=m.nativeMenu?.map(s=>({...s}));
  const parts=nativeBilParts(m.aliens[0]),ticks=parts.map(p=>p.widgetTicks);
  for(let i=0;i<9;i++)m.tick();
  assert.deepEqual(freeze(m),before);
  assert.equal(m.feedDelay,m.nativeBoardClock?27:36);
  assert.equal(m.nativeSoundTick,base+(m.nativeBoardClock?9:0));
  assert.deepEqual(parts.map(p=>p.widgetTicks),ticks.map(n=>n+(m.nativeBoardClock?9:0)));
  if(menu)assert.deepEqual(m.nativeMenu,menu.map(s=>({...s,widgetUpdates:s.widgetUpdates+9})));
  m.setPaused(false);m.tick();
  assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
  assert.equal(c.fade,2);assert.equal(m.nativeWarps[0].remaining,35);
  if(menu)assert.ok(m.nativeMenu.every(s=>s.hatch===7&&s.activeUpdates===1&&s.widgetUpdates===10));
 }
});
test('Ordinary pause checkpoint retains independent clocks and state, restores as an active model by existing contract',()=>{
 const m=make();ready(m);m.revealBlip();m.spawnNativeInvader('bilaterus',60,150);
 m.tick();m.setPaused(true);for(let i=0;i<12;i++)m.tick();
 const s=snap(m),r=restoreRun(s);
 assert.equal(r.paused,false);assert.equal(m.paused,true);
 assert.equal(r.nativeSoundTick,13);assert.equal(r.tickCount,1);assert.deepEqual(snap(r),s);
 m.setPaused(false);m.drainEvents();r.drainEvents();
 for(let i=0;i<30;i++){m.tick();r.tick();assert.deepEqual(m.drainEvents(),r.drainEvents());assert.deepEqual(snap(m),snap(r));}
});
test('Actual paused Board host neither purchases nor collects and resumes the same logical state',()=>{
 const m=make(),d=make();for(const q of [m,d]){
  q.revealBlip();cash(q,500);ready(q);reward(q,'bonus-shell2',250,180);q.drainEvents();q.setPaused(true);
 }
 const trace=makeCommandTrace(),h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 try{
  h.click(m.config.slotX[2]+15,15);h.click(251,181);d.pointerDown(251,181);d.pointerUp();
  assert.equal(m.foodType,d.foodType);assert.equal(m.coins[0].collected,false);assert.equal(m.money,500);
  for(let i=0;i<5;i++){d.tick();h.tick();assert.deepEqual(snap(d),snap(m));h.game.DrawFrame();assert.deepEqual(snap(d),snap(m));}
  d.setPaused(false);m.setPaused(false);d.tick();h.tick();
  assert.deepEqual(snap(d),snap(m));
  assert.equal(m.nativeMenu.find(s=>s.id===2).widgetUpdates,6);
  assert.equal(m.nativeMenu.find(s=>s.id===2).activeUpdates,1);
 }finally{h.close();}
});
test('Pet-only consumption and reward creation do not set save eligibility; arrival does',()=>{
 const m=make();ready(m);m.zorf.foodTicks=0;m.breeders[0].hunger=900;m.food=[new Food(220,170,0,3)];
 const money=m.money;m.tickBrinkley(m.brinkley);assert.equal(m.brinkley.fed,3);
 assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.nativeCoinEarned,0);assert.equal(m.nativeEconomy.label,String(money));
 const c=m.coins[0];m.pointerDown(c.displayX+1,c.displayY+1);m.pointerUp();
 assert.equal(c.collected,true);assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.pendingMoney,40);
 c.y=39;c.nativeMotion.iy=39;m.tickBoardCoin(c);
 assert.equal(m.coins.length,0);assert.equal(m.nativeEconomy.saveEligible,true);assert.equal(m.nativeEconomy.label,String(money+40));
 assert.equal(m.nativeCoinEarned,40);
});
test('Actual host reward pickup provides pending buying power for a shop click without double receipt',()=>{
 const m=make();m.revealBlip();cash(m,0);const c=reward(m,'bonus-shell2',200,150);
 m.drainEvents();const trace=makeCommandTrace(),h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 try{
  h.click(c.displayX+1,c.displayY+1);assert.equal(c.collected,true);assert.equal(m.pendingMoney,200);
  const n=m.breeders.length;h.click(m.config.slotX[1]+15,15);
  assert.equal(m.breeders.length,n+1);assert.equal(m.money,-200);assert.equal(m.nativeEconomy.label,'-200');
  assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.nativeCoinEarned,0);assert.equal(m.pendingMoney,200);
  const copy=restoreRun(snap(m));m.drainEvents();h.events.splice(0);
  for(let i=0;i<60&&m.coins.includes(c);i++){
   h.tick();copy.tick();assert.deepEqual(h.events.splice(0),copy.drainEvents());assert.deepEqual(snap(m),snap(copy));
  }
  assert.equal(m.coins.length,0);assert.equal(m.money,0);assert.equal(m.nativeCoinEarned,200);
  assert.equal(m.nativeEconomy.saveEligible,true);assert.equal(m.nativeEconomy.label,'0');
  h.tick();assert.equal(m.money,0);
 }finally{h.close();}
});
test('A reward already picked when the last egg is purchased settles pending once, never as arrived earnings',()=>{
 const m=make();m.revealBlip();m.eggPieces=2;cash(m,m.eggPrice-100);
 const c=reward(m,'bonus-shell2');m.pointerDown(201,201);m.pointerUp();
 const before=freeze(m);assert.ok(m.buyEgg());assert.equal(m.won,true);
 assert.equal(m.nativeEnd.pendingAtEnd,200);assert.equal(m.money,100);assert.equal(m.nativeCoinEarned,0);
 assert.equal(m.nativeEconomy.saveEligible,false);assert.equal(m.nativeEconomy.label,'100');
 assert.equal(c.age,0);assert.equal(m.zorf.age,before.zorf.age);
 for(let i=0;i<8;i++)m.tick();
 assert.equal(c.age,0);assert.equal(m.money,100);assert.equal(m.nativeCoinEarned,0);assert.throws(()=>captureRun(m));
});
test('Gameover Board boundary prevents a ready pet, unpicked reward and Warp from advancing',()=>{
 const m=make();ready(m);cash(m,-5);m.breeders=[];
 m.nativeShadows=m.nativeShadows.filter(s=>s.id===m.zorf.nativeShadowId||s.id===m.brinkley.nativeShadowId);
 m.spawnNativeInvader('bilaterus',60,150);
 const picked=reward(m,'bonus-shell1',200,39),unpicked=reward(m,'bonus-shell4',300,150);
 m.pointerDown(201,40);m.pointerUp();assert.equal(picked.collected,true);
 m.food=[new Food(220,170,0,3)];m.drainEvents();m.tick();
 assert.equal(m.waiting,'gameover');assert.equal(m.money,35);assert.equal(m.nativeEnd.pendingAtEnd,40);
 assert.equal(m.nativeCoinEarned,0);assert.equal(m.zorf.age,0);assert.equal(m.brinkley.age,0);
 assert.equal(m.nativeWarps[0].remaining,36);assert.equal(picked.age,0);assert.equal(unpicked.age,0);assert.equal(m.food[0].age,0);
 assert.equal(m.drainEvents().filter(e=>e.kind==='gameover').length,1);
 for(let i=0;i<5;i++)m.tick();assert.equal(m.money,35);assert.equal(picked.age,0);
 assert.equal(m.drainEvents().filter(e=>e.kind==='gameover').length,0);assert.throws(()=>captureRun(m));
});

test('Real Board Draw freezes the two Warp layers and both pet cels while paused',()=>{
 const m=make('BoardUI');ready(m);m.spawnNativeInvader('gus',60,150);
 m.tick();m.setPaused(true);
 const res=makeRenderCommandResources(),images={};
 for(const [name,width,height,cols,rows] of [['WARPHOLE',1440,220,18,1],['WARPGLOW',1800,220,18,1],['ZORF',800,240,10,3],['BRINKLEY',800,160,10,2]]){
  const im=new Image(width,height);im.mFilePath='IMAGE_'+name;im.mNumCols=cols;im.mNumRows=rows;res.loaded.set('Image:IMAGE_'+name,im);images[name]=im;
 }
 let commands=[];const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 try{
  const read=()=>{
   const before=snap(m);h.game.DrawFrame();assert.deepEqual(snap(m),before);
   const rows=commands.filter(c=>c.kind==='image'&&Object.values(images).includes(c.image));
   assert.equal(rows.length,4);
   return rows.map(c=>({art:c.image.mFilePath,x:c.dest.mX,y:c.dest.mY,sx:c.src.mX,sy:c.src.mY,mode:c.mode}));
  };
  const a=read();
  assert.deepEqual(a.filter(c=>c.art.startsWith('IMAGE_WARP')).map(c=>[c.art,c.sx,c.mode]),
   [['IMAGE_WARPHOLE',0,Graphics.DRAWMODE_NORMAL],['IMAGE_WARPGLOW',0,Graphics.DRAWMODE_ADDITIVE]]);
  for(let i=0;i<7;i++){h.tick();assert.deepEqual(read(),a);}
  m.setPaused(false);h.tick();h.tick();
  const b=read();assert.notDeepEqual(b,a);assert.equal(m.nativeWarps[0].remaining,33);
 }finally{h.close();}
});
