import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Coin,Stinky,Sylv,newProfile,completeLevel,saveProfile,loadProfile,profileKey} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
test('checkpoint follows original level and pet progression; fresh profile has 200 shells',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const p=loadProfile('Player',storage);assert.equal(p.shells,200);
 assert.equal(completeLevel(p,1),0);assert.deepEqual(p.unlockedPets,[0]);assert.equal(p.level,2);
 assert.equal(saveProfile(p,storage),true);assert.deepEqual(loadProfile('Player',storage),p);
 assert.equal(loadProfile('Other',storage).level,1);
 assert.equal(completeLevel(p,2),1);saveProfile(p,storage);assert.equal(loadProfile('Player',storage).level,3);
 assert.throws(()=>completeLevel(p,2));map.set(profileKey('Player'),'{}');assert.throws(()=>loadProfile('Player',storage));
});
test('level two starts with Stinky, $200 and $500 eggs, unlocks quality before quantity and eggs',()=>{
 const m=new Tank1Model(rng(),2);assert.equal(m.money,200);assert.equal(m.eggPrice,500);assert.ok(m.stinky instanceof Stinky);
 assert.equal(m.alienTimer,1750);assert.equal(m.buyFoodQuality(),false);
 const f=m.fish[0];f.size=1;f.hunger=400;f.foodAte=f.foodNeeded-1;f.x=150;f.y=140;
 assert.ok(m.dropFood(300,150));Object.assign(m.food[0],{x:170,y:160,delay:0});m.tick();
 assert.equal(f.size,2);assert.equal(m.foodQualityUnlocked,true);assert.equal(m.eggUnlocked,false);
 m.money=1000;assert.ok(m.buyFoodQuality());assert.equal(m.money,800);assert.equal(m.foodType,1);
 assert.equal(m.eggUnlocked,true);assert.ok(m.buyFoodQuantity());assert.equal(m.money,500);assert.equal(m.foodLimit,2);
 assert.ok(m.dropFood(300,150));assert.ok(m.dropFood(310,150));assert.equal(m.food[1].type,1);
 assert.equal(m.dropFood(320,150),false);assert.equal(m.money,490);
});
test('Stinky collects a nearby coin, hides during battle and unrolls afterward',()=>{
 const m=new Tank1Model(rng(),2);const pet=m.stinky;pet.x=100;
 const c=new Coin(104,360,'gold',20);m.coins.push(c);m.tick();
 assert.equal(m.money,235);assert.equal(m.coins.length,0);
 m.alien=new Sylv(300,130,1);for(let i=0;i<9;i++)m.tick();
 assert.equal(pet.shell,9);const d=new Coin(pet.x+4,360,'silver',20);m.coins.push(d);m.tick();assert.equal(d.removed,false);
 m.alien=null;for(let i=0;i<9;i++)m.tick();assert.equal(pet.shell,0);assert.equal(d.removed,true);
});
test('first alien warning sequence, freeze hunger/coin drops, nine accepted shots, diamond reward',()=>{
 const m=new Tank1Model(rng(),2);m.alienTimer=277;
 m.tick();assert.equal(m.paused,true);assert.deepEqual(m.drainEvents().filter(e=>e.kind==='warning'),[{kind:'warning',tip:0}]);m.acceptWarning();
 m.tick();assert.equal(m.paused,true);assert.deepEqual(m.drainEvents().filter(e=>e.kind==='warning'),[{kind:'warning',tip:1}]);m.acceptWarning();
 m.tick();m.tick();assert.equal(m.alienTimer,275);assert.equal(m.message,'ENEMY APPROACHING');
 m.alienTimer=1;m.tick();assert.ok(m.alien instanceof Sylv);assert.equal(m.alien.health,50);
 const f=m.fish[0],h=f.hunger;assert.equal(m.dropFood(200,200),false);
 let hits=0;
 while(m.alien&&hits<9){
  const a=m.alien;assert.equal(m.shoot(a.x+80,a.y+80),true);hits++;
  if(m.alien){
   assert.equal(m.shoot(a.x+80,a.y+80),false);
   // Alien::Update returns during the initial hidden phase, before the
   // hit-flash decrement. Exactly ten *processed* updates release it.
   const hidden=Math.max(0,a.spawn-9);
   for(let i=0;i<hidden;i++){m.tick();assert.equal(a.hitFlash,10);}
   for(let i=0;i<10;i++){m.tick();assert.equal(a.hitFlash,9-i);}
  }
 }
 assert.equal(hits,9);assert.equal(m.alien,null);assert.ok(m.coins.some(c=>c.kind==='diamond'));
 assert.equal(f.hunger,h);assert.equal(m.alienTimer,3000);
});
test('second level starvation has no beginner rescue or loan',()=>{
 const m=new Tank1Model(rng(),2);m.money=0;assert.equal(m.dropFood(300,150),false);assert.equal(m.paused,false);
 for(const f of m.fish)f.hunger=1;m.tick();
 assert.equal(m.fish.length,0);assert.ok(m.drainEvents().some(e=>e.kind==='gameover'));
 assert.equal(m.paused,true);m.acceptRescue();assert.equal(m.fish.length,0);
});
test('level two normal-action simulation wins without forcing money or growth',()=>{
 const m=new Tank1Model(rng(2026),2);let hits=0,attacks=0;
 for(let i=0;i<48000&&!m.won;i++){
  for(const e of m.drainEvents()){if(e.kind==='warning')m.acceptWarning();if(e.kind==='gameover')throw Error('All fish died');}
  if(m.alien){const a=m.alien;if(!a.hitFlash){if(m.shoot(a.x+80,a.y+80))hits++;if(!m.alien)attacks++;}}
  for(const c of [...m.coins])if(!c.collected&&!c.removed)m.pointerDown(c.x+36,c.y+36);
  if(!m.paused){
    if(m.foodQualityUnlocked&&m.foodType===0&&m.money>=205)m.buyFoodQuality();
    if(m.foodQuantityUnlocked&&m.foodLimit===1&&m.money>=305)m.buyFoodQuantity();
    if(m.eggUnlocked&&m.money>=510)m.buyEgg();
    if(!m.alien&&m.food.length<m.foodLimit&&!m.won){
      const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
      if(target&&target.hunger<490)m.dropFood(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
    }
  }
  m.tick();
 }
 assert.equal(m.won,true,JSON.stringify({money:m.money,egg:m.eggPieces,fish:m.fish.map(f=>({size:f.size,hunger:f.hunger,foodAte:f.foodAte})),ticks:m.tickCount,attacks}));
 assert.ok(attacks>0);
 console.log('Tank 1-2 ordinary-action win:',m.tickCount,'ticks,',attacks,'aliens,',hits,'hits');
});
