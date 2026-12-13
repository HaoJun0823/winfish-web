// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Zorf,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {initialPetMotion} from '../dist/gameplay/NativeFishTypePet.js';
import {Image} from 'poplib-web';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const model=(pets=[4])=>new Tank1Model(makeRunRandom(2026),3,pets,4,0,false,Array.from({length:24},(_,i)=>i),4);
const tick=(z,r=()=>1,hungry=false,battle=false,drop=()=>{},morphed=false)=>z.tick(r,hungry,battle,drop,{brinkley:false,morphed});
function fixture(x=200.9,y=150.8,state=0,fields={}){
 const z=new Zorf(Math.trunc(x),Math.trunc(y));
 z.nativeMotion=initialPetMotion(x,y,state);Object.assign(z,fields);return z;
}
test('Zorf neutral bridge preserves continuous origin, consumes no migration RNG, publishes integers',()=>{
 const z=new Zorf(200.9,150.8);Object.assign(z,{vx:1.5,vy:-1.5,foodTicks:64});
 const calls=[];
 tick(z,n=>{calls.push(n);return 0;},true,false,(...p)=>calls.push(p));
 assert.deepEqual(calls,[[215,160,1]]);
 assert.equal(z.foodTicks,-10);
 close(z.nativeMotion.xd,200.9+1/3);
 close(z.nativeMotion.yd,150.8-.25/3+.75/3+.5/3);
 assert.deepEqual([z.x,z.y,z.vx,z.vy,z.nativeMotion.specialTimer,z.nativeMotion.stateTimer],
   [201,151,1,.5,1,1]);
});
test('Zorf movement uses 40-tick steering and 21-tick RNG cadence in source order',()=>{
 const z=fixture(200.9,150.8,1,{vx:0,foodTicks:64});
 Object.assign(z.nativeMotion,{specialTimer:40,stateTimer:20});
 const calls=[];
 tick(z,n=>{calls.push(n);return n===10?0:7;},true,false,(...a)=>calls.push(a));
 assert.deepEqual(calls,[10,9,[215,160,1]]);
 assert.equal(z.nativeMotion.state,8);
 assert.deepEqual([z.nativeMotion.specialTimer,z.nativeMotion.stateTimer],[1,0]);
 assert.equal(z.vx,1);assert.equal(z.vy,-.5);
 close(z.nativeMotion.xd,200.9+1/3);
 close(z.nativeMotion.yd,150.8-.5/3+.75/3-.5/3);
});
test('Ordinary states 0-4 use velocity adjustments rather than frame-40 wandering',()=>{
 for(const [state,vx,vy,nextVx,nextVy,dy] of [
  [0,2,1,1.5,.5,.25/3],
  [1,-1,2,0,-.5,0],
  [2,1,2,0,-.5,0],
  [3,1,1,0,2,3/3],
  [4,-1,1,0,2,3/3]
 ]){
  const z=fixture(200.25,180.5,state,{vx,vy});
  tick(z);assert.equal(z.vx,nextVx,`state ${state}`);assert.equal(z.vy,nextVy);
  close(z.nativeMotion.xd,200.25+nextVx/3);close(z.nativeMotion.yd,180.5+dy);
 }
});
test('Wide swimming state reverses only at strict horizontal thresholds',()=>{
 for(const [x,d,v,nextV,nextD] of [[250,1,1,2,1],[250.01,1,1,0,-1],[175,-1,-1,-2,-1],[174.99,-1,-1,0,1]]){
  const z=fixture(x,160,5,{vx:v});z.nativeMotion.direction=d;
  tick(z);assert.deepEqual([z.vx,z.nativeMotion.direction],[nextV,nextD]);
 }
});
test('Zorf clamps before integration and applies asymmetric signed correction',()=>{
 const z=fixture(539.9,269.99,3,{vx:3,vy:3});z.nativeMotion.specialTimer=0;
 tick(z);assert.equal(z.nativeMotion.state,0);assert.equal(z.vx,2.9);
 close(z.nativeMotion.xd,539.9+2.9/3);close(z.nativeMotion.yd,271);
 assert.equal(z.y,271);
 for(const vx of [-2,2]){
  const a=fixture(200,180,3,{vx,vy:0});a.nativeMotion.specialTimer=0;
  tick(a);close(a.nativeMotion.yd,180+(vx===2?.5/3:0));
 }
});
test('Presto Zorf above its ceiling changes to state 2 instead of ordinary clamp',()=>{
 const normal=fixture(200,300,0),morphed=fixture(200,300,0);
 tick(normal);tick(morphed,()=>1,false,false,()=>{},true);
 assert.ok(normal.nativeMotion.yd<271);
 assert.equal(morphed.nativeMotion.state,2);assert.ok(morphed.nativeMotion.yd>299);
 const m=model([19]);assert.equal(m.morphPresto(4),true);
 Object.assign(m.prestoForm,{x:200,y:300});
 m.tick();assert.equal(m.prestoForm.nativeMotion.state,2);
});
test('Zorf swim rate ignores vxAbs and resets counter after the final feeding frame',()=>{
 const z=fixture(200,180,3,{vx:3,vy:1,foodTicks:-2});
 Object.assign(z.nativeMotion,{specialTimer:0,swim:6,vxAbs:5});
 tick(z);assert.equal(z.foodTicks,-1);assert.equal(z.frame,3);assert.equal(z.nativeMotion.swim,10);
 tick(z);assert.equal(z.foodTicks,0);assert.equal(z.frame,5);assert.equal(z.nativeMotion.swim,11);
});
test('Battle still advances movement but freezes feeding and preserves turn precedence',()=>{
 const z=fixture(200,180,2,{vx:1,prev:1,foodTicks:-5});
 z.nativeMotion.specialTimer=40;
 // First steering goes to zero, then explicitly reverse for the next tick.
 tick(z,()=>1,true,true);assert.equal(z.foodTicks,-5);
 z.vx=-1;tick(z,()=>1,true,true);
 assert.equal(z.foodTicks,-5);assert.equal(z.turn,19);assert.equal(z.frame,0);
 assert.equal(z.nativeMotion.swim,1);
});
test('Actual Board draws all ten feeding cells, turning takes precedence, and draw does not mutate state',()=>{
 const m=model(),p=m.zorf,res=makeRenderCommandResources();
 const image=new Image(800,240);image.mFilePath='IMAGE_ZORF';image.mNumCols=10;image.mNumRows=3;
 res.loaded.set('Image:IMAGE_ZORF',image);
 let commands=[];
 const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 try{
  Object.assign(p,{x:200.9,y:150.8,frame:7,turn:0,prev:1});
  const draw=()=>{
   const before=snap(m);h.game.DrawFrame();assert.deepEqual(snap(m),before);
   const c=commands.find(c=>c.kind==='image'&&c.image===image);assert.ok(c);
   assert.deepEqual([c.dest.mX,c.dest.mY,c.dest.mWidth,c.dest.mHeight],[200,150,80,80]);
   return [c.src.mX,c.src.mY,c.mirror];
  };
  for(let t=-10;t<0;t++){p.foodTicks=t;assert.deepEqual(draw(),[(t+10)*80,160,true]);}
  p.foodTicks=0;assert.deepEqual(draw(),[560,0,true]);
  p.foodTicks=-7;p.turn=-3;assert.deepEqual(draw(),[560,80,false]);
  p.foodTicks=-11;p.turn=0;assert.deepEqual(draw(),[560,0,true]);
  p.foodTicks=-.5;assert.deepEqual(draw(),[560,0,true]);
 }finally{h.close();}
});
test('Zorf motion survives checkpoint and legacy missing state adopts deterministic bridge',()=>{
 const m=model();m.alienTimer=100000;m.breeders[0].hunger=900;
 for(let i=0;i<50;i++)m.tick();
 const stored=snap(m),copy=restoreRun(stored);
 assert.deepEqual(copy.zorf.nativeMotion,m.zorf.nativeMotion);assert.ok(copy.zorf.nativeMotion);
 for(let i=0;i<120;i++){m.tick();copy.tick();assert.deepEqual(snap(copy),snap(m));}
 const legacy=snap(m);delete legacy.entities.find(e=>e.tag==='Zorf').state.nativeMotion;
 const a=restoreRun(legacy),b=restoreRun(legacy);
 assert.equal(a.zorf.nativeMotion,undefined);
 a.tick();b.tick();assert.ok(a.zorf.nativeMotion);assert.deepEqual(snap(a),snap(b));
});
test('Snapshot rejects inconsistent Zorf motion instead of silently changing published position',()=>{
 const m=model();m.tick();const original=snap(m);
 assert.ok(original.entities.find(e=>e.tag==='Zorf').state.nativeMotion);
 for(const [field,value] of [['state',10],['stateTimer',21],['swim',20],['direction',0],['xd',9999]]){
  const s=JSON.parse(JSON.stringify(original));s.entities.find(e=>e.tag==='Zorf').state.nativeMotion[field]=value;
  assert.throws(()=>restoreRun(s),/Zorf motion/);
 }
});
test('Legacy direct Zorf path remains independent for boss mode',()=>{
 const z=new Zorf(200.9,150.8),drops=[];z.foodTicks=64;
 z.tick(()=>1,true,false,(...a)=>drops.push(a));
 assert.equal(z.nativeMotion,undefined);assert.equal(z.foodTicks,-10);
 close(z.x,200.9+.5/3);close(z.y,150.8-.5/3);
 assert.deepEqual(drops,[[z.x+15,z.y+10,1]]);
});
