// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {HomingMissile} from '../dist/gameplay/Destructor.js';
import {makeNativeHeldDrawRandom,makeNativeModalRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
const make=(old=false)=>new Tank1Model((old?makeNativeModalRandom:makeNativeHeldDrawRandom)(101,101),4,[3,13,16],4);
function host(m,settled=true){
 m.revealBlip();m.alienTimer=10000;
 for(const s of m.nativeMenu){s.hatch=0;s.widgetUpdates=settled?2:0;}
 let commands=[];const h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const art=(q,name)=>q.kind==='image'&&q.image.mFilePath==='IMAGE_'+name;
function place(f,x,y,hunger=700){
 Object.assign(f,{x,y,vx:.2,prevVX:-1,turn:0,eat:0,growth:0,frame:0,hunger,hungerFade:0,timesFed:12});
}
test('actual settled ShopButton is painted before overlapping breeder, exactly once',()=>{
 const m=make();place(m.breeders[0],210,30);
 const h=host(m);try{
  const c=h.draw(),slot=c.findIndex(q=>art(q,'MENUBUTTONREFLECTION')&&q.dest.mX===217),fish=c.findIndex(q=>art(q,'BREEDER')&&q.dest.mX===210);
  assert.ok(slot>=0&&fish>slot);assert.equal(c.filter(q=>art(q,'MENUBUTTONREFLECTION')&&q.dest.mX===217).length,1);
  assert.equal(h.wm.GetWidgetAt(240,61),h.board);
 }finally{h.close();}
});
test('actual fresh shop slot draws after foreground until the next active sort',()=>{
 const m=make();place(m.breeders[0],210,30);
 const h=host(m,false);try{
  const order=()=>{const c=h.draw();return [c.findIndex(q=>art(q,'MENUBUTTONREFLECTION')&&q.dest.mX===217),c.findIndex(q=>art(q,'BREEDER'))];};
  const [s,f]=order();assert.ok(s>f&&f>=0);
  h.tick();place(m.breeders[0],210,30);const [s2,f2]=order();assert.ok(s2>=0&&f2>s2);
 }finally{h.close();}
});
test('Blip hunger icon follows individual fish and lifetime feed count cannot hide it',()=>{
 const m=make();m.fish=[m.spawnOrdinaryGuppy(180,220),m.spawnOrdinaryGuppy(180,220)];
 const [a,b]=m.fish;place(a,180,220,499);place(b,180,220,700);place(m.breeders[0],250,200,499);
 const h=host(m);try{
  const c=h.draw(),first=c.findIndex(q=>art(q,'SMALLSWIM')&&q.dest.mX===180),second=c.findIndex((q,i)=>i>first&&art(q,'SMALLSWIM')&&q.dest.mX===180);
  assert.ok(first>=0&&second>first+1);
  assert.ok(art(c[first+1],'MISCITEMS'));assert.equal(c[first+1].dest.mY,215);
  assert.equal(c[first].mirror,false);
  const breeder=c.findIndex(q=>art(q,'BREEDER')&&q.dest.mX===250);assert.ok(art(c[breeder+1],'MISCITEMS'));
  assert.equal(c[breeder+1].dest.mY,200);
 }finally{h.close();}
});
test('ordinary alien special row uses actual vx, not stale previous direction',()=>{
 const m=make();m.spawnNativeInvader('psychosquid',200,220);
 const a=m.aliens[0];Object.assign(a,{spawn:0,transition:5,turn:4,vx:-1,prev:1,frame:2,healing:true,hitFlash:8});
 const h=host(m);try{
  const c=h.draw().filter(q=>art(q,'PSYCHOSQUID'));assert.equal(c.length,1);
  assert.deepEqual([c[0].src.mX,c[0].src.mY,c[0].mirror,c[0].mode],[320,640,false,0]);
 }finally{h.close();}
});
test('Amp discharge glow depends on aliens, not a lone missile',()=>{
 const m=make();const a=m.amp;
 Object.assign(a,{chargeTicks:-10,clicks:2,pulse:.25,turn:0,vx:1,prev:1});
 m.missiles=[new HomingMissile(300,200,m.breeders[0])];
 const h=host(m);try{
  let c=h.draw().filter(q=>art(q,'AMPCHARGE'));assert.equal(c.length,1);
  assert.deepEqual([c[0].mode,c[0].color.mGreen,c[0].color.mBlue,c[0].color.mAlpha],[1,255,200,127]);
  m.spawnNativeInvader('gus',320,210);c=h.draw().filter(q=>art(q,'AMPCHARGE'));assert.equal(c.length,0);
 }finally{h.close();}
});
test('render-only changes do not enter save state or consume RNG',()=>{
 const m=make();place(m.breeders[0],210,30,499);
 const h=host(m);try{
  // Valid runtime counters for the checkpoint, rather than synthetic
  // slot counters ahead of the Board clock.
  m.nativeBoardClock.updateTick=2;
  const before=captureRun(m),rng=m.random.snapshotState();
  h.draw();h.draw();
  assert.deepEqual(m.random.snapshotState(),rng);assert.deepEqual(captureRun(m),before);
 }finally{h.close();}
});
test('old Modal mode retains old draw path and old feed-marker gating',()=>{
 const m=make(true);place(m.breeders[0],210,30,499);
 const h=host(m);try{
  const c=h.draw(),s=c.findIndex(q=>art(q,'MENUBUTTONREFLECTION')&&q.dest.mX===217),f=c.findIndex(q=>art(q,'BREEDER')&&q.dest.mX===210);
  assert.ok(s>f&&f>=0);assert.equal(c[f].mirror,true);
  assert.equal(c.filter(q=>art(q,'MISCITEMS')&&q.dest.mX===210).length,0);
 }finally{h.close();}
});
