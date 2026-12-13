// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,captureRun,restoreRun} from '../dist/index.js';
import * as R from '../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from '../tools/qa/native-render-command-trace.mjs';
import {NativeTooltip} from '../dist/gameplay/NativeTooltip.js';
import {Widget} from 'poplib-web';
const all=Array.from({length:24},(_,i)=>i);
const make=(layer='Modal',pets=[4,20],seed=17,order='rtl')=>new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),4,pets,4,0,false,all,4);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const pos=(p,x,y)=>{Object.assign(p,{x,y,vx:0,vy:0});Object.assign(p.nativeMotion,{xd:x,yd:y,state:0,specialTimer:0});};
const ready=m=>{pos(m.zorf,205,160);pos(m.brinkley,200,150);m.zorf.foodTicks=64;m.brinkley.fed=2;m.brinkley.chew=0;Object.assign(m.breeders[0],{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});};
const addReward=(m,tier=2,x=200,y=150)=>{const c=m.createBoardCoin(x,y,`bonus-shell${tier}`,20);m.coins.push(c);return c;};
const host=m=>makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:makeCommandTrace().renderer});
test('Three newly admitted layers preserve startup RNG, shadow ownership and checkpoint fields',()=>{
 for(const seed of [17,2026])for(const order of ['rtl','ltr']){
  const prev=make('Settlement',[4,16,20],seed,order);
  for(const layer of ['Visibility','Capture','Modal']){
   const m=make(layer,[4,16,20],seed,order);
   for(const stream of ['seed','global'])assert.deepEqual(m.random.snapshotState()[stream],prev.random.snapshotState()[stream]);
   assert.deepEqual(m.zorf,prev.zorf);assert.deepEqual(m.brinkley,prev.brinkley);assert.deepEqual(m.nativeShadows,prev.nativeShadows);
   assert.deepEqual(snap(restoreRun(snap(m))),snap(m));
  }
 }
 for(const layer of ['Run','Runtime','Widget'])assert.throws(()=>make(layer),/Native RNG experiment/);
});
test('Ordinary Zorf, Brinkley and pellets are not mouse receivers; live breeder and reward keep their own hit rectangles',()=>{
 for(const layer of ['Visibility','Capture','Modal']){
  const m=make(layer);ready(m);pos(m.zorf,200,150);m.food=[new Food(200,150,0,3)];
  assert.equal(m.nativeTankReceiver(220,170).ref,m);
  Object.assign(m.breeders[0],{x:200,y:150});
  assert.equal(m.nativeTankReceiver(220,170).ref,m.breeders[0]);
  const c=addReward(m,2);
  for(const point of [[200,150],[271,221]])assert.equal(m.nativeTankReceiver(...point).ref,c);
  for(const point of [[272,221],[271,222],[199,150],[200,149]])assert.notEqual(m.nativeTankReceiver(...point).ref,c);
  m.setNativeVisibility(false);assert.equal(m.nativeTankReceiver(220,170).ref,c);
  m.pointerDown(220,170);assert.equal(c.collected,true);assert.equal(m.nativeTankReceiver(220,170).ref,m);m.pointerUp();
  assert.equal(m.brinkley.fed,2);assert.equal(m.food.length,1);
 }
});
test('Zorf food creation requests the next visibility refresh without changing currently published hit flags',()=>{
 const m=make('Visibility',[4,16,20]);ready(m);
 m.nativeVisibility.dirty=false;
 m.amp.nativeMouseVisible=true;m.amp.chargeTicks=m.amp.interval;
 // Use a deliberately pending publication state, as can occur with
 // Amp readiness before Board refresh. No active invasion needed.
 m.nativeVisibility.enabled=false;
 const previous=m.breeders[0].nativeMouseVisible;
 m.tickZorf(m.zorf);assert.equal(m.food.length,1);
 assert.equal(m.nativeVisibility.dirty,true);
 assert.equal(m.breeders[0].nativeMouseVisible,previous);
 m.refreshNativeVisibility();assert.equal(m.nativeVisibility.dirty,false);assert.equal(m.breeders[0].nativeMouseVisible,false);
});
test('Brinkley direct consumption requests refresh even on a nonreward meal; reward meal does so too',()=>{
 for(const count of [1,3]){
  const m=make('Visibility');ready(m);m.brinkley.fed=count-1;m.food=[new Food(220,170,0,3)];
  m.nativeVisibility.dirty=false;m.tickBrinkley(m.brinkley);
  assert.equal(m.food.length,0);assert.equal(m.brinkley.fed,count);assert.equal(m.coins.length,+(count===3));assert.equal(m.nativeVisibility.dirty,true);
  const copy=restoreRun(snap(m));assert.equal(copy.nativeVisibility.dirty,true);
  m.refreshNativeVisibility();copy.refreshNativeVisibility();assert.deepEqual(snap(m),snap(copy));
  m.nativeVisibility.dirty=false;m.tickBrinkley(m.brinkley);assert.equal(m.nativeVisibility.dirty,false);
 }
});
test('Actual host click through overlapping pet sprites and pellet reaches breeder or board, not the pets',()=>{
 const m=make();ready(m);pos(m.zorf,200,150);Object.assign(m.breeders[0],{x:200,y:150});m.foodLimit=5;m.food=[new Food(200,150,0,3)];
 const h=host(m);try{
  h.send('pointerdown',220,170,1);assert.equal(m.nativePointer.captured,m.breeders[0]);
  assert.equal(m.food.length,2);assert.deepEqual([m.food[1].x,m.food[1].y,m.food[1].delay],[220,160,25]);
  h.send('pointerup',220,170,0);assert.equal(m.nativePointer.captured,null);
  m.setNativeVisibility(false);h.click(220,170);
  assert.equal(m.food.length,3);assert.deepEqual([m.food[2].x,m.food[2].y,m.food[2].delay],[210,160,0]);
 }finally{h.close();}
});
test('Actual reward pickup captures coin despite hidden hover; second button and final release do not double collect',()=>{
 const m=make();ready(m);const c=addReward(m);const h=host(m);
 try{
  h.send('pointerdown',220,170,1);assert.equal(m.nativePointer.captured,c);assert.equal(h.wm.mNativeCapture.captured,h.board);
  assert.equal(c.collected,true);assert.equal(m.pendingMoney,200);assert.notEqual(m.nativeTankReceiver(220,170).ref,c);
  h.send('pointermove',400,220,3,2);assert.equal(m.nativePointer.captured,c);assert.equal(m.nativePointer.actual,3);
  h.send('pointermove',400,220,1,2);assert.equal(m.nativePointer.actual,1);
  h.send('pointerup',400,220,0);assert.equal(m.nativePointer.captured,null);assert.equal(m.nativePointer.actual,0);assert.equal(m.pendingMoney,200);
  h.tick();assert.equal(m.hold,null);
 }finally{h.close();}
});
test('Reward removal during host Update releases inner and outer capture but retains physical button until up',()=>{
 const m=make('Capture');ready(m);m.zorf.foodTicks=0;m.breeders[0].hunger=900;
 m.spawnNativeInvader('balrog',100,100);m.weaponLevel=12;
 const c=addReward(m,1,100,100),h=host(m);
 try{
  h.send('pointerdown',160,160,1);assert.equal(m.nativePointer.captured,c);assert.ok(m.hold.laser);
  assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[60,60]);
  c.y=39;c.nativeMotion.iy=39;
  h.tick();assert.equal(c.removed,true);assert.equal(m.coins.includes(c),false);
  assert.equal(m.nativePointer.captured,null);assert.equal(h.wm.mNativeCapture.captured,null);
  assert.equal(m.nativePointer.actual,1);assert.equal(h.wm.mNativeCapture.actual,1);
  assert.equal(m.nativeCoinEarned,40);assert.equal(m.pendingMoney,0);
  h.send('pointerup',160,160,0);h.tick();assert.equal(m.hold,null);assert.equal(m.nativePointer.actual,0);assert.equal(m.nativeCoinEarned,40);
 }finally{h.close();}
});
test('Real pause menu and nested Options freeze pending reward and pets, then resume with no held input',()=>{
 const m=make();ready(m);m.revealBlip();const c=addReward(m);const h=host(m);
 try{
  h.send('pointerdown',220,170,1);assert.equal(m.nativePointer.captured,c);assert.equal(c.collected,true);
  // A programmatic menu open models an external pause command while
  // the left button is still physically held. Resume via real clicks.
  h.game.showTankMenu();assert.equal(m.paused,true);assert.equal(h.wm.mBaseModalWidget,h.game.modal);
  assert.equal(m.nativePointer.captured,null);assert.equal(h.wm.mNativeCapture.captured,null);
  assert.equal(m.nativePointer.actual,1);assert.equal(h.wm.mNativeCapture.actual,1);
  h.send('pointerup',220,170,0);h.tick();
  const before=JSON.stringify([m.zorf,m.brinkley,c,m.random.snapshotState(),m.tickCount]),base=m.nativeSoundTick;
  h.click(320,365);assert.equal(h.game.modal.constructor.name,'OptionsDialog');
  for(let i=0;i<7;i++)h.tick();
  h.click(320,365);assert.equal(h.game.modal.constructor.name,'TankMenu');
  assert.equal(JSON.stringify([m.zorf,m.brinkley,c,m.random.snapshotState(),m.tickCount]),before);
  assert.equal(m.nativeSoundTick,base+7);
  h.click(320,220);assert.equal(h.game.modal,null);assert.equal(h.wm.mBaseModalWidget,null);
  assert.equal(m.paused,false);assert.equal(m.hold,null);assert.equal(h.wm.mFocusWidget,h.board);
  h.tick();assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
  assert.equal(c.age,1);assert.equal(m.nativePointer.actual,0);
 }finally{h.close();}
});
test('Physical Menu button opens real TankMenu, hides tooltip and restores focus',()=>{
 const m=make();m.revealBlip();ready(m);const h=host(m);
 try{
  const slot=h.board.slots.get(1);
  h.send('pointermove',slot.mX+10,13,0);assert.ok(h.board.mWidgets.some(w=>w instanceof NativeTooltip));
  h.click(575,17);assert.equal(m.paused,true);assert.equal(h.game.modal.constructor.name,'TankMenu');
  assert.equal(h.board.mWidgets.some(w=>w instanceof NativeTooltip),false);
  const before=JSON.stringify([m.zorf,m.brinkley,m.random.snapshotState()]);
  for(let i=0;i<4;i++)h.tick();
  assert.equal(JSON.stringify([m.zorf,m.brinkley,m.random.snapshotState()]),before);
  h.click(320,220);assert.equal(m.paused,false);assert.equal(h.wm.mFocusWidget,h.board);
 }finally{h.close();}
});
test('Modal shop sorting: reward overlays settled slot, invisible pets never intercept it',()=>{
 const m=make();m.revealBlip();m.money=1000;m.nativeEconomy.label='1000';const h=host(m);
 try{
  h.tick();const slot=h.board.slots.get(1);pos(m.zorf,slot.mX,3);pos(m.brinkley,slot.mX,3);
  const c=addReward(m,1,slot.mX,3),n=m.breeders.length;
  h.click(slot.mX+10,13);assert.equal(c.collected,true);assert.equal(m.breeders.length,n);
  h.click(slot.mX+10,13);assert.equal(m.breeders.length,n+1);
 }finally{h.close();}
});
test('Restored captured reward remains picked, physical input is reset; screen replacement releases old model',()=>{
 const m=make();ready(m);const c=addReward(m),h=host(m);
 try{
  h.send('pointerdown',220,170,1);const copy=restoreRun(snap(m));
  assert.equal(copy.coins[0].collected,true);assert.equal(copy.pendingMoney,200);
  assert.equal(copy.nativeHasCapturedReceiver,false);assert.equal(copy.capturePointer().actual,0);assert.equal(copy.hold,null);
  const next=new Widget();next.Resize(0,0,640,480);h.game.setScreen(next);
  assert.equal(m.nativeHasCapturedReceiver,false);assert.equal(m.nativePointer.actual,0);assert.equal(m.hold,null);
  assert.equal(h.wm.mNativeModal,false);assert.equal(h.wm.mNativeCapture,null);
  assert.equal(c.collected,true);
 }finally{h.close();}
});

test('Existing Settlement callbacks honor an explicitly supplied visibility state (isolated regression fixture)',()=>{
 for(const meal of [1,3]){
  const m=make('Settlement');ready(m);
  m.nativeVisibility={enabled:true,dirty:false};
  m.tickZorf(m.zorf);assert.equal(m.food.length,1);
  assert.equal(m.nativeVisibility.dirty,true,'Zorf did not publish addition');
  m.nativeVisibility.dirty=false;
  m.food=[new Food(220,170,0,3)];m.brinkley.fed=meal-1;
  m.tickBrinkley(m.brinkley);assert.equal(m.food.length,0);
  assert.equal(m.nativeVisibility.dirty,true,'Brinkley did not publish removal');
 }
});
