import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Cyrax,MiniSylv,Gus,Psychosquid,Bilaterus,Destructor,Ulysees,EnergyBall,HomingMissile,newProfile,completeLevel,completeBonus,completeBoss,recordBossLoss,saveProfile,loadProfile} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const model=(seed=17,losses=0)=>new Tank1Model(rng(seed),1,undefined,5,losses);
function start(){const m=model();for(let i=0;i<300;i++)m.tick();return m;}
test('Final battle starts with 18 specific pets, no fish, no normal shop or food, and a 300-tick warning',()=>{
 const m=model();assert.equal(m.fish.length,0);assert.equal(m.bossPets.length,18);assert.equal(m.angie,null);assert.deepEqual(m.survivingPets,Array.from({length:18},(_,i)=>i));
 assert.deepEqual(m.config.slotX,{11:436});assert.equal(m.eggPrice,0);assert.equal(m.buyEgg(),false);assert.equal(m.dropFood(200,200),false);
 for(let i=0;i<25;i++)m.tick();
 assert.equal(m.message,'FINAL BOSS OF DOOM APPROACHING');assert.equal(m.boss,null);
 for(let i=25;i<299;i++)m.tick();assert.equal(m.boss,null);
 m.tick();assert.ok(m.boss instanceof Cyrax);assert.equal(m.boss.health,5000);assert.equal(m.weaponLevel,10);
});
test('Cyrax health reduction uses source loss counter and is clamped at 2500',()=>{
 for(const [losses,hp] of [[0,5000],[1,5000],[2,4875],[11,3750],[21,2500],[100,2500]])
  assert.equal(new Cyrax(100,100,1,losses).maxHealth,hp);
});
test('Cyrax spawns minis every 75 active updates and reinforcements only when ordinary aliens are absent',()=>{
 const a=new Cyrax(200,200,1);a.spawn=0;let mini=0,reinforcements=[];
 for(let i=0;i<300;i++)a.tickBoss(()=>0,true,t=>reinforcements.push(t),()=>mini++);
 assert.equal(mini,4);assert.deepEqual(reinforcements,[4]);
 for(let i=0;i<300;i++)a.tickBoss(()=>5,false,t=>reinforcements.push(t),()=>mini++);
 assert.equal(mini,8);assert.deepEqual(reinforcements,[4]);
 for(let i=0;i<300;i++)a.tickBoss(()=>5,true,t=>reinforcements.push(t),()=>mini++);
 assert.deepEqual(reinforcements,[4,9]);
});
test('mini Sylv is an 80px one-hit target after 30 ticks of protection, pursues pets',()=>{
 const m=model(),a=new MiniSylv(100,100,1,()=>0),p=m.bossPets[0];p.x=100;p.y=100;
 assert.equal(a.health,1);assert.equal(a.speedMod,.8);assert.equal(a.shot(140,140),false);
 for(let i=0;i<30;i++)a.tick([]);
 assert.equal(a.hitFlash,0);assert.equal(a.shot(a.x+100,a.y+40),false);assert.ok(a.shot(a.x+40,a.y+40));assert.equal(a.health,0);
});
test('final-battle Gus takes lasers, healing Psychosquid does not gain health',()=>{
 const m=start();const g=new Gus(200,120,1);m.aliens=[g];assert.ok(m.shoot(280,200));assert.equal(g.health,70);
 const p=new Psychosquid(220,130,1,()=>0);p.healing=true;m.aliens=[p];m.shoot(300,210);assert.equal(p.health,260);
});
test('pet death removes the real pet and all-pet defeat triggers gameover, not ordinary fish absence',()=>{
 const m=start();const p=m.bossPets[0];const missile=new HomingMissile(p.x,p.y,p);m.missiles=[missile];m.tick();
 assert.equal(m.stinky,null);assert.deepEqual(m.lostPets,[0]);assert.equal(m.paused,false);
 for(const p of m.bossPets)p.dead=true;m.tick();assert.ok(m.paused);assert.ok(m.drainEvents().some(e=>e.kind==='gameover'));assert.equal(m.won,false);
});
test('Cyrax defeat clears enemies and projectiles, unlocks only one free completion egg',()=>{
 const m=start();const a=m.boss;a.health=30;const p=m.bossPets[1];
 m.aliens=[new Gus(300,150,1),new Bilaterus(300,150,1)];m.miniAliens=[new MiniSylv(300,150,1,()=>0)];
 m.missiles=[new HomingMissile(400,300,p)];assert.ok(m.shoot(a.x+80,a.y+80));
 assert.equal(m.boss,null);assert.ok(m.bossDefeated&&m.eggUnlocked);assert.equal(m.aliens.length,0);assert.equal(m.miniAliens.length,0);assert.equal(m.missiles.length,0);assert.equal(m.won,false);
 assert.ok(m.buyEgg());assert.ok(m.won);assert.equal(m.buyEgg(),false);assert.equal(m.drainEvents().filter(e=>e.kind==='won').length,1);
});
test('reflected ball can damage Cyrax for 30',()=>{
 const m=start(),a=m.boss,b=new EnergyBall(a.x+40,a.y+40,m.bossPets[0]);b.reflected=true;b.shield=0;
 m.missiles=[b];const h=a.health;m.tick();assert.equal(a.health,h-30);assert.ok(b.removed);
});
function profile(){const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,100);}for(let l=1;l<=5;l++)completeLevel(p,l);return p;}
test('first boss victory unlocks Presto and adds 5000 shells exactly once; finished save round trips',()=>{
 const p=profile();recordBossLoss(p,1000);assert.equal(p.bossLosses,undefined);recordBossLoss(p,1001);assert.equal(p.bossLosses,1);
 const before=p.shells;assert.equal(completeBoss(p,[0,7]),19);assert.equal(p.tank,5);assert.equal(p.level,2);assert.ok(p.finishedGame);assert.equal(p.shells,before+5000);assert.equal(p.unlockedPets.length,20);assert.deepEqual(p.bossCasualties,[0,7]);
 assert.throws(()=>completeBoss(p,[0,7]));const map=new Map(),s={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,s);assert.deepEqual(loadProfile('Player',s),p);
});
test('ordinary clicks defeat Cyrax from fresh final-level state, no state injection',()=>{
 const m=model(2026);let seen=new Set(),mini=0,shots=0,missiles=0;
 for(let i=0;i<15000&&!m.won;i++){
  if(m.paused)throw Error(`Game over at ${m.tickCount}, boss hp ${m.boss?.health}, losses ${m.lostPets}`);
  if(m.boss){
   for(const a of m.miniAliens){if(!a.hitFlash){m.pointerDown(a.x+40,a.y+40);m.pointerUp();mini++;}}
   for(const b of [...m.missiles])if(!b.shield&&!b.removed){
    if(b instanceof EnergyBall){if(b.reflected)continue;const a=m.boss,dx=a.x+80-b.x-40,dy=a.y+80-b.y-40,len=Math.hypot(dx,dy)||1;m.pointerDown(b.x+40-dx/len*25,b.y+40-dy/len*25);}
    else m.pointerDown(b.x+40,b.y+40);m.pointerUp();missiles++;
   }
   for(const a of [...m.aliens]){seen.add(a.constructor.name);if(!a.hitFlash&&!(a instanceof Psychosquid&&a.healing)){const h=a instanceof Bilaterus?40:80;m.pointerDown(a.x+h,a.y+h);m.pointerUp();}}
   if(!m.boss.hitFlash){m.pointerDown(m.boss.x+80,m.boss.y+80);m.pointerUp();shots++;}
  }else if(m.eggUnlocked)m.buyEgg();
  m.tick();
 }
 assert.ok(m.won);assert.ok(m.survivingPets.length);assert.ok(mini&&seen.size&&shots);
 console.log('Cyrax normal-action victory:',{ticks:m.tickCount,shots,mini,missiles,seen:[...seen],survivors:m.survivingPets.length,casualties:m.lostPets});
});
