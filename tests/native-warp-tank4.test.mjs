// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeWarpRandom,makeNativeDeadFishRandom} from '../dist/gameplay/NativeRandom.js';
import {initialNativeWarp,tickNativeWarp,nativeWarpDraw,nativeWarpFrame,drawNativeWarpQueue} from '../dist/gameplay/NativeWarp.js';
import {nativeBilParts,nativeBilPartId,restackNativeBilParts,changeNativeBilHead} from '../dist/gameplay/NativeBilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {activeEffects} from '../dist/gameplay/ClassicEffects.js';
import {Graphics} from '../node_modules/poplib-web/dist/graphics.js';
import {Image} from '../node_modules/poplib-web/dist/image.js';
const make=(old=false)=>new Tank1Model((old?makeNativeDeadFishRandom:makeNativeWarpRandom)(101,101),4,[],4);
const spawn=(m,k='bilaterus',x=200,y=200)=>{m.spawnNativeInvader(k,x,y);return m.aliens.at(-1);};
const parts=b=>nativeBilParts(b);
const ids=b=>parts(b).map(nativeBilPartId);
const expected=b=>[...(b.passive?[b.passive.kind]:[]),...b.bones.slice().reverse().map(q=>q.widgetId),b.active.kind];

test('Warp source origin for ordinary, ground and Bilaterus constructors',()=>{
 const m=make();
 for(const [k,x,y,wx,wy] of [['gus',200,150,230,110],['destructor',200,150,230,240],['ulysees',400,180,430,240],['psychosquid',200,150,230,110],['bilaterus',200,150,190,80]]){
  spawn(m,k,x,y);const w=m.nativeWarps.at(-1);assert.deepEqual(w,{x:wx,y:wy,remaining:36});
 }
 assert.equal(activeEffects(m,m.tickCount).warps.length,0);
});
test('actual spawning adds Warp then alien then shadow, with no extra RNG',()=>{
 const m=make(),old=make(true),events=[];
 for(const [name,xs] of [['warp',m.nativeWarps],['alien',m.aliens],['shadow',m.nativeShadows]]){
  const push=xs.push.bind(xs);xs.push=(...v)=>{events.push(name);return push(...v);};
 }
 for(const k of ['gus','bilaterus','destructor']){spawn(m,k);spawn(old,k);}
 assert.deepEqual(events,['warp','alien','shadow','warp','alien','warp','alien','shadow']);
 assert.deepEqual(m.random.snapshotState().seed,old.random.snapshotState().seed);
 assert.deepEqual(m.random.snapshotState().global,old.random.snapshotState().global);
});
test('Warp persists at zero, is removed before final decrement, and never draws negative frame',()=>{
 const m=make(),a=spawn(m,'gus'),w=m.nativeWarps[0];
 assert.equal(nativeWarpFrame(w),-1);assert.deepEqual(nativeWarpDraw(w),[]);
 for(let i=0;i<36;i++){
  m.tickBoardWarp(w);assert.equal(w.remaining,35-i);assert.ok(m.nativeWarps.includes(w));
 }
 assert.equal(nativeWarpFrame(w),17);assert.equal(nativeWarpDraw(w).length,2);
 m.tickBoardWarp(w);assert.equal(w.remaining,-1);assert.ok(!m.nativeWarps.includes(w));
 m.tickBoardWarp(w);assert.equal(w.remaining,-1);
 assert.ok(m.aliens.includes(a));
});
test('Warp pauses without advancing, its constructor/updates consume no random numbers',()=>{
 const m=make(),a=spawn(m,'gus'),w=m.nativeWarps[0],before=m.random.snapshotState();
 m.paused=true;for(let i=0;i<5;i++)m.tickBoardWarp(w);assert.equal(w.remaining,36);
 m.paused=false;for(let i=0;i<37;i++)m.tickBoardWarp(w);
 assert.equal(m.nativeWarps.length,0);assert.deepEqual(m.random.snapshotState(),before);
});
test('Warp is independent of dying alien and remains after combat removal',()=>{
 const m=make(),a=spawn(m,'gus'),w=m.nativeWarps[0];
 m.removeAlien(a);assert.equal(m.aliens.length,0);assert.equal(m.nativeWarps[0],w);
 m.tickBoardWarp(w);assert.equal(w.remaining,35);
});
test('live warp phase is before breeder and alien, no duplicate update after sort',()=>{
 const m=make(),a=spawn(m,'gus'),w=m.nativeWarps[0],f=m.breeders[0];
 m.updateFish=()=>m.nativeShotSchedule.reconcile(true);m.tickBoardAlien=()=>{};
 const visits=[],order=m.tickProjectedWidgets((o,fresh)=>{if(fresh)visits.push(o);});
 assert.ok(visits.indexOf(w)<visits.indexOf(f));assert.ok(visits.indexOf(f)<visits.indexOf(a));
 assert.equal(visits.filter(x=>x===w).length,1);assert.equal(w.remaining,35);assert.ok(order.includes(w));
});
test('ordinary invasion board phase creates both warps and updates them in that same frame',()=>{
 const m=make();m.nextInvader='destructor-ulysees';m.alienTimer=1;
 m.alienSpawnX=200;m.alienSpawnY=120;m.alienSpawnX2=340;m.alienSpawnY2=170;
 m.tick();
 assert.deepEqual(m.nativeWarps.map(w=>[w.x,w.y,w.remaining]),[[230,240,35],[370,240,35]]);
 assert.equal(m.aliens.length,2);
});
test('Bilaterus has eight stable separate parts; parent motion is executed only once',()=>{
 const m=make(),old=make(true),a=spawn(m),b=spawn(old);
 assert.equal(parts(a).length,8);assert.deepEqual(ids(a),expected(a));assert.equal(new Set(ids(a)).size,8);
 m.updateFish=()=>{};old.updateFish=()=>{};m.breeders[0].nativeCanBeEatenDelay=150;old.breeders[0].nativeCanBeEatenDelay=150;
 const strip=q=>JSON.parse(JSON.stringify(q,(k,v)=>['widgetTicks','widgetId','nativeBilOrder'].includes(k)?undefined:v));
 for(let i=0;i<40;i++){m.tickProjectedWidgets();old.tickProjectedWidgets();assert.deepEqual(strip(a),strip(b));assert.ok(parts(a).every(p=>p.widgetTicks===i+1));}
 assert.equal(a.age,40);
});
test('paused separate siblings increment only base counters; parent and Warp motion frozen',()=>{
 const m=make(),a=spawn(m),w=m.nativeWarps[0];
 m.paused=true;m.updateFish=()=>{};m.tickProjectedWidgets();
 assert.equal(a.age,0);assert.equal(a.spawn,15);assert.equal(w.remaining,36);
 assert.ok(parts(a).every(p=>p.widgetTicks===1));
});
test('ChangeHead preserves object identity and physical order until actual restack',()=>{
 const m=make(),a=spawn(m),before=parts(a),oldActive=a.active,oldBones=[...a.bones];
 changeNativeBilHead(a,()=>{});
 assert.notEqual(a.active,oldActive);assert.deepEqual(a.bones,[...oldBones].reverse());assert.deepEqual(parts(a),before);
 assert.notDeepEqual(ids(a),expected(a));
 restackNativeBilParts(a);assert.deepEqual(ids(a),expected(a));assert.equal(new Set(parts(a)).size,8);
});
test('mid-frame head swap retains physical order until explicit same-membership sort',()=>{
 const m=make(),a=spawn(m),c=m.createBoardCoin(300,300,'silver');m.coins.push(c);
 m.updateFish=()=>{};m.tickBoardAlien=()=>changeNativeBilHead(a,()=>{});m.tickBoardCoin=()=>{};
 const before=ids(a);const order=m.tickProjectedWidgets();
 assert.deepEqual(order.filter(q=>q.widgetTicks!==undefined).map(nativeBilPartId),before);
 assert.deepEqual(ids(a),before);
 m.tickBoardCoin=()=>m.nativeShotSchedule.reconcile(true);
 const next=m.tickProjectedWidgets();assert.deepEqual(next.filter(q=>q.widgetTicks!==undefined).map(nativeBilPartId),expected(a));
 assert.ok(parts(a).every(q=>q.widgetTicks===2));
});
test('actual first-head death removes one independent widget, final death removes all',()=>{
 const m=make(),a=spawn(m),dead=a.active,oldParts=parts(a);
 a.active.health=0;a.health=0;m.dieNativeBoardBilHead(a);
 assert.equal(a.passive,null);assert.equal(parts(a).length,7);assert.ok(!parts(a).includes(dead));
 m.updateFish=()=>{};m.tickBoardAlien=()=>{};
 const first=m.tickProjectedWidgets();assert.ok(!first.includes(dead));assert.ok(parts(a).every(q=>q.widgetTicks===1));
 a.active.health=0;a.health=0;m.dieNativeBoardBilHead(a);
 const final=m.tickProjectedWidgets();assert.equal(m.aliens.length,0);assert.ok(oldParts.every(q=>!final.includes(q)));
 assert.ok(m.nativeWarps.length>0);
});
test('real damage during parent callback removes dead head before sibling visitation',()=>{
 const m=make(),a=spawn(m);const dead=a.active;m.updateFish=()=>{};
 m.tickBoardAlien=()=>{if(a.passive){a.active.health=0;a.health=0;m.dieNativeBoardBilHead(a);}};
 const order=m.tickProjectedWidgets();assert.equal(dead.widgetTicks,0);assert.ok(!order.includes(dead));
 assert.equal(parts(a).length,7);assert.ok(parts(a).every(q=>q.widgetTicks===1));
});
test('Warp and all Bilaterus widget identities/order/counters survive snapshot round trip',()=>{
 const m=make(),a=spawn(m);m.updateFish=()=>{};
 m.tickProjectedWidgets();changeNativeBilHead(a,()=>{});const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(r),s);assert.deepEqual(ids(r.aliens[0]),ids(a));assert.deepEqual(r.nativeWarps,m.nativeWarps);
 const q=r.aliens[0];assert.deepEqual(q.bones.map(b=>b.widgetId),a.bones.map(b=>b.widgetId));
 // Restore actual update callbacks on both, and compare continued real ticks.
 delete m.updateFish;for(let i=0;i<40;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
});
test('snapshot rejects missing/duplicate parts, wrong mode, malformed warp counters and ids',()=>{
 const m=make();spawn(m);const s=captureRun(m);
 const bil=v=>v.entities.find(e=>e.tag==='Bilaterus').state;
 for(const change of [
  v=>delete v.state.nativeWarps,v=>v.state.nativeWarps[0].remaining=-1,
  v=>v.state.nativeWarps[0].remaining=37,v=>v.state.nativeWarps[0].x=.5,
  v=>bil(v).nativeBilOrder.pop(),v=>bil(v).nativeBilOrder[0]=bil(v).nativeBilOrder[1],
  v=>bil(v).bones[0].widgetId=bil(v).bones[1].widgetId,
  v=>delete bil(v).active.widgetTicks,v=>bil(v).active.widgetTicks=-1,
  v=>v.rng.algorithm='native-mt-tank4-deadfish-experiment'
 ]){const b=JSON.parse(JSON.stringify(s));change(b);assert.throws(()=>restoreRun(b));}
});
test('old DeadFish mode still uses cosmetic effects and does not serialize new part fields',()=>{
 const m=make(true),a=spawn(m);
 assert.equal(m.nativeWarps,undefined);assert.equal(a.nativeBilOrder,undefined);
 assert.equal(a.active.widgetTicks,undefined);assert.equal(activeEffects(m,m.tickCount).warps.length,1);
 const s=captureRun(m);assert.deepEqual(captureRun(restoreRun(s)),s);
});
test('actual PopLib Graphics renders Warp layers in order, including remaining-zero frame17',()=>{
 const m=make();spawn(m,'gus');spawn(m,'bilaterus');
 m.nativeWarps[0].remaining=0;m.nativeWarps[1].remaining=35;
 const assets=new Map(),im=name=>{
  if(!assets.has(name)){const i=new Image(1800,220);i.mNumCols=18;i.mNumRows=1;assets.set(name,i);}return assets.get(name);
 };
 const g=new Graphics(640,480);g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);
 drawNativeWarpQueue(g,m.nativeWarps,im,Graphics.DRAWMODE_NORMAL,Graphics.DRAWMODE_ADDITIVE);
 assert.equal(g.commands.length,4);assert.deepEqual(g.commands.map(c=>c.mode),[0,1,0,1]);
 assert.deepEqual(g.commands.map(c=>c.image),[im('WARPHOLE'),im('WARPGLOW'),im('WARPHOLE'),im('WARPGLOW')]);
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_ADDITIVE);
});
