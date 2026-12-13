// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import * as random from '../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
import {Image} from 'poplib-web';

const all=Array.from({length:24},(_,i)=>i);
const make=(factory=random.makeNativeCoinRandom,pets=[4,20],seed=17,global=101,order='rtl')=>
 new Tank1Model(factory(seed,global,order),4,pets,4,0,false,all,4);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const spawn=(m,kind='bonus-shell1',x=205,y=150)=>{const c=m.createBoardCoin(x,y,kind,20);m.coins.push(c);return c;};
function feed(m,count,y=200){
 const p=m.brinkley;
 Object.assign(p,{x:200,y,vx:0,vy:0,chew:0,fed:count-1});
 if(p.nativeMotion)Object.assign(p.nativeMotion,{xd:200,yd:y,state:0,specialTimer:0});
 m.food=[new Food(220,y+20,0,3)];m.tickBrinkley(p);
}
const layers=['Pet','Guppy','Oscar','Ultra','Coin','Invasion','Gus','Swimmer','Ground','Bilaterus','Protection','Input','Shot','DeadFish','Warp','BoardClock','BoardUI','Settlement','Visibility','Capture','Modal','HeldDraw','DynamicDraw','CrownOrder'];
test('Actual constructors and snapshots admit feeding pets at every verified layer through CrownOrder',()=>{
 for(const layer of layers){
  const m=make(random[`makeNative${layer}Random`]);
  assert.equal(m.zorf.speedMod,3);assert.ok([1.6,1.8,2].includes(m.brinkley.speedMod));
  assert.deepEqual(snap(restoreRun(snap(m))),snap(m),layer);
 }
 for(const layer of ['Run','Runtime','Widget']){
  const r=random[`makeNative${layer}Random`](17,101),before=r.snapshotState();
  assert.throws(()=>make(()=>r),/Native RNG experiment/);assert.deepEqual(r.snapshotState(),before);
 }
});
test('Actual meal reward constructor maps tiers, preserves RNG outside slurp, and uses previous position',()=>{
 for(const [meal,tier,value] of [[3,1,40],[15,2,200],[45,3,500],[135,4,2000]]){
  const m=make();const r=m.random.native,before=m.random.snapshotState();
  m.nativeRuntime.slurpAt=m.nativeSoundTick; // isolate the constructor
  feed(m,meal);
  assert.deepEqual(m.random.snapshotState(),before);
  assert.equal(m.food.length,0);assert.equal(m.brinkley.fed,meal);assert.equal(m.brinkley.chew,45);
  const c=m.coins[0];
  assert.deepEqual([m.coins.length,c.kind,c.value,c.x,c.y,c.age,c.bottomLimit,c.bounced],[1,`bonus-shell${tier}`,value,205,190,0,20,false]);
  assert.deepEqual(c.nativeMotion,{ix:205,iy:190,animationTimer:0,animationFrame:0,riseFinished:false,pickupPhase:0,pickupX:0,pickupY:0});
 }
 for(const count of [1,2,4,44,134]){const m=make();feed(m,count);assert.equal(m.coins.length,0);}
});
test('All four reward types rise, latch without motion, then fall and expire on exact counters',()=>{
 for(const tier of [1,2,3,4]){
  const m=make(),c=spawn(m,`bonus-shell${tier}`,205,150),before=m.random.snapshotState();
  const values=[];
  while(!c.nativeMotion.riseFinished){m.tickBoardCoin(c);values.push(c.y);assert.ok(values.length<100);}
  assert.deepEqual(values.slice(0,4),[142,139.5,137,134.5]);
  assert.equal(values.at(-1),119.5);assert.equal(values.at(-2),119.5);
  m.tickBoardCoin(c);assert.equal(c.y,121);
  c.y=368.5;c.nativeMotion.iy=368;m.tickBoardCoin(c);assert.equal(c.y,370);assert.equal(c.bottomTicks,0);
  for(let i=0;i<20;i++)m.tickBoardCoin(c);assert.equal(c.fade,5);assert.equal(c.bottomTicks,20);
  for(let i=0;i<4;i++)m.tickBoardCoin(c);assert.equal(c.fade,1);assert.equal(c.removed,false);
  m.tickBoardCoin(c);assert.equal(c.removed,true);
  assert.deepEqual(m.random.snapshotState(),before);assert.equal(m.nativeCoinEarned,0);
 }
});
test('Rise boundaries include each exact threshold and constructor y below 120',()=>{
 for(const [y,next,latch] of [[150,142,false],[149,146.5,false],[135,132.5,false],[130,128.5,false],[125,124,false],[120,119.5,false],[119,119,true]]){
  const m=make(),c=spawn(m,'bonus-shell4',205,y);m.tickBoardCoin(c);
  assert.deepEqual([c.y,c.nativeMotion.riseFinished],[next,latch]);
 }
});
test('Pickup during fade cancels on Update and credits exactly once using old published y',()=>{
 for(const tier of [1,2,3,4]){
  const m=make(),c=spawn(m,`bonus-shell${tier}`,200,370),money=m.money;
  for(let i=0;i<20;i++){c.nativeMotion.riseFinished=true;m.tickBoardCoin(c);}
  assert.equal(c.fade,5);m.pointerDown(201,371);m.pointerUp();
  assert.equal(c.fade,5);assert.equal(m.pendingMoney,c.value);assert.equal(m.money,money);
  m.tickBoardCoin(c);assert.equal(c.fade,0);
  while(!c.removed)m.tickBoardCoin(c);
  assert.equal(m.money,money+c.value);assert.equal(m.nativeCoinEarned,c.value);
  assert.equal(m.pendingMoney,0);m.tickBoardCoin(c);assert.equal(m.money,money+c.value);
 }
});
test('Reward pickup uses adventure points RNG and shared diamond, pearl, treasure cooldowns',()=>{
 const m=make(),draws=[];m.random.native.seed.trace=d=>draws.push(d.site);
 const click=kind=>{const c=spawn(m,kind,200,180);m.pointerDown(c.x+1,c.y+1);m.pointerUp();};
 for(const t of [1,2,3,4,1,2,3,4])click(`bonus-shell${t}`);
 const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);
 assert.equal(audio.filter(s=>s.startsWith('POINTS')).length,1);
 assert.deepEqual(audio.filter(s=>!s.startsWith('POINTS')),['DIAMOND','PEARL','TREASURE']);
 assert.equal(draws.filter(s=>s==='Board::PlaypointsSound').length,1);
 m.tickCount=3;click('bonus-shell4');click('treasure');
 assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),['TREASURE']);
});
test('Coin-layer dynamic update performs one rise update on newly spawned reward',()=>{
 const m=make();m.breeders[0].hunger=900;
 Object.assign(m.brinkley,{x:200,y:200,vx:0,vy:0,fed:2,chew:0});
 Object.assign(m.brinkley.nativeMotion,{xd:200,yd:200,state:0,specialTimer:0});
 m.food=[new Food(220,220,0,3)];
 const visits=[];m.tickProjectedWidgets((o,fresh)=>visits.push([o,fresh]));
 const c=m.coins[0];assert.ok(c?.nativeMotion);assert.equal(c.age,1);assert.equal(c.y,182);
 assert.equal(visits.filter(([o,f])=>o===c&&f).length,1);
 assert.equal(visits.filter(([o,f])=>o===m.brinkley&&f).length,1);
});
test('Native reward checkpoint preserves rise and pickup phases; malformed motion fails closed',()=>{
 const m=make(),c=spawn(m,'bonus-shell4',205,195);m.tickBoardCoin(c);
 const before=snap(m);
 const copy=restoreRun(before);for(let i=0;i<12;i++){m.tickBoardCoin(c);copy.tickBoardCoin(copy.coins[0]);assert.deepEqual(snap(copy),snap(m));}
 m.pointerDown(c.displayX+1,c.displayY+1);m.pointerUp();
 const next=restoreRun(snap(m));assert.deepEqual(snap(next),snap(m));
 for(const mutate of [c=>c.bounced=true,c=>c.bottomLimit=150]){
  const s=structuredClone(before);mutate(s.entities.find(e=>e.tag==='Coin').state);assert.throws(()=>restoreRun(s),/native reward constructor/);
 }
 for(const mutate of [c=>delete c.nativeMotion,c=>c.nativeMotion.iy++,c=>c.nativeMotion.animationFrame=10,c=>c.nativeMotion.pickupPhase=1]){
  const s=structuredClone(before);mutate(s.entities.find(e=>e.tag==='Coin').state);assert.throws(()=>restoreRun(s),/native coin motion/);
 }
});
test('Old pet layer and ordinary LCG reward objects keep their existing motion and save format',()=>{
 for(const factory of [random.makeNativePetRandom,()=>makeRunRandom(17)]){
  const m=make(factory);feed(m,3);
  const c=m.coins[0];assert.equal(c.nativeMotion,undefined);assert.equal(c.bounced,true);
  assert.deepEqual(snap(restoreRun(snap(m))),snap(m));
 }
});
test('Shadow startup consumes no extra draw, Brinkley size 1 and Zorf size 0 with correct owner links',()=>{
 for(const seed of [17,101,2026,65537])for(const order of ['rtl','ltr']){
  const pets=[20,4,16],m=make(random.makeNativeDeadFishRandom,pets,seed,101,order),old=make(random.makeNativeShotRandom,pets,seed,101,order);
  for(const stream of ['seed','global'])assert.deepEqual(m.random.snapshotState()[stream],old.random.snapshotState()[stream]);
  assert.deepEqual(m.nativeShadows.map(s=>s.size),[0,2,1,0]);
  for(const [p,size] of [[m.zorf,0],[m.brinkley,1],[m.amp,2]]){
   const s=m.nativeShadows.find(s=>s.id===p.nativeShadowId);assert.equal(s.size,size);assert.equal(m.nativeShadowOwner(s),p);
  }
  assert.equal(old.nativeShadows,undefined);
  const copy=restoreRun(snap(m));assert.deepEqual(snap(copy),snap(m));
  assert.equal(copy.nativeShadowOwner(copy.nativeShadows[2]),copy.brinkley);
 }
});
test('Shadow widgets update from previous published positions, never twice on a resort',()=>{
 const m=make(random.makeNativeDeadFishRandom),p=m.brinkley,z=m.zorf;
 const shadow=m.nativeShadows.find(s=>s.id===p.nativeShadowId),zs=m.nativeShadows.find(s=>s.id===z.nativeShadowId);
 const x=p.x,y=p.y,zy=z.y,zx=z.x,sy=shadow.y,visits=[];
 m.tickProjectedWidgets((o,fresh)=>visits.push([o,fresh]));
 assert.deepEqual([shadow.x,shadow.y,shadow.shade],[x,sy,Math.trunc((y-50)/2)]);
 assert.equal(zs.x,zx);assert.equal(zs.shade,Math.trunc((zy-50)/2));
 for(const obj of [p,z,shadow,zs])assert.equal(visits.filter(([o,f])=>o===obj&&f).length,1);
});
test('Feeding pet shadow ownership and size corruption are rejected',()=>{
 const m=make(random.makeNativeDeadFishRandom),base=snap(m);
 for(const edit of [
  s=>delete s.entities.find(e=>e.tag==='Zorf').state.nativeShadowId,
  s=>s.entities.find(e=>e.tag==='Brinkley').state.nativeShadowId=m.zorf.nativeShadowId,
  s=>s.state.nativeShadows.find(x=>x.id===m.brinkley.nativeShadowId).size=0,
  s=>s.state.nativeShadows.find(x=>x.id===m.zorf.nativeShadowId).size=1
 ]){
  const s=structuredClone(base);edit(s);assert.throws(()=>restoreRun(s),/native (feeding pet shadow|shadow owners)/);
 }
});
test('Real Board Draw uses adventure MONEY/PEARL cells, exact fade alpha and all pet shadows',()=>{
 const m=make(random.makeNativeDeadFishRandom),res=makeRenderCommandResources();
 const images={};
 for(const [name,width,height,cols,rows] of [['MONEY',720,360,10,5],['PEARL',72,72,1,1],['SHADOW',80,40,1,1],['ZORF',800,240,10,3],['BRINKLEY',800,240,10,3]]){
  const im=new Image(width,height);im.mFilePath='IMAGE_'+name;im.mNumCols=cols;im.mNumRows=rows;res.loaded.set('Image:IMAGE_'+name,im);images[name]=im;
 }
 for(let tier=1;tier<=4;tier++){const c=spawn(m,`bonus-shell${tier}`,100*tier,200);c.age=6;c.nativeMotion.animationTimer=6;c.nativeMotion.animationFrame=3;c.fade=3;}
 let commands=[];const host=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 try{
  const before=snap(m);host.game.DrawFrame();assert.deepEqual(snap(m),before);
  for(const [tier,name,row] of [[1,'MONEY',2],[2,'MONEY',3],[3,'PEARL',0],[4,'MONEY',4]]){
   const q=commands.find(c=>c.kind==='image'&&c.image===images[name]&&c.dest.mX===100*tier);
   assert.ok(q);assert.equal(q.src.mY,72*row);assert.equal(q.src.mX,name==='MONEY'?216:0);assert.equal(q.color.mAlpha,153);
  }
  assert.equal(commands.filter(c=>c.kind==='image'&&c.image===images.SHADOW).length,3);
  for(const name of ['ZORF','BRINKLEY'])assert.equal(commands.filter(c=>c.kind==='image'&&c.image===images[name]).length,1);
 }finally{host.close();}
});
