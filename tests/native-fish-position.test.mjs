// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSwimmingPosition,integrateSwimmingPosition,nextOrdinarySwim} from '../dist/gameplay/FishMotion.js';
import {Ultra,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {advanceOwnedFishAnimation} from '../dist/gameplay/VirtualFishAnimation.js';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix,levelCases,levelSeeds} from '../tools/compare-level-matrix.mjs';
import {runBattleMatrix,stressCases,seeds} from '../tools/compare-battle-matrix.mjs';
const normal={left:10,right:540,top:95,bottom:370},ultra={left:0,right:480,top:75,bottom:310};
const f=(x=200,y=160,vx=0,vy=0,bought=0)=>({x,y,vx,vy,bought,speedMod:2});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('Swimming prep applies signed exact-speed drift and Ultra upward adjustment before integration',()=>{
 for(const [vx,dy] of [[-3,0],[-2,0],[-1,0],[0,.5],[1,.375],[2,.25],[3,.125],[1.1,0]]){
  const a=f(200,160,vx),b={...a};prepareSwimmingPosition(a,normal);prepareSwimmingPosition(b,ultra);
  close(a.y,160+dy);close(b.y,160+dy-.25);
  integrateSwimmingPosition(b);close(b.x,200+vx/2);
 }
});
test('Ultra right edge slows relative to its own maximum, not the ordinary fish maximum',()=>{
 const a=f(475,160,2),b=f(476,160,2),c=f(481,160,2);
 prepareSwimmingPosition(a,ultra);prepareSwimmingPosition(b,ultra);prepareSwimmingPosition(c,ultra);
 assert.equal(a.vx,2);close(b.vx,1.9);close(c.vx,1.9);assert.equal(c.x,480);
 integrateSwimmingPosition(c);close(c.x,480.95);
 const d=f(-1,160,-2);prepareSwimmingPosition(d,ultra);assert.equal(d.x,0);close(d.vx,-1.9);
});
test('Purchased fish decay vertical velocity and only clamp top after the entry exemption ends',()=>{
 const a=f(200,40,0,10,2);prepareSwimmingPosition(a,normal);
 assert.equal(a.bought,1);close(a.vy,9);close(a.y,40.5);
 integrateSwimmingPosition(a);close(a.y,45);
 prepareSwimmingPosition(a,normal);assert.equal(a.bought,0);assert.equal(a.y,95);close(a.vy,8.1);
});
test('Ordinary native swim phase resets to zero on overflow, including odd-phase fast steps',()=>{
 assert.equal(nextOrdinarySwim(18,true),0);assert.equal(nextOrdinarySwim(19,true),0);
 assert.equal(nextOrdinarySwim(19,false),0);assert.equal(nextOrdinarySwim(18,false),19);
 const a={species:'guppy',vx:2,frame:9,animation:{turn:0,eat:0,grow:0,swim:19,right:true,biFlip:false,hungerFade:0,hungerShowing:false}};
 advanceOwnedFishAnimation(a);assert.equal(a.frame,0);assert.equal(a.animation.swim,0);
});
test('Actual Adventure Ultra integrates the final source stage and preserves continuous position across restore',()=>{
 const m=new Tank1Model(makeRunRandom(17),5,[],4);
 m.aliens=[];const a=new Ultra(476,160,()=>0);
 Object.assign(a,{vx:2,vy:0,hunger:900,state:1,swim:19});
 m.ultras=[a];
 // Isolate the final update from pursuit/idle selection and random changes.
 m.wander=()=>{};m.updateFish(a);
 close(a.x,476+1.9/a.speedMod);
 close(a.y,160+.5/a.speedMod-.25);
 const snap=captureRun(m);assert.deepEqual(captureRun(restoreRun(JSON.parse(JSON.stringify(snap)))),snap);
});
const repo=fileURLToPath(new URL('..',import.meta.url));
test('Independent level harness runs from actual starting state and reports normal-action outcome',async()=>{
 const rows=await runLevelMatrix(repo,[levelCases[0]],[levelSeeds[0]]);
 assert.equal(rows[0].outcome,'win');assert.equal(rows[0].start.money,200);
 assert.equal(rows[0].start.fish,2);assert.ok(rows[0].coverage.food>0);assert.ok(rows[0].checkpointCount>0);
});
test('Stress harness accepts a smaller stock and restricted action cadence while preserving restore checks',async()=>{
 const rows=await runBattleMatrix(repo,[stressCases[0]],[seeds[0]]);
 assert.equal(rows.length,1);assert.equal(rows[0].initial,3);
 assert.ok(['clear','gameover','timeout','terminal'].includes(rows[0].outcome));
 assert.ok(rows[0].checkpointCount>0);assert.ok(rows[0].continuationTicks>0);
});
