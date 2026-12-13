// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeRunRandom,captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from '../tools/qa/native-physical-driver.mjs';
import {makeCommandResources} from '../tools/qa/native-command-resources.mjs';
const all=Array.from({length:24},(_,i)=>i);
const fixture=(mode='time-trial',unlocked=all,pets=[])=>{
 const m=new Tank1Model(makeRunRandom(2026),5,pets,4,0,false,unlocked,3,mode);
 const b=m.breeders[0];Object.assign(b,{x:200,y:150,hunger:200,vx:0,vy:0,
  size:1,foodNeeded:5,foodAte:4,birthTicks:0,birthInterval:1000,state:0,specialTimer:3});
 m.food=[];m.alienTimer=10000;return {m,b};
};
const snapshot=m=>JSON.parse(JSON.stringify(captureRun(m)));
test('Large Breeder meal unlocks random-pet slot in Time Trial before any Oscar purchase',()=>{
 for(const tier of [0,1,2]){
  const {m,b}=fixture();b.foodAte=b.foodNeeded-(tier+1);
  m.food=[new Food(220,170,0,3,tier)];
  assert.equal(m.eggUnlocked,false);assert.equal(m.buyEgg(),false);
  m.tick();
  assert.equal(b.size,2);assert.equal(m.slotUnlocked(11),true);
  assert.equal(m.oscars.length,0);assert.equal(m.oscarUnlocked,false);
  assert.equal(b.foodAte,0);assert.ok(b.birthInterval>=500&&b.birthInterval<700);
  assert.equal(m.eggPrice,100);assert.equal(m.eggPieces,0);assert.equal(m.won,false);
 }
});
test('Small-to-medium and already-large meals do not unlock the Time Trial egg',()=>{
 const a=fixture();a.b.size=0;a.m.food=[new Food(220,170,0,3)];a.m.tick();
 assert.equal(a.b.size,1);assert.equal(a.m.breederUnlocked,true);assert.equal(a.m.eggUnlocked,false);
 const c=fixture();c.b.size=2;c.m.food=[new Food(220,170,0,3)];c.m.tick();
 assert.equal(c.b.size,2);assert.equal(c.m.eggUnlocked,false);
});
test('Large growth leaves Adventure and Challenge egg progression unchanged',()=>{
 for(const mode of ['adventure','challenge']){
  const {m,b}=fixture(mode);m.food=[new Food(220,170,0,3)];m.tick();
  assert.equal(b.size,2);assert.equal(m.eggUnlocked,false,mode);
 }
});
test('Real Board host creates the random-pet button after Breeder growth and dispatches physical purchase',()=>{
 const {m,b}=fixture('time-trial',[0,1,2,3],[3]);
 const res=makeCommandResources(),commands=[];
 const h=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(cs){commands.push(...cs);}}});
 try{
  assert.equal(h.board.slots.has(11),false);
  m.food=[new Food(220,170,0,3)];h.tick();
  assert.equal(b.size,2);
  const slot=h.board.slots.get(11);assert.ok(slot);
  for(let i=0;i<9;i++)h.tick();
  h.game.DrawFrame();assert.ok(commands.length>0);
  const price=m.money;const before=m.availableTrialPets.length;
  h.click(slot.mX+29,slot.mY+30);
  assert.equal(m.money,price-100);assert.equal(m.availableTrialPets.length,before-1);
  assert.equal(m.trialPurchasedPets.length,1);assert.equal(m.eggPieces,0);
  assert.equal(m.eggPrice,200);
 }finally{h.close();res.Dispose();}
});
test('Random-pet candidate order follows numeric IDs independent of profile unlock order',()=>{
 const {m}=fixture('time-trial',[19,13,3,1,0,2],[3,19]);
 assert.ok(m.morphPresto(2));
 assert.deepEqual(m.availableTrialPets,[0,1,13]);m.eggUnlocked=true;
 m.rand=n=>0;
 assert.equal(m.buyEgg(),true);assert.deepEqual(m.trialPurchasedPets,[0]);
 assert.deepEqual(m.availableTrialPets,[1,13]);
});
test('Purchase every available pet and cap each doubled price at 99999',()=>{
 const {m}=fixture();m.eggUnlocked=true;m.money=9999999;
 let expected=100,total=0;
 for(let i=0;i<23;i++){
  assert.equal(m.eggPrice,expected);const before=m.money;
  assert.equal(m.buyEgg(),true);assert.equal(m.money,before-expected);
  total+=expected;expected=Math.min(99999,expected*2);
  assert.equal(m.eggPrice,expected);assert.equal(m.eggPieces,0);
  assert.equal(m.won,false);
 }
 assert.equal(m.trialPurchasedPets.length,23);assert.equal(new Set(m.trialPurchasedPets).size,23);
 assert.ok(!m.trialPurchasedPets.includes(19));assert.deepEqual(m.availableTrialPets,[]);
 assert.equal(m.money,9999999-total);assert.equal(m.eggPrice,99999);
 const before=m.money;assert.equal(m.buyEgg(),false);assert.equal(m.money,before);
});
test('Old over-cap price snapshot round trips but effective display and debit use cap',()=>{
 const {m}=fixture();m.eggUnlocked=true;m.trialEggPrice=102400;m.money=99999;
 const old=snapshot(m),copy=restoreRun(old);
 assert.deepEqual(snapshot(copy),old);assert.equal(copy.eggPrice,99999);
 assert.equal(copy.buyEgg(),true);assert.equal(copy.money,0);
 assert.equal(copy.trialEggPrice,99999);assert.equal(copy.trialPurchasedPets.length,1);
});
test('Growth, purchase, price and RNG survive JSON checkpoint and continue deterministically',()=>{
 const {m,b}=fixture('time-trial',[0,1,2,3],[3]);
 m.food=[new Food(220,170,0,3)];const copy=restoreRun(snapshot(m));
 m.tick();copy.tick();assert.equal(b.size,2);assert.equal(copy.eggUnlocked,true);
 assert.deepEqual(snapshot(m),snapshot(copy));
 assert.equal(m.buyEgg(),true);assert.equal(copy.buyEgg(),true);
 assert.deepEqual(snapshot(m),snapshot(copy));
 for(let i=0;i<120;i++){m.tick();copy.tick();assert.deepEqual(snapshot(m),snapshot(copy));}
 assert.deepEqual(m.drainEvents(),copy.drainEvents());
});
