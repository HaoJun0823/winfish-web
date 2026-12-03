// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Penta,Grubber,Fish,Coin,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {advanceClassicGroundPose} from '../dist/gameplay/ClassicFishPose.js';
import {drawClassicGroundFish} from '../dist/screens/ClassicEffectDrawing.js';
import {Graphics,Image,Color} from 'poplib-web';
const fixture=(grubber=false)=>{
 const m=new Tank1Model(makeRunRandom(17),3,[],grubber?3:2);
 const f=grubber?new Grubber(200,()=>0):new Penta(200,()=>0);
 Object.assign(f,{y:grubber?355:359,hunger:305,vx:0,vy:0,bought:0,state:4,age:1});
 m.fish=[];m.pentas=grubber?[]:[f];m.grubbers=grubber?[f]:[];m.coins=[];
 return {m,f};
};
test('Native ground pose respects all four velocity branches including stationary reverse',()=>{
 for(const [vx,phase,frame] of [[1.01,1,0],[-1.01,19,9],[1,1,0],[-1,39,9],[0,39,9]]){
  const f={vx,swim:0,frame:0,eat:0};
  advanceClassicGroundPose(f,false);
  assert.deepEqual([f.swim,f.frame],[phase,frame],String(vx));
 }
 const f={vx:2,swim:39,frame:9,eat:0};
 advanceClassicGroundPose(f,false);assert.deepEqual([f.swim,f.frame],[0,0]);
});
test('Grubber final eating tick retains frame 9, then resumes its unchanged walking phase',()=>{
 const f={vx:2,swim:6,frame:3,eat:2};
 advanceClassicGroundPose(f,true);assert.deepEqual([f.eat,f.swim,f.frame],[1,6,9]);
 advanceClassicGroundPose(f,true);assert.deepEqual([f.eat,f.swim,f.frame],[0,6,9]);
 advanceClassicGroundPose(f,true);assert.deepEqual([f.eat,f.swim,f.frame],[0,7,3]);
});
test('Both ground species begin the five-tick hunger overlay in the live model and restore it exactly',()=>{
 for(const grubber of [false,true]){
  const {m,f}=fixture(grubber);
  for(let i=1;i<=3;i++){m.tick();assert.equal(f.hungerFade,i);}
  const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
  for(let i=4;i<=8;i++){m.tick();copy.tick();assert.equal(f.hungerFade,i>5?0:i);assert.deepEqual(captureRun(copy),captureRun(m));}
  assert.equal(f.hungryVisible,true);
 }
});
test('Penta eats a star and fades back to its normal atlas without changing the reward',()=>{
 const {m,f}=fixture();Object.assign(f,{hunger:200,hungerWasVisible:true});
 m.coins=[new Coin(204,355,'star')];
 m.tick();
 assert.equal(f.timesFed,1);assert.equal(f.hunger,1099);
 assert.equal(f.hungerFade,5);assert.equal(f.hungerWasVisible,false);
 assert.ok(m.coins.some(c=>c.kind==='penta-diamond'));
 for(let i=4;i>=0;i--){m.tick();assert.equal(f.hungerFade,i);}
});
test('Grubber uses the broad preparation pose before contact, without consuming distant prey',()=>{
 const {m,f}=fixture(true);f.hunger=600;
 const prey=new Fish(200,250,()=>0);
 Object.assign(prey,{vx:0,vy:0,size:0,hunger:600});
 m.fish=[prey];m.tick();
 assert.equal(prey.dead,false);assert.equal(f.timesFed,0);assert.equal(f.eat,19);assert.equal(f.frame,0);
});
test('Grubber meal keeps the reference source asymmetry: no newly started hunger fade-out',()=>{
 const {m,f}=fixture(true);Object.assign(f,{hunger:200,hungerWasVisible:true});
 const prey=new Fish(200,355,()=>0);Object.assign(prey,{vx:0,vy:0,hunger:600,size:0});
 m.fish=[prey];m.tick();
 assert.equal(prey.dead,true);assert.equal(f.timesFed,1);assert.equal(f.hunger,1199);
 assert.equal(f.hungerFade,0);assert.equal(f.eat,11);
});
test('Ground atlas drawing uses original unmirrored rows, integer origin and neutral graphics state',()=>{
 const image=new Image(800,400),ids=[],res={GetImageThrow:id=>{ids.push(id);return image;}};
 for(const grubber of [false,true]){
  const g=new Graphics(640,480);
  g.SetColorizeImages(true);g.SetColor(new Color(1,2,3,99));
  const f={x:200.9,y:355.9,frame:3,showing:false,hungryVisible:false,hungerFade:3,eat:8};
  drawClassicGroundFish(g,res,f,grubber);
  const [a,b]=g.commands;assert.equal(g.commands.length,2);
  assert.equal(a.src.mX,240);assert.equal(a.src.mY,grubber?80:0);assert.equal(b.src.mY,grubber?160:80);
  assert.deepEqual(a.dest,b.dest);assert.equal(a.dest.mX,200);assert.equal(a.dest.mY,355);
  assert.equal(a.mirror,false);assert.equal(b.mirror,false);assert.equal(b.color.mAlpha,153);
  assert.equal(g.GetColorizeImages(),true);assert.equal(g.GetColor().mAlpha,99);
  assert.equal(ids.at(-1),grubber?'IMAGE_GRUBBER':'IMAGE_STARCATCHER');
  const hungry=new Graphics(640,480);drawClassicGroundFish(hungry,res,{...f,hungryVisible:true,hungerFade:0},grubber);
  assert.equal(hungry.commands.length,1);assert.equal(hungry.commands[0].src.mY,grubber?320:80);
 }
});
