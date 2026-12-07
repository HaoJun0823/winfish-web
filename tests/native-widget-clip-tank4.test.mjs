// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Image} from 'poplib-web';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom,makeNativeDynamicDrawRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {initialCorpse} from '../dist/gameplay/NativeDeadFish.js';
import {nativeShotSize} from '../dist/gameplay/NativeShot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeRenderCommandResources} from '../tools/qa/native-render-command-trace.mjs';
import {auditNativeWidgetAtlases,requirements} from '../tools/qa/native-widget-atlas-audit.mjs';
const make=(old=false)=>new Tank1Model((old?makeNativeDynamicDrawRandom:makeNativeCrownOrderRandom)(101,101),4,[],4);
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight];
const art=(q,name)=>q.kind==='image'&&q.image.mFilePath==='IMAGE_'+name;
function host(m,shapes={}){
 const res=makeRenderCommandResources();
 for(const [name,[w,h,c=1,r=1]] of Object.entries(shapes)){
  const im=new Image(w*c,h*r);im.mNumCols=c;im.mNumRows=r;res.loaded.set('Image:IMAGE_'+name,im);
 }
 let commands=[];const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 return {...h,draw(){h.game.DrawFrame();return commands;}};
}
function corpse(m,type=4,x=200,y=300){
 const n=initialCorpse(x,y,0,0,1,type);
 Object.assign(n,{frame:6,opacity:.26});
 const d={x,y,row:0,mirror:true,age:95,remaining:70,nativeCorpse:n};
 m.deadFish.push(d);return d;
}
test('actual corpse draws shifted image only within its original Widget, not its shifted destination',()=>{
 const m=make();corpse(m);
 const h=host(m,{SMALLDIE:[80,80,10,5]});
 try{
  const c=h.draw().find(q=>art(q,'SMALLDIE'));assert.ok(c);
  assert.deepEqual(rect(c.dest),[200,310,80,80]);assert.deepEqual(rect(c.clip),[200,300,80,80]);
  assert.equal(c.mirror,true);
  assert.equal(Math.min(c.dest.mY+c.dest.mHeight,c.clip.mY+c.clip.mHeight)-c.dest.mY,70);
 }finally{h.close();}
});
test('Ultra corpse uses 160px clip intersected with viewport; following fish and food are not clipped by corpse',()=>{
 const m=make();corpse(m,6,530,390);m.food=[new Food(100,100,0,10,0)];
 const h=host(m,{ULTRA:[160,160,10,4]});
 try{
  const c=h.draw(),u=c.find(q=>art(q,'ULTRA'));
  assert.deepEqual(rect(u.clip),[530,390,110,90]);
  assert.deepEqual(rect(c.find(q=>art(q,'FOOD')).clip),[0,0,640,480]);
  assert.deepEqual(rect(c.find(q=>art(q,'BREEDER')).clip),[0,0,640,480]);
 }finally{h.close();}
});
test('actual dead alien normal and five additive layers share clipped 160px boundary',()=>{
 const m=make();
 m.nativeDeadSwimmers.push({kind:'destructor',ix:540,iy:380,frame:2,opacity:1,timer:120,right:true});
 const h=host(m,{DESTRUCTOR:[160,160,10,4]});
 try{
  const c=h.draw().filter(q=>art(q,'DESTRUCTOR'));assert.equal(c.length,6);
  for(const q of c)assert.deepEqual(rect(q.clip),[540,380,100,100]);
  assert.deepEqual(c.map(q=>q.mode),[0,1,1,1,1,1]);assert.equal(c[1].color.mAlpha,100);
 }finally{h.close();}
});
test('warp uses constructor 100x220 clip despite oversized synthetic atlas cels; invalid initial frame draws nothing',()=>{
 const m=make();m.nativeWarps=[{x:200,y:150,remaining:36}];
 const h=host(m,{WARPHOLE:[100,220,18],WARPGLOW:[120,240,18]});
 try{
  const draw=()=>h.draw().filter(q=>art(q,'WARPHOLE')||art(q,'WARPGLOW'));
  assert.equal(draw().length,0);
  m.nativeWarps[0].remaining=34;const c=draw();assert.equal(c.length,2);
  for(const q of c)assert.deepEqual(rect(q.clip),[200,150,100,220]);
  assert.deepEqual(rect(c[0].dest),[220,150,100,220]);
  assert.deepEqual(rect(c[1].dest),[200,150,120,240]);
  assert.equal(c[1].mode,1);
 }finally{h.close();}
});
test('all mapped shot types use original constructor bounds; laser three passes share same clip',()=>{
 const m=make();m.weaponLevel=12;
 for(let t=0;t<=8;t++)m.nativeShotList.push({x:40+t*60,y:200,type:t,age:0,frame:0,delay:0,alpha:t===0?255:100});
 const names=['LASERS','CHOMP','','EXPLOSION','EXPLOSIONSMALL','EXPLOSIONTINY','SMOKETINY','SMOKESMALL','SMOKEMISSILE'];
 const h=host(m,Object.fromEntries(names.filter(Boolean).map(n=>[n,n==='LASERS'?[100,100,15,6]:[160,160,20]])));
 try{
  const c=h.draw();
  for(let t=0;t<=8;t++){
   if(t===2)continue;
   const q=c.filter(q=>art(q,names[t]));assert.equal(q.length,t===0?3:1);
   for(const z of q)assert.deepEqual(rect(z.clip),[40+t*60,200,...nativeShotSize(t)]);
  }
 }finally{h.close();}
});
test('Bilaterus bone fixed source rectangles work with 1x1 atlas metadata; flash uses same source and clip',()=>{
 const m=make();m.spawnNativeInvader('bilaterus',350,220);
 const a=m.aliens[0];a.spawn=0;m.nativeWarps=[];
 for(const part of [a.active,a.passive,...a.bones]){
  Object.assign(part,{x:0,y:0,frame:0,hitFlash:0});
  Object.assign(part.native,{ix:-1000,iy:-1000,turn:0,flash:0});
 }
 const b=a.bones[0];b.x=-24;b.native.ix=600;b.native.iy=420;b.native.flash=3;
 const h=host(m,{BILATERUS:[800,640,1,1]});
 try{
  const c=h.draw().filter(q=>art(q,'BILATERUS')&&q.dest.mX===600);
  assert.equal(c.length,2);
  for(const q of c){assert.deepEqual(rect(q.src),[720,480,80,80]);assert.deepEqual(rect(q.clip),[600,420,40,60]);assert.equal(q.mirror,false);}
  assert.equal(c[1].mode,1);assert.equal(c[1].color.mAlpha,75);
 }finally{h.close();}
});
test('removed or fully out-of-viewport clipped objects cannot leak clip state to the next draw',()=>{
 const m=make();corpse(m,4,640,200);m.nativeShotList.push({x:-100,y:-100,type:3,age:0,frame:0,delay:0,alpha:100});
 const h=host(m,{SMALLDIE:[80,80,10,5]});
 try{
  const c=h.draw();assert.equal(c.filter(q=>art(q,'SMALLDIE')||art(q,'EXPLOSION')).length,0);
  assert.deepEqual(rect(c.find(q=>art(q,'BREEDER')).clip),[0,0,640,480]);
 }finally{h.close();}
});
test('prior experimental mode retains previous unbounded corpse draw path',()=>{
 const m=make(true);corpse(m);
 const h=host(m,{SMALLDIE:[80,80,10,5]});
 try{assert.deepEqual(rect(h.draw().find(q=>art(q,'SMALLDIE')).clip),[0,0,640,480]);}finally{h.close();}
});
test('actual valid new-mode checkpoint remains byte-for-byte identical across repeated Draw and restore',()=>{
 const m=make();m.alienTimer=10000;m.spawnNativeInvader('destructor',350,220);
 const h=host(m);try{
  h.tick();const s=captureRun(m);
  h.draw();h.draw();assert.deepEqual(captureRun(m),s);
  const r=restoreRun(JSON.parse(JSON.stringify(s)));assert.deepEqual(captureRun(r),s);
 }finally{h.close();}
});
test('atlas audit reports missing and insufficient geometry without treating synthetic fixture sizes as real assets',()=>{
 const missing=auditNativeWidgetAtlases(()=>null);
 assert.equal(missing.status,'missing-resources');assert.equal(missing.missing,19);
 const images=new Map();
 for(const [name,r] of Object.entries(requirements)){
  const im=new Image(r.width??80*(r.cols??r.count),r.height??80*(r.rows??1));
  im.mNumCols=r.cols??r.count??1;im.mNumRows=r.rows??1;images.set('IMAGE_'+name,im);
 }
 const check=()=>auditNativeWidgetAtlases(id=>images.get(id));
 assert.equal(check().status,'addressable');
 images.get('IMAGE_BILATERUS').mWidth=799;
 images.get('IMAGE_WARPGLOW').mNumCols=17;
 assert.equal(check().status,'incomplete');assert.equal(check().insufficient,2);
 assert.equal(check().items.find(q=>q.id==='IMAGE_WARPGLOW').clipped,false);
 images.delete('IMAGE_MISSILE');assert.equal(check().missing,1);
});
