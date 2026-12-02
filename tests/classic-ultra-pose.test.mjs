// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Tank1Model,Fish,Ultra,Oscar,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {drawClassicUltra} from '../dist/screens/ClassicEffectDrawing.js';
import {makeBreederLevelObserver,traceBreederLevel} from '../tools/trace-breeder-level.mjs';
import {Graphics,Image,Color} from 'poplib-web';
const repo=fileURLToPath(new URL('..',import.meta.url));
const board=()=>new Tank1Model(makeRunRandom(17),3,[],4);
test('Ultra uses the native five-stage visual hunger transition without changing appetite',()=>{
 const m=board(),f=new Ultra(200,150,()=>0);m.ultras=[f];m.oscars=[];
 Object.assign(f,{hunger:305,hungerFade:0,hungerWasVisible:false});
 for(const [hunger,fade] of [[304,1],[303,2],[302,3],[301,4],[300,5],[299,0]]){
  m.tick();assert.equal(f.hunger,hunger);assert.equal(f.hungerFade,fade);
 }
 assert.ok(f.hungryVisible);
});
test('Ultra eating Oscar restores original reward and a five-tick tint fade across checkpoint restoration',()=>{
 const m=board(),f=new Ultra(200,150,()=>0),p=new Oscar(240,190,()=>0);
 m.ultras=[f];m.oscars=[p];Object.assign(f,{hunger:200,hungerWasVisible:true,vx:0,vy:0});
 m.tick();assert.ok(p.dead);assert.equal(f.timesFed,1);assert.equal(f.hunger,1099);
 assert.equal(f.hungerFade,5);assert.equal(f.hungerWasVisible,false);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=4;i>=0;i--){m.tick();copy.tick();assert.equal(f.hungerFade,i);assert.deepEqual(captureRun(copy),captureRun(m));}
});
test('Ultra uses the same pose, mirror, and native amber tint during fade and restores graphics state',()=>{
 const image=new Image(1600,480),res={GetImageThrow:id=>{assert.equal(id,'IMAGE_ULTRA');return image;}};
 for(const row of [0,1,2]){
  const g=new Graphics(640,480);g.SetColor(new Color(1,2,3,99));
  const f={x:200.9,y:150.8,frame:3,row,mirror:true,hungryVisible:false,hungerFade:3};
  drawClassicUltra(g,res,f);
  const [base,tint]=g.commands;assert.equal(g.commands.length,2);
  assert.equal(tint.src.mY,row*160);assert.equal(tint.src.mX,480);
  assert.deepEqual(base.dest,tint.dest);assert.equal(tint.mirror,true);
  assert.equal(tint.color.mRed,250);assert.equal(tint.color.mGreen,215);assert.equal(tint.color.mBlue,95);assert.equal(tint.color.mAlpha,153);
  assert.equal(g.GetColorizeImages(),false);assert.equal(g.GetColor().mAlpha,99);
 }
});
test('Stable hungry Ultra draws a single full tint; normal Ultra does not inherit a tint',()=>{
 const image=new Image(1600,480),res={GetImageThrow:()=>image};
 const f={x:200,y:150,frame:0,row:0,mirror:false,hungryVisible:true,hungerFade:5};
 const g=new Graphics(640,480);drawClassicUltra(g,res,f);
 assert.equal(g.commands.length,1);assert.equal(g.commands[0].color.mAlpha,255);
 assert.equal(g.commands[0].color.mRed,250);
 f.hungryVisible=false;f.hungerFade=0;
 drawClassicUltra(g,res,f);assert.equal(g.commands.length,2);
 assert.equal(g.GetColorizeImages(),false);
});
test('Level observer records identity and hunger deaths without modifying the model or random state',()=>{
 const m=board(),f=new Fish(200,150,()=>0);m.fish=[f];f.hunger=1;
 const observer=makeBreederLevelObserver(),before=captureRun(m);
 observer.before(m);assert.deepEqual(captureRun(m),before);
 m.tick();const after=captureRun(m);
 observer.after(m);observer.finish(m,'diagnostic');
 assert.deepEqual(captureRun(m),after);
 const {events,samples}=observer.result();
 const e=events.find(e=>e.kind==='death');
 assert.equal(e.before.hunger,1);assert.equal(e.after.hunger,0);assert.equal(e.before.id,e.after.id);
 assert.equal(samples.at(-1).outcome,'diagnostic');
});
test('Level trace rejects invalid seeds and policies before running the player',async()=>{
 await assert.rejects(traceBreederLevel(repo,-1),/uint32/);
 await assert.rejects(traceBreederLevel(repo,17,'constructor'),/policy/);
});
