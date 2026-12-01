import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,adventureConfig,Breeder,Ultra,Oscar,Fish,Food,Coin,Bilaterus,EnergyBall,Rhubarb,Nimbus,newProfile,completeLevel,completeBonus,loadProfile,saveProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(l,pets=[1,3,14],seed=17)=>new Tank1Model(rng(seed),l,pets,4);
test('Tank 4 prices, starts with one small breeder and no guppies',()=>{
 assert.deepEqual([1,2,3,4,5].map(l=>adventureConfig(4,l).eggPrice),[3000,25000,50000,75000,99999]);
 const m=model(1,[]);assert.equal(m.fish.length,0);assert.equal(m.breeders.length,1);
 assert.ok(m.breeders[0] instanceof Breeder);assert.equal(m.breeders[0].foodAte,2);
 assert.ok(m.breeders[0].birthInterval>=1000&&m.breeders[0].birthInterval<=1399);
 assert.equal(m.niko,null);assert.equal(m.weaponPrice,5000);assert.ok(!m.guppyUnlocked);
});
test('breeder growth unlocks purchase and produces guppies, not money',()=>{
 const m=model(1,[]),f=m.breeders[0];
 Object.assign(f,{x:150,y:140,hunger:400,foodAte:f.foodNeeded-1});
 m.food.push(new Food(170,160,0,3));m.tick();
 assert.equal(f.size,1);assert.ok(m.breederUnlocked);assert.equal(f.birthTicks,901);assert.ok(f.foodNeeded>=5&&f.foodNeeded<=9);
 f.birthTicks=f.birthInterval-1;m.tick();assert.equal(m.fish.length,1);assert.equal(m.coins.length,0);
 m.fish[0].hunger=700;
 Object.assign(f,{x:150,y:140,hunger:400,foodAte:f.foodNeeded-1});m.food.push(new Food(170,160,0,3));m.tick();
 assert.equal(f.size,2);assert.ok(f.birthInterval>=500&&f.birthInterval<=699);
 m.money=200;assert.ok(m.buyBreeder());assert.equal(m.money,0);assert.equal(m.breeders.length,2);
});
test('large guppy unlocks fourth-tank food and Oscar; Oscar unlock differs between levels',()=>{
 for(const l of [1,2]){
  const m=model(l,[]),f=new Fish(150,140,()=>0);m.fish.push(f);f.size=1;f.foodAte=f.foodNeeded-1;
  m.food.push(new Food(170,160,0,3));m.tick();assert.ok(m.oscarUnlocked&&m.foodQualityUnlocked&&m.foodQuantityUnlocked);assert.equal(m.guppyUnlocked,false);
  m.money=20000;assert.ok(m.buyOscar());assert.equal(m.money,19000);assert.ok(m.eggUnlocked);
  assert.equal(m.ultraUnlocked,l===2);assert.equal(m.weaponUnlocked,l===2);
  if(l===2){assert.ok(m.buyUltra());assert.equal(m.money,9000);assert.ok(m.buyWeapon());assert.equal(m.money,4000);}
 }
});
test('Ultra eats Oscar only and produces treasure worth $2000',()=>{
 const m=model(2,[]);m.ultraUnlocked=true;m.money=10000;assert.ok(m.buyUltra());
 const f=m.ultras[0];assert.ok(f instanceof Ultra);assert.equal(f.halfSize,80);assert.ok(f.coinInterval>=200&&f.coinInterval<=449);
 Object.assign(f,{x:200,y:150,hunger:300,bought:0,coinTicks:f.coinInterval-1});
 const o=new Oscar(240,200,()=>0);m.oscars.push(o);
 const g=new Fish(240,200,()=>0);m.fish.push(g);
 m.tick();assert.ok(o.dead&&!g.dead);assert.equal(f.hunger,1199);assert.ok(m.coins.some(c=>c.kind==='treasure'&&c.value===2000&&c.row===4));
});
test('Bilaterus has two independently damageable 100 HP heads; first kill swaps active head',()=>{
 const a=new Bilaterus(200,150,1);assert.equal(a.bones.length,6);assert.equal(a.active.health,100);assert.equal(a.passive.health,100);
 a.passive.x=400;a.passive.y=200;assert.equal(a.shot(440,240,12),false);
 for(let i=0;i<4;i++){a.hitFlash=0;assert.ok(a.shot(a.x+40,a.y+40,12));}
 assert.ok(a.firstHeadDefeated);assert.equal(a.passive,null);assert.equal(a.health,100);assert.equal(a.x,400);
 for(let i=0;i<4;i++){a.hitFlash=0;assert.ok(a.shot(a.x+40,a.y+40,12));}
 assert.ok(a.health<=0);
});
test('Bilaterus changes heads at 1000 ticks and retains their separate damage',()=>{
 const a=new Bilaterus(200,150,1);a.spawn=0;a.switchTicks=999;a.health=70;
 a.tick([]);assert.equal(a.active.kind,1);assert.equal(a.health,100);assert.equal(a.passive.health,70);
 a.switchTicks=999;a.tick([]);assert.equal(a.active.kind,0);assert.equal(a.health,70);
});
test('first Bilaterus head defeat does not finish battle or award diamond; second does',()=>{
 const m=model(2,[]);const a=new Bilaterus(200,150,1);m.alien=a;a.health=1;
 assert.ok(m.shoot(a.x+40,a.y+40));assert.ok(m.alien);assert.equal(m.coins.length,0);
 a.health=1;a.hitFlash=0;assert.ok(m.shoot(a.x+40,a.y+40));assert.equal(m.alien,null);assert.equal(m.coins.filter(c=>c.kind==='diamond').length,1);
});
test('reflected ball damages active Bilaterus head without prematurely clearing both heads',()=>{
 const a=new Bilaterus(200,150,1),f=new Fish(500,100,()=>0),b=new EnergyBall(200,150,f);
 a.health=30;b.shield=0;b.shot(240,180);
 assert.equal(b.collideAlien([a]),a);assert.ok(a.firstHeadDefeated&&b.removed);assert.equal(a.health,100);
});
test('Rhubarb snaps low guppies upward at the specified timer',()=>{
 const m=model(1,[14]);const p=m.rhubarb;assert.ok(p instanceof Rhubarb);
 const f=new Fish(200,310,()=>0);p.x=200;p.vx=0;p.snap=6;p.tick([f],false,()=>0);
 assert.equal(f.bought,50);assert.equal(f.vy,-20);
});
test('Nimbus tosses eligible coins and food once; no bomb recycling',()=>{
 const m=model(2,[15]);const p=m.nimbus;assert.ok(p instanceof Nimbus);p.x=200;p.vx=0;
 const c=new Coin(204,324,'gold',20),b=new Coin(204,324,'bomb',20),f=new Food(220,340,0,3);
 p.tick([b,c],[f],false,false,()=>0);assert.ok(c.bounced&&!b.bounced&&f.bounced);
 assert.equal(c.y,295);assert.equal(f.y,290);
 c.tick();f.tick();assert.equal(c.y,287);assert.equal(f.y,282);
 const y=c.y;p.tick([c],[],false,false,()=>0);assert.equal(c.y,y);
});
test('Tank 4 checkpoints persist Nimbus and Amp hatches',()=>{
 const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,100);}
 assert.equal(completeLevel(p,1),15);assert.equal(completeLevel(p,2),16);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);assert.deepEqual(loadProfile('Player',storage),p);assert.equal(p.tank,4);assert.equal(p.level,3);assert.equal(p.unlockedPets.length,17);
});
function play(level,pets,seed){
 const m=model(level,pets,seed);let births=0,oscarBought=false,ultraBought=false,treasures=0,kills=0,heads=0;
 for(let i=0;i<350000&&!m.won;i++){
  for(const e of m.drainEvents()){
    if(e.kind==='gameover')throw Error(`Game over Tank 4-${level} @ ${m.tickCount}`);
    if(e.kind==='sound'&&e.name==='BABY')births++;
    if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
  }
  for(const a of [...m.aliens])if(!a.hitFlash){
    const half=a instanceof Bilaterus?40:80;
    const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
    const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6);
    const y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
    const was=a instanceof Bilaterus&&a.firstHeadDefeated;
    m.shoot(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){m.pointerDown(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;}
  if(m.breederUnlocked&&m.breeders.length<(level===1?3:6)&&m.money>=350)m.buyBreeder();
  if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)m.buyFoodQuality();
  if(m.foodQuantityUnlocked&&m.foodLimit<(level===1?4:8)&&m.money>=600)m.buyFoodQuantity();
  if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<(level===1?1:m.ultras.length*2+2)&&m.fish.filter(f=>f.size===0).length>=2)oscarBought=m.buyOscar()||oscarBought;
  if(level===2&&m.ultraUnlocked&&m.money>=12500&&m.ultras.length<3&&m.oscars.length>=2)ultraBought=m.buyUltra()||ultraBought;
  if(m.weaponUnlocked&&m.weaponLevel<8&&m.money>=6500)m.buyWeapon();
  if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&(level===1||ultraBought&&treasures))m.buyEgg();
  if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
    const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
    const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
  }
  m.tick();
 }
 assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,births,oscarBought,ultraBought,treasures,kills,heads,breeders:m.breeders.length,fish:m.fish.length,oscars:m.oscars.length,ultras:m.ultras.length}));
 assert.ok(births&&oscarBought);if(level===2)assert.ok(ultraBought&&treasures&&heads);
 return {ticks:m.tickCount,births,treasures,kills,heads};
}
test('Tank 4-1 normal-action win with breeder economy',()=>console.log('Tank 4-1:',play(1,[1,3,14],2026)));
test('Tank 4-2 normal-action win with Ultravore and Bilaterus',()=>console.log('Tank 4-2:',play(2,[3,13,15],2026)));
