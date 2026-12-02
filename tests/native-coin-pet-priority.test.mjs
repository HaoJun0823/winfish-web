// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Fish,Coin,Food,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {ampCoverageObserver} from '../tools/trace-amp-coverage.mjs';
const model=(pets=[])=>new Tank1Model(makeRunRandom(17),3,pets,4);
function readyAmp(m){Object.assign(m.amp,{x:200,y:150,chargeTicks:m.amp.chargeInterval,clicks:0});return m.amp;}
test('Frontmost ordinary collectible wins over a ready Amp at the same position',()=>{
 const m=model([16]),p=readyAmp(m),fish=new Fish(400,220,()=>0);
 m.fish=[fish];m.coins=[new Coin(220,150,'gold'),new Coin(230,150,'silver')];
 m.pointerDown(260,180);assert.equal(m.coins[1].collected,true);assert.equal(m.coins[0].collected,false);assert.equal(p.clicks,0);
 m.pointerDown(260,180);assert.equal(m.coins[0].collected,true);assert.equal(p.clicks,0);
 m.pointerDown(260,180);m.pointerDown(260,180);
 assert.equal(p.clicks,2);assert.equal(fish.dead,false);
 m.pointerDown(260,180);assert.equal(fish.dead,true);assert.equal(p.chargeInterval,3200);
 assert.equal(m.coins.filter(c=>c.kind==='penta-diamond').length,1);
});
test('Removed or already collected coins do not intercept a ready pet click',()=>{
 const m=model([16]),p=readyAmp(m);
 const a=new Coin(230,150,'gold'),b=new Coin(230,150,'silver');
 a.removed=true;b.collected=true;m.coins=[a,b];
 m.pointerDown(260,180);assert.equal(p.clicks,1);
});
test('Larva is still below the pet layer and ordinary coins are above it',()=>{
 const m=model([16]),p=readyAmp(m);
 const a=new Coin(230,150,'larva'),b=new Coin(230,150,'gold');m.coins=[a,b];
 m.pointerDown(260,180);assert.ok(b.collected);assert.equal(p.clicks,0);
 m.pointerDown(260,180);assert.ok(!a.collected);assert.equal(p.clicks,1);
 p.chargeTicks=0;m.pointerDown(260,180);assert.ok(a.collected);
});
test('Real coin precedence preserves Walter clicks and Niko pearl collection after overlap clears',()=>{
 const m=new Tank1Model(makeRunRandom(17),3,[23,1],4,0,true,Array.from({length:24},(_,i)=>i));Object.assign(m.walter,{x:200,y:150,cooldown:0,punchTicks:0,turn:0});
 Object.assign(m.niko,{x:229,y:152,pearlTaken:false});
 const pearl=new Coin(230,150,'pearl');m.coins=[pearl];
 m.pointerDown(260,180);assert.ok(pearl.collected);assert.ok(m.niko.pearlTaken);
 assert.equal(m.walter.punchTicks,0);m.pointerDown(260,180);assert.equal(m.walter.punchTicks,40);
});
test('Coin is in front of collectible snot, with the old snot action retained afterward',()=>{
 const m=model(),p=new Food(230,150,0,3);p.snot=true;
 const c=new Coin(230,150,'silver');m.food=[p];m.coins=[c];
 m.pointerDown(260,180);assert.ok(c.collected);assert.ok(!p.pickedUp);
 m.pointerDown(260,180);assert.ok(p.pickedUp);
});
test('Coin and Amp partial-click state survives checkpoint restoration',()=>{
 const m=model([16]),p=readyAmp(m);
 m.fish=[new Fish(400,220,()=>0)];m.coins=[new Coin(230,150,'gold')];
 m.pointerDown(260,180);m.pointerDown(260,180);assert.equal(p.clicks,1);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 for(let i=0;i<2;i++){m.pointerDown(260,180);copy.pointerDown(260,180);assert.deepEqual(captureRun(copy),captureRun(m));}
 assert.equal(m.amp.chargeInterval,3200);
});
test('Amp observer reports actual charge interval changes rather than assuming explicit gate coverage',()=>{
 const m=model([16]),p=readyAmp(m),o=ampCoverageObserver();
 m.fish=[new Fish(400,220,()=>0)];m.coins=[new Coin(230,150,'gold')];
 o.observe(m);const snap=captureRun(m);o.observe(m);assert.deepEqual(captureRun(m),snap);
 o.pointer(m,260,180,()=>m.pointerDown(260,180),'coin');assert.equal(o.result().clicks.length,0);
 for(let i=0;i<3;i++)o.pointer(m,260,180,()=>m.pointerDown(260,180),'explicit');
 assert.equal(o.result().activations.length,1);assert.equal(o.result().clicks.length,3);
 assert.equal(o.result().activations[0].source,'explicit');assert.equal(p.chargeInterval,3200);
});
