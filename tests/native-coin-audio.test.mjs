// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {classicCoinPickupSound} from '../dist/gameplay/CoinAudio.js';
const expected={
 silver:'POINTS',gold:'POINTS',star:'POINTS',diamond:'DIAMOND','penta-diamond':'DIAMOND',
 pearl:'PEARL','gekko-pearl':'PEARL',larva:'POINTS',bomb:'POINTS',treasure:'TREASURE',
 'bonus-shell1':'POINTS','bonus-shell2':'DIAMOND','bonus-shell3':'PEARL','bonus-shell4':'BONUSCOLLECT'
};
const board=(pets=[])=>new Tank1Model(makeRunRandom(17),3,pets,4);
test('Original pickup samples distinguish each Adventure collectible and Brinkley shell tier',()=>{
 for(const [kind,name] of Object.entries(expected)){
  assert.equal(classicCoinPickupSound(kind),name,kind);
  const m=board(),c=new Coin(200,200,kind);
  m.coins=[c];m.drainEvents();const money=m.money,seed=m.random.snapshotState();
  m.pointerDown(236,236);
  assert.ok(c.collected,kind);
  assert.equal(m.money,money);assert.equal(m.random.snapshotState(),seed);
  assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),[name],kind);
  m.pointerUp();
 }
});
test('Stinky and Clyde use the original sample for auto-collected ordinary treasure, pearl and diamonds',()=>{
 for(const [pet,key,y] of [[0,'stinky',360],[5,'clyde',220]]){
  for(const kind of ['treasure','gekko-pearl','penta-diamond','diamond','gold']){
   const m=board([pet]),p=m[key];
   Object.assign(p,{x:200,y,vx:0,vy:0});
   const c=new Coin(204,y+4,kind);
   m.coins=[c];m.drainEvents();const money=m.money;
   m.tick();
   assert.ok(c.removed,`${key}:${kind}`);
   assert.equal(m.money,money+c.value);
   assert.deepEqual(m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name),[expected[kind]]);
  }
 }
});
test('Pickup audio does not repeat after restoring a collected coin; credit arrives once',()=>{
 const m=board(),c=new Coin(200,40.5,'treasure');m.coins=[c];
 // Use direct existing collection dispatch: the click must be in tank bounds.
 m.collectPointerCoin(c);
 const events=m.drainEvents();assert.equal(events.filter(e=>e.kind==='sound'&&e.name==='TREASURE').length,1);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap))),money=m.money;
 for(let i=0;i<4;i++){m.tick();copy.tick();assert.deepEqual(captureRun(copy),captureRun(m));}
 assert.equal(m.money,money+c.value);
 assert.equal(m.coins.length,0);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='TREASURE').length,0);
 assert.equal(copy.drainEvents().filter(e=>e.kind==='sound'&&e.name==='TREASURE').length,0);
});
