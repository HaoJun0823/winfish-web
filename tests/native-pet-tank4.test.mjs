// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNativePetRandom,makeNativeWidgetRandom, nativeStreams} from '../dist/gameplay/NativeRandom.js';
import {nativeTank4Prelude} from '../dist/gameplay/NativeTank4Start.js';
import {Tank1Model,Fish} from '../dist/gameplay/Tank1Model.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Sylv,Psychosquid} from '../dist/gameplay/Level2Entities.js';
import {initialPetMotion} from '../dist/gameplay/NativeFishTypePet.js';
const make=(pets=[3,13,16],seed=2026,order='rtl')=>new Tank1Model(makeNativePetRandom(seed,seed,order),4,pets,4);
test('native motion restores Fish::Init state without additional random draws',()=>{
 for(const order of ['rtl','ltr'])for(const pets of [[3,13,16],[3,13,17]]){
  const r=makeNativePetRandom(2026,2026,order),start=nativeTank4Prelude(r.native,pets);
  const m=make(pets,2026,order),parent=new Tank1Model(makeNativeWidgetRandom(2026,2026,order),4,pets,4);
  for(const a of start.pets){
   const p=m[{3:'prego',13:'blip',16:'amp',17:'gash'}[a.id]];
   assert.deepEqual(p.nativeMotion,initialPetMotion(a.x,a.y,a.state));
   assert.deepEqual([p.x,p.y,p.vx,p.prev,p.vy,p.speedMod],[a.x,a.y,a.vx,a.prev,-.5,a.speedMod]);
  }
  assert.deepEqual(captureRun(m).rng.seed,captureRun(parent).rng.seed);
  assert.deepEqual(captureRun(m).rng.global,captureRun(parent).rng.global);
 }
});
test('actual pet timer draws at tick21, not age40',()=>{
 const r=makeNativePetRandom(2026,2026),m=new Tank1Model(r,4,[13],4),log=[];
 r.native.seed.trace=d=>{if(d.site.startsWith('FishTypePet::'))log.push([m.tickCount,d.site]);};
 for(let i=0;i<64;i++)m.tick();
 assert.deepEqual(log.filter(x=>x[1].endsWith('/stateChance')).map(x=>x[0]),[21,42,63]);
 assert.equal(m.blip.age,64);assert.equal(m.blip.nativeMotion.stateTimer,1);
});
test('Prego birth uses previous displayed coordinate, newborn is updated in same frame',()=>{
 const m=make([3]);const p=m.prego;
 p.birthTicks=p.birthInterval-1;p.x=250;p.y=240;p.vx=1;p.prev=1;p.vy=-.5;
 p.nativeMotion={...initialPetMotion(250.75,240.5,1),specialTimer:0};
 const births=[],spawn=m.spawnOrdinaryGuppy;
 m.spawnOrdinaryGuppy=function(x,y){births.push([x,y]);return spawn.call(this,x,y);};
 m.tick();assert.deepEqual(births,[[257,265]]);assert.equal(m.fish[0].age,1);
 assert.equal(p.birthTicks,0);assert.equal(p.birthInterval,930);
});
test('Prego suppresses direction reversal close to birth and preserves double coordinates',()=>{
 const m=make([3]),p=m.prego;
 p.birthTicks=750;p.birthInterval=930;p.x=200;p.y=200;p.vx=.5;p.prev=1;
 p.nativeMotion={...initialPetMotion(200.25,200.75,2),specialTimer:40};
 m.tickPrego(p);assert.equal(p.vx,0);assert.equal(p.turn,0);assert.equal(p.nativeMotion.xd,200.25);
});
test('Amp charges only without aliens and changes pulse only outside turn',()=>{
 const m=make([16]),p=m.amp;
 p.chargeTicks=2999;p.turn=10;p.prev=1;p.vx=1;p.vy=8;p.nativeMotion=initialPetMotion(p.x,p.y,3);
 m.aliens=[new Sylv(200,180,1)];m.tickAmp(p);
 assert.equal(p.chargeTicks,2999);assert.equal(p.pulse,0);assert.equal(p.vy,.5);
 m.aliens=[];m.tickAmp(p);assert.equal(p.chargeTicks,3000);
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='EEL2'));
});
test('Gash hungry branch consumes chomp RNG and restarts hunger timer before DropCoin',()=>{
 const r=makeNativePetRandom(2026,2026),m=new Tank1Model(r,4,[17],4),p=m.gash,draws=[];
 p.x=220;p.y=220;p.nativeMotion=initialPetMotion(220,220,0);p.hungerTicks=1571;
 const prey=new Fish(220,220,()=>0);m.fish.push(prey);
 r.native.seed.trace=d=>draws.push(d.site);m.tickGash(p);
 assert.equal(prey.dead,true);assert.equal(p.hungerTicks,1);
 assert.ok(draws.some(s=>s==='Board::PlaychompSound'));
});
test('Gash contact checks list order rather than only steering target',()=>{
 const m=make([17]),p=m.gash;
 p.x=220;p.y=220;p.nativeMotion=initialPetMotion(220,220,0);p.hungerTicks=1571;
 const first=new Fish(235,220,()=>0),nearest=new Fish(220,220,()=>0);m.fish.push(first,nearest);
 m.tickGash(p);assert.equal(first.dead,true);assert.equal(nearest.dead,false);
});
test('Gash heals-only enemy still skips ordinary wander but consumes state timer',()=>{
 const m=make([17]),p=m.gash,enemy=new Psychosquid(220,220,1,()=>0);
 enemy.healing=true;m.aliens.push(enemy);p.vx=0;p.vy=0;p.nativeMotion=initialPetMotion(220,220,1);p.x=220;p.y=220;
 p.nativeMotion.stateTimer=20;const hunger=p.hungerTicks;m.tickGash(p);
 assert.equal(p.vx,0);assert.equal(p.vy,0);assert.equal(p.hungerTicks,hunger);assert.equal(p.nativeMotion.stateTimer,0);
});
test('pet save mode round trip and reject missing, malformed or old-mode motion',()=>{
 for(const order of ['rtl','ltr']){
  const m=make([3,13,17],2026,order);for(let i=0;i<180;i++)m.tick();
  const s=captureRun(m);assert.equal(s.rng.algorithm,'native-mt-tank4-pet-experiment');
  const b=restoreRun(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(captureRun(b),s);
  for(let i=0;i<120;i++){m.tick();b.tick();assert.deepEqual(captureRun(m),captureRun(b));}
  for(const alter of [
   a=>delete a.entities.find(e=>e.tag==='Prego').state.nativeMotion,
   a=>a.entities.find(e=>e.tag==='Prego').state.nativeMotion.stateTimer=21,
   a=>a.entities.find(e=>e.tag==='Prego').state.nativeMotion.xd+=2,
   a=>delete a.state.nativePunchAt,
   a=>{a.rng.algorithm='native-mt-tank4-widget-experiment';delete a.state.nativePunchAt;}
  ]){const bad=JSON.parse(JSON.stringify(s));alter(bad);assert.throws(()=>restoreRun(bad));}
 }
});
