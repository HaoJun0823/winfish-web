// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeDynamicDrawRandom,makeNativeHeldDrawRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';

const make=(old=false)=>new Tank1Model((old?makeNativeHeldDrawRandom:makeNativeDynamicDrawRandom)(101,101),4,[],4);
function prepare(m){
 const f=m.breeders[0];Object.assign(f,{x:75,y:180,hunger:1300,bought:0,frame:0,growth:0,turn:0,eat:0});
 m.alienTimer=10000;m.message='DYNAMIC TEST';m.messageTicks=100;
 m.coins.push(m.createBoardCoin(480,250,'gold',20));m.spawnUnifiedShot(380,240,3);return f;
}
function host(m){
 let commands=[];const h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const art=(q,name)=>q.kind==='image'&&q.image.mFilePath==='IMAGE_'+name;
function order(h){
 const c=h.draw(),out=[],seen=new Set();
 for(const q of c){
  let id;
  if(q.kind==='qa-text'&&q.text==='DYNAMIC TEST')id='message';
  else if(art(q,'MISSILE'))id='M'+q.dest.mX;
  else if(art(q,'ENERGYBALL'))id='E'+q.dest.mX;
  else if(art(q,'BILATERUS')&&q.dest.mY===250)id='F'+q.dest.mX;
  else if(art(q,'EXPLOSION')&&q.dest.mY===240)id='S'+q.dest.mX;
  else if(art(q,'LASERS')&&q.dest.mY===240)id='L'+q.dest.mX;
  else if(art(q,'MONEY')&&q.dest.mY===250)id='C'+q.dest.mX;
  else if(art(q,'BUBBLES'))id='overlay';
  else if(art(q,'MENUBUTTONREFLECTION'))id='B'+q.dest.mX;
  if(id!==undefined&&!seen.has(id)){seen.add(id);out.push(id);}
 }
 return out;
}
const tail=m=>m.nativeDrawTail.map(e=>e.kind==='overlay'?'overlay':e.kind==='slot'?'slot'+e.ref.id:(e.kind==='fragment'?'fragment':'missile')+e.ref.x);
function unlock(m,id){
 const keys={1:'breederUnlocked',2:'foodQualityUnlocked',3:'foodQuantityUnlocked',4:'oscarUnlocked',9:'ultraUnlocked',10:'weaponUnlocked',11:'eggUnlocked'};
 m[keys[id]]=true;m.unlockBoardSlot(id);
 for(const s of m.nativeMenu)s.hatch=0;
}
test('actual projectile spawned after sort is above shots, coins and message, until full sort',()=>{
 const m=make(),f=prepare(m),h=host(m);try{
  m.spawnNativeMissile(200,250,f,false);
  assert.deepEqual(order(h),['S380','C480','message','M200','overlay']);
  m.spawnUnifiedShot(390,240,3);
  assert.deepEqual(order(h),['M200','S380','S390','C480','message','overlay']);
 }finally{h.close();}
});
test('slot appended between targeted projectile and fragment shares physical tail; overlay moves last on SpawnMissle',()=>{
 const m=make(),f=prepare(m),h=host(m);try{
  m.spawnNativeMissile(200,250,f,true);
  unlock(m,1);h.board.syncSlots();
  assert.deepEqual(order(h),['S380','C480','message','E200','overlay','B18']);
  m.spawnNativeBilFragment(310,250,4);
  assert.deepEqual(order(h),['S380','C480','message','E200','B18','F310','overlay']);
  const c=h.draw();assert.equal(c.filter(q=>art(q,'MENUBUTTONREFLECTION')&&q.dest.mX===18).length,1);
  assert.equal(c.filter(q=>art(q,'BILATERUS')&&q.dest.mX===310).length,1);
 }finally{h.close();}
});
test('repeated unlock, redraw, and paused Board update never sort the persistent suffix',()=>{
 const m=make(),f=prepare(m),h=host(m);try{
  unlock(m,1);h.board.syncSlots();m.spawnNativeMissile(200,250,f,false);
  const before=tail(m),paint=order(h);
  unlock(m,1);h.board.syncSlots();
  m.setPaused(true);for(let i=0;i<5;i++){h.tick();assert.deepEqual(order(h),paint);}
  assert.deepEqual(tail(m),before);
  m.setPaused(false);h.tick();assert.deepEqual(tail(m),['overlay']);
  assert.equal(m.nativeSlotSettled(1),true);
 }finally{h.close();}
});
test('accepted laser sorts even at cap; rejected ordinary shot neither sorts nor consumes RNG',()=>{
 const m=make(),f=prepare(m);
 for(let i=0;i<25;i++)m.spawnUnifiedShot(400+i,240,3);
 assert.equal(m.nativeShotList.length,20);
 m.spawnNativeMissile(200,250,f,false);unlock(m,1);
 const before=tail(m),rng=m.random.snapshotState();
 assert.equal(m.spawnUnifiedShot(430,240,3),undefined);
 assert.deepEqual(tail(m),before);assert.deepEqual(m.random.snapshotState(),rng);
 assert.ok(m.spawnUnifiedShot(431,240,0,true));assert.equal(m.nativeShotList.length,21);
 assert.deepEqual(tail(m),['overlay']);
});
test('actual removal at cap preserves surviving tail; accepted removal effects sort it',()=>{
 for(const cap of [false,true]){
  const m=make(),f=prepare(m);
  if(cap)for(let i=0;i<25;i++)m.spawnUnifiedShot(400+i,240,3);
  const a=m.spawnNativeMissile(200,250,f,false);unlock(m,1);m.spawnNativeBilFragment(310,250,3);
  m.removeNativeMissile(a);
  assert.deepEqual(tail(m),cap?['slot1','fragment310','overlay']:['overlay']);
  assert.equal(m.missiles.length,0);
 }
});
test('food capacity reject preserves layer; accepted drop, coin creation, fish birth, corpse and alien creation sort',()=>{
 const m=make(),f=prepare(m);
 m.spawnNativeMissile(200,250,f,false);unlock(m,1);
 m.foodLimit=1;assert.equal(m.nativeInputDrop(90,100,0),true);assert.deepEqual(tail(m),['overlay']);
 m.spawnNativeBilFragment(310,250,4);const before=tail(m);
 assert.equal(m.nativeInputDrop(100,100,0),false);assert.deepEqual(tail(m),before);
 m.coins.push(m.createBoardCoin(481,250,'silver',20));assert.deepEqual(tail(m),['overlay']);
 m.spawnNativeBilFragment(311,250,5);const baby=m.spawnOrdinaryGuppy(160,200);m.fish.push(baby);assert.deepEqual(tail(m),['overlay']);
 m.spawnNativeBilFragment(312,250,3);m.nativeRemoveFish(baby,true);assert.deepEqual(tail(m),['overlay']);
 m.spawnNativeBilFragment(313,250,4);m.spawnNativeInvader('gus',350,220);assert.deepEqual(tail(m),['overlay']);
});
test('actual purchase sorts old slots but later unlocks remain fresh, no host-counter inference',()=>{
 const m=make();prepare(m);unlock(m,1);unlock(m,4);m.money=100000;m.nativeEconomy.label='100000';
 assert.equal(m.buyOscar(),true);
 assert.equal(m.nativeSlotSettled(1),true);assert.equal(m.nativeSlotSettled(4),true);
 assert.deepEqual(tail(m),['overlay','slot9','slot10','slot11']);
 for(const id of [9,10,11])assert.equal(m.nativeSlotSettled(id),false);
});
test('source launch in actual Board Update leaves new targeted missile in front without moving old objects',()=>{
 const m=make(),f=prepare(m);
 m.spawnNativeInvader('destructor',430,280);
 const a=m.aliens[0];Object.assign(a,{spawn:0,launchTimer:75,reload:75,worldX:430,worldY:280});
 const h=host(m);try{
  h.tick();
  assert.equal(m.missiles.length,1);assert.equal(m.missiles[0].target,f);
  // Native projectile movement may create a smoke shot, which sorts
  // again. Compare the actual current suffix, not a guessed launch flag.
  const q=m.missiles[0],c=h.draw();
  const mi=c.findIndex(p=>art(p,'MISSILE')),co=c.findIndex(p=>art(p,'MONEY'));
  assert.ok(mi>=0&&co>=0);
  assert.equal(mi>co,q.nativeMissile.drawRank!==undefined);
 }finally{h.close();}
});
test('physical hit and paint use the same fresh/settled slot state through save and restore',()=>{
 const m=make(),f=prepare(m);Object.assign(f,{x:210,y:30,nativeMouseVisible:true});
 unlock(m,4);const h=host(m);try{
  const get=()=>h.wm.GetWidgetAt(240,61);
  assert.equal(get(),h.board.slots.get(4));
  const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s))),rh=host(r);
  try{
   assert.deepEqual(captureRun(r),s);assert.equal(rh.wm.GetWidgetAt(240,61),rh.board.slots.get(4));
   assert.equal(r.nativeSlotSettled(4),false);
   r.sortNativeDrawOrder();
   assert.equal(rh.wm.GetWidgetAt(240,61),rh.board);
   const s2=captureRun(r),r2=restoreRun(s2),h2=host(r2);
   try{assert.equal(r2.nativeSlotSettled(4),true);assert.equal(h2.wm.GetWidgetAt(240,61),h2.board);}finally{h2.close();}
  }finally{rh.close();}
 }finally{h.close();}
});
test('mixed projectile/slot tail survives JSON checkpoint exactly with identical next Draw request order',()=>{
 const m=make(),f=prepare(m);
 m.spawnNativeMissile(200,250,f,true);unlock(m,1);m.spawnNativeBilFragment(310,250,4);unlock(m,2);
 const before=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(before)));
 assert.deepEqual(captureRun(r),before);assert.deepEqual(tail(r),tail(m));
 const h=host(m),rh=host(r);
 try{assert.deepEqual(order(rh),order(h));assert.deepEqual(order(rh),['S380','C480','message','E200','B18','F310','overlay','B87']);}
 finally{h.close();rh.close();}
});
test('strict save validation rejects missing dynamic state, duplicate/out-of-order/invalid ranks, and old-mode ranks',()=>{
 const m=make(),f=prepare(m);m.spawnNativeMissile(200,250,f,false);unlock(m,1);
 const s=captureRun(m),id=s.entities.findIndex(q=>q.tag==='HomingMissile');
 const mutate=[
  q=>delete q.state.nativeDrawOrder,
  q=>q.state.nativeMenu[0].drawRank=q.state.nativeDrawOrder.drawRank,
  q=>q.entities[id].state.nativeMissile.drawRank=q.state.nativeDrawOrder.drawRank+2,
  q=>q.state.nativeDrawOrder.drawRank=-1,
  q=>q.state.nativeMenu[0].drawRank=1.5,
  q=>q.entities[id].state.nativeMissile.drawRank=8193,
  q=>q.rng.algorithm='native-mt-tank4-held-draw-experiment'
 ];
 for(const f of mutate){const bad=structuredClone(s);f(bad);assert.throws(()=>restoreRun(bad),/Invalid live run/);}
});
test('old Held-Draw mode retains old draw order and old checkpoint schema',()=>{
 const m=make(true),f=prepare(m);m.spawnNativeMissile(200,250,f,false);unlock(m,1);
 const s=captureRun(m);assert.equal(s.state.nativeDrawOrder,undefined);
 assert.ok(!s.state.nativeMenu.some(q=>q.drawRank!==undefined));
 assert.equal(s.entities.find(q=>q.tag==='HomingMissile').state.nativeMissile.drawRank,undefined);
 const h=host(m);try{assert.deepEqual(order(h),['M200','S380','C480','message','overlay','B18']);}finally{h.close();}
});
