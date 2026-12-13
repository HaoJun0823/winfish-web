import {SecondaryInput} from '../examples/classic/secondary-input.mjs';
// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom,makeNativeCaptureRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost,makeActionDriver} from '../tools/qa/native-physical-driver.mjs';
import {NativeTooltip} from '../dist/gameplay/NativeTooltip.js';
const model=(pets=[],old=false)=>new Tank1Model((old?makeNativeCaptureRandom:makeNativeModalRandom)(101,101),4,pets,4);
function setup(pets=[],old=false,settled=true){
 const m=model(pets,old);m.revealBlip();
 if(settled)for(const s of m.nativeMenu)s.widgetUpdates=2;
 m.money=100000;m.nativeEconomy.label=String(m.money);
 const host=makePhysicalHost(m);return {m,...host};
}
const place=(f,x,y,visible=true)=>Object.assign(f,{x,y,nativeMouseVisible:visible});
const close=(h)=>h.close();
test('settled native shop slot cannot steal an overlapping visible breeder click',()=>{
 const h=setup(),{m,board,wm}=h,b=place(m.breeders[0],210,30);
 assert.equal(wm.GetWidgetAt(240,61),board);
 const before=m.money;
 h.click(240,61);
 assert.equal(m.oscars.length,0);
 assert.equal(m.food.length,1);
 assert.deepEqual([m.food[0].x,m.food[0].y,m.food[0].delay],[240,51,19]);
 assert.equal(m.money,before-5);close(h);
});
test('settled slot is still target when overlapping fish is mouse-invisible',()=>{
 const h=setup(),{m,board,wm}=h,b=place(m.breeders[0],210,30,false);
 assert.equal(wm.GetWidgetAt(240,61),board.slots.get(4));
 h.click(240,61);assert.equal(m.oscars.length,1);assert.equal(m.food.length,0);close(h);
});
test('overlapping coin takes priority above settled menu and visible fish',()=>{
 const h=setup(),{m,board,wm}=h;place(m.breeders[0],210,30);
 const c=m.createBoardCoin(220,20,'diamond');m.coins=[c];
 assert.equal(wm.GetWidgetAt(240,61),board);h.click(240,61);
 assert.equal(c.collected,true);assert.equal(m.food.length,0);assert.equal(m.oscars.length,0);close(h);
});
test('charged Amp intercepts a physical feed over settled slot, not diagnostic feed',()=>{
 const h=setup([16]),{m,board,wm}=h;place(m.breeders[0],210,30);
 place(m.amp,200,35);m.amp.chargeTicks=m.amp.chargeInterval;
 assert.equal(wm.GetWidgetAt(240,61),board);h.click(240,61);
 assert.equal(m.amp.clicks,1);assert.equal(m.food.length,0);assert.equal(m.oscars.length,0);close(h);
});
test('a freshly attached slot stays front until an active Board sort boundary',()=>{
 const h=setup([],false,false),{m,board,wm}=h;place(m.breeders[0],210,30);
 const slot=board.slots.get(4);assert.equal(wm.GetWidgetAt(240,61),slot);
 m.setPaused(true);h.tick();assert.equal(wm.GetWidgetAt(240,61),slot);
 m.setPaused(false);h.tick();place(m.breeders[0],210,30);assert.equal(wm.GetWidgetAt(240,61),board);close(h);
});
test('actual breeder purchase performs the source sort boundary for attached slots',()=>{
 const h=setup([],false,false),{m,board,wm}=h;
 place(m.breeders[0],210,30);
 const slot=board.slots.get(4);assert.equal(wm.GetWidgetAt(240,61),slot);
 const n=m.breeders.length;h.click(47,13);assert.equal(m.breeders.length,n+1);
 assert.equal(wm.GetWidgetAt(240,61),board);close(h);
});
test('actual modal stays above all projected game receivers and shop slots',()=>{
 const h=setup(),{m,board,wm,game}=h;place(m.breeders[0],210,30);
 h.click(575,15);assert.ok(game.modal);assert.equal(m.paused,true);
 assert.notEqual(wm.GetWidgetAt(240,61),board);
 const n=m.food.length;h.click(240,61);assert.equal(m.food.length,n);
 h.click(320,220);assert.equal(game.modal,null);assert.equal(wm.GetWidgetAt(240,61),board);close(h);
});
test('hovering an overlapped settled slot does not create its tooltip',()=>{
 const h=setup(),{m,board}=h;place(m.breeders[0],210,30);
 h.send('pointermove',240,61);
 assert.equal(board.mWidgets.some(x=>x instanceof NativeTooltip),false);
 place(m.breeders[0],400,250);h.send('pointermove',240,61);
 assert.equal(board.mWidgets.some(x=>x instanceof NativeTooltip),true);close(h);
});
test('old Capture mode retains original host hit order',()=>{
 const h=setup([],true),{m,board,wm}=h;place(m.breeders[0],210,30);
 assert.equal(wm.mNativeModal,false);
 assert.equal(wm.GetWidgetAt(240,61),board.slots.get(4));close(h);
});
test('restored settled slot uses projected receiver; no game state or RNG schema change',()=>{
 const m=model();m.revealBlip();m.tick();m.tick();
 place(m.breeders[0],210,30);const s=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(s)));
 const h=makePhysicalHost(copy);
 assert.deepEqual(captureRun(copy),s);assert.equal(h.wm.GetWidgetAt(240,61),h.board);close(h);
});
test('physical driver observes actual accepted shop purchase and real RNG draws',()=>{
 const m=model();m.revealBlip();m.money=10000;m.nativeEconomy.label=String(m.money);
 let record;const a=makeActionDriver({model:m,physical:true,retainTrace:false,onAction:r=>record=r});
 assert.equal(a.buyBreeder(),true);
 assert.equal(record.purchases[0][0],'buyBreeder');
 assert.equal(record.outer[0][1],'Button#1');assert.ok(record.draws.length);
 assert.equal(a.finish('test').tally.physicalClicks,1);
});
test('physical held drag and release are routed through actual AppBase and Board',()=>{
 const h=setup(),{m,wm}=h;place(m.breeders[0],300,250);
 h.send('pointerdown',200,150,1);
 assert.equal(wm.mNativeCapture.actual,1);assert.equal(m.hold.feed,true);
 h.send('pointermove',400,200,1);assert.deepEqual([m.hold.x,m.hold.y],[400,200]);
 h.send('pointerup',400,200,0);assert.equal(wm.mNativeCapture.actual,0);assert.equal(m.hold,null);close(h);
});

test('Host settings and background transitions cancel physical and native holds without blocking next click',()=>{
 for(const action of ['settings','background']){
  const h=setup(),{m,wm,game}=h;place(m.breeders[0],300,250);
  h.send('pointerdown',200,150,1);assert.equal(wm.mNativeCapture.actual,1);assert.ok(m.hold?.feed);
  if(action==='settings'){game.SetHostSettingsOpen(true);game.SetHostSettingsOpen(false);}
  else{game.SetBackgrounded(true);game.SetBackgrounded(false);}
  assert.equal(wm.mNativeCapture.actual,0);assert.equal(wm.mNativeCapture.captured,null);
  h.tick();assert.equal(m.hold,null);assert.equal(m.nativePointer.actual,0);
  h.send('pointerdown',400,200,1);assert.equal(wm.mNativeCapture.actual,1);
  h.send('pointerup',400,200,0);h.tick();assert.equal(m.hold,null);close(h);
 }
});

test('Secondary auxiliary handoff uses actual Classic RightClick and does not retain a primary feed hold',()=>{
 const h=setup(),{m,game,wm}=h;place(m.breeders[0],300,250);
 h.send('pointerdown',200,150,1);assert.ok(m.hold?.feed);assert.equal(wm.mNativeCapture.actual,1);
 const food=m.food.length,money=m.money;h.events.length=0;
 const held=new Set(),canvas={getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),
  setPointerCapture:id=>held.add(id),hasPointerCapture:id=>held.has(id),releasePointerCapture:id=>held.delete(id)};
 const aux=new SecondaryInput(canvas,{beforeAction:()=>game.CancelInput(),onAction:(x,y)=>game.RightClick(x,y)});
 aux.arm(true);
 const e={type:'pointerdown',pointerType:'touch',pointerId:2,clientX:100,clientY:120,preventDefault(){},stopImmediatePropagation(){}};
 assert.equal(aux.down(e),true);assert.equal(wm.mNativeCapture.actual,0);
 aux.event({...e,type:'pointerup'});h.tick();
 assert.equal(m.hold,null);assert.equal(held.size,0);
 assert.equal(m.food.length,food);assert.equal(m.money,money);
 assert.equal(h.events.filter(e=>e.kind==='sound'&&e.name==='TAPGLASS').length,1);
 close(h);
});
