import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,adventureConfig,Fish,Food,Coin,Grubber,Gekko,Gus,Destructor,Psychosquid,Sylv,Wadsworth,Seymour,Shrapnel,newProfile,completeLevel,completeBonus,loadProfile,saveProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(l,pets=[1,3,9],seed=17)=>new Tank1Model(rng(seed),l,pets,3);
test('Tank 3 native prices and exact shop unlock sequence',()=>{
 assert.deepEqual([1,2,3,4,5].map(l=>adventureConfig(3,l).eggPrice),[1000,5000,7500,10000,15000]);
 for(const l of [1,2,3]){
  const m=model(l),f=m.fish[0];
  assert.equal(m.niko.x,65);assert.equal(m.niko.y,156);
  Object.assign(f,{size:1,foodAte:f.foodNeeded-1,hunger:400,x:150,y:140});
  m.food.push(new Food(170,160,0,3));m.tick();
  assert.equal(f.size,2);assert.ok(m.grubberUnlocked&&m.foodQualityUnlocked&&m.foodQuantityUnlocked);
  assert.ok(!m.potionUnlocked&&!m.oscarUnlocked&&!m.eggUnlocked&&!m.gekkoUnlocked);
  m.money=5000;assert.ok(m.buyGrubber());assert.equal(m.money,4250);
  assert.equal(m.eggUnlocked,l===1);assert.equal(m.gekkoUnlocked,l!==1);
  assert.equal(m.weaponUnlocked,false);
  if(l!==1){assert.ok(m.buyGekko());assert.equal(m.money,2250);assert.ok(m.eggUnlocked&&m.weaponUnlocked);assert.ok(m.buyWeapon());assert.equal(m.money,250);}
 }
});
test('Grubber only eats small guppies, gains 1000 hunger, produces 300–499 tick larva',()=>{
 const m=model(1,[]);m.money=1000;m.grubberUnlocked=true;assert.ok(m.buyGrubber());
 const f=m.grubbers[0],g=m.fish[0],big=m.fish[1];
 assert.ok(f instanceof Grubber);assert.ok(f.coinInterval>=300&&f.coinInterval<=499);
 Object.assign(f,{x:200,y:300,hunger:400,bought:0,coinTicks:f.coinInterval-1});
 Object.assign(g,{x:200,y:300,size:0,hunger:700});
 Object.assign(big,{x:200,y:300,size:2,hunger:700});
 m.tick();assert.ok(g.dead&&!big.dead);assert.equal(f.hunger,1399);assert.ok(m.coins.some(c=>c.kind==='larva'&&c.value===150));
});
test('larva rises, cannot be clicked below 320, credits $150 or disappears above y=64',()=>{
 const c=new Coin(150,325,'larva');assert.equal(c.hit(185,360),false);
 for(let i=0;i<6;i++)c.tick();assert.equal(c.y,319);assert.ok(c.hit(185,350));
 c.collected=true;let cash=0;for(let i=0;i<80;i++)cash+=c.tick();assert.equal(cash,150);
 const escaped=new Coin(150,65,'larva');escaped.tick();escaped.tick();assert.equal(escaped.removed,true);
});
test('Gekko eats larva, not pellets; gains 700 hunger, produces $500 pearl',()=>{
 const m=model(2,[]);m.money=3000;m.gekkoUnlocked=true;assert.ok(m.buyGekko());
 const f=m.gekkos[0];assert.ok(f instanceof Gekko);assert.ok(f.coinInterval>=200&&f.coinInterval<450);
 Object.assign(f,{x:200,y:200,bought:0,hunger:200,coinTicks:0});
 m.food.push(new Food(220,220,0,3));m.tick();assert.equal(f.hunger,199);
 Object.assign(f,{x:200,y:200,hunger:400,coinTicks:f.coinInterval-1});
 const c=new Coin(204,204,'larva');m.coins.push(c);m.tick();
 assert.ok(c.removed);assert.equal(f.hunger,1000);assert.ok(m.coins.some(c=>c.kind==='gekko-pearl'&&c.value===500));
});
test('Wadsworth protects only small/medium guppies, not other livestock, until threat clears',()=>{
 const m=model(1,[9]);const p=m.wadsworth;assert.ok(p instanceof Wadsworth);
 Object.assign(p,{x:300,y:200});const a=new Sylv(100,100,1);m.alien=a;
 m.fish[0].size=0;m.fish[1].size=2;
 const before=Math.abs(m.fish[0].x-p.x)+Math.abs(m.fish[0].y-p.y);
 m.tick();assert.ok(p.protecting);assert.ok(m.protectedGuppy(m.fish[0]));assert.equal(m.protectedGuppy(m.fish[1]),false);
 assert.ok(!m.alienTargets.includes(m.fish[0]));assert.ok(m.alienTargets.includes(m.fish[1]));
 assert.ok(Math.abs(m.fish[0].x-p.x)+Math.abs(m.fish[0].y-p.y)<before);
 m.alien=null;m.tick();assert.equal(p.protecting,false);
});
test('Seymour changes ordinary coin fall and bottom lifetime, but not larva',()=>{
 const m=model(2,[10]);assert.ok(m.seymour instanceof Seymour);
 const c=new Coin(100,200,'gold',20);m.coins.push(c);m.tick();assert.equal(c.y,200.8);
 const larva=new Coin(100,200,'larva');m.coins.push(larva);m.tick();assert.equal(larva.y,199);
 const bottom=new Coin(100,370,'gold',20);for(let i=0;i<199;i++)bottom.tick(true);assert.equal(bottom.fade,0);bottom.tick(true);assert.equal(bottom.fade,5);
});
test('Shrapnel drops $150 bombs; after 30 ticks contact is lethal, collection avoids it',()=>{
 const m=model(3,[11]);const p=m.shrapnel;assert.ok(p instanceof Shrapnel);assert.ok(p.interval>=633&&p.interval<=652);
 p.bombTicks=p.interval-1;m.tick();assert.ok(m.coins.some(c=>c.kind==='bomb'&&c.value===150));
 const f=m.fish[0],b=new Coin(200,200,'bomb');b.age=30;
 Object.assign(f,{x:196,y:196,hunger:700});m.coins=[b];m.tick();assert.ok(b.removed&&f.dead);
});
test('Psychosquid alternates healing and attack, healing shots increase health',()=>{
 const a=new Psychosquid(200,150,1,()=>0);
 assert.equal(a.health,260);assert.equal(a.speedMod,.5);
 a.spawn=0;a.switchTicks=399;a.tick([]);assert.ok(a.healing);assert.equal(a.speedMod,2);
 assert.ok(a.shot(a.x+80,a.y+80,4));assert.equal(a.health,272);
 a.switchTicks=399;a.tick([]);assert.equal(a.healing,false);assert.equal(a.speedMod,.5);
 a.hitFlash=0;assert.ok(a.shot(a.x+80,a.y+80,4));assert.equal(a.health,260);
 const b=new Psychosquid(200,150,1,()=>0);b.health=105;b.shot(280,230,4);assert.ok(b.healing);assert.equal(b.health,93);
});
test('third aquarium checkpoints unlock Seymour, Shrapnel and Gumbo',()=>{
 const p=newProfile('Player');for(let t=1;t<=2;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,100);}
 for(let l=1;l<=3;l++)assert.equal(completeLevel(p,l),l+9);
 assert.equal(p.level,4);assert.equal(p.unlockedPets.length,13);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);assert.deepEqual(loadProfile('Player',storage),p);
});
export function play(level,pets,seed){
 const m=model(level,pets,seed);
 let grubber=false,gekko=false,larvaSold=false,pearl=false,larvaEaten=0,healingSeen=false,kills=0,intercepted=0;
 for(let i=0;i<240000&&!m.won;i++){
  for(const e of m.drainEvents()){if(e.kind==='gameover')throw Error(`Game over ${level} @ ${m.tickCount}`);if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;}
  if(m.alien instanceof Gus){
    const a=m.alien;
    if(m.food.length<m.foodLimit)m.pointerDown(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));
  }else{
    for(const r of [...m.missiles])if(!r.shield&&!r.removed){m.shoot(r.x+40,r.y+40);if(r.removed)intercepted++;}
    for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing){healingSeen=true;continue;}
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+40-a.x-80,f.y+40-a.y-80)-Math.hypot(g.x+40-a.x-80,g.y+40-a.y-80))[0];
      m.shoot(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+(f&&f.y+40<a.y+80?30:125));
    }
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){
    if(c.kind==='larva'&&m.gekkos.length)continue;
    m.pointerDown(c.x+36,c.y+36);
    if(c.kind==='larva'&&c.collected)larvaSold=true;
    if(c.kind==='gekko-pearl'&&c.collected)pearl=true;
  }
  if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)m.buyFoodQuality();
  if(m.foodQuantityUnlocked&&m.foodLimit<5&&m.money>=550)m.buyFoodQuantity();
  if(m.guppyUnlocked&&m.money>=250&&(m.fish.length<3||m.grubbers.length&&m.fish.length<6&&m.fish.filter(f=>f.size===0).length<2))m.buyGuppy();
  if(m.grubberUnlocked&&!m.grubbers.length&&m.money>=1000)grubber=m.buyGrubber()||grubber;
  if(level>1&&m.gekkoUnlocked&&!m.gekkos.length&&m.money>=2300&&m.grubbers.length)gekko=m.buyGekko()||gekko;
  if(m.weaponUnlocked&&m.weaponLevel<7&&m.money>=2500)m.buyWeapon();
  if(m.eggUnlocked&&m.money>=m.eggPrice+500&&grubber&&larvaSold&&(level===1||gekko&&pearl&&larvaEaten))m.buyEgg();
  if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
    const f=[...m.fish].filter(f=>f.size>0||!m.grubbers.length||m.fish.length<=2).sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
  }
  const liveLarvae=m.coins.filter(c=>c.kind==='larva'&&!c.collected&&!c.removed&&c.y>65);
  m.tick();larvaEaten+=liveLarvae.filter(c=>c.removed).length;
 }
 assert.ok(m.won,JSON.stringify({level,tick:m.tickCount,money:m.money,egg:m.eggPieces,fish:m.fish.length,grubber,gekko,larvaSold,pearl,larvaEaten,kills}));
 assert.ok(grubber&&larvaSold&&kills);if(level>1)assert.ok(gekko&&pearl&&larvaEaten);if(level===3)assert.ok(healingSeen);
 return {ticks:m.tickCount,kills,larvaEaten,intercepted,healingSeen};
}
test('3-1 normal-action win',()=>console.log('Tank 3-1:',play(1,[1,3,9],2026)));
test('3-2 normal-action win, Grubber → Gekko → pearl',()=>console.log('Tank 3-2:',play(2,[1,3,10],2026)));
test('3-3 normal-action win, avoid healing Psychosquid',()=>console.log('Tank 3-3:',play(3,[1,3,9],2026)));
