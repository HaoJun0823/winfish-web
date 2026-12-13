// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Oscar,Ultra} from '../dist/gameplay/Tank1Model.js';
import {makeNativeDeadFishRandom,makeNativeShotRandom} from '../dist/gameplay/NativeRandom.js';
import {initialCorpse,tickNativeCorpse,tickNativeShadow,nativeShadowDraw,nativeCorpseDraw} from '../dist/gameplay/NativeDeadFish.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(pets=[],old=false)=>{const m=new Tank1Model((old?makeNativeShotRandom:makeNativeDeadFishRandom)(101,101),4,pets,4);m.money=200;return m;};
const baby=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const shadow=(m,f)=>m.nativeShadows.find(s=>s.id===f.nativeShadowId);
test('startup creates real pet and breeder shadows using exactly prior startup random state',()=>{
 for(const pets of [[],[3,13,16],[3,13,17],[13,16,17]]){
  const m=make(pets),o=make(pets,true);
  assert.deepEqual(m.random.snapshotState().seed,o.random.snapshotState().seed);
  assert.deepEqual(m.random.snapshotState().global,o.random.snapshotState().global);
  assert.equal(m.nativeShadows.length,pets.length+1);
  assert.deepEqual(m.nativeShadows.map(s=>s.size),[...pets.map(id=>id===16?2:0),0]);
  assert.ok(m.nativeShadows.every(s=>s.x===-200&&s.y>=410&&s.y<=414&&s.opacity===1));
  assert.equal(o.nativeShadows,undefined);assert.equal(o.breeders[0].nativeShadowId,undefined);
 }
});
test('shadow cap is 40, rejected and duplicate creation consume no RNG',()=>{
 const m=make();for(let i=0;i<39;i++)baby(m,100+i,200);
 assert.equal(m.nativeShadows.length,40);
 const extra=baby(m);assert.equal(extra.nativeShadowId,undefined);
 const seen=[];m.random.native.seed.trace=d=>seen.push(d.raw);
 m.makeNativeShadow(extra,0);m.makeNativeShadow(m.fish[0],0);
 assert.equal(seen.length,0);assert.equal(m.nativeShadows.length,40);
 const f=m.fish[0];m.nativeRemoveFish(f);assert.equal(m.nativeShadows.length,39);
 m.makeNativeShadow(extra,0);assert.equal(seen.length,1);assert.equal(m.nativeShadows.length,40);
});
test('death transfers existing shadow identity and insertion order without RNG',()=>{
 const m=make(),f=baby(m);f.x=200.75;f.y=100.9;f.vx=-2;f.vy=-.5;f.speedMod=1.6;f.size=4;
 const s=shadow(m,f),i=m.nativeShadows.indexOf(s),before=m.random.snapshotState();
 m.nativeRemoveFish(f,true);
 const d=m.deadFish.at(-1);
 assert.equal(d.nativeShadowId,s.id);assert.equal(f.nativeShadowId,undefined);assert.equal(m.nativeShadowOwner(s),d);
 assert.equal(m.nativeShadows[i],s);assert.deepEqual(m.random.snapshotState(),before);
 assert.deepEqual([d.x,d.y,d.mirror,d.nativeCorpse.type,d.nativeCorpse.vx,d.nativeCorpse.vy,d.remaining],[200,100,false,4,-2,-2.5,125]);
 assert.deepEqual(m.nativeDeathCounts,{guppy:1,oscar:0,ultra:0});
});
test('death without a shadow does not allocate one after a slot frees',()=>{
 const m=make();for(let i=0;i<39;i++)baby(m);
 const f=baby(m);m.nativeRemoveFish(m.fish[0]);
 m.nativeRemoveFish(f,true);
 assert.equal(m.nativeShadows.length,39);assert.equal(m.deadFish.at(-1).nativeShadowId,undefined);
});
test('death retains cap slot until corpse removal, unlike predation',()=>{
 const m=make();for(let i=0;i<39;i++)baby(m);
 const f=m.fish[0];m.nativeRemoveFish(f,true);const d=m.deadFish.at(-1);
 assert.equal(m.nativeShadows.length,40);assert.equal(baby(m).nativeShadowId,undefined);
 d.remaining=0;m.tickBoardDead(d);
 assert.equal(m.nativeShadows.length,39);assert.equal(m.deadFish.includes(d),false);
 assert.ok(baby(m).nativeShadowId!==undefined);
});
test('corpse constructor exact x and vy thresholds, no forced initial vertical velocity',()=>{
 for(const [x,vy,expected] of [[114,-.5,-1.5],[115,-.5,-2.5],[200,-3,-5],[200,-3.1,-4.1],[200,3,1]]){
  const n=initialCorpse(x,200,2,vy,1.6,0);assert.equal(n.vy,expected);
 }
});
test('high corpse remains after 125 updates while timer waits at 105',()=>{
 const m=make(),f=baby(m,200,95);f.vx=0;f.vy=-.5;f.speedMod=2;
 m.nativeRemoveFish(f,true);const d=m.deadFish[0];
 for(let i=0;i<125;i++)m.tickBoardDead(d);
 assert.equal(d.age,125);assert.equal(d.remaining,105);assert.ok(d.y<370);assert.ok(m.deadFish.includes(d));
 for(let i=0;i<1000&&m.deadFish.includes(d);i++)m.tickBoardDead(d);
 assert.ok(!m.deadFish.includes(d));assert.equal(m.nativeShadows.length,1);
});
test('floor thresholds strictly greater, matching species floor clamps',()=>{
 for(const [type,threshold,floor] of [[0,370,380],[6,300,310],[8,365,370],[9,365,370]]){
  const d={x:200,y:threshold,age:20,remaining:105,nativeCorpse:initialCorpse(200,threshold,0,3,1,type)};
  tickNativeCorpse(d,false,()=>{},()=>{},()=>{});assert.equal(d.remaining,105);
  tickNativeCorpse(d,false,()=>{},()=>{},()=>{});assert.equal(d.remaining,104);
  for(let i=0;i<20;i++)tickNativeCorpse(d,false,()=>{},()=>{},()=>{});
  assert.equal(d.y,floor);
 }
});
test('corpse fades only below 105 and pauses without advancing any field',()=>{
 const m=make(),f=baby(m,200,380);m.nativeRemoveFish(f,true);const d=m.deadFish[0],s=shadow(m,d);
 d.remaining=105;m.tickBoardDead(d);assert.equal(d.nativeCorpse.opacity,1);assert.equal(d.remaining,104);
 m.tickBoardDead(d);assert.equal(d.nativeCorpse.opacity,.98);assert.equal(s.opacity,.98);
 m.paused=true;const before=structuredClone(d),sb=structuredClone(s);m.tickBoardDead(d);assert.deepEqual(d,before);assert.deepEqual(s,sb);
});
test('actual Oscar and Ultra purchased shadow sizes and dead object type mapping',()=>{
 const m=make();m.money=200000;m.oscarUnlocked=m.ultraUnlocked=true;
 assert.ok(m.buyOscar());assert.ok(m.buyUltra());const o=m.oscars[0],u=m.ultras[0];
 assert.equal(shadow(m,o).size,0);assert.equal(shadow(m,u).size,2);
 m.nativeRemoveFish(o,true);m.nativeRemoveFish(u,true);
 assert.deepEqual(m.deadFish.map(d=>d.nativeCorpse.type),[5,6]);
 assert.deepEqual(m.nativeDeathCounts,{guppy:0,oscar:1,ultra:1});
 assert.equal(shadow(m,m.deadFish[1]).size,2);
});
test('ordinary alien gets size2 shadow and removal releases it, Bilaterus gets no shadow',()=>{
 const m=make();m.spawnNativeInvader('balrog',200,200);const a=m.aliens[0];
 assert.equal(shadow(m,a).size,2);assert.equal(m.nativeShadows.length,2);
 m.removeAlien(a);assert.equal(m.nativeShadows.length,1);assert.equal(a.nativeShadowId,undefined);
 m.spawnNativeInvader('bilaterus',200,200);assert.equal(m.aliens[0].nativeShadowId,undefined);assert.equal(m.nativeShadows.length,1);
});
test('shadow samples prior Widget location before fish movement in actual schedule',()=>{
 const m=make(),f=m.breeders[0];f.x=200;f.y=180;const s=shadow(m,f);
 m.updateFish=q=>{q.x+=12;q.y+=20;};
 m.tickProjectedWidgets();assert.deepEqual([s.x,s.shade],[200,65]);assert.equal(f.x,212);
 m.tickProjectedWidgets();assert.deepEqual([s.x,s.shade],[212,75]);
});
test('actual same-frame death reconciliation retains the one shadow, creates a corpse',()=>{
 const m=make(),f=baby(m);const s=shadow(m,f);
 m.updateFish=q=>{if(q===f)m.nativeRemoveFish(q,true);};
 m.tickProjectedWidgets();
 assert.equal(m.deadFish.length,1);const d=m.deadFish[0];assert.equal(m.nativeShadowOwner(s),d);assert.equal(shadow(m,d),s);
 assert.equal(m.nativeShadows.length,2);assert.equal(m.nativeShotSchedule,undefined);
});
test('shadow alpha applies corpse fade only to type2, and fixed ground shadow retains random Y',()=>{
 const owner={x:200,y:200},s={id:1,x:-200,y:413,size:1,shade:0,opacity:.2};
 tickNativeShadow(s,owner);assert.deepEqual([s.x,s.y,s.shade],[200,413,75]);
 assert.equal(nativeShadowDraw(s,owner,80,40).alpha,75);
 s.size=0;tickNativeShadow(s,owner);assert.equal(s.y,402);assert.equal(nativeShadowDraw(s,owner,80,40).alpha,75);
 s.size=2;tickNativeShadow(s,owner);assert.equal(s.x,240);assert.equal(nativeShadowDraw(s,owner,80,40).alpha,30);
});
test('corpse draw uses native rows, frame, sinking offset and initial large-fish tint',()=>{
 const m=make(),f=baby(m,200,200);f.size=4;m.nativeRemoveFish(f,true);const d=m.deadFish[0];
 assert.deepEqual([nativeCorpseDraw(d).art,nativeCorpseDraw(d).row],['SMALLDIE',3]);
 d.remaining=80;d.nativeCorpse.frame=6;assert.equal(nativeCorpseDraw(d).y,205);
 const u={x:100,y:200,age:0,mirror:true,remaining:125,nativeCorpse:initialCorpse(100,200,0,-.5,1,6)};
 assert.deepEqual(nativeCorpseDraw(u).rgba,[250,215,95,255]);assert.equal(nativeCorpseDraw(u).size,160);
});
test('snapshot restores exact ownership, lifetime beyond125 and rejects malformed graphs',()=>{
 const m=make([3,13,16]);const f=baby(m);m.nativeRemoveFish(f,true);m.deadFish[0].age=200;m.deadFish[0].remaining=105;
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(r),s);assert.equal(r.nativeShadowOwner(shadow(r,r.deadFish[0])),r.deadFish[0]);
 for(let i=0;i<25;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 for(const change of [
  v=>delete v.state.nativeShadows,v=>delete v.state.nativeDeathCounts,
  v=>v.state.nativeShadows.push({...v.state.nativeShadows[0]}),
  v=>v.state.nativeShadows[0].id=40,v=>v.state.nativeShadows[0].opacity=2,
  v=>v.state.deadFish[0].nativeCorpse.type=6,v=>v.state.deadFish[0].remaining=126,
  v=>v.state.deadFish[0].nativeCorpse.heal=1,v=>v.state.deadFish[0].nativeCorpse.floating=true,
  v=>delete v.state.deadFish[0].nativeCorpse,
  v=>v.rng.algorithm='native-mt-tank4-shot-experiment'
 ]){const bad=JSON.parse(JSON.stringify(s));change(bad);assert.throws(()=>restoreRun(bad));}
});
test('older Shot mode retains old corpse and shadow RNG behavior',()=>{
 const m=make([],true),f=baby(m);m.nativeRemoveFish(f,true);
 assert.equal(m.nativeShadows,undefined);assert.equal(m.deadFish[0].nativeCorpse,undefined);
 assert.equal(m.nativeDeathCounts,undefined);assert.deepEqual(captureRun(restoreRun(captureRun(m))),captureRun(m));
});
