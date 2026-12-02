// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Gekko,Coin,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {gekkoLarvaContact} from '../dist/gameplay/FishMotion.js';
import {feedingBounds} from '../dist/gameplay/VirtualFishMotion.js';
import {drawClassicGekko} from '../dist/screens/ClassicEffectDrawing.js';
import {Graphics,Image,Color} from 'poplib-web';
const board=()=>new Tank1Model(makeRunRandom(17),2,[],3);
const meal=(hunger)=>{
 const m=board(),f=new Gekko(200,150,()=>0);
 Object.assign(f,{hunger,vx:0,vy:0});m.gekkos=[f];m.coins=[new Coin(204,154,'larva')];
 return {m,f};
};
test('VT ordinary Gekko retains source strict contact edges',()=>{
 for(const [dx,dy,v] of [[0,0,1],[-18,0,2],[18,0,2],[0,-18,2],[0,18,2],[-40,0,0],[40,0,0],[0,-30,0],[0,42,0],[17.9,17.9,1],[-39.9,41.9,2]]){
  assert.equal(gekkoLarvaContact(dx,dy),v);
  assert.equal(feedingBounds('gekko',{diet:'larva'},dx,dy),v);
 }
});
test('Adventure Gekko starts a five-tick hungry overlay only when the previously hungry fish has eaten',()=>{
 const {m,f}=meal(200);m.tick();
 assert.equal(f.hunger,899);assert.equal(f.timesFed,1);assert.equal(f.hungerFade,5);
 assert.ok(!f.hungryVisible);
 for(let i=4;i>=0;i--){m.tick();assert.equal(f.hungerFade,i);}
 const normal=meal(400);normal.m.tick();
 assert.equal(normal.f.hunger,1000);assert.equal(normal.f.hungerFade,0);
});
test('Gekko overlay follows the same pose and alpha, preserves graphics state and disappears at zero',()=>{
 const image=new Image(800,560),res={GetImageThrow:id=>{assert.equal(id,'IMAGE_GEKKO');return image;}};
 for(const [turn,eat,row,overlay] of [[0,0,0,3],[0,8,2,6],[7,8,1,4]]){
  const g=new Graphics(640,480);g.SetColor(new Color(1,2,3,99));
  const f={x:200.9,y:150.8,frame:3,row,mirror:true,hungerFade:3,turn,eat};
  drawClassicGekko(g,res,f);assert.equal(g.commands.length,2);
  const [base,fade]=g.commands;
  assert.equal(base.src.mY,row*80);assert.equal(fade.src.mY,overlay*80);
  assert.equal(fade.src.mX,240);assert.equal(fade.color.mAlpha,153);
  assert.deepEqual(base.dest,fade.dest);assert.equal(fade.mirror,true);
  assert.equal(g.GetColorizeImages(),false);assert.equal(g.GetColor().mAlpha,99);
  f.hungerFade=0;drawClassicGekko(g,res,f);assert.equal(g.commands.length,3);
 }
});
test('Gekko hunger overlay survives checkpoint restoration and expires on the same tick',()=>{
 const {m,f}=meal(200);m.tick();assert.equal(f.hungerFade,5);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<30;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
 assert.equal(f.hungerFade,0);
});
