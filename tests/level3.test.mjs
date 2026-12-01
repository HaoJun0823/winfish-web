import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Oscar,Sylv,Coin,Niko,loadProfile,completeLevel,saveProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
test('third level uses original egg, weapon, alien and pet setup',()=>{
 const m=new Tank1Model(rng(),3);
 assert.equal(m.money,200);assert.equal(m.eggPrice,2000);assert.equal(m.alienTimer,3000);
 assert.ok(m.stinky);assert.ok(m.niko instanceof Niko);assert.equal(m.weaponLevel,2);
 assert.equal(m.buyOscar(),false);assert.equal(m.buyWeapon(),false);
 m.alienTimer=1;m.tick();assert.equal(m.alien.health,60);assert.equal(m.alien.speedMod,1.6);
});
test('large guppy unlocks food upgrades and Oscar; Oscar purchase alone unlocks egg and weapon',()=>{
 const m=new Tank1Model(rng(),3),f=m.fish[0];f.size=1;f.hunger=400;f.foodAte=f.foodNeeded-1;f.x=150;f.y=140;
 assert.ok(m.dropFood(300,150));Object.assign(m.food[0],{x:170,y:160,delay:0});
 m.tick();
 assert.equal(f.size,2);assert.equal(m.foodQualityUnlocked,true);assert.equal(m.foodQuantityUnlocked,true);
 assert.equal(m.oscarUnlocked,true);assert.equal(m.eggUnlocked,false);assert.equal(m.weaponUnlocked,false);
 m.money=5000;assert.ok(m.buyFoodQuality());assert.equal(m.eggUnlocked,false);
 assert.ok(m.buyOscar());assert.equal(m.money,3800);assert.ok(m.oscars[0] instanceof Oscar);
 assert.equal(m.weaponUnlocked,true);assert.equal(m.eggUnlocked,true);
 assert.ok(m.buyWeapon());assert.equal(m.weaponLevel,3);assert.equal(m.money,2800);
});
test('Niko pearl opens at 1224, spawns at 1233 and disappears after 217 ticks',()=>{
 const n=new Niko(),events=[];let spawned=0;
 for(let i=0;i<1233;i++)n.tick(()=>0,()=>spawned++,x=>events.push(x));
 assert.equal(spawned,1);assert.deepEqual(events,['NIKOOPEN']);assert.equal(n.row,1);
 const c=new Coin(96,251,'pearl');assert.equal(c.value,250);
 for(let i=0;i<216;i++)c.tick();assert.equal(c.removed,false);assert.equal(c.y,251);
 c.tick();assert.equal(c.removed,true);
 for(let i=1233;i<1450;i++)n.tick(()=>0,()=>spawned++,x=>events.push(x));
 assert.equal(n.timer,0);assert.deepEqual(events,['NIKOOPEN','NIKOCLOSE']);
});
test('pearl requires player collection and changes Niko sprite, pays exactly $250',()=>{
 const m=new Tank1Model(rng(),3);m.niko.timer=1232;m.tick();
 const c=m.coins.find(c=>c.kind==='pearl');assert.ok(c);m.pointerDown(c.x+36,c.y+36);
 assert.equal(m.niko.pearlTaken,true);assert.equal(c.collected,true);assert.equal(m.money,200);
 for(let i=0;i<40;i++)m.tick();assert.equal(m.money,450);assert.equal(c.removed,true);
});
test('Oscar consumes only small guppy; hunger increases 900 and diamond production',()=>{
 const m=new Tank1Model(rng(),3);m.oscarUnlocked=true;m.money=1000;assert.ok(m.buyOscar());
 const o=m.oscars[0],g=m.fish[0],big=m.fish[1];
 Object.assign(o,{x:200,y:180,hunger:400,bought:0,coinTicks:0});
 Object.assign(g,{x:200,y:180,size:0,hunger:700});Object.assign(big,{x:200,y:180,size:2,hunger:700});
 m.tick();assert.ok(!m.fish.includes(g));assert.ok(m.fish.includes(big));assert.equal(o.hunger,1299);
 o.coinTicks=o.coinInterval-1;m.tick();assert.ok(m.coins.some(c=>c.kind==='diamond'));
 m.fish=[];m.tick();assert.equal(m.paused,false); // original HasAnyFish includes Oscar
});
test('weapon levels control damage and cap; level three has no beginner warning dialogs',()=>{
 const m=new Tank1Model(rng(),3);m.weaponUnlocked=true;m.money=11000;
 for(let i=0;i<10;i++)assert.ok(m.buyWeapon());
 assert.equal(m.weaponLevel,12);assert.equal(m.buyWeapon(),false);assert.equal(m.money,1000);
 const a=new Sylv(200,130,1,true);m.alien=a;assert.ok(m.shoot(280,210));assert.equal(a.health,24);
 assert.equal(m.shoot(280,210),false);a.hitFlash=0;assert.ok(m.shoot(280,210));assert.equal(m.alien,null);
 m.alienTimer=277;m.tick();m.tick();assert.equal(m.paused,false);assert.equal(m.alienTimer,275);
});
test('level three completes checkpoint and unlocks Itchy; older records still load',()=>{
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const p=loadProfile('Player',store);completeLevel(p,1);completeLevel(p,2);saveProfile(p,store);
 const old=loadProfile('Player',store);assert.equal(old.level,3);
 assert.equal(completeLevel(old,3),2);assert.deepEqual(old.unlockedPets,[0,1,2]);saveProfile(old,store);
 assert.equal(loadProfile('Player',store).level,4);
});
test('third level normal-action win uses Oscar, weapon upgrade, pearls and strong Sylv',()=>{
 const m=new Tank1Model(rng(2026),3);let battles=0,pearls=0,oscarBought=false,upgrade=false;
 for(let i=0;i<80000&&!m.won;i++){
   for(const e of m.drainEvents()){if(e.kind==='gameover')throw Error('All fish died');}
   if(m.alien&&!m.alien.hitFlash){const a=m.alien;m.shoot(a.x+80,a.y+80);if(!m.alien)battles++;}
   for(const c of [...m.coins])if(!c.collected&&!c.removed){m.pointerDown(c.x+36,c.y+36);if(c.kind==='pearl'&&c.collected)pearls++;}
   if(!m.paused){
     if(m.oscarUnlocked&&!oscarBought&&m.money>=1150)oscarBought=m.buyOscar();
     if(m.weaponUnlocked&&!upgrade&&m.money>=1100)upgrade=m.buyWeapon();
     if(m.foodQualityUnlocked&&m.foodType===0&&m.money>=300)m.buyFoodQuality();
     if(m.foodQuantityUnlocked&&m.foodLimit===1&&m.money>=400)m.buyFoodQuantity();
     if(m.guppyUnlocked&&m.money>=200&&m.oscars.length&&!m.fish.some(f=>f.size===0))m.buyGuppy();
     if(m.eggUnlocked&&m.money>=2100)m.buyEgg();
     if(!m.alien&&!m.won&&m.food.length<m.foodLimit){
       const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
       if(target&&target.hunger<490)m.dropFood(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
     }
   }
   m.tick();
 }
 assert.ok(m.won,JSON.stringify({tick:m.tickCount,money:m.money,eggs:m.eggPieces,fish:m.fish.length,oscars:m.oscars.length,battles,pearls}));
 assert.ok(oscarBought&&upgrade&&battles>0&&pearls>0);
 console.log('Tank 1-3 win:',m.tickCount,'ticks,',battles,'aliens,',pearls,'pearls');
});
