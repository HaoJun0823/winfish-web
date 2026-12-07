// SPDX-License-Identifier: AGPL-3.0-only
// Native blit geometry is compared with the visible part of actual
// Web commands. No pixel rendering or texture sampling is simulated.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Image} from 'poplib-web';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources} from './native-render-command-trace.mjs';
const {cases,shapes}=JSON.parse(readFileSync(process.argv[2],'utf8'));
const m=new Tank1Model(makeNativeCrownOrderRandom(101,101),4,[],4);
m.alienTimer=10000;
const res=makeRenderCommandResources();
for(const [name,[cw,ch,cols,rows]] of Object.entries(shapes)){
 const im=new Image(cw*cols,ch*rows);im.mNumCols=cols;im.mNumRows=rows;
 res.loaded.set('Image:IMAGE_'+name,im);
}
m.spawnNativeInvader('bilaterus',350,220);const bil=m.aliens[0];
m.aliens=[];m.nativeWarps=[];
let commands=[];
const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
export function effectiveBlits(commands,arts){
 const out=[];
 for(const q of commands){
  if(q.kind!=='image')continue;
  const art=q.image.mFilePath.replace(/^IMAGE_/,'');if(!arts.has(art))continue;
  const {src:s,dest:d,clip:c}=q;
  assert.equal(s.mWidth,d.mWidth);assert.equal(s.mHeight,d.mHeight);
  const x=Math.max(c.mX,d.mX),y=Math.max(c.mY,d.mY);
  const w=Math.min(c.mX+c.mWidth,d.mX+d.mWidth)-x,h=Math.min(c.mY+c.mHeight,d.mY+d.mHeight)-y;
  if(w<=0||h<=0)continue;
  const sx=s.mX+(q.mirror?s.mWidth-w-(x-d.mX):x-d.mX),sy=s.mY+y-d.mY;
  out.push([art,sx,sy,w,h,x,y,w,h,+q.mirror,q.mode,q.color.mRed,q.color.mGreen,q.color.mBlue,q.color.mAlpha]);
 }
 return out;
}
for(const [id,c] of cases.entries()){
 const {k,x,y,t,f,alpha,mirror,weapon,spawn,delta}=c;
 m.deadFish=[];m.nativeDeadSwimmers=[];m.nativeShotList=[];m.nativeWarps=[];m.aliens=[];
 let arts;
 if(k===0){
  m.deadFish=[{x,y,row:0,mirror:!!mirror,age:0,remaining:weapon,nativeCorpse:{type:t,vx:0,vy:0,speedMod:1,frame:f,heal:100,floating:false,opacity:alpha/100}}];
  arts=new Set(['SMALLDIE','ULTRA','HUNGRYBREEDER','GEKKO','GRUBBER','STARCATCHER']);
 }else if(k===1){
  m.nativeDeadSwimmers=[{kind:({2:'balrog',3:'destructor',4:'ulysees',5:'psychosquid'})[t],ix:x,iy:y,frame:f,opacity:alpha/100,timer:weapon,right:!!mirror}];
  arts=new Set(['BALROG','DESTRUCTOR','ULYSSES','PSYCHOSQUID']);
 }else if(k===2){
  m.weaponLevel=weapon;m.nativeShotList=[{x,y,type:t,frame:f,alpha,delay:spawn,age:0}];
  arts=new Set(['LASERS','CHOMP','EXPLOSION','EXPLOSIONSMALL','EXPLOSIONTINY','SMOKETINY','SMOKESMALL','SMOKEMISSILE']);
 }else if(k===3){
  m.nativeWarps=[{x,y,remaining:weapon}];arts=new Set(['WARPHOLE','WARPGLOW']);
 }else{
  // Other leaves are physically outside viewport; select only the
  // tested bone. Keep the logical preceding continuous X independent
  // of its published Widget position.
  m.aliens=[bil];bil.spawn=spawn;
  for(const p of [bil.active,bil.passive,...bil.bones]){
   p.x=0;p.y=0;p.native.ix=-1000;p.native.iy=-1000;p.frame=0;p.hitFlash=0;p.native.flash=0;
  }
  const bone=bil.bones[t];bone.x=delta;bone.native.ix=x;bone.native.iy=y;bone.native.flash=alpha;bone.native.vx=mirror?1:-1;
  arts=new Set(['BILATERUS']);
 }
 h.game.DrawFrame();
 // Spawning heads can be stretched; discard all wholly off-screen
 // leaves before normalizing their unscaled visible blits.
 const relevant=commands.filter(q=>q.kind==='image'&&q.dest.mX+q.dest.mWidth>0&&q.dest.mY+q.dest.mHeight>0&&q.dest.mX<640&&q.dest.mY<480);
 console.log(JSON.stringify({case:id,blits:effectiveBlits(relevant,arts)}));
 h.events.splice(0);
}
h.close();
