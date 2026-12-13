import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,completeLevel,completeBonus,completeBoss,beginBonusAdventure,beginLevelBonus,completeRepeatBoss,bonusItem,purchaseBonus,petLimit,saveProfile,loadProfile,validatePetSelection,BonusRound,Tank1Model,Food,Coin,Brinkley,Nostradamus,Stanley,Walter,Vert,Presto,Sylv,prestoPosition} from '../dist/index.js';
const all=Array.from({length:24},(_,i)=>i);
function rng(seed=2026){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(pets,level=1)=>new Tank1Model(rng(),level,pets,1,0,true,all,4);
function finished(){const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,100);}for(let l=1;l<=5;l++)completeLevel(p,l);completeBoss(p,[]);return p;}
function reload(p){const map=new Map(),s={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};saveProfile(p,s);return loadProfile(p.name,s);}
test('Sequential shop: six native prices, no bypass, correct limits, reload after each purchase',()=>{
 const p=finished(),prices=[20000,25000,30000,35000,40000,45000];
 assert.equal(purchaseBonus(p),false);assert.equal(p.bonusItemId,undefined);
 for(let i=0;i<6;i++){
  p.shells=prices[i]-1;assert.equal(purchaseBonus(p),false);p.shells++;
  assert.equal(purchaseBonus(p,i+1),false);assert.equal(bonusItem(p).price,prices[i]);
  assert.ok(purchaseBonus(p,i));assert.equal(p.shells,0);assert.equal(p.bonusItemId,i+1);
  assert.equal(p.unlockedPets.length,20+Math.min(i+1,4));assert.deepEqual(reload(p),p);
  assert.equal(petLimit(p),i>=4?4:3);assert.equal(petLimit(p,true),i>=5?7:i>=4?4:3);
 }
 assert.equal(bonusItem(p),null);assert.equal(purchaseBonus(p),false);
});
test('Early purchases survive original pet unlocks and save/reload',()=>{
 const p=newProfile('Player');p.shells=20000;assert.ok(purchaseBonus(p));
 assert.equal(completeLevel(p,1),0);assert.deepEqual(p.unlockedPets,[0,20]);assert.deepEqual(reload(p),p);
});
test('Bonus Adventure restarts, preserves all pets and rewards after each of 20 levels',()=>{
 const p=finished(),shells=p.shells;assert.ok(beginBonusAdventure(p));
 assert.equal(p.tank,1);assert.equal(p.level,1);assert.equal(p.cyraxWins,1);assert.ok(!beginBonusAdventure(p));
 for(let t=1;t<=4;t++)for(let l=1;l<=5;l++){
  assert.equal(p.tank,t);assert.equal(p.level,l);beginLevelBonus(p,l);assert.deepEqual(reload(p),p);
  assert.throws(()=>beginLevelBonus(p,l));completeBonus(p,100);assert.throws(()=>completeBonus(p,100));
 }
 assert.equal(p.tank,5);assert.equal(p.level,1);assert.equal(p.shells,shells+2000);
 assert.equal(completeRepeatBoss(p,[0]),5000);assert.equal(p.cyraxWins,2);assert.equal(p.level,2);
 assert.throws(()=>completeRepeatBoss(p,[]));assert.deepEqual(reload(p),p);
 for(let count=3;count<=8;count++){beginBonusAdventure(p);p.tank=5;p.level=1;assert.equal(completeRepeatBoss(p,[]),Math.min(25000,(count-1)*5000));}
});
test('Native shell round durations for all tanks and levels',()=>{
 for(let t=1;t<=4;t++)for(let l=1;l<=6;l++)assert.equal(new BonusRound(rng(),()=>{},t,l).seconds,5+5*t+l-1);
});
test('Pet cap validates four standard and seven virtual selections only when allowed',()=>{
 assert.throws(()=>validatePetSelection(all,[0,1,2,3]));
 assert.deepEqual(validatePetSelection(all,[0,1,2,19],4),[0,1,2,19]);
 assert.deepEqual(validatePetSelection(all,[0,1,2,19,20,21,22],7),[0,1,2,19,20,21,22]);
 assert.throws(()=>validatePetSelection(all,[0,1,2,19,20],4));
});
test('Presto copies an existing pet without replacing it, cooldown lasts 360 updates',()=>{
 const m=model([6,19]);assert.ok(m.presto instanceof Presto);assert.equal(m.prestoCooldown,0);
 const original=m.vert;assert.ok(m.rightClick(m.presto.x+40,m.presto.y+40));
 assert.ok(m.morphPresto(6));assert.ok(m.prestoForm instanceof Vert);assert.equal(m.vert,original);assert.notEqual(m.prestoForm,original);
 assert.equal(m.petCopies('vert').length,2);assert.equal(m.morphPresto(0),false);
 const drops=new Set();for(let i=0;i<359;i++){for(const f of m.fish)f.hunger=800;m.tick();for(const c of m.coins)if(c.kind==='gold')drops.add(c);}
 assert.equal(m.prestoCooldown,1);m.tick();assert.equal(m.prestoCooldown,0);
 assert.ok(drops.size>=2);assert.ok(m.morphPresto(19));assert.ok(m.presto instanceof Presto);assert.equal(m.prestoCooldown,0);
 assert.equal(m.vert,original);assert.equal(m.petCopies('vert').length,1);
});
test('Presto unlock restrictions and 24 non-overlapping native dialog positions',()=>{
 const m=new Tank1Model(rng(),1,[19],1,0,true,all.slice(0,20));
 assert.equal(m.morphPresto(20),false);
 const seen=new Set();for(let i=0;i<24;i++){const [x,y]=prestoPosition(i);assert.ok(x>=0&&x+50<=640&&y>=0&&y+50<=480);assert.ok(!seen.has(x+','+y));seen.add(x+','+y);}
});
test('Brinkley rewards every third pellet, native reward hierarchy and dollar value',()=>{
 const p=new Brinkley(200,200),drops=[];
 for(let i=1;i<=135;i++){
  // Feed at a controlled contact point, but respect the reference 45
  // update cooldown instead of injecting 135 meals on consecutive ticks.
  const food=new Food(p.x+20,p.y+20,0,3);p.tick([food],false,()=>0,t=>drops.push(t),()=>{});
  assert.ok(food.removed);assert.equal(p.chew,45);
  for(let wait=0;wait<44;wait++)p.tick([],false,()=>0,t=>drops.push(t),()=>{});
  assert.equal(p.chew,1);
 }
 assert.equal(drops.length,45);assert.deepEqual([drops[0],drops[4],drops[14],drops[44]],[1,2,3,4]);
 assert.deepEqual([1,2,3,4].map(t=>new Coin(0,0,'bonus-shell'+t).value),[40,200,500,2000]);
});
test('Nostradamus drops delayed falling snot; collection gives one dollar; starving guppy conversion',()=>{
 const m=model([21]);const p=m.nostradamus;p.dropTicks=p.interval-1;m.tick();
 const food=m.food.find(f=>f.snot);assert.ok(food);assert.equal(food.delay,20);
 assert.equal(food.bounced,false);assert.ok([3,4].includes(food.frameDelay));const cash=m.money;
 m.pointerDown(food.x+20,food.y+20);m.pointerUp();assert.ok(food.pickedUp);
 for(let i=0;i<60;i++)m.tick();assert.equal(m.money,cash+1);
 const f=m.fish[0];f.x=200;f.y=200;f.hunger=100;f.vx=f.vy=0;f.bought=0;
 const snot=new Food(220,220,0,3);snot.snot=true;m.food=[snot];m.tick();
 assert.ok(f.dead);assert.equal(m.convertedNoses.length,1);assert.equal(m.petCopies('nostradamus').length,2);
});
test('Stanley launches a ball at an eligible enemy and damages it',()=>{
 const m=model([22],2),p=m.stanley;
 assert.ok(p instanceof Stanley);const a=new Sylv(p.x-40,p.y-40,1,true);a.spawn=0;a.age=1;m.alien=a;p.launchTicks=100;
 const h=a.health;m.tick();assert.equal(a.health,h-15);
});
test('Walter five punches then 360 tick recharge',()=>{
 const p=new Walter(200,200);
 let hits=0;
 for(let i=0;i<5;i++){p.turn=0;assert.ok(p.click(p.x+40,p.y+40));for(let j=0;j<40;j++)p.tick(()=>0,()=>hits++);}
 assert.ok(hits>0);assert.equal(p.uses,0);assert.equal(p.cooldown,320);assert.equal(p.click(p.x+40,p.y+40),false);
 for(let i=0;i<320;i++)p.tick(()=>0,()=>{});
 p.turn=0;assert.ok(p.click(p.x+40,p.y+40));
});
test('Normal-action Bonus Adventure 1-1 win with Presto and no beginner rescue',()=>{
 const m=model([1,6,19]);assert.equal(m.beginner,false);assert.ok(m.morphPresto(6));
 for(let i=0;i<30000&&!m.won;i++){
  if(m.paused)throw Error(`Bonus Adventure failed at ${m.tickCount}`);
  for(const c of [...m.coins])if(!c.collected&&!c.removed){m.pointerDown(c.x+36,c.y+36);m.pointerUp();}
  const f=m.fish.filter(f=>f.hunger<490).sort((a,b)=>a.hunger-b.hunger)[0];
  if(f&&m.food.length<m.foodLimit)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
  if(m.eggUnlocked&&m.money>=m.eggPrice+10)m.buyEgg();
  m.tick();
 }
 assert.ok(m.won);console.log('Bonus Adventure 1-1:',m.tickCount,'updates');
});
