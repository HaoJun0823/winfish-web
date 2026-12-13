// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom,makeNativeDynamicDrawRandom} from '../dist/gameplay/NativeRandom.js';
import {changeNativeBilHead,nativeBilPartId,nativeBilParts} from '../dist/gameplay/NativeBilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
const make=(old=false)=>new Tank1Model((old?makeNativeDynamicDrawRandom:makeNativeCrownOrderRandom)(101,101),4,[],4);
function prepare(m,size=2){
 const b=m.breeders[0];Object.assign(b,{x:230,y:200,hunger:1300,bought:0,frame:0,growth:0,turn:0,eat:0,nativeMouseVisible:true});
 const f=m.spawnOrdinaryGuppy(200,200);m.fish.push(f);
 Object.assign(f,{x:200,y:200,size,foodNeeded:5,foodAte:74,hunger:100,bought:0,frame:0,growth:0,turn:0,eat:0,vx:1,vy:0,prevVX:1,coinTicks:0,coinInterval:3000,nativeMouseVisible:true});
 m.alienTimer=10000;
 return {f,b};
}
function meal(m,f,type=0){
 const p=new Food(Math.trunc(f.x)+20,Math.trunc(f.y)+20,0,10,type);
 m.food=[p];m.updateFish(f);assert.ok(p.removed);assert.equal(f.size,4);
}
function host(m){
 let commands=[];const h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const art=(q,name)=>q.kind==='image'&&q.image.mFilePath==='IMAGE_'+name;
const guppy=q=>q.kind==='image'&&/^IMAGE_(SMALL|HUNGRY)(SWIM|TURN|EAT)$/.test(q.image.mFilePath);
function fishOrder(h){
 const c=h.draw(),a=c.findIndex(guppy),b=c.findIndex(q=>art(q,'BREEDER'));
 assert.ok(a>=0&&b>=0);return {front:a>b,crownRow:c[a].src.mY};
}
const hit=m=>m.nativeTankReceiver(245,235)?.ref;
const canonical=b=>[...(b.passive?[b.passive.kind]:[]),...b.bones.slice().reverse().map(p=>p.widgetId),b.active.kind];
function makeBil(m){
 m.breeders[0].x=30;m.breeders[0].y=110;
 m.spawnNativeInvader('bilaterus',420,280);const b=m.aliens.at(-1);b.spawn=0;m.nativeWarps=[];
 return b;
}
function setPartPositions(b){
 for(const p of nativeBilParts(b)){
  const x=340+nativeBilPartId(p)*20;
  Object.assign(p,{x,y:300,frame:0,hitFlash:0});Object.assign(p.native,{ix:x,iy:300,flash:0,turn:0});
 }
}
function paintBil(h,b){
 setPartPositions(b);
 const c=h.draw().filter(q=>art(q,'BILATERUS')&&q.dest.mY===300);
 return [...new Set(c.map(q=>(q.dest.mX-340)/20))];
}
test('actual ordinary meal immediately changes crown art, not physical order or overlapping receiver',()=>{
 const m=make(),{f,b}=prepare(m),h=host(m);
 try{
  assert.equal(hit(m),b);meal(m,f);
  assert.equal(f.nativeCrownPending,true);assert.equal(m.nativeCrownInFront(f),false);
  assert.equal(hit(m),b);assert.equal(m.nativeFishReceiver(245,235),b);
  assert.deepEqual(fishOrder(h),{front:false,crownRow:240});
  m.spawnUnifiedShot(380,240,3);
  assert.equal(f.nativeCrownPending,undefined);assert.equal(hit(m),f);
  assert.deepEqual(fishOrder(h),{front:true,crownRow:240});
 }finally{h.close();}
});
test('actual full Board frame retains pending crown until next full sort; paused frames and Draw do not sort',()=>{
 const m=make(),{f,b}=prepare(m),h=host(m);try{
  m.food=[new Food(220,220,0,10,0)];h.tick();
  assert.equal(f.size,4);assert.equal(f.nativeCrownPending,true);assert.equal(hit(m),b);
  m.setPaused(true);for(let i=0;i<4;i++){h.tick();assert.equal(fishOrder(h).front,false);}
  m.setPaused(false);h.tick();assert.equal(f.nativeCrownPending,undefined);assert.equal(fishOrder(h).front,true);
 }finally{h.close();}
});
test('same Fish::Update coin drop performs a full sort after the crown meal',()=>{
 const m=make(),{f}=prepare(m,3);f.coinTicks=f.coinInterval-1;
 meal(m,f,2);assert.equal(m.coins.length,1);assert.equal(f.nativeCrownPending,undefined);assert.equal(m.nativeCrownInFront(f),true);
});
test('pending crown survives rejected shots and local projectile moves; accepted laser sorts',()=>{
 const m=make(),{f}=prepare(m);
 for(let i=0;i<20;i++)m.spawnUnifiedShot(400+i,240,3);
 meal(m,f);m.spawnNativeMissile(410,260,m.breeders[0],false);
 assert.equal(m.spawnUnifiedShot(430,240,3),undefined);assert.equal(f.nativeCrownPending,true);
 m.spawnUnifiedShot(431,240,0,true);assert.equal(f.nativeCrownPending,undefined);
});
test('previously sorted crown retains its position; newly crowned fish remains in original group',()=>{
 const m=make(),{f,b}=prepare(m);
 const prev=m.spawnOrdinaryGuppy(180,200);prev.size=4;prev.nativeMouseVisible=true;m.fish.push(prev);m.sortNativeDrawOrder();
 meal(m,f);assert.equal(m.nativeCrownInFront(prev),true);assert.equal(m.nativeCrownInFront(f),false);
 assert.equal(hit(m),prev);prev.nativeMouseVisible=false;assert.equal(hit(m),b);
 m.sortNativeDrawOrder();assert.equal(hit(m),f);
});
test('pending crown Web snapshot restores physical order, art and hit priority without inferring by size',()=>{
 const m=make(),{f}=prepare(m);meal(m,f);
 const before=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(before))),h=host(r);
 try{assert.deepEqual(captureRun(r),before);assert.equal(r.fish[0].nativeCrownPending,true);
  assert.equal(hit(r),r.breeders[0]);assert.equal(fishOrder(h).front,false);
  r.spawnUnifiedShot(380,240,3);assert.equal(hit(r),r.fish[0]);assert.equal(fishOrder(h).front,true);
 }finally{h.close();}
});
test('strict checkpoint rejects false/invalid pending marker, noncrown or nonordinary fish, and old-mode flag',()=>{
 const m=make(),{f}=prepare(m);meal(m,f);const s=captureRun(m),id=s.entities.findIndex(q=>q.tag==='Fish'),bid=s.entities.findIndex(q=>q.tag==='Breeder');
 for(const mutate of [
  q=>q.entities[id].state.nativeCrownPending=false,
  q=>q.entities[id].state.nativeCrownPending=1,
  q=>q.entities[id].state.size=2,
  q=>q.entities[bid].state.nativeCrownPending=true,
  q=>q.rng.algorithm='native-mt-tank4-dynamic-draw-experiment'
 ]){const bad=structuredClone(s);mutate(bad);assert.throws(()=>restoreRun(bad),/Invalid live run/);}
});
test('actual scheduled head switch preserves physical parts through Draw, then input-time full sort invokes restack',()=>{
 const m=make(),b=makeBil(m),h=host(m);try{
  const before=b.nativeBilOrder.slice(),old=b.active.kind;b.switchTicks=999;
  m.tickBoardAlien(b);assert.notEqual(b.active.kind,old);assert.deepEqual(b.nativeBilOrder,before);
  assert.deepEqual(paintBil(h,b),before);
  // Invoke the actual model combat input callback, not a direct
  // restack helper. Accepted hit creates type-2 impact.
  const x=b.active.native.ix+40,y=b.active.native.iy+40;
  assert.ok(m.shootNativeBoardBilaterus(b,x,y));
  assert.deepEqual(b.nativeBilOrder,canonical(b));assert.deepEqual(paintBil(h,b),canonical(b));
 }finally{h.close();}
});
test('head switch and targetless fragment creation do not restack; at cap ordinary shot rejected, laser sorts',()=>{
 const m=make(),b=makeBil(m);for(let i=0;i<20;i++)m.spawnUnifiedShot(400+i,240,3);
 const before=b.nativeBilOrder.slice();
 changeNativeBilHead(b,()=>{});m.spawnNativeBilFragment(310,250,3);
 assert.deepEqual(b.nativeBilOrder,before);assert.equal(m.spawnUnifiedShot(430,240,3),undefined);assert.deepEqual(b.nativeBilOrder,before);
 m.spawnUnifiedShot(431,240,0,true);assert.deepEqual(b.nativeBilOrder,canonical(b));
});
test('real first-head death removes only departed identity, preserves surviving order until accepted full sort',()=>{
 const m=make(),b=makeBil(m);for(let i=0;i<20;i++)m.spawnUnifiedShot(400+i,240,3);
 const before=b.nativeBilOrder.slice(),dead=b.active.kind;
 m.dieNativeBoardBilHead(b);
 assert.equal(b.firstHeadDefeated,true);assert.equal(b.passive,null);
 assert.equal(m.nativeBilFragments.length,1);
 assert.deepEqual(b.nativeBilOrder,before.filter(i=>i!==dead));assert.notDeepEqual(b.nativeBilOrder,canonical(b));
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s))),h=host(r);
 try{
  assert.deepEqual(captureRun(r),s);const rb=r.aliens[0];assert.deepEqual(paintBil(h,rb),before.filter(i=>i!==dead));
  r.spawnUnifiedShot(431,240,0,true);assert.deepEqual(paintBil(h,rb),canonical(rb));
 }finally{h.close();}
});
test('full sort restacks both Bilaterus parents independently, preserves their identity sets',()=>{
 const m=make(),a=makeBil(m),b=makeBil(m);
 for(const v of [a,b])changeNativeBilHead(v,()=>{});
 const ids=[a.nativeBilOrder.slice().sort(),b.nativeBilOrder.slice().sort()];
 m.coins.push(m.createBoardCoin(480,240,'gold',20));
 for(const [i,v] of [a,b].entries()){
  assert.deepEqual(v.nativeBilOrder,canonical(v));assert.deepEqual(v.nativeBilOrder.slice().sort(),ids[i]);
 }
});
test('prior Dynamic-Draw keeps immediate crown layer and old external head-sort behavior',()=>{
 const m=make(true),{f}=prepare(m);meal(m,f);
 assert.equal(f.nativeCrownPending,undefined);assert.equal(m.nativeCrownInFront(f),true);
 const b=makeBil(m),before=b.nativeBilOrder.slice();changeNativeBilHead(b,()=>{});
 m.spawnUnifiedShot(380,240,3);assert.deepEqual(b.nativeBilOrder,before);
 assert.equal(captureRun(m).entities.find(q=>q.tag==='Fish').state.nativeCrownPending,undefined);
});
