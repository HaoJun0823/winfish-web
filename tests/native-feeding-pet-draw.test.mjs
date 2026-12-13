// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food,captureRun,restoreRun} from '../dist/index.js';
import * as R from '../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
import {Image} from 'poplib-web';
const all=Array.from({length:24},(_,i)=>i);
const make=(layer='CrownOrder',pets=[4,13,20],seed=17,order='rtl')=>new Tank1Model(R[`makeNative${layer}Random`](seed,101,order),4,pets,4,0,false,all,4);
const snap=m=>JSON.parse(JSON.stringify(captureRun(m)));
const pos=(p,x,y)=>{Object.assign(p,{x,y,vx:0,vy:0});Object.assign(p.nativeMotion,{xd:x,yd:y,state:0,specialTimer:0});};
function ready(m){
 Object.assign(m.breeders[0],{x:480,y:210,hunger:250,vx:0,vy:0,specialTimer:0});
 pos(m.zorf,205,160);pos(m.brinkley,200,150);m.zorf.foodTicks=64;m.brinkley.fed=2;m.brinkley.chew=0;
 m.alienTimer=10000;
}
function host(m){
 const res=makeRenderCommandResources();
 for(const [id,cw,ch,cols,rows] of [['ZORF',80,80,10,3],['BRINKLEY',80,80,10,2],['MONEY',72,72,10,5],['PEARL',72,72,1,1]]){
  const im=new Image(cw*cols,ch*rows);im.mNumCols=cols;im.mNumRows=rows;im.mFilePath='IMAGE_'+id;res.loaded.set('Image:IMAGE_'+id,im);
 }
 let commands=[];
 const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
const image=(c,name)=>c.kind==='image'&&c.image.mFilePath==='IMAGE_'+name;
const tail=m=>m.nativeDrawTail.map(e=>e.kind==='overlay'?'overlay':e.kind==='slot'?'slot'+e.ref.id:e.kind);
function preview(m){m.alienTimer=226;m.nextInvader='destructor-ulysees';Object.assign(m,{alienSpawnX:120,alienSpawnY:110,alienSpawnX2:360,alienSpawnY2:155});m.nativeInvasion.sonarAt=-1000;}
function addFreshSlot(m,id=1){
 const key={1:'breederUnlocked',2:'foodQualityUnlocked',4:'oscarUnlocked'}[id];
 // A slot may already have been unlocked by Blip. Force only a
 // genuinely new attachment in controlled ordering fixtures.
 assert.equal(m.nativeMenu.some(s=>s.id===id),false);
 m[key]=true;m.unlockBoardSlot(id);
 m.nativeMenu.find(s=>s.id===id).hatch=0;
}
function crown(m){
 const f=m.spawnOrdinaryGuppy(200,200);m.fish.push(f);
 Object.assign(f,{size:4,nativeCrownPending:true,nativeMouseVisible:true,x:200,y:200,hunger:1300,bought:0,frame:0,growth:0,turn:0,eat:0});
 return f;
}
test('Final three layers admit feeding pets, preserve startup streams, and roundtrip checkpoints',()=>{
 for(const seed of [17,2026])for(const order of ['rtl','ltr']){
  const prev=make('Modal',[4,16,20],seed,order);
  for(const layer of ['HeldDraw','DynamicDraw','CrownOrder']){
   const m=make(layer,[4,16,20],seed,order);
   for(const stream of ['seed','global'])assert.deepEqual(m.random.snapshotState()[stream],prev.random.snapshotState()[stream]);
   assert.deepEqual(m.zorf,prev.zorf);assert.deepEqual(m.brinkley,prev.brinkley);assert.deepEqual(m.nativeShadows,prev.nativeShadows);
   assert.deepEqual(snap(restoreRun(snap(m))),snap(m));assert.equal(m.nativeHostDraw,false);
  }
 }
 for(const layer of ['Run','Runtime','Widget'])assert.throws(()=>make(layer),/Native RNG experiment/);
 assert.throws(()=>make('CrownOrder',[21]),/Native RNG experiment/);
});
test('A real host Draw delivers Blip preview only at its actual draw boundary; pet and RNG states are unchanged',()=>{
 for(const layer of ['HeldDraw','DynamicDraw','CrownOrder']){
  const m=make(layer);preview(m);const h=host(m);
  try{
   h.tick();assert.equal(m.alienTimer,225);assert.equal(m.alienSpawnY,110);
   const pet=JSON.stringify([m.zorf,m.brinkley,m.food,m.coins,m.random.snapshotState()]);
   const n=h.events.filter(e=>e.name==='SONAR').length;
   const c=h.draw();assert.equal(c.filter(q=>image(q,'CROSSHAIR')).length,2);
   assert.deepEqual([m.alienSpawnY,m.alienSpawnY2],[280,280]);
   assert.equal(h.events.filter(e=>e.name==='SONAR').length,n+1);
   assert.equal(JSON.stringify([m.zorf,m.brinkley,m.food,m.coins,m.random.snapshotState()]),pet);
   h.draw();assert.equal(h.events.filter(e=>e.name==='SONAR').length,n+1);
   assert.equal(c.filter(q=>image(q,'ZORF')).length,1);assert.equal(c.filter(q=>image(q,'BRINKLEY')).length,1);
  }finally{h.close();}
 }
});
test('Skipping timer225 Draw, masking Board Draw and attaching restored host preserve explicit phase contract',()=>{
 for(const layer of ['HeldDraw','DynamicDraw','CrownOrder']){
  const m=make(layer);preview(m);const h=host(m);
  try{
   h.tick();h.board.mWidgetFlagsMod.mRemoveFlags=4;h.draw();assert.equal(m.alienSpawnY,110);
   const r=restoreRun(snap(m));assert.equal(r.nativeHostDraw,false);
   const rh=host(r);
   try{
    h.tick();rh.tick();assert.equal(r.alienTimer,224);assert.equal(r.alienSpawnY,110);
    h.board.mWidgetFlagsMod.mRemoveFlags=0;h.draw();rh.draw();
    assert.deepEqual(snap(r),snap(m));assert.equal(r.alienSpawnY,280);
    assert.equal(h.events.filter(e=>e.name==='SONAR').length,0);
   }finally{rh.close();}
  }finally{h.close();}
 }
});
test('Zorf accepted drop sorts fresh menu and projectile suffix immediately, without adding extra RNG draws',()=>{
 for(const layer of ['DynamicDraw','CrownOrder']){
  const m=make(layer,[4,20]);ready(m);
  const f=m.breeders[0];m.spawnNativeMissile(300,250,f,false);
  // Startup has the breeder slot only if already unlocked; use a
  // known locked optional slot.
  addFreshSlot(m,4);
  assert.deepEqual(tail(m),['missile','overlay','slot4']);
  const draws=[];m.random.native.seed.trace=d=>draws.push(d.site);
  const global=m.random.native.global.snapshot();
  m.tickZorf(m.zorf);assert.equal(m.food.length,1);assert.equal(m.food[0].age,0);
  assert.deepEqual(tail(m),['overlay']);assert.equal(m.nativeSlotSettled(4),true);
  assert.equal(m.missiles[0].nativeMissile.drawRank,undefined);
  assert.equal(draws.filter(d=>d==='Food::Food/frameDelay').length,1);
  assert.deepEqual(m.random.native.global.snapshot(),global);
 }
});
test('Rejected or deferred Zorf drop does not sort the persistent suffix',()=>{
 for(const why of ['paused','not-ready','invasion']){
  const m=make('CrownOrder',[4,20]);ready(m);
  if(why==='invasion')m.spawnNativeInvader('balrog',80,100);
  m.spawnNativeMissile(300,250,m.breeders[0],false);addFreshSlot(m,4);
  const before=tail(m);
  if(why==='paused')m.setPaused(true);
  if(why==='not-ready')m.zorf.foodTicks=0;
  m.tickZorf(m.zorf);assert.equal(m.food.length,0);
  assert.deepEqual(tail(m),before);assert.equal(m.nativeSlotSettled(4),false);
 }
});
test('Nonreward Brinkley meal removes food but does not sort, reward meal performs canonical sort',()=>{
 for(const count of [1,3]){
  const m=make('CrownOrder',[4,20]);ready(m);m.brinkley.fed=count-1;
  const f=crown(m);
  m.spawnNativeMissile(300,250,m.breeders[0],false);addFreshSlot(m,4);
  // Missile append and slot unlock do not clear a pending crown.
  assert.equal(f.nativeCrownPending,true);
  m.food=[new Food(220,170,0,3)];m.tickBrinkley(m.brinkley);
  assert.equal(m.food.length,0);assert.equal(m.brinkley.fed,count);
  assert.equal(m.coins.length,+(count===3));
  assert.deepEqual(tail(m),count===3?['overlay']:['missile','overlay','slot4']);
  assert.equal(f.nativeCrownPending,count===3?undefined:true);
 }
});
test('Zorf drop publishes pending crown in hit order and actual image command order before next Board update',()=>{
 const m=make('CrownOrder',[4,20]);ready(m);
 const f=crown(m),b=m.breeders[0];Object.assign(b,{x:230,y:200,hunger:250,nativeMouseVisible:true,bought:0,frame:0,growth:0,turn:0,eat:0});
 const h=host(m);
 const order=()=>{const c=h.draw(),i=c.findIndex(q=>q.kind==='image'&&/^IMAGE_(SMALL|HUNGRY)(SWIM|TURN|EAT)$/.test(q.image.mFilePath)),j=c.findIndex(q=>image(q,'BREEDER')||image(q,'HUNGRYBREEDER'));assert.ok(i>=0&&j>=0);return i>j;};
 try{
  assert.equal(m.nativeTankReceiver(245,235).ref,b);assert.equal(order(),false);
  m.tickZorf(m.zorf);assert.equal(m.food.length,1);
  assert.equal(f.nativeCrownPending,undefined);assert.equal(m.nativeTankReceiver(245,235).ref,f);assert.equal(order(),true);
  const copy=restoreRun(snap(m));assert.equal(copy.nativeTankReceiver(245,235).ref,copy.fish[0]);
 }finally{h.close();}
});
test('Reward drawing after actual same-frame feeding update is above both pets and below overlay',()=>{
 for(const layer of ['HeldDraw','DynamicDraw','CrownOrder']){
  const m=make(layer,[4,20]);ready(m);const h=host(m);
  try{
   h.tick();assert.equal(m.brinkley.fed,3);assert.equal(m.food.length,0);assert.equal(m.coins.length,1);assert.equal(m.coins[0].age,1);
   const before=snap(m),c=h.draw();assert.deepEqual(snap(m),before);
   const i=c.findIndex(q=>image(q,'ZORF')),j=c.findIndex(q=>image(q,'BRINKLEY')),k=c.findIndex(q=>image(q,'MONEY')&&q.src.mY===144),o=c.findIndex(q=>image(q,'BUBBLES'));
   assert.ok(i>=0&&j>i&&k>j&&o>k,`order ${i},${j},${k},${o}`);
   for(const name of ['ZORF','BRINKLEY']){const q=c.find(x=>image(x,name));assert.equal(q.src.mWidth,80);assert.equal(q.src.mHeight,80);assert.ok(q.src.mX>=0&&q.src.mX+80<=q.image.mWidth&&q.src.mY>=0&&q.src.mY+80<=q.image.mHeight);}
  }finally{h.close();}
 }
});
test('Actual held feeding stays separate from Zorf food, paused modal clears capture without duplicate reward',()=>{
 const m=make('CrownOrder',[4,20]);ready(m);m.foodLimit=5;const h=host(m);
 try{
  h.send('pointerdown',400,200,1);assert.ok(m.hold.feed);
  h.send('pointermove',450,250,1);h.tick();assert.equal(m.brinkley.fed,3);assert.equal(m.coins.length,1);
  h.game.showTankMenu();const before=JSON.stringify([m.zorf,m.brinkley,m.food,m.coins,m.random.snapshotState()]);
  for(let i=0;i<8;i++){h.tick();h.draw();}
  assert.equal(JSON.stringify([m.zorf,m.brinkley,m.food,m.coins,m.random.snapshotState()]),before);
  h.send('pointerup',450,250,0);h.click(320,220);assert.equal(m.paused,false);assert.equal(m.hold,null);
  h.tick();assert.equal(m.brinkley.fed,3);assert.equal(m.coins.length,1);assert.equal(m.nativePointer.actual,0);
 }finally{h.close();}
});
test('Isolated lower-layer regression fixture: accepted Zorf drop must publish a supplied dynamic draw suffix',()=>{
 const m=make('Modal',[4,20]);ready(m);
 // Explicitly provide a newer projection to a previously admitted
 // mode, solely to isolate the missing sort on the exact parent.
 m.nativeDrawOrder={drawRank:0};addFreshSlot(m,4);
 assert.deepEqual(tail(m),['overlay','slot4']);
 m.tickZorf(m.zorf);assert.equal(m.food.length,1);assert.deepEqual(tail(m),['overlay']);
});

test('Actual same-frame guppy crown meal is published by Zorf drop, not by a nonreward removal or Draw',()=>{
 for(const drop of [false,true]){
  const m=make('CrownOrder',[4,20]);ready(m);
  const f=m.spawnOrdinaryGuppy(200,200);m.fish.push(f);
  Object.assign(f,{x:200,y:200,size:2,foodNeeded:5,foodAte:74,hunger:100,bought:0,frame:0,growth:0,turn:0,eat:0,vx:1,vy:0,prevVX:1,coinTicks:0,coinInterval:3000,nativeMouseVisible:true});
  m.brinkley.chew=10;
  if(!drop)m.zorf.foodTicks=0;
  m.food=[new Food(220,220,0,10,0)];
  const h=host(m);
  try{
   h.tick();assert.equal(f.size,4);assert.equal(m.coins.length,0);
   assert.equal(m.nativeCrownInFront(f),drop);assert.equal(f.nativeCrownPending,drop?undefined:true);
   assert.equal(m.food.length,+drop);if(drop)assert.equal(m.food[0].age,1);
   assert.equal(m.zorf.age,1);assert.equal(m.brinkley.age,1);
   const before=snap(m);h.draw();assert.deepEqual(snap(m),before);
  }finally{h.close();}
 }
});
