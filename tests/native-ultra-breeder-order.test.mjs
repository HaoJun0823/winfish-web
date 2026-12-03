// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Breeder,Oscar,Ultra,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
test('Ultra updates before Breeder, following the relative native SortGameObjects order',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[],4);
 const guppy=new Fish(100,160,()=>0),oscar=new Oscar(200,160,()=>0),mother=new Breeder(300,160,()=>0),ultra=new Ultra(400,160,()=>0);
 m.fish=[guppy];m.oscars=[oscar];m.breeders=[mother];m.ultras=[ultra];
 const actual=[],original=m.updateFish.bind(m);
 m.updateFish=function(f){actual.push(f);original(f);};
 m.tick();assert.deepEqual(actual,[guppy,oscar,ultra,mother]);
 assert.equal(ultra.age,1);assert.equal(mother.age,1);
 delete m.updateFish;
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
