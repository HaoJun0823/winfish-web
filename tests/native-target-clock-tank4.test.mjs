// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Image} from 'poplib-web';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom,makeNativeModalRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeCommandResources} from '../tools/qa/native-command-resources.mjs';
const make=(old=false)=>new Tank1Model((old?makeNativeModalRandom:makeNativeHeldDrawRandom)(101,101),4,[],4);
function prepare(m){
 const f=m.breeders[0];Object.assign(f,{x:75,y:180,hunger:1300,bought:0});
 m.alienTimer=10000;return f;
}
function launch(m){
 const f=prepare(m);m.spawnNativeInvader('destructor',430,280);
 const a=m.aliens[0];Object.assign(a,{spawn:0,launchTimer:75,reload:75,worldX:430,worldY:280});
 return f;
}
function host(m,res=makeCommandResources()){
 let commands=[];const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const art=(q,name)=>q.kind==='image'&&q.image.mFilePath==='IMAGE_'+name;
const markers=h=>h.draw().filter(q=>art(q,'CROSSHAIR'));
const phase=(m,f)=>f.nativeCrosshairTimer??0;
test('real Board launch after fish Update: projectile can update on spawn frame while target phase stays zero',()=>{
 const m=make(),f=launch(m),h=host(m);try{
  h.tick();
  assert.equal(m.missiles.length,1);assert.equal(m.missiles[0].target,f);
  assert.equal(m.missiles[0].age,1);assert.equal(m.nativeTargetPhase(f),0);
  for(let i=0;i<3;i++)h.tick();
  assert.equal(m.missiles[0].age,4);assert.equal(m.nativeTargetPhase(f),3);
  const q=markers(h);assert.equal(q.length,1);assert.equal(q[0].src.mX,0);
  h.tick();assert.equal(m.nativeTargetPhase(f),4);assert.equal(markers(h)[0].src.mX,80);
 }finally{h.close();}
});
test('zero-update Draw and paused Widget frames never advance target animation',()=>{
 const m=make(),f=launch(m),h=host(m);try{
  h.tick();h.tick();h.tick();const before=phase(m,f);
  for(let i=0;i<5;i++)markers(h);
  m.setPaused(true);for(let i=0;i<12;i++){h.tick();markers(h);}
  assert.equal(phase(m,f),before);
  m.setPaused(false);h.tick();assert.equal(phase(m,f),before+1);
 }finally{h.close();}
});
test('native detach hides marker but preserves target phase; relock resumes and wraps',()=>{
 const m=make(),f=prepare(m),h=host(m);try{
  const a=m.spawnNativeMissile(400,250,f,false);
  for(let i=0;i<17;i++)m.updateFish(f);
  assert.equal(m.nativeTargetPhase(f),17);
  m.removeNativeMissile(a);assert.equal(m.nativeTargetPhase(f),undefined);
  for(let i=0;i<9;i++)m.updateFish(f);
  assert.equal(phase(m,f),17);assert.equal(markers(h).length,0);
  m.spawnNativeMissile(400,250,f,false);assert.equal(markers(h)[0].src.mX,320);
  m.updateFish(f);m.updateFish(f);assert.equal(phase(m,f),19);
  m.updateFish(f);assert.equal(phase(m,f),0);assert.equal(f.nativeCrosshairTimer,undefined);
  assert.equal(markers(h)[0].src.mX,0);
 }finally{h.close();}
});
test('two fish have independent target clocks and only a live attachment advances a clock',()=>{
 const m=make(),a=prepare(m),b=m.spawnOrdinaryGuppy(200,200);
 b.hunger=1300;m.fish.push(b);
 m.spawnNativeMissile(400,250,a,false);m.updateFish(a);m.updateFish(a);
 m.spawnNativeMissile(410,250,b,true);m.updateFish(b);
 assert.equal(phase(m,a),2);assert.equal(phase(m,b),1);
 m.updateFish(a);assert.equal(phase(m,a),3);assert.equal(phase(m,b),1);
});
test('real input shot reflects EnergyBall without releasing target; targetless fragment never attaches',()=>{
 const m=make(),f=prepare(m),h=host(m);try{
  const q=m.spawnNativeMissile(400,250,f,true);
  q.shield=0;assert.equal(m.nativeInputWorld().missiles()[0].shot(440,290).accepted,true);
  assert.equal(q.reflected,true);assert.equal(m.nativeTargetPhase(f),0);
  m.updateFish(f);assert.equal(phase(m,f),1);
  m.removeNativeMissile(q);m.spawnNativeBilFragment(410,250,4);
  m.updateFish(f);assert.equal(phase(m,f),1);assert.equal(markers(h).length,0);
 }finally{h.close();}
});
test('actual checkpoint preserves detached and attached target clock; restored marker resumes at saved phase',()=>{
 const m=make(),f=launch(m);
 for(let i=0;i<9;i++)m.tick();
 assert.equal(m.nativeTargetPhase(f),8);
 const snap=captureRun(m),a=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(a),snap);assert.equal(a.nativeTargetPhase(a.breeders[0]),8);
 a.removeNativeMissile(a.missiles[0]);
 const detached=captureRun(a),b=restoreRun(JSON.parse(JSON.stringify(detached)));
 assert.equal(b.nativeTargetPhase(b.breeders[0]),undefined);
 assert.equal(b.breeders[0].nativeCrosshairTimer,8);
 b.spawnNativeMissile(420,250,b.breeders[0],true);
 const h=host(b);try{assert.equal(markers(h)[0].src.mX,160);b.updateFish(b.breeders[0]);assert.equal(b.nativeTargetPhase(b.breeders[0]),9);}finally{h.close();}
});
test('pre-clock experimental save with missing field restores phase zero; invalid clocks fail strict validation',()=>{
 const m=make(),f=launch(m);for(let i=0;i<5;i++)m.tick();
 const snap=captureRun(m),id=snap.entities.findIndex(q=>q.tag==='Breeder');
 assert.equal(snap.entities[id].state.nativeCrosshairTimer,4);
 const old=structuredClone(snap);delete old.entities[id].state.nativeCrosshairTimer;
 const restored=restoreRun(old);assert.equal(restored.nativeTargetPhase(restored.breeders[0]),0);
 for(const v of [-1,20,1.5,'1',null]){
  const bad=structuredClone(snap);bad.entities[id].state.nativeCrosshairTimer=v;
  assert.throws(()=>restoreRun(bad),/Invalid live run/);
 }
});
test('prior modal experiment never writes the new field and retains age-based rendering',()=>{
 const m=make(true),f=prepare(m),q=m.spawnNativeMissile(400,250,f,false);
 q.age=12;m.updateFish(f);assert.equal(f.nativeCrosshairTimer,undefined);
 const h=host(m);try{assert.equal(markers(h)[0].src.mX,240);}finally{h.close();}
 const old=captureRun(m),node=old.entities.find(q=>q.tag==='Breeder');
 node.state.nativeCrosshairTimer=1;assert.throws(()=>restoreRun(old),/native crosshair timer/);
});
test('actual Board draws raw 80px missile rectangle on single-column 16-direction strip at published position',()=>{
 const m=make(),f=prepare(m),q=m.spawnNativeMissile(400,250,f,false);
 q.frame=15;q.x=444.8;q.y=240.5;
 const res=makeCommandResources(),im=new Image(1280,80);
 im.mNumCols=1;im.mNumRows=1;res.loaded.set('Image:IMAGE_MISSILE',im);
 const h=host(m,res);try{
  const a=h.draw().filter(q=>art(q,'MISSILE'));assert.equal(a.length,1);
  assert.deepEqual([a[0].src.mX,a[0].src.mY,a[0].src.mWidth,a[0].src.mHeight,a[0].dest.mX,a[0].dest.mY],[1200,0,80,80,400,250]);
 }finally{h.close();}
});
test('actual Board projectile energy layers and Bilaterus fragment mirror cycle match native draw requests',()=>{
 const m=make(),f=prepare(m),q=m.spawnNativeMissile(400,250,f,true);
 q.frame=3;q.reflected=true;
 const bone=m.spawnNativeBilFragment(201,240,3),head1=m.spawnNativeBilFragment(240,240,4),head2=m.spawnNativeBilFragment(290,240,5);
 Object.assign(bone,{frame:9,cycle:2});Object.assign(head1,{frame:8,cycle:2});Object.assign(head2,{frame:7,cycle:3});
 const h=host(m);try{
  const c=h.draw(),energy=c.filter(q=>art(q,'ENERGYBALL')),bil=c.filter(q=>art(q,'BILATERUS'));
  assert.equal(energy.length,2);assert.deepEqual(energy.map(q=>[q.mode,q.color.mRed,q.color.mGreen,q.color.mBlue,q.color.mAlpha]),[[1,175,175,50,255],[1,100,100,255,255]]);
  assert.deepEqual(bil.map(q=>[q.src.mX,q.src.mY,+q.mirror,q.dest.mX,q.dest.mY]),[[720,480,0,201,240],[640,320,1,240,240],[560,80,0,290,240]]);
 }finally{h.close();}
});
