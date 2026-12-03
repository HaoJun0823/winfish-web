// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
const board=()=>new Tank1Model(makeRunRandom(17),3,[1,16],4);
test('Niko pearl wins over a newer ordinary coin or Gekko pearl, preserving Amp click state',()=>{
 const m=board();
 Object.assign(m.niko,{x:229,y:152,pearlTaken:false});
 Object.assign(m.amp,{x:200,y:150,chargeTicks:m.amp.chargeInterval,clicks:0});
 const pearl=new Coin(230,150,'pearl'),gold=new Coin(230,150,'gold'),gekko=new Coin(230,150,'gekko-pearl');
 m.coins=[pearl,gold,gekko];
 m.pointerDown(260,180);assert.ok(pearl.collected);assert.ok(m.niko.pearlTaken);
 assert.ok(!gold.collected&&!gekko.collected);assert.equal(m.amp.clicks,0);
 m.pointerDown(260,180);assert.ok(gekko.collected);assert.ok(!gold.collected);
 m.pointerDown(260,180);assert.ok(gold.collected);assert.equal(m.amp.clicks,0);
 m.pointerDown(260,180);assert.equal(m.amp.clicks,1);
});
test('Last Niko pearl in its own layer wins, and removed or collected pearls do not intercept',()=>{
 const m=board(),a=new Coin(230,150,'pearl'),b=new Coin(230,150,'pearl'),c=new Coin(230,150,'gold'),d=new Coin(230,150,'pearl');
 d.removed=true;m.coins=[a,b,c,d];
 m.pointerDown(260,180);assert.ok(b.collected);assert.ok(!a.collected&&!c.collected);
 m.pointerDown(260,180);assert.ok(a.collected);assert.ok(!c.collected);
 m.pointerDown(260,180);assert.ok(c.collected);
});
test('Niko pearl priority and collection state survive checkpoint restoration',()=>{
 const m=board();Object.assign(m.niko,{x:229,y:152,pearlTaken:false});
 m.coins=[new Coin(230,150,'pearl'),new Coin(230,150,'gold')];
 const copy=restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
 m.pointerDown(260,180);copy.pointerDown(260,180);
 assert.ok(m.coins[0].collected);assert.deepEqual(captureRun(copy),captureRun(m));
 for(let i=0;i<60;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
});
