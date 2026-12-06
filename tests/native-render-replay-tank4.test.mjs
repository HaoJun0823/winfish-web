// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Color,Rect,Image} from 'poplib-web';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources,makeCommandTrace} from '../tools/qa/native-render-command-trace.mjs';
import {makeHeldTraceHost} from '../tools/qa/native-held-level-driver.mjs';
function setup(m=new Tank1Model(makeNativeHeldDrawRandom(101,101),4,[13],4)){
 m.revealBlip();m.drainEvents();m.money=100000;m.nativeEconomy.label=String(m.money);
 m.alienTimer=226;m.nextInvader='destructor-ulysees';
 Object.assign(m,{alienSpawnX:120,alienSpawnY:110,alienSpawnX2:360,alienSpawnY2:155});
 m.nativeInvasion.sonarAt=-1000;
 const paint=makeCommandTrace(),h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:paint.renderer});
 return {...h,m,paint};
}
const sonar=h=>h.events.filter(e=>e.kind==='sound'&&e.name==='SONAR').length;
test('actual AppBase.Step delivers one Draw for zero active updates',()=>{
 const h=setup();try{
  const m=h.m;m.alienTimer=225;
  assert.equal(h.game.Step(0),0);assert.equal(m.tickCount,0);assert.equal(m.nativeSoundTick,0);
  assert.equal(sonar(h),1);assert.equal(m.alienSpawnY,280);
  assert.equal(h.game.Step(0),0);assert.equal(sonar(h),1);
  assert.equal(h.paint.summary().frames,2);
 }finally{h.close();}
});
test('actual Step(28) vs Step(84) delivers one versus three updates before Draw',()=>{
 const a=setup(),b=setup();try{
  assert.equal(a.game.Step(28),1);assert.equal(a.m.alienTimer,225);assert.equal(sonar(a),1);
  assert.equal(b.game.Step(84),3);assert.equal(b.m.alienTimer,223);assert.equal(sonar(b),0);
  assert.equal(a.game.Step(56),2);assert.equal(a.m.alienTimer,223);
  assert.deepEqual(a.m.random.snapshotState(),b.m.random.snapshotState());
  assert.equal(a.m.alienSpawnY,b.m.alienSpawnY);
  assert.equal(a.paint.summary().frames,2);assert.equal(b.paint.summary().frames,1);
 }finally{a.close();b.close();}
});
test('actual Step while paused counts base Widget updates; zero-update redraw does not bypass sound cooldown',()=>{
 const h=setup();try{
  h.m.alienTimer=225;h.m.setPaused(true);
  assert.equal(h.game.Step(0),0);assert.equal(sonar(h),1);
  h.game.Step(0);h.game.Step(0);assert.equal(sonar(h),1);
  assert.equal(h.game.Step(84),3);assert.equal(h.m.tickCount,0);
  assert.equal(h.m.nativeSoundTick,3);assert.equal(sonar(h),2);
  h.game.Step(0);assert.equal(sonar(h),2);
 }finally{h.close();}
});
test('fractional time accumulator and real no-update redraw are separate',()=>{
 const h=setup();try{
  assert.equal(h.game.Step(14),0);assert.equal(h.m.alienTimer,226);
  assert.equal(h.game.Step(14),1);assert.equal(h.m.alienTimer,225);
  assert.equal(sonar(h),1);assert.equal(h.paint.summary().frames,2);
 }finally{h.close();}
});
test('draw-only mutation survives model checkpoint; restored host receives no duplicate sonar at same tick',()=>{
 const a=setup();let b;try{
  a.game.Step(28);const snap=captureRun(a.m);const restored=restoreRun(JSON.parse(JSON.stringify(snap)));
  assert.equal(restored.nativeHostDraw,false);assert.deepEqual(captureRun(restored),snap);
  const paint=makeCommandTrace();b=makePhysicalHost(restored,{resources:makeRenderCommandResources(),renderer:paint.renderer});
  b.game.DrawFrame();assert.equal(sonar(b),0);
  assert.equal(restored.nativeInvasion.sonarAt,a.m.nativeInvasion.sonarAt);
  assert.deepEqual(captureRun(restored),snap);
 }finally{a.close();b?.close();}
});
function hashCommands(change=''){
 const t=makeCommandTrace(),g=new Graphics(640,480),im=new Image(80,80);
 im.mFilePath=change==='image'?'OTHER':'TEST';
 g.SetColorizeImages(true);g.SetColor(new Color(11,22,33,change==='alpha'?254:255));
 g.DrawImageMirror(im,30,40,new Rect(0,0,80,80),change==='mirror');
 g.SetColor(new Color(255,255,255));g.FillRect(1,2,3,4);
 const res=makeRenderCommandResources();g.SetFont(res.GetFontThrow('FONT_TINY'));g.DrawString(change==='text'?'Two':'One',15,25);
 if(change==='order')g.commands.reverse();
 t.renderer.render(g.commands);
 if(change==='boundary')t.renderer.render([]);
 return t.summary();
}
test('command trace includes image identity, alpha, mirror, order, text and frame boundary',()=>{
 const a=hashCommands();assert.deepEqual(hashCommands(),a);assert.equal(a.commands,3);assert.equal(a.counts['qa-text'],1);
 for(const k of ['image','alpha','mirror','order','text','boundary'])assert.notEqual(hashCommands(k).sha256,a.sha256,k);
});
test('fixed input/update/draw stream reproduces all hashes, including zero-update redraws',()=>{
 const make=()=>new Tank1Model(makeNativeHeldDrawRandom(17,17),3,[3,13,16],4);
 const commands=[['d',400,200,1],['r'],['t',2],['r'],['r'],['m',450,220,1],['t',16],['r'],['u',450,220,0],['t',8],['r']];
 function drive(h){
  for(const [op,x,y,b] of commands)if(op==='t')for(let i=0;i<x;i++)h.tick();else if(op==='r')h.draw();else h.input(op,x,y,b);
  return h.finish();
 }
 const a=drive(makeHeldTraceHost(make(),{rendered:true})),b=drive(makeHeldTraceHost(make(),{rendered:true,record:false}));
 assert.deepEqual(a,b);assert.equal(a.draw.draws,5);assert.equal(a.draw.zeroUpdateDraws,2);
});
