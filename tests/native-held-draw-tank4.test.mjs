// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom,makeNativeModalRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeCommandResources} from '../tools/qa/native-command-resources.mjs';
const make=(pets=[],draw=false)=>new Tank1Model((draw?makeNativeHeldDrawRandom:makeNativeModalRandom)(101,101),4,pets,4);
const ticks=(h,n)=>{for(let i=0;i<n;i++)h.tick();};
function setup(m){
 m.revealBlip();m.money=100000;m.nativeEconomy.label=String(m.money);
 Object.assign(m.breeders[0],{x:100,y:300});m.alienTimer=10000;
 m.drainEvents(); // discard the fixture's initial shop-unlock SONAR
 let commands=[];const h=makePhysicalHost(m,{resources:makeCommandResources(),renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const preview=m=>{m.alienTimer=226;m.nextInvader='destructor-ulysees';Object.assign(m,{alienSpawnX:120,alienSpawnY:110,alienSpawnX2:360,alienSpawnY2:155});m.nativeInvasion.sonarAt=-1000;};
const sound=(h,name)=>h.events.filter(e=>e.kind==='sound'&&e.name===name).length;
test('full host held food uses old game tick modulo and dragged global position',()=>{
 const m=make(),h=setup(m);try{
 m.foodLimit=3;const drops=[],drop=m.nativeInputDrop.bind(m);
 m.nativeInputDrop=(...a)=>{const v=drop(...a);if(v)drops.push(a.slice(0,3));return v;};
 h.send('pointerdown',400,200,1);assert.ok(m.hold?.feed);
 h.send('pointermove',450,250,1);ticks(h,13);assert.equal(drops.length,1);
 h.tick();assert.equal(drops.length,2);assert.deepEqual(drops[1],[440,240,20]);
 h.send('pointerup',450,250,0);ticks(h,20);assert.equal(drops.length,2);
 }finally{h.close();}
});
test('full host held laser at weapon12 follows drag and stops on release',()=>{
 const m=make(),h=setup(m);try{
 m.spawnNativeInvader('balrog',100,100);m.aliens[0].health=10000;m.weaponLevel=12;
 h.send('pointerdown',150,150,1);assert.ok(m.hold?.laser);
 h.send('pointermove',450,250,1);ticks(h,5);assert.notEqual(m.nativeInput.lastLaserX,450);
 h.tick();assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[450,250]);
 h.send('pointerup',450,250,0);h.send('pointermove',500,250,0);ticks(h,10);
 assert.equal(m.nativeInput.lastLaserX,450);
 }finally{h.close();}
});
test('full host coin removal releases proxy but physical left continues repeat laser',()=>{
 const m=make(),h=setup(m);try{
 m.spawnNativeInvader('balrog',100,100);m.aliens[0].health=10000;m.weaponLevel=12;
 const c=m.createBoardCoin(100,100,'diamond');m.coins.push(c);
 h.send('pointerdown',160,160,1);assert.equal(m.capturePointer().captured,c);
 c.y=39;c.nativeMotion.iy=39;h.tick();
 assert.ok(c.removed);assert.equal(h.wm.mNativeCapture.captured,null);
 assert.equal(h.wm.mNativeCapture.actual,1);assert.ok(m.hold?.laser);
 h.send('pointermove',450,250,1);ticks(h,5);
 assert.equal(m.nativeInput.lastLaserX,450);
 h.send('pointerup',450,250,0);h.tick();assert.equal(m.hold,null);
 }finally{h.close();}
});
test('physical right release clears feed latch even while left remains down',()=>{
 const m=make(),h=setup(m);try{
 h.send('pointerdown',400,200,1);assert.ok(m.hold?.feed);
 h.send('pointermove',400,200,3,2);assert.equal(h.wm.mNativeCapture.actual,3);
 h.send('pointermove',400,200,1,2);assert.equal(h.wm.mNativeCapture.actual,1);
 assert.equal(m.hold,null);h.send('pointerup',400,200,0);
 }finally{h.close();}
});
test('actual modal opens during held input and resumes without old latch',()=>{
 const m=make(),h=setup(m);try{
 h.send('pointerdown',400,200,1);assert.ok(m.hold?.feed);
 h.game.showTankMenu();assert.ok(m.paused);const t=m.tickCount,b=m.nativeBoardClock.updateTick;
 ticks(h,12);assert.equal(m.tickCount,t);assert.equal(m.nativeBoardClock.updateTick,b+12);
 h.send('pointerup',400,200,0);h.click(320,220);
 assert.equal(m.paused,false);assert.equal(m.hold,null);assert.equal(h.wm.mNativeCapture.actual,0);
 }finally{h.close();}
});
test('actual draw delivers crosshair state and sonar after update only once per cooldown',()=>{
 const m=make([13],true),h=setup(m);try{
 preview(m);h.tick();assert.equal(m.alienTimer,225);assert.deepEqual([m.alienSpawnY,m.alienSpawnY2],[110,155]);assert.equal(sound(h,'SONAR'),0);
 const c=h.draw().filter(q=>q.kind==='image'&&q.image.mFilePath==='IMAGE_CROSSHAIR');
 assert.equal(c.length,2);assert.deepEqual([m.alienSpawnY,m.alienSpawnY2],[280,280]);assert.equal(sound(h,'SONAR'),1);
 h.draw();assert.equal(sound(h,'SONAR'),1);
 m.setPaused(true);ticks(h,3);h.draw();assert.equal(sound(h,'SONAR'),2);
 }finally{h.close();}
});
test('two active updates before one draw skip the timer225 sonar delivery',()=>{
 const m=make([13],true),h=setup(m);try{
 preview(m);ticks(h,2);assert.equal(m.alienTimer,224);assert.equal(m.alienSpawnY,110);
 h.draw();assert.equal(m.alienSpawnY,280);assert.equal(sound(h,'SONAR'),0);
 }finally{h.close();}
});
test('masked Board draw cannot mutate crosshair or passive facing',()=>{
 const m=make([13],true),h=setup(m);try{
 preview(m);m.alienTimer=225;m.spawnNativeInvader('bilaterus',200,210);
 const a=m.aliens[0],p=a.passive;p.x=a.bones[0].x-10;p.native.left=false;a.spawn=15;
 h.board.mWidgetFlagsMod.mRemoveFlags=4;h.draw();assert.equal(m.alienSpawnY,110);assert.equal(p.native.left,false);
 h.board.mWidgetFlagsMod.mRemoveFlags=0;h.draw();assert.equal(m.alienSpawnY,280);assert.equal(p.native.left,true);
 }finally{h.close();}
});
test('old modal and unbound new experiment retain tick projection; snapshot has no host attachment',()=>{
 for(const draw of [false,true]){
  const m=make([13],draw);preview(m);m.tick();
  assert.equal(m.alienSpawnY,280);assert.equal(m.nativeHostDraw,false);
  const s=captureRun(m),r=restoreRun(s);assert.deepEqual(captureRun(r),s);assert.equal(r.nativeHostDraw,false);
  assert.equal(r.nativeHeldDrawEnabled,draw);
 }
});
test('reattached Board owns draw phase on first delivered update',()=>{
 const m=make([13],true),h=setup(m);try{
 preview(m);h.tick();assert.ok(m.nativeHostDraw);
 h.wm.RemoveWidget(h.board);assert.equal(m.nativeHostDraw,false);
 h.wm.AddWidget(h.board);h.tick();assert.ok(m.nativeHostDraw);assert.equal(m.alienSpawnY,110);
 h.draw();assert.equal(m.alienSpawnY,280);
 }finally{h.close();}
});
