// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Gekko,Coin,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {Graphics,Image} from 'poplib-web';
import {drawClassicGekko} from '../dist/screens/ClassicEffectDrawing.js';
const fixture=()=>{
 const m=new Tank1Model(makeRunRandom(17),2,[],3);
 const f=new Gekko(200,150,()=>0);
 Object.assign(f,{hunger:305,vx:0,vy:0,state:0});
 m.gekkos=[f];m.coins=[];
 return {m,f};
};
test('Gekko becomes visibly hungry through the original five-tick fade-in',()=>{
 const {m,f}=fixture(),image=new Image(800,560),res={GetImageThrow:()=>image};
 for(let i=1;i<=5;i++){
  m.tick();
  assert.equal(f.hunger,305-i);
  assert.equal(f.hungerFade,i);
  assert.equal(f.hungerWasVisible,true);
  assert.equal(f.hungryVisible,false);
  const g=new Graphics(640,480);
  drawClassicGekko(g,res,f);
  assert.equal(g.commands.length,2);
  assert.equal(g.commands[1].color.mAlpha,i*51);
 }
 m.tick();
 assert.equal(f.hunger,299);
 assert.equal(f.hungerFade,0);
 assert.equal(f.hungryVisible,true);
 const g=new Graphics(640,480);
 drawClassicGekko(g,res,f);
 assert.equal(g.commands.length,1);
 assert.equal(g.commands[0].src.mY,f.row*80);
});
test('A completed hungry Gekko meal switches to the five-tick fade-out',()=>{
 const {m,f}=fixture();
 Object.assign(f,{hunger:200,hungerWasVisible:true});
 m.coins=[new Coin(204,154,'larva')];
 m.tick();
 assert.equal(f.timesFed,1);
 assert.equal(f.hunger,899);
 assert.equal(f.hungerFade,5);
 assert.equal(f.hungerWasVisible,false);
 for(let i=4;i>=0;i--){m.tick();assert.equal(f.hungerFade,i);}
});
test('Mid-fade-in and legacy fade-out saves retain their respective directions',()=>{
 const {m,f}=fixture();
 for(let i=0;i<3;i++)m.tick();
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 assert.equal(copy.gekkos[0].hungerFade,3);
 for(let i=0;i<15;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
 Object.assign(f,{hunger:900,hungerWasVisible:false,hungerFade:3});
 const old=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 old.tick();assert.equal(old.gekkos[0].hungerFade,2);
});
