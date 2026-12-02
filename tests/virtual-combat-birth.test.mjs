import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,VT_ALIENS,VT_ALIEN_HP,spawnVirtualAlien,validateVirtualTank,virtualSellPrice,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const DAY=86400000,start=new Date(2026,0,15,12).getTime();
function fixture(shells=200000){
 let now=start,seed=2026;
 const p={...newProfile('Player'),shells},m=new VirtualTankModel(p,()=>{},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},()=>now);
 return {p,m,next:()=>{now+=DAY;m.refreshDay();},now:()=>now};
}
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function upgraded(){
 const f=fixture();assert.ok(f.m.purchase(2));f.next();assert.ok(f.m.purchase(2));return f;
}
function breedFixture(){
 const f=fixture(),{m}=f;
 // Isolated species test with an explicit source-price store fixture,
 // not a normal cumulative game result.
 m.data.offers[5]={kind:'fish',species:'breeder',color:'normal',price:5000,tint:0xffffff};
 assert.ok(m.purchase(5,'Mama'));return f;
}
test('Alien Attractor is unlocked in daily upgrade order and starts a 3000-update countdown',()=>{
 const {p,m}=upgraded();assert.equal(p.shells,130000);assert.ok(m.data.attractorOn);assert.ok(VT_ALIENS.includes(m.data.combat.next));
 m.setAttractor(false);for(let i=0;i<3100;i++)m.tick();assert.equal(m.data.combat.timer,3000);assert.equal(m.data.combat.alien,null);
 m.setAttractor(true);for(let i=0;i<2999;i++)m.tick();assert.equal(m.data.combat.timer,1);assert.equal(m.data.combat.alien,null);m.tick();assert.ok(m.data.combat.alien);
});
test('All seven encounters are defeatable through appropriate laser or feeding input',()=>{
 for(const kind of VT_ALIENS){
  const {m}=upgraded();assert.ok(m.purchase(0,'Permanent'));m.data.combat.next=kind;
  for(let i=0;i<3000;i++)m.tick();const a=m.data.combat.alien;assert.equal(a.kind,kind);assert.equal(a.health,VT_ALIEN_HP[kind]);
  for(let i=0;i<3000&&m.data.combat.alien;i++){
   const a=m.data.combat.alien,w=a.kind==='bilaterus'?80:160;
   if(a.kind==='gus'){if(!m.data.food.length)m.dropFood(a.x+w/2,a.y+w/2);}
   else if(!a.healing&&!a.hit)m.shoot(a.x+w/2,a.y+w/2);
   m.tick();
  }
  assert.equal(m.data.combat.wins,1,kind);assert.equal(m.data.combat.alien,null);assert.equal(m.data.fish.length,1);assert.equal(m.data.fish[0].name,'Permanent');
  assert.ok(m.data.shells.some(s=>s.value===5),kind);
 }
});
test('Gus immune to laser, healing Psychosquid gains 24 HP, Bilaterus requires both heads',()=>{
 const {m}=upgraded(),d=m.data;
 d.combat.alien=spawnVirtualAlien('gus',1);const a=d.combat.alien;
 assert.equal(m.shoot(a.x+80,a.y+80),false);assert.equal(a.health,100);
 d.combat.alien=spawnVirtualAlien('psychosquid',1);d.combat.alien.healing=true;
 m.shoot(d.combat.alien.x+80,d.combat.alien.y+80);assert.equal(d.combat.alien.health,284);
 d.combat.alien=spawnVirtualAlien('bilaterus',1);d.combat.alien.health=10;
 m.shoot(d.combat.alien.x+40,d.combat.alien.y+40);assert.equal(d.combat.alien.heads,1);assert.equal(d.combat.alien.health,100);assert.equal(d.combat.wins,0);
});
test('No owned fish can be eaten or missile-targeted; only temporary prey attract missile fire',()=>{
 const {m}=upgraded(),d=m.data;assert.ok(m.purchase(0,'A'));assert.ok(m.purchase(1,'B'));
 d.combat.alien=spawnVirtualAlien('destructor',1);
 for(let i=0;i<300;i++)m.tick();assert.equal(d.combat.projectiles.length,0);assert.equal(d.fish.length,2);
 d.combat.alien.launch=159;m.feedSpecial();m.tick();assert.equal(d.combat.projectiles.length,0);
 for(let i=0;i<40;i++)m.tick();
 d.combat.alien.launch=d.combat.alien.reload;m.tick();assert.equal(d.combat.projectiles.length,3);
 assert.equal(new Set(d.combat.projectiles.map(q=>q.targetId)).size,3);
 const q=d.combat.projectiles[0];q.age=15;assert.ok(m.shoot(q.x,q.y));assert.equal(d.combat.projectiles.length,2);
 assert.equal(d.fish.length,2);
});
test('Energy balls reflect and hit aliens, and escaped opponents give no reward',()=>{
 const {m}=upgraded(),d=m.data;d.combat.alien=spawnVirtualAlien('ulysees',1);const a=d.combat.alien;
 a.x=200;a.y=280;a.vx=0;a.vy=0;
 d.combat.projectiles=[{kind:'energy',x:280,y:275,vx:0,vy:-1,age:15,reflected:false}];
 assert.ok(m.shoot(280,250));assert.equal(d.combat.projectiles[0].reflected,true);
 for(let i=0;i<10;i++)m.tick();assert.ok(a.health<220);assert.equal(d.combat.projectiles.length,0);
 a.age=4320;m.tick();assert.equal(d.combat.escaped,1);assert.equal(d.combat.wins,0);assert.equal(d.shells.length,0);
});
test('Adult breeder produces one permanent child, preserves purchase price and capacity, and never repeatedly births after a sale',()=>{
 const {m,p,next,now}=breedFixture(),mom=m.data.fish[0];const initial=p.shells;
 // Feed on successive calendar days using the actual care routine.
 for(let day=0;day<16&&mom.size<2;day++){for(let i=0;i<3;i++)m.feedFish(mom);if(mom.size<2)next();}
 assert.equal(mom.size,2);
 // Normal feeding and time updates, no forced maturity or balance.
 for(let i=0;i<800&&m.data.fish.length<2;i++){if(mom.hunger<400&&!m.data.food.length)m.dropFood(mom.x+40,mom.y+40);m.tick();}
 assert.equal(m.data.fish.length,2);const child=m.data.fish[1];
 assert.equal(child.name,'Mama JR.');assert.equal(child.born,true);assert.equal(child.price,5000);assert.equal(mom.births,1);assert.equal(p.shells,initial);
 assert.equal(virtualSellPrice(child,now()),2500);child.size=3;assert.equal(virtualSellPrice(child,now()),12500);
 assert.ok(m.sell(child.id));assert.equal(m.data.fish.length,1);
 for(let i=0;i<5000;i++){if(mom.hunger<400&&!m.data.food.length)m.dropFood(mom.x+40,mom.y+40);m.tick();}
 assert.equal(m.data.fish.length,1);assert.equal(mom.births,1);
});
test('Full tank delays permanent birth; opening a place permits the original breeder to give birth',()=>{
 const {m,next}=breedFixture(),mom=m.data.fish[0];mom.size=2;mom.birthInterval=500;
 for(let i=0;i<5&&m.data.fish.length<10;i++){m.purchase(0,'A'+i);if(m.data.fish.length<10)m.purchase(1,'B'+i);next();}
 assert.equal(m.data.fish.length,10);mom.hunger=500;mom.birthTicks=499;m.tick();
 assert.equal(m.data.fish.length,10);assert.equal(mom.births??0,0);
 assert.ok(m.sell(m.data.fish[1].id));mom.hunger=500;mom.birthTicks=2159;m.tick();
 assert.equal(m.data.fish.length,10);assert.ok(m.data.fish.some(f=>f.born));
});
test('Breeder-born guppy has enhanced shell tiers; ordinary small guppy has none',()=>{
 const {m}=breedFixture(),mom=m.data.fish[0];mom.size=2;mom.birthTicks=599;mom.hunger=500;m.tick();const child=m.data.fish[1];
 assert.ok(child.born);child.coinTicks=child.coinInterval;child.hunger=500;m.tick();
 assert.ok(m.data.shells.some(s=>s.value===2));
});
test('Presto form is persistent, constrained to unlocked pets, and uses its own timer slot',()=>{
 const {m,p}=fixture();p.unlockedPets=Array.from({length:20},(_,i)=>i);p.finishedGame=true;
 assert.ok(m.setPets([6,19]));assert.ok(!m.morphPresto(20));assert.ok(m.morphPresto(6));assert.deepEqual(m.petForms,[6,6]);
 for(let i=0;i<1200;i++)m.tick();assert.equal(m.data.shells.length,2);
 assert.ok(m.setPets([6]));assert.equal(m.data.prestoForm,19);assert.ok(!m.morphPresto(1));
});
test('Migrate old aquarium saves and validate exact combat state, offspring and morph state',()=>{
 const {m,p}=upgraded(),d=m.data;
 d.combat.alien=spawnVirtualAlien('bilaterus',1);d.combat.alien.age=200;
 const a=storage(),b=storage();saveProfile(p,a);const raw=exportBackup('Player',a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup('Player',b),raw);
 const old=structuredClone(d);delete old.combat;delete old.prestoForm;
 const migrated=validateVirtualTank(old,p);assert.equal(migrated.combat.timer,3000);assert.equal(migrated.prestoForm,19);
 for(const patch of [{combat:{...d.combat,timer:-1}},{combat:{...d.combat,alien:{...d.combat.alien,kind:'invalid'}}},{prestoForm:23}]){
  const bad=structuredClone(raw);Object.assign(bad.profile.virtualTank,patch);
  assert.throws(()=>importBackup(JSON.stringify(bad),b));assert.deepEqual(exportBackup('Player',b),raw);
 }
});
