// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Food} from '../dist/gameplay/Tank1Model.js';
import {Gus,Sylv} from '../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../dist/gameplay/Bilaterus.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
function fixture(mode='adventure',bonus=false){
 const m=new Tank1Model(makeRunRandom(2026),5,[],2,0,bonus,undefined,3,mode);
 const f=new Fish(200,200,()=>0);Object.assign(f,{hunger:200,vx:.25,vy:0,state:0,specialTimer:40});
 m.fish=[f];m.food=[new Food(220,220,0,3)];m.aliens=[];m.alienTimer=10000;return {m,f,p:m.food[0]};
}
const alien=type=>type==='gus'?new Gus(450,100,1):type==='bil'?new Bilaterus(450,100,1):new Sylv(450,100,1);
test('Adventure Guppy leaves Gus bait and Bilaterus-only food untouched',()=>{
 for(const types of [['gus'],['bil'],['bil','gus'],['gus','other'],['bil','gus','other']]){
  const {m,f,p}=fixture();m.aliens=types.map(alien);m.updateFish(f);
  assert.equal(f.hunger,200,types.join(','));assert.equal(f.timesFed,0);
  assert.equal(p.removed,false);assert.deepEqual(m.food,[p]);
  assert.equal(f.vx,.25);assert.equal(f.vy,.5);assert.equal(f.specialTimer,1);
 }
});
test('Adventure Guppy can eat existing pellets when first ordinary invader is not Gus',()=>{
 for(const types of [[],['other'],['other','gus'],['bil','other','gus']]){
  const {m,f,p}=fixture();m.aliens=types.map(alien);m.updateFish(f);
  assert.equal(f.timesFed,1,types.join(','));assert.equal(f.hunger,800);assert.equal(p.removed,true);
  assert.deepEqual(m.food,[]);
 }
});
test('Adventure Guppy does not steer toward remote Gus bait; normal feeding resumes after the invasion',()=>{
 const {m,f,p}=fixture();p.x=330;p.y=220;m.aliens=[alien('gus')];m.updateFish(f);
 assert.equal(f.vx,.25);assert.equal(f.speedyTimer,0);assert.equal(f.hunger,200);
 m.aliens=[];f.specialTimer=40;m.updateFish(f);
 assert.equal(f.vx,1.55);assert.equal(f.hunger,199);assert.equal(p.removed,false);
});
test('Legacy non-Adventure feeding behavior is unchanged in this scoped candidate',()=>{
 for(const [mode,bonus] of [['challenge',false],['time-trial',false],['adventure',true]]){
  const {m,f,p}=fixture(mode,bonus);m.aliens=[alien('gus')];m.updateFish(f);
  assert.equal(f.timesFed,1,mode);assert.equal(p.removed,true);assert.equal(f.hunger,800);
 }
});
test('Full Adventure tick and JSON restore keep food eligibility during Gus invasion',()=>{
 const {m,f,p}=fixture();const a=alien('gus');m.aliens=[a];
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 m.tick();copy.tick();
 assert.equal(f.timesFed,0);assert.equal(p.removed,false);
 assert.deepEqual(captureRun(m),captureRun(copy));assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
