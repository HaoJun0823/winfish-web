import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Destructor,HomingMissile,Sylv,Gus,Fish,Coin,Rufus,Meryl,BonusRound,loadProfile,newProfile,completeLevel,completeBonus,saveProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
test('Destructor starts at y=280, health 150, fires at most three distinct farthest targets',()=>{
 const a=new Destructor(200,1);
 assert.equal(a.y,280);assert.equal(a.health,150);assert.equal(a.speedMod,1.2);assert.equal(a.reload,75);
 const fish=[new Fish(40,100,()=>0),new Fish(500,100,()=>0),new Fish(150,250,()=>0),new Fish(280,250,()=>0)];
 const missiles=[];a.spawn=0;a.launchTimer=75;
 a.tickWithMissiles(fish,missiles,()=>0,m=>missiles.push(m));
 assert.equal(missiles.length,3);assert.equal(new Set(missiles.map(m=>m.target)).size,3);
 assert.ok(!missiles.some(m=>m.target===fish[3]));assert.equal(a.reload,150);
 assert.ok(a.shot(a.x+80,a.y+80,4));assert.equal(a.health,140);
 assert.equal(a.shot(a.x+80,a.y+80,4),false);
});
test('missile shield, target death, native hit region and homing collision',()=>{
 const f=new Fish(500,150,()=>0),m=new HomingMissile(100,180,f);
 assert.equal(m.shot(140,220),false);
 for(let i=0;i<15;i++)m.tick();
 assert.equal(m.shield,0);assert.ok(m.x>100&&m.y<180);
 assert.ok(m.shot(m.x+40,m.y+40));assert.ok(!f.dead);
 const other=new HomingMissile(500,150,f);other.tick();assert.ok(f.dead&&other.removed);
 const third=new HomingMissile(100,100,f);third.tick();assert.ok(third.removed);
});
test('remaining missiles survive alien death and block feeding until interception',()=>{
 const m=new Tank1Model(rng(),4,[0,1,7],2);
 const a=new Destructor(200,1);a.health=1;m.alien=a;
 const missile=new HomingMissile(50,100,m.fish[0]);missile.shield=0;m.missiles=[missile];
 assert.ok(m.shoot(a.x+80,a.y+80));assert.equal(m.alien,null);assert.equal(m.missiles.length,1);
 assert.equal(m.dropFood(250,200),false);
 m.pointerDown(90,140);assert.equal(m.missiles.length,0);assert.equal(m.dropFood(250,200),false);
 for(let i=0;i<36;i++)m.tick();assert.ok(m.dropFood(250,200));
});
test('2-5 starts with Gus or Destructor; native combined type 9 is weak Sylv and Balrog',()=>{
 const m=new Tank1Model(rng(),5,[0,1,8],2);assert.ok(['gus','destructor'].includes(m.nextInvader));
 assert.equal(m.eggPrice,10000);m.nextInvader='mixed';m.alienTimer=1;m.tick();
 assert.equal(m.aliens.length,2);assert.equal(m.aliens[0].health,50);assert.equal(m.aliens[1].health,130);
});
test('Rufus damage varies by alien type',()=>{
 for(const [enemy,damage] of [[new Sylv(200,280,1),2],[new Gus(200,280,1),.5],[new Destructor(200,1),.25]]){
  const m=new Tank1Model(rng(),4,[7],2);m.alien=enemy;
  m.rufus.x=240;const h=enemy.health;m.tick();assert.equal(enemy.health,h-damage);
 }
});
test('Meryl sings at 4220 for 100 ticks; ordinary guppy coin interval becomes 35',()=>{
 const m=new Tank1Model(rng(),5,[8],2);const p=m.meryl;assert.ok(p instanceof Meryl);
 p.songTicks=4219;m.tick();assert.ok(p.singing);
 const f=m.fish[0];f.size=1;f.coinTicks=34;m.tick();assert.ok(m.coins.some(c=>c.kind==='silver'));
 p.songTicks=4319;m.tick();assert.ok(!p.singing);assert.equal(p.songTicks,0);
});
test('second bonus lasts 20 seconds and advances checkpoint once to Tank 3-1',()=>{
 const b=new BonusRound(rng(),()=>{},2);assert.equal(b.seconds,20);
 const p=newProfile('Player');for(let i=1;i<=5;i++)completeLevel(p,i);completeBonus(p,100);
 for(let i=1;i<=5;i++)assert.equal(completeLevel(p,i),i+4);
 assert.equal(p.level,6);completeBonus(p,200);assert.equal(p.tank,3);assert.equal(p.level,1);assert.equal(p.shells,500);
 assert.throws(()=>completeBonus(p,200));
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);assert.deepEqual(loadProfile('Player',storage),p);assert.equal(p.unlockedPets.length,10);
});
function play(level,pets,seed){
 const m=new Tank1Model(rng(seed),level,pets,2);
 let kills=0,star=false,penta=false,diamond=false,missiles=0,gusFood=0,missilesShot=0;
 for(let i=0;i<200000&&!m.won;i++){
  for(const e of m.drainEvents()){
   if(e.kind==='gameover')throw Error(`Game over Tank 2-${level} at ${m.tickCount}`);
   if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
   if(e.kind==='sound'&&e.name==='MISSLE')missiles++;
  }
  if(m.alien instanceof Gus){
   const a=m.alien;
   if(m.food.length<m.foodLimit){const n=m.food.length;m.pointerDown(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>n)gusFood++;}
  }else{
   for(const r of [...m.missiles])if(!r.shield&&!r.removed){m.shoot(r.x+40,r.y+40);if(r.removed)missilesShot++;}
   for(const a of [...m.aliens])if(!a.hitFlash){
    const f=[...m.fish,...m.pentas].sort((f,g)=>((f.x+40-a.x-80)**2+(f.y+40-a.y-80)**2)-((g.x+40-a.x-80)**2+(g.y+40-a.y-80)**2))[0];
    m.shoot(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+(f&&f.y+40<a.y+80?30:125));
   }
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){
   if(c.kind==='star'&&m.pentas.length)continue;
   if(c.kind==='penta-diamond')diamond=true;
   m.pointerDown(c.x+36,c.y+36);
  }
  star||=m.fish.some(f=>f.size===3);
  if(star&&diamond&&m.foodQualityUnlocked&&m.foodType<2&&m.money>=300)m.buyFoodQuality();
  if(star&&m.foodQuantityUnlocked&&m.foodLimit<6&&m.money>=400)m.buyFoodQuantity();
  if(m.guppyUnlocked&&m.money>=250&&m.fish.length<(star?5:2))m.buyGuppy();
  if(m.pentaUnlocked&&!m.pentas.length&&m.money>=900)penta=m.buyPenta()||penta;
  if(m.weaponUnlocked&&m.weaponLevel<7&&m.money>=1400)m.buyWeapon();
  const large=m.fish.find(f=>f.size===2&&f.hunger<500&&f.y<340&&m.fish.every(g=>g===f||g.size>=2||Math.hypot(g.x-f.x,g.y-f.y)>100));
  if((!star||!diamond&&!m.fish.some(f=>f.size===3))&&large&&m.potionUnlocked&&(m.potionArmed||m.money>=400)&&!m.alien&&!m.missiles.length&&!m.food.length){
   if(!m.potionArmed)m.buyPotion();
   m.dropFood(Math.max(31,Math.min(586,large.x+30)),Math.max(61,Math.min(399,large.y+45)));
  }
  if(m.eggUnlocked&&m.money>=m.eggPrice+300&&penta&&diamond&&star)m.buyEgg();
  if(!m.alien&&!m.missiles.length&&!m.won&&!m.potionArmed&&m.food.length<m.foodLimit){
   const f=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
   if(f&&f.hunger<490)m.dropFood(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
  }
  m.tick();
 }
 assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,star,penta,diamond,kills,missiles,missilesShot,gusFood}));
 assert.ok(penta&&diamond&&star&&kills);
 return {ticks:m.tickCount,kills,missiles,missilesShot,gusFood};
}
test('Tank 2-4 normal-action win with Rufus and missile interception',()=>{
 const r=play(4,[0,1,7],2026);assert.ok(r.missiles&&r.missilesShot);console.log('Tank 2-4:',r);
});
test('Tank 2-5 normal-action win with Meryl and variable attacks',()=>{
 const r=play(5,[0,1,8],2026);console.log('Tank 2-5:',r);
});
