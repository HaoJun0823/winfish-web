// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Fish,Oscar,Food,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {advanceClassicHungerPose,fadeClassicHungerAfterMeal,classicGuppyGrowthOffset} from '../dist/gameplay/ClassicFishPose.js';
import {drawClassicSwimmer} from '../dist/screens/ClassicEffectDrawing.js';
import {diagnosticFeedingPoint,makeFeedingObserver,playPostgameEntry} from '../tools/bonus-adventure-replay.mjs';
import {Graphics,Image,Color} from 'poplib-web';
const board=()=>new Tank1Model(makeRunRandom(17),2,[],1);
test('Ordinary Guppy and Oscar use swim rather than an eating sheet when only Speedy is active',()=>{
 for(const f of [new Fish(200,150,()=>0),new Oscar(200,150,()=>0)]){
  f.speedyTimer=100;assert.equal(f.sheet,'SWIM');
  f.eat=8;assert.equal(f.sheet,'EAT');f.turn=-19;assert.equal(f.sheet,'TURN');
  f.turn=0;f.eat=0;assert.equal(f.sheet,'SWIM');
 }
});
test('Native ordinary hunger pose fades in at 304, then reaches a stable hungry sheet',()=>{
 const f={hunger:305,hungerFade:0,hungerWasVisible:false};
 for(const [hunger,alpha] of [[304,1],[303,2],[302,3],[301,4],[300,5],[299,0]]){
  advanceClassicHungerPose(f,true);f.hunger--;
  assert.equal(f.hunger,hunger);assert.equal(f.hungerFade,alpha);
 }
 assert.equal(f.hungerWasVisible,true);
 f.hunger=800;fadeClassicHungerAfterMeal(f,true);
 assert.equal(f.hungerWasVisible,false);assert.equal(f.hungerFade,5);
 for(let i=4;i>=0;i--){advanceClassicHungerPose(f,false);assert.equal(f.hungerFade,i);}
 f.hunger=305;advanceClassicHungerPose(f,false);assert.equal(f.hungerFade,0);
});
test('Guppy meal starts hunger fade only after leaving the hungry state, with snapshot continuity',()=>{
 const m=board(),f=new Fish(200,150,()=>0);
 Object.assign(f,{hunger:200,vx:0,vy:0,hungerWasVisible:true});m.fish=[f];m.food=[new Food(220,170,0,3)];
 m.tick();assert.equal(f.timesFed,1);assert.equal(f.hungerFade,5);assert.equal(f.hungerWasVisible,false);
 assert.ok(!f.hungryVisible);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 for(let i=4;i>=0;i--){m.tick();copy.tick();assert.equal(f.hungerFade,i);assert.deepEqual(captureRun(copy),captureRun(m));}
});
test('Oscar meal starts the same native visual fade without changing food reward',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[],1),f=new Oscar(200,150,()=>0);
 const prey=new Fish(200,150,()=>0);f.hunger=200;m.fish=[prey];m.oscars=[f];
 assert.ok(m.chaseOscar(f));assert.equal(f.hunger,1100);assert.ok(prey.dead);assert.equal(f.hungerFade,5);
});
test('Native Guppy growth uses a truncated signed half-size delta and never scales the star fish',()=>{
 assert.equal(classicGuppyGrowthOffset(10,1),-20);
 assert.equal(classicGuppyGrowthOffset(6,1),-4);
 assert.equal(classicGuppyGrowthOffset(3,1),7);
 assert.equal(classicGuppyGrowthOffset(0,2),0);
 assert.equal(classicGuppyGrowthOffset(10,3),0);
});
test('Swimmer renderer overlays the hungry atlas at matching frame, row, mirror and dest',()=>{
 const normal=new Image(800,400),hungry=new Image(800,400);
 const res={GetImageThrow:id=>id.startsWith('IMAGE_HUNGRY')?hungry:normal};
 const g=new Graphics(640,480);g.SetColor(new Color(1,2,3,99));
 const f={x:200.9,y:150.8,frame:3,row:4,mirror:true,size:0,growth:0,sheet:'EAT',hungryVisible:false,hungerFade:3};
 drawClassicSwimmer(g,res,f);
 const [a,b]=g.commands;
 assert.equal(a.image,normal);assert.equal(b.image,hungry);assert.equal(b.color.mAlpha,153);
 assert.deepEqual(a.dest,b.dest);assert.deepEqual(a.src,b.src);assert.equal(b.src.mY,320);
 assert.equal(b.mirror,true);assert.equal(g.GetColorizeImages(),false);assert.equal(g.GetColor().mAlpha,99);
});
test('Star Guppy keeps full dimensions and modulates additive glow with hunger transition',()=>{
 const image=new Image(800,400),res={GetImageThrow:()=>image};
 const f={x:200,y:150,frame:3,row:2,mirror:false,size:3,growth:10,sheet:'SWIM',hungryVisible:false,hungerFade:3};
 const g=new Graphics(640,480);drawClassicSwimmer(g,res,f);
 assert.equal(g.commands.length,2);assert.equal(g.commands[0].dest.mWidth,80);
 assert.equal(g.commands[0].color.mAlpha,155);assert.equal(g.commands[1].color.mAlpha,80);
 assert.equal(g.GetColorizeImages(),false);
 f.hungryVisible=true;f.hungerFade=0;
 const h=new Graphics(640,480);drawClassicSwimmer(h,res,f);assert.equal(h.commands.length,1);
});
test('Alternative replay feeding policies preserve the original click and are diagnostic only',()=>{
 const f={x:200.5,y:150.25};
 assert.deepEqual(diagnosticFeedingPoint(f),{x:225.5,y:168.25});
 assert.deepEqual(diagnosticFeedingPoint(f,'above'),{x:230.5,y:145.25});
 assert.deepEqual(diagnosticFeedingPoint(f,'forward'),{x:230.5,y:130.25});
 assert.deepEqual(diagnosticFeedingPoint({x:580,y:61},'above'),{x:586,y:61});
 assert.throws(()=>playPostgameEntry({feedingPolicy:'above'}),/diagnostic only/);
 assert.throws(()=>diagnosticFeedingPoint(f,'constructor'),/Unknown/);
});
test('Replay observer counts actual meals, removal and hunger deaths without mutating model',()=>{
 const m=board(),a=new Fish(200,150,()=>0);a.hunger=200;m.fish=[a];
 const observer=makeFeedingObserver(m),p=new Food(220,170,0,3);
 m.food=[p];observer.drop(a,220,180,[p]);
 const before=captureRun(m);observer.before();assert.deepEqual(captureRun(m),before);
 m.tick();const after=captureRun(m);observer.after();assert.deepEqual(captureRun(m),after);
 assert.equal(observer.result().meals,1);assert.equal(observer.result().removedWithoutMeal,0);
 a.hunger=1;observer.before();m.tick();observer.after();
 assert.equal(observer.result().deaths,1);assert.equal(observer.result().events.at(-1).after.hunger,0);
});
