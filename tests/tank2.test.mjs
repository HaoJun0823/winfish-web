import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,adventureConfig,Gus,Coin,Food,Penta,Zorf,Clyde,Vert,newProfile,completeLevel,completeBonus,saveProfile,loadProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(level,pets=[0,1,4],seed=17)=>new Tank1Model(rng(seed),level,pets,2);
function eat(m,f,type){Object.assign(f,{x:150,y:140,hunger:400,bought:0});m.food.push(new Food(170,160,0,3,type));m.tick();}
test('Tank 2 config, normal hunger and per-tank shop unlock rules',()=>{
 assert.deepEqual([1,2,3,4,5].map(l=>adventureConfig(2,l).eggPrice),[750,3000,5000,7500,10000]);
 assert.deepEqual([1,2,3].map(l=>adventureConfig(2,l).invader),['strong-sylv','balrog','gus']);
 for(const l of [1,2,3]){
  const m=model(l),f=m.fish[0];assert.equal(m.beginner,false);assert.equal(m.niko.x,175);assert.equal(m.niko.y,163);
  f.size=1;f.foodAte=f.foodNeeded-1;eat(m,f,0);
  assert.equal(f.size,2);assert.ok(m.potionUnlocked&&m.foodQualityUnlocked&&m.foodQuantityUnlocked);
  assert.equal(m.oscarUnlocked,false);assert.equal(m.eggUnlocked,l===1);assert.equal(m.pentaUnlocked,l!==1);
 }
});
test('paid potion is armed once, blocked drop retains it, and large guppy becomes star producer',()=>{
 const m=model(1),f=m.fish[0];m.money=1000;m.potionUnlocked=true;
 assert.ok(m.buyPotion());assert.equal(m.money,750);assert.equal(m.buyPotion(),false);
 m.food.push(new Food(300,200,0,3));assert.equal(m.dropFood(300,150),false);assert.ok(m.potionArmed);assert.equal(m.money,750);
 m.food=[];f.size=2;f.hunger=400;f.x=150;f.y=140;
 assert.ok(m.dropFood(300,150));assert.equal(m.food[0].type,3);assert.equal(m.potionArmed,false);assert.equal(m.money,750);
 Object.assign(m.food[0],{x:170,y:160,delay:0});m.tick();assert.equal(f.size,3);assert.equal(f.hunger,1400);
 f.coinTicks=f.coinInterval-1;m.tick();assert.ok(m.coins.some(c=>c.kind==='star'&&c.value===40));
});
test('star potion kills small and medium guppies and expires at y=400',()=>{
 for(const size of [0,1]){const m=model(1),f=m.fish[0];f.size=size;eat(m,f,3);assert.ok(f.dead);}
 const p=new Food(150,400,0,3,3);p.tick();assert.ok(p.removed);
});
test('starcatcher costs $750, unlocks egg and weapon, eats star and creates rising $200 diamond',()=>{
 const m=model(2);m.money=1000;m.pentaUnlocked=true;assert.ok(m.buyPenta());assert.equal(m.money,250);
 assert.ok(m.eggUnlocked&&m.weaponUnlocked);const f=m.pentas[0];assert.ok(f instanceof Penta);
 Object.assign(f,{x:200,y:359,hunger:400,bought:0});const star=new Coin(204,360,'star',20);
 m.coins.push(star);m.tick();assert.ok(star.removed);assert.equal(f.hunger,1299);
 const diamond=m.coins.find(c=>c.kind==='penta-diamond');assert.ok(diamond);assert.equal(diamond.value,200);
 const y=diamond.y;m.tick();assert.equal(diamond.y,y-8);
});
test('Zorf, Clyde and Vert use free upgraded food / collection / timed gold',()=>{
 const m=model(3,[4,5,6]);assert.ok(m.zorf instanceof Zorf&&m.clyde instanceof Clyde&&m.vert instanceof Vert);
 m.fish[0].hunger=200;m.zorf.foodTicks=64;m.vert.coinTicks=215;
 Object.assign(m.clyde,{x:200,y:200,vx:0,vy:0});m.coins.push(new Coin(204,204,'gold'));
 m.tick();assert.equal(m.food[0].type,1);assert.equal(m.money,235);assert.ok(m.coins.some(c=>c.kind==='gold'));
 assert.equal(m.zorf.foodTicks,-10);assert.equal(m.vert.coinTicks,0);
});
test('Gus is immune to laser and consumes free food with native damage by type',()=>{
 for(const [type,damage] of [[0,4],[1,6],[2,8],[3,20]]){
   const m=model(3,[0,1,4]),a=new Gus(200,130,1);a.spawn=0;m.alien=a;
   assert.equal(m.shoot(280,210),false);assert.equal(a.health,100);
   m.foodType=type===3?0:type;m.potionArmed=type===3;
   m.pointerDown(280,210);assert.equal(m.money,200);assert.equal(m.food[0].type,type);
   Object.assign(m.food[0],{x:260,y:190,delay:0});m.tick();assert.equal(a.health,100-damage);
 }
});
test('Gus warning appears once, defeat drops diamond, resumes normal feeding',()=>{
 const m=model(3);m.alienTimer=277;m.tick();assert.equal(m.paused,true);assert.ok(m.drainEvents().some(e=>e.kind==='warning'&&e.tip===2));
 m.acceptWarning();m.tick();m.tick();assert.equal(m.alienTimer,275);assert.equal(m.paused,false);
 m.alienTimer=1;m.tick();assert.ok(m.alien instanceof Gus);
 const a=m.alien;a.health=4;a.spawn=0;a.hitFlash=0;m.food.push(new Food(a.x+60,a.y+60,0,3));m.tick();
 assert.equal(m.alien,null);assert.ok(m.coins.some(c=>c.kind==='diamond'));
});
test('checkpoint loads across tanks and unlocks Clyde, Vert and Rufus',()=>{
 const p=newProfile('Player');for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,439);
 for(let l=1;l<=3;l++)assert.equal(completeLevel(p,l),l+4);
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,store);assert.deepEqual(loadProfile('Player',store),p);
 assert.equal(p.level,4);assert.equal(p.tank,2);assert.equal(p.shells,639);
});
function play(level,pets,seed){
 const m=model(level,pets,seed);let kills=0,star=false,penta=false,diamond=false,gusFood=0;
 for(let i=0;i<160000&&!m.won;i++){
   for(const e of m.drainEvents()){
     if(e.kind==='warning')m.acceptWarning();
     if(e.kind==='gameover')throw Error(`All fish died at ${m.tickCount}`);
     if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
   }
   if(m.alien instanceof Gus){
     const a=m.alien;
     if(m.food.length<m.foodLimit){const n=m.food.length;m.pointerDown(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>n)gusFood++;}
   }else for(const a of [...m.aliens])if(!a.hitFlash){
     const f=[...m.fish,...m.pentas].sort((f,g)=>((f.x+40-a.x-80)**2+(f.y+40-a.y-80)**2)-((g.x+40-a.x-80)**2+(g.y+40-a.y-80)**2))[0];
     m.shoot(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+80);
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed){
     if(c.kind==='star'&&m.pentas.length)continue;
     if(c.kind==='penta-diamond')diamond=true;
     m.pointerDown(c.x+36,c.y+36);
   }
   star||=m.fish.some(f=>f.size===3);
   if(!m.paused){
     if(star&&(level===1||diamond)&&m.foodQualityUnlocked&&m.foodType<2&&m.money>=300)m.buyFoodQuality();
     if(star&&m.foodQuantityUnlocked&&m.foodLimit<4&&m.money>=400)m.buyFoodQuantity();
     if(m.guppyUnlocked&&m.money>=250&&m.fish.length<(star?3:2))m.buyGuppy();
     if(level>1&&m.pentaUnlocked&&!m.pentas.length&&m.money>=900){penta=m.buyPenta()||penta;}
     if(m.weaponUnlocked&&m.weaponLevel<6&&m.money>=1400)m.buyWeapon();
     // Convert a hungry large guppy when the food path is clear.
     const large=m.fish.find(f=>f.size===2&&f.hunger<500&&f.y<340&&m.fish.every(g=>g===f||g.size>=2||Math.hypot(g.x-f.x,g.y-f.y)>100));
     if((!star||level>1&&!diamond&&!m.fish.some(f=>f.size===3))&&large&&m.potionUnlocked&&(m.potionArmed||m.money>=400)&&!m.alien&&!m.food.length){
       if(!m.potionArmed)m.buyPotion();m.dropFood(Math.max(31,Math.min(586,large.x+30)),Math.max(61,Math.min(399,large.y+45)));
     }
     if(m.eggUnlocked&&m.money>=m.eggPrice+300&&(level===1||penta&&diamond)&&star)m.buyEgg();
     if(!m.alien&&!m.won&&!m.potionArmed&&m.food.length<m.foodLimit){
       const f=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
       if(f&&f.hunger<490)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
     }
   }
   m.tick();
 }
 assert.ok(m.won,JSON.stringify({level,money:m.money,eggs:m.eggPieces,fish:m.fish.map(f=>[f.size,f.hunger]),penta:m.pentas.length,ticks:m.tickCount,kills,star,diamond,gusFood}));
 assert.ok(star);if(level>1)assert.ok(penta&&diamond,JSON.stringify({penta,diamond,ticks:m.tickCount}));if(level===3)assert.ok(gusFood&&kills);
 return {ticks:m.tickCount,kills,star,penta,diamond,gusFood};
}
test('Tank 2-1 normal-action win using star potion',()=>console.log('Tank 2-1:',play(1,[0,1,2],2026)));
test('Tank 2-2 normal-action win using starcatcher',()=>console.log('Tank 2-2:',play(2,[0,1,2],2026)));
test('Tank 2-3 normal-action win including Gus',()=>console.log('Tank 2-3:',play(3,[0,1,6],2026)));
