// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeBoardUIRandom,makeNativeBoardClockRandom} from '../dist/gameplay/NativeRandom.js';
import {nativeMenuPose,nativeMessagePose,resetNativeMessage,showNativeMessage,nativeInvasionMessage,drawNativeMenuSlot,drawNativeMessage} from '../dist/gameplay/NativeBoardUI.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Graphics} from '../node_modules/poplib-web/dist/graphics.js';
import {Image} from '../node_modules/poplib-web/dist/image.js';
import {Color} from '../node_modules/poplib-web/dist/math.js';
import {Font} from '../node_modules/poplib-web/dist/font.js';
const make=(pets=[],old=false)=>new Tank1Model((old?makeNativeBoardClockRandom:makeNativeBoardUIRandom)(101,101),4,pets,4);
const menu=(m,id)=>m.nativeMenu.find(s=>s.id===id);
const pose=(m,id,cols=10)=>nativeMenuPose(menu(m,id),m,cols);
const world=m=>m.nativeMessageWorld();
const all=m=>{m.revealBlip();m.money=999999;};
test('ordinary initial message exists with source constructor timer and no initial buttons',()=>{
 const m=make();assert.equal(m.message,'');assert.equal(m.messageTicks,185);
 assert.deepEqual(m.nativeMessage,{id:-1,blinking:false,foreground:0xb4fa5a,background:0x004b00,seen:[]});
 assert.deepEqual(m.nativeMenu,[]);m.tick();assert.equal(m.messageTicks,184);
});
test('ShowText repeatable and numbered timers; duplicate resets only colors',()=>{
 const m=make(),q=world(m);m.showBoardMessage('one',true,7);
 assert.equal(m.messageTicks,185);assert.equal(m.nativeMessage.blinking,true);m.messageTicks=83;
 nativeInvasionMessage(q,'warning');assert.equal(m.nativeMessage.id,7);
 assert.equal(m.nativeMessage.foreground,0xff3232);m.showBoardMessage('duplicate',true,7);
 assert.equal(m.message,'warning');assert.equal(m.messageTicks,274);assert.equal(m.nativeMessage.blinking,false);
 assert.equal(m.nativeMessage.foreground,0xb4fa5a);
 m.showBoardMessage('free',false);assert.equal(m.messageTicks,100);
 m.showBoardMessage('free',true);assert.equal(m.messageTicks,500);assert.equal(m.nativeMessage.id,-1);
});
test('expired message identity stays in live list, and pause freezes the timer',()=>{
 const m=make(),q=m.nativeMessage;m.showBoardMessage('x',false);m.messageTicks=1;
 m.setPaused(true);m.tick();assert.equal(m.messageTicks,1);m.setPaused(false);
 const order=m.tickProjectedWidgets();assert.ok(order.includes(q));assert.equal(m.messageTicks,0);assert.equal(m.nativeMessage,q);
 assert.equal(nativeMessagePose(world(m),7,13,18),undefined);
 m.showBoardMessage('next',false);assert.equal(m.nativeMessage,q);
});
test('source blink gate, local origin, and numbered reset matching',()=>{
 const m=make();m.showBoardMessage('abc',true,21);
 for(const t of [27,28,31,59]){m.messageTicks=t;assert.equal(nativeMessagePose(world(m),21,13,18),undefined);}
 m.messageTicks=32;assert.deepEqual(nativeMessagePose(world(m),21,13,18),{text:'abc',x:311,y:461,foreground:0xb4fa5a,background:0x004b00});
 resetNativeMessage(world(m),-1);assert.equal(m.messageTicks,32);resetNativeMessage(world(m),21);assert.equal(m.messageTicks,0);
});
test('actual invasion Board write then MessageWidget update in same delivered frame',()=>{
 const m=make();m.nextInvader='bilaterus';m.alienTimer=276;m.showBoardMessage('old',true,7);
 m.tick();assert.equal(m.alienTimer,275);assert.equal(m.messageTicks,273);
 assert.equal(m.message,'ALIEN SIGNATURE TYPE-II DETECTED');assert.equal(m.nativeMessage.id,7);assert.equal(m.nativeMessage.blinking,false);
 assert.equal(m.nativeMessage.foreground,0xff3232);
});
test('pair warning joke changes only text and marks source one-time flag46',()=>{
 const m=make();m.nextInvader='destructor-ulysees';m.alienTimer=101;
 m.showBoardMessage('old',true,7);const q=m.nativeMessage;
 m.tick();assert.equal(m.alienTimer,100);assert.equal(m.message,'JUST KIDDING. ONLY TWO!');
 assert.equal(m.messageTicks,184);assert.equal(q.id,7);assert.equal(q.blinking,true);assert.ok(q.seen.includes(46));
 m.alienTimer=101;m.showBoardMessage('another',false);m.tick();assert.equal(m.message,'another');
});
test('real Psychosquid healing and reset use blinking repeatable message ID',()=>{
 const m=make();m.spawnNativeInvader('psychosquid',200,150);const a=m.aliens[0];a.healing=true;a.hitFlash=0;
 assert.ok(m.shoot(250,200));assert.equal(m.message,'Stop shooting! Alien regains health!');
 assert.equal(m.messageTicks,500);assert.equal(m.nativeMessage.blinking,true);assert.equal(m.nativeMessage.id,-1);
 m.showBoardMessage('different unnumbered',false);a.spawn=0;a.switchTicks=399;a.hitFlash=0;
 m.tickBoardAlien(a);assert.equal(m.messageTicks,0);
});
test('actual breeder meal unlocks one button, duplicate growth cannot restart hatch',()=>{
 const m=make(),f=m.breeders[0];f.foodAte=f.foodNeeded-1;f.size=0;
 m.ate(f,new Food(220,220,0,4,0));
 assert.equal(m.breederUnlocked,true);assert.deepEqual(m.nativeMenu.map(s=>s.id),[1]);assert.equal(menu(m,1).hatch,8);
 m.tickProjectedWidgets();assert.equal(menu(m,1).hatch,7);
 m.unlockBoardSlot(1);assert.equal(menu(m,1).hatch,7);
});
test('actual large guppy meal unlocks quality, quantity and Oscar in source order',()=>{
 const m=make(),f=m.spawnOrdinaryGuppy(200,200);m.fish.push(f);
 f.hunger=101;f.foodNeeded=4;f.foodAte=3;f.specialTimer=0;f.size=1;f.hungerFade=0;
 m.food.push(new Food(220,220,0,4,0));m.updateFish(f);
 assert.equal(f.size,2);assert.deepEqual(m.nativeMenu.map(s=>s.id),[2,3,4]);assert.ok(m.nativeMenu.every(s=>s.hatch===8));
});
test('Blip actual tick unlocks all seven slots in source order, new widgets update same frame',()=>{
 const m=make([13]);m.tickCount=200;m.nativeBoardClock.updateTick=200;m.drainEvents();m.tick();
 assert.deepEqual(m.nativeMenu.map(s=>s.id),[1,2,3,4,9,10,11]);
 assert.ok(m.nativeMenu.every(s=>s.hatch===7&&s.activeUpdates===1&&s.widgetUpdates===1));
 assert.equal(m.drainEvents().filter(e=>e.name==='SONAR').length,1);
 m.tick();assert.ok(m.nativeMenu.every(s=>s.hatch===6&&s.activeUpdates===2));
 assert.ok(m.nativeMenu.every(s=>pose(m,s.id).body));
});
test('actual Oscar purchase creates Ultra, weapon and egg, with repeated purchase preserving existing hatch',()=>{
 const m=make();m.oscarUnlocked=true;m.unlockBoardSlot(4);m.money=999999;
 assert.ok(m.buyOscar());assert.deepEqual(m.nativeMenu.map(s=>s.id),[4,9,10,11]);m.tickProjectedWidgets();
 assert.ok(m.buyOscar());assert.equal(menu(m,9).hatch,7);assert.equal(menu(m,10).hatch,7);assert.equal(menu(m,11).hatch,7);
});
test('actual upgrades restart hatch; shared BUY cooldown; MAX hides body and pointer',()=>{
 const m=make();all(m);m.drainEvents();
 assert.ok(m.buyFoodQuality());assert.ok(m.buyFoodQuality());assert.equal(menu(m,2).hatch,8);
 assert.equal(pose(m,2).price,'MAX');assert.equal(pose(m,2).mouseVisible,false);assert.equal(pose(m,2).body,false);
 assert.equal(m.drainEvents().filter(e=>e.name==='BUY').length,1);
 for(let i=0;i<3;i++)m.tick();
 m.drainEvents();assert.ok(m.buyFoodQuantity());assert.equal(menu(m,3).hatch,8);
 assert.equal(m.drainEvents().filter(e=>e.name==='BUY').length,1);
 m.foodLimit=8;assert.ok(m.buyFoodQuantity());assert.equal(pose(m,3).price,'MAX');
});
test('actual last weapon upgrade emits native Rapid Fire text, egg has no Tank1 tutorial',()=>{
 const m=make();all(m);m.weaponLevel=11;assert.ok(m.buyWeapon());assert.equal(m.weaponLevel,12);
 assert.equal(m.message,'Hold down mouse button for Rapid Fire!');assert.equal(m.messageTicks,100);
 assert.equal(pose(m,10).price,'MAX');assert.equal(pose(m,10).mouseVisible,false);
 assert.ok(m.buyEgg());assert.equal(m.eggPieces,1);assert.equal(m.message,'Hold down mouse button for Rapid Fire!');assert.equal(menu(m,11).hatch,8);
});
test('slot animation source boundaries and actual asset column count',()=>{
 const m=make();all(m);const s=menu(m,1);m.tickCount=37;
 for(const [hatch,body,frame] of [[8,false,-1],[7,false,-1],[6,true,0],[5,true,0],[4,true,1],[3,true,1],[2,true,2],[1,true,2],[0,true,-1]]){
  s.hatch=hatch;const q=pose(m,1,8);assert.equal(q.body,body);assert.equal(q.hatchFrame,frame);assert.equal(q.col,2);assert.equal(q.reflectionClip,!body);
 }
 assert.deepEqual([pose(m,1).x,pose(m,1).y,pose(m,9).x,pose(m,9).y],[8,2,10,2]);
});
test('paused menu increments base clock but not active counter or hatch',()=>{
 const m=make();all(m);m.setPaused(true);m.tick();m.tick();m.tick();
 assert.ok(m.nativeMenu.every(s=>s.hatch===8&&s.activeUpdates===0&&s.widgetUpdates===3));
 m.setPaused(false);m.tick();assert.ok(m.nativeMenu.every(s=>s.hatch===7&&s.activeUpdates===1&&s.widgetUpdates===4));
});
test('save roundtrip preserves menu identity order, hatch, message and BUY cooldown',()=>{
 const m=make();all(m);m.showBoardMessage('a',true,7);m.buyFoodQuantity();m.tick();m.setPaused(true);m.tick();m.tick();m.setPaused(false);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(r),s);
 for(let i=0;i<40;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
});
test('strict saves reject missing UI, duplicate slots, impossible counters and flags',()=>{
 const m=make();all(m);m.showBoardMessage('a',true,7);m.tick();const s=captureRun(m);
 for(const change of [
  v=>delete v.state.nativeMessage,v=>delete v.state.nativeMenu,v=>v.state.nativeMessage.seen.push(7),
  v=>v.state.nativeMessage.id=54,v=>v.state.nativeMessage.foreground=1,v=>v.state.messageTicks=501,
  v=>v.state.nativeMenu.push({...v.state.nativeMenu[0]}),v=>v.state.nativeMenu[0].hatch=9,
  v=>v.state.nativeMenu[0].widgetUpdates=2,v=>v.state.nativeMenu[0].activeUpdates=2,
  v=>v.state.breederUnlocked=false,v=>v.state.nativeBuyAt=2,
  v=>v.rng.algorithm='native-mt-tank4-board-clock-experiment'
 ]){const b=JSON.parse(JSON.stringify(s));change(b);assert.throws(()=>restoreRun(b));}
});
test('actual PopLib command recording verifies renderer clip and reflection, old mode unchanged',()=>{
 const m=make();all(m);const im=new Map(),image=name=>{
  if(!im.has(name)){const i=new Image(400,60);i.mNumCols=10;i.mNumRows=1;im.set(name,i);}return im.get(name);};
 const font=()=>new Font(),g=new Graphics(640,480),s=menu(m,1);let bodies=0;
 drawNativeMenuSlot(g,s,m,image,font,rgb=>new Color(rgb),()=>bodies++);
 assert.equal(bodies,0);assert.equal(g.commands.length,1);assert.equal(g.commands[0].image,image('MENUBUTTONREFLECTION'));
 s.hatch=6;drawNativeMenuSlot(g,s,m,image,font,rgb=>new Color(rgb),()=>bodies++);
 assert.equal(bodies,1);assert.ok(g.commands.some(c=>c.image===image('HATCHANIMATION')));
 m.showBoardMessage('x',true,7);drawNativeMessage(g,world(m),font,rgb=>new Color(rgb));
 const old=make([],true);assert.equal(old.nativeMenu,undefined);assert.equal(old.nativeMessage,undefined);assert.equal(old.messageTicks,0);
 const snap=captureRun(old);assert.deepEqual(captureRun(restoreRun(snap)),snap);
});
