import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,RULES,Coin} from '../dist/index.js';
function rng(seed=1){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
function tick(m,n){for(let i=0;i<n;i++)m.tick();}
test('original Tank 1-1 starts with $200, two small fish, two growth points and hidden shop slots',()=>{
 const m=new Tank1Model(rng());
 assert.equal(m.money,200);assert.equal(m.fish.length,2);assert.ok(m.fish.every(f=>f.size===0&&f.foodAte===2&&f.foodNeeded>=4&&f.foodNeeded<=6));
 assert.equal(m.guppyUnlocked,false);assert.equal(m.eggUnlocked,false);
 assert.equal(m.buyGuppy(),false);assert.equal(m.buyEgg(),false);
});
test('food costs $5, caps at one pellet, and refunds blocked purchase',()=>{
 const m=new Tank1Model(rng());assert.equal(m.dropFood(0,0),false);
 assert.equal(m.dropFood(200,100),true);assert.equal(m.money,195);
 assert.equal(m.dropFood(300,120),false);assert.equal(m.money,195);assert.equal(m.food.length,1);
 const y=m.food[0].y;m.tick();assert.equal(m.food[0].y,y+1.5);
});
test('eating, growth, beginner hunger reset, shop unlock, and coin interval',()=>{
 const m=new Tank1Model(rng());const f=m.fish[0];
 // Isolate collision on exact known coordinates; still use the real feeding action.
 f.hunger=400;f.foodAte=f.foodNeeded-1;f.x=150;f.y=140;
 // Drop slightly outside fish bounds, then move pellet into the collision rect
 // to test the food-consumption rule independently of swimming behavior.
 assert.ok(m.dropFood(300,150));m.food[0].x=170;m.food[0].y=160;m.food[0].delay=0;
 m.tick();assert.equal(f.size,1);assert.equal(f.foodAte,0);assert.equal(f.hunger,800);assert.equal(m.guppyUnlocked,true);
 f.coinTicks=f.coinInterval-1;m.tick();assert.equal(m.coins[0].kind,'silver');assert.equal(m.coins[0].value,15);
 f.hunger=400;f.foodAte=f.foodNeeded-1;
 assert.ok(m.dropFood(300,150));Object.assign(m.food[0],{x:f.x+20,y:f.y+20,delay:0});
 m.tick();assert.equal(f.size,2);assert.equal(m.eggUnlocked,true);
 f.coinTicks=f.coinInterval-1;m.tick();assert.ok(m.coins.some(c=>c.kind==='gold'));
});
test('collected coin animates to counter before credit, cannot be collected twice',()=>{
 const m=new Tank1Model(rng()),c=new Coin(210,200,'gold');m.coins.push(c);
 m.pointerDown(245,235);assert.equal(c.collected,true);assert.equal(m.money,200);assert.equal(m.pendingMoney,35);
 tick(m,35);assert.equal(m.money,235);assert.equal(m.coins.length,0);
});
test('pause, beginner rescue and out-of-money loan',()=>{
 const m=new Tank1Model(rng());
 m.setPaused(true);const count=m.tickCount;m.tick();assert.equal(m.tickCount,count);
 assert.equal(m.dropFood(300,100),false);m.setPaused(false);
 for(const f of m.fish)f.hunger=-499;m.tick();
 assert.equal(m.fish.length,0);assert.ok(m.drainEvents().some(e=>e.kind==='rescue'));
 assert.equal(m.paused,true);m.acceptRescue();assert.equal(m.fish.length,1);assert.equal(m.paused,false);
 m.money=0;assert.equal(m.dropFood(300,100),false);
 assert.ok(m.drainEvents().some(e=>e.kind==='loan'));m.acceptLoan();assert.equal(m.money,100);
});
test('three $150 egg pieces win; subsequent purchases are blocked',()=>{
 const m=new Tank1Model(rng());m.money=450;m.eggUnlocked=true;
 assert.equal(m.buyEgg(),true);assert.equal(m.buyEgg(),true);assert.equal(m.buyEgg(),true);
 assert.equal(m.money,0);assert.equal(m.eggPieces,3);assert.equal(m.won,true);assert.equal(m.buyEgg(),false);
});
test('full first-tank simulation can be won using ordinary feeding, coin collection and purchases',()=>{
 const m=new Tank1Model(rng(2026));
 for(let i=0;i<24000&&!m.won;i++){
   for(const e of m.drainEvents()){
     if(e.kind==='loan')m.acceptLoan();if(e.kind==='rescue')m.acceptRescue();
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed)m.pointerDown(c.x+36,c.y+36);
   if(m.eggUnlocked&&m.money>=150)m.buyEgg();
   if(!m.food.length&&!m.won&&!m.paused){
     const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
     if(target&&target.hunger<480){
       // Feed just below the fish's body so the pellet remains in the chase path.
       const x=Math.max(31,Math.min(586,target.x+25)),y=Math.max(61,Math.min(399,target.y+18));
       m.dropFood(x,y);
     }
   }
   m.tick();
 }
 assert.equal(m.won,true,JSON.stringify({money:m.money,egg:m.eggPieces,fish:m.fish.map(f=>({size:f.size,hunger:f.hunger,foodAte:f.foodAte})),ticks:m.tickCount}));
 assert.ok(m.tickCount>0);
 console.log('Full normal-action run completed after',m.tickCount,'logic ticks');
});
