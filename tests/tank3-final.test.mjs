import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,EnergyBall,Ulysees,Psychosquid,Sylv,Fish,Gumbo,Blip,BonusRound,newProfile,completeLevel,completeBonus,saveProfile,loadProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(l,pets=[1,3,12],seed=17)=>new Tank1Model(rng(seed),l,pets,3);
test('Ulysees starts with native health, speed and ground position; launches at most two unique targets',()=>{
 const a=new Ulysees(200,1);
 assert.equal(a.health,220);assert.equal(a.speedMod,3.5);assert.equal(a.y,280);assert.equal(a.reload,75);
 const fish=[new Fish(40,100,()=>0),new Fish(500,100,()=>0),new Fish(280,250,()=>0)];
 const missiles=[];a.spawn=0;a.launchTimer=59;
 a.tickWithMissiles(fish,missiles,()=>0,m=>missiles.push(m));assert.equal(a.launchFlash,40);
 a.launchTimer=75;a.tickWithMissiles(fish,missiles,()=>0,m=>missiles.push(m));
 assert.equal(missiles.length,2);assert.ok(missiles.every(m=>m instanceof EnergyBall));
 assert.equal(new Set(missiles.map(m=>m.target)).size,2);assert.ok(!missiles.some(m=>m.target===fish[2]));
 assert.equal(a.reload,150);assert.ok(a.shot(a.x+80,a.y+80,4));assert.equal(a.health,210);
});
test('energy ball is not destroyed by clicks; 15-tick protection then aim-sensitive reflection',()=>{
 const f=new Fish(500,120,()=>0),b=new EnergyBall(100,200,f);
 assert.ok(b.shot(140,240));assert.equal(b.reflected,false);assert.equal(b.removed,false);
 for(let i=0;i<15;i++)b.tick();
 assert.equal(b.shield,0);assert.ok(b.shot(b.x+15,b.y+20));
 assert.equal(b.reflected,true);assert.equal(b.vx,5);assert.equal(b.vy,4);
 const x=b.x,y=b.y;b.tick();assert.equal(b.x,x+6.25);assert.equal(b.y,y+5);
 assert.equal(f.dead,false);
 b.shot(b.x+65,b.y+60);assert.equal(b.vx,-5);assert.equal(b.vy,-4);
 b.x=581;b.tick();assert.ok(b.removed);
});
test('reflected energy ball hits enemies for 30 damage, ignores healing Psychosquid',()=>{
 const f=new Fish(500,120,()=>0),b=new EnergyBall(240,300,f),a=new Ulysees(200,1);
 const p=new Psychosquid(200,280,1,()=>0);p.healing=true;
 b.shield=0;b.shot(280,330);assert.ok(b.reflected);
 assert.equal(b.collideAlien([p,a]),a);assert.equal(p.health,260);assert.equal(a.health,190);
 assert.equal(a.hitFlash,10);assert.ok(b.removed);
 assert.equal(b.collideAlien([a]),undefined);assert.equal(a.health,190);
});
test('reflected ball kill is credited once and final projectile clears battle gate',()=>{
 const m=model(4,[1]),a=new Ulysees(200,1);a.health=30;m.alien=a;
 const b=new EnergyBall(240,300,m.fish[0]);b.shield=0;b.shot(280,330);m.missiles=[b];
 m.tick();assert.equal(m.alien,null);assert.equal(m.missiles.length,0);
 assert.equal(m.coins.filter(c=>c.kind==='diamond').length,1);assert.equal(m.dropFood(200,200),false);
 for(let i=0;i<36;i++)m.tick();assert.ok(m.dropFood(200,200));
});
test('Tank 3-5 chooses only Ulysees and Psychosquid',()=>{
 for(const seed of [17,23,2026]){
  const m=model(5,[13],seed);assert.ok(['ulysees','psychosquid'].includes(m.nextInvader));
  m.alienTimer=1;m.tick();assert.ok(m.alien instanceof Ulysees||m.alien instanceof Psychosquid);
  assert.ok(['ulysees','psychosquid'].includes(m.nextInvader));
 }
});
test('Gumbo avoids threatening aliens and attracts non-hungry guppies, not other fish',()=>{
 const m=model(4,[12]),p=m.gumbo;assert.ok(p instanceof Gumbo);
 const a=new Sylv(400,280,1);m.alien=a;Object.assign(p,{x:240,y:220,vx:0,vy:0});
 const f=m.fish[0];Object.assign(f,{x:300,y:260,hunger:700,vx:0,vy:0});
 for(let i=0;i<5;i++)m.tick();
 assert.ok(p.battle);assert.ok(p.vx<0&&p.vy<0);assert.ok(f.vx<0&&f.vy<0);
 m.alien=null;m.tick();assert.equal(p.battle,false);
});
test('Blip reveals valid shop slots after tick 200, once, without exposing other tanks slots',()=>{
 const m=model(5,[13]);assert.ok(m.blip instanceof Blip);
 for(let i=0;i<200;i++)m.tick();assert.equal(m.blip.revealed,false);
 m.tick();assert.ok(m.blip.revealed&&m.guppyUnlocked&&m.foodQualityUnlocked&&m.foodQuantityUnlocked&&m.grubberUnlocked&&m.gekkoUnlocked&&m.weaponUnlocked&&m.eggUnlocked);
 assert.equal(m.oscarUnlocked,false);assert.equal(m.potionUnlocked,false);assert.equal(m.pentaUnlocked,false);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='SONAR').length,1);
 m.tick();assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='SONAR').length,0);
});
test('25-second third bonus advances checkpoint once to Tank 4-1 with 15 pets',()=>{
 const b=new BonusRound(rng(),()=>{},3);assert.equal(b.seconds,25);
 const p=newProfile('Player');for(let t=1;t<=3;t++){
  for(let l=1;l<=5;l++)assert.equal(completeLevel(p,l),(t-1)*5+l-1);
  completeBonus(p,100);
 }
 assert.equal(p.tank,4);assert.equal(p.level,1);assert.equal(p.shells,500);assert.equal(p.unlockedPets.length,15);
 assert.throws(()=>completeBonus(p,100));
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);assert.deepEqual(loadProfile('Player',storage),p);
});
function play(level,pets,seed){
 const m=model(level,pets,seed);
 let grubber=false,gekko=false,larvaSold=false,pearl=false,larvaEaten=0,kills=0,reflections=0,reflectedHits=0,healingSeen=false;
 for(let i=0;i<240000&&!m.won;i++){
  for(const e of m.drainEvents()){
    if(e.kind==='gameover')throw Error(`Game over ${level} @ ${m.tickCount}`);
    if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
  }
  for(const b of [...m.missiles])if(b instanceof EnergyBall&&!b.shield&&!b.removed&&!b.reflected){
    const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
    const dx=a?a.x+80-b.x-40:0,dy=a?a.y+80-b.y-40:1,len=Math.hypot(dx,dy)||1;
    m.shoot(b.x+40-dx/len*25,b.y+40-dy/len*25);if(b.reflected)reflections++;
  }
  for(const a of [...m.aliens])if(!a.hitFlash){
    if(a instanceof Psychosquid&&a.healing){healingSeen=true;continue;}
    const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+40-a.x-80,f.y+40-a.y-80)-Math.hypot(g.x+40-a.x-80,g.y+40-a.y-80))[0];
    m.shoot(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+(f&&f.y+40<a.y+80?30:125));
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){
    if(c.kind==='larva'&&m.gekkos.length)continue;
    m.pointerDown(c.x+36,c.y+36);
    if(c.kind==='larva'&&c.collected)larvaSold=true;if(c.kind==='gekko-pearl'&&c.collected)pearl=true;
  }
  if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)m.buyFoodQuality();
  if(m.foodQuantityUnlocked&&m.foodLimit<5&&m.money>=550)m.buyFoodQuantity();
  if(m.guppyUnlocked&&m.money>=250&&(m.fish.length<3||m.grubbers.length&&m.fish.length<6&&m.fish.filter(f=>f.size===0).length<2))m.buyGuppy();
  if(m.grubberUnlocked&&!m.grubbers.length&&m.money>=1000)grubber=m.buyGrubber()||grubber;
  if(m.gekkoUnlocked&&!m.gekkos.length&&m.money>=2300&&m.grubbers.length)gekko=m.buyGekko()||gekko;
  if(m.weaponUnlocked&&m.weaponLevel<7&&m.money>=2500)m.buyWeapon();
  if(m.eggUnlocked&&m.money>=m.eggPrice+500&&grubber&&larvaSold&&gekko&&pearl&&larvaEaten)m.buyEgg();
  if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
    const f=[...m.fish].filter(f=>f.size>0||!m.grubbers.length||m.fish.length<=2).sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
  }
  const live=m.coins.filter(c=>c.kind==='larva'&&!c.collected&&!c.removed&&c.y>65);
  const hp=m.aliens.map(a=>[a,a.health]);
  m.tick();larvaEaten+=live.filter(c=>c.removed).length;
  reflectedHits+=hp.filter(([a,h])=>h-a.health===30).length;
 }
 assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,grubber,gekko,larvaSold,pearl,larvaEaten,kills,reflections}));
 assert.ok(grubber&&gekko&&pearl&&larvaEaten&&kills&&reflections);
 return {ticks:m.tickCount,kills,reflections,reflectedHits,healingSeen,larvaEaten};
}
test('Tank 3-4 normal-action win with Gumbo and energy ball reflection',()=>console.log('Tank 3-4:',play(4,[1,3,12],2026)));
test('Tank 3-5 normal-action win with Blip and variable enemies',()=>console.log('Tank 3-5:',play(5,[1,3,13],2026)));
