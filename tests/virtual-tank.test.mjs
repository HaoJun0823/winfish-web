import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,virtualDay,virtualFishPrice,virtualSellPrice,virtualName,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const DAY=86400000;
const start=new Date(2026,0,15,12).getTime();
function fixture(shells=200){
 let now=start,seed=2026,saves=0;
 const p={...newProfile('Player'),shells},m=new VirtualTankModel(p,()=>saves++,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},()=>now);
 return {p,m,next:(days=1)=>{now+=days*DAY;m.refreshDay();},setNow:n=>{now=n;m.refreshDay();},now:()=>now,saves:()=>saves};
}
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
test('Virtual Tank initial stock, 10-fish capacity, native common prices and ordered upgrades',()=>{
 const {p,m}=fixture();assert.equal(p.shells,200);assert.equal(m.capacity,10);assert.equal(m.data.fish.length,0);
 assert.equal(m.data.offers.length,8);assert.equal(m.data.offers[0].price,25);assert.equal(m.data.offers[1].price,100);
 assert.deepEqual(m.data.offers[2],{kind:'bubbulator',price:20000});assert.equal(m.data.offers[7].price,15000);
 assert.equal(m.purchase(2),false);assert.equal(p.shells,200);
});
test('Purchase, name normalization, stock sold out and reload persist without modifying other modes',()=>{
 const {p,m}=fixture();const old=[p.tank,p.level,p.finishedGame,p.unlockedPets];
 assert.ok(m.purchase(0,'  Nemo  '));assert.equal(m.data.fish[0].name,'Nemo');assert.equal(p.shells,175);
 assert.equal(m.purchase(0,'Duplicate'),false);assert.equal(p.shells,175);assert.ok(m.rename(0,'Goldie'));
 assert.equal(m.rename(0,'   '),false);assert.deepEqual([p.tank,p.level,p.finishedGame,p.unlockedPets],old);
 const s=storage();saveProfile(p,s);const q=loadProfile('Player',s);assert.deepEqual(q,p);
 const n=new VirtualTankModel(q,()=>{},()=>.5,()=>start);assert.equal(n.purchase(0,'Other'),false);assert.equal(n.data.fish[0].name,'Goldie');
});
test('Deterministic stock is stable until the next day; rollback of clock cannot refresh sold stock',()=>{
 const {p,m,next,setNow}=fixture();const offers=structuredClone(m.data.offers);assert.ok(m.purchase(0,'A'));
 const q=new VirtualTankModel({...p,virtualTank:structuredClone(p.virtualTank)},()=>{},()=>.9,()=>start);
 assert.deepEqual(q.data.offers,offers);setNow(start-DAY);assert.ok(m.data.bought[0]);next(2);
 assert.equal(m.data.day,virtualDay(start+DAY));assert.ok(!m.data.bought[0]);assert.ok(m.purchase(0,'B'));
});
test('Same-day full fish refund and later half refund; stable IDs reused without deleting other fish',()=>{
 const {p,m,next}=fixture();m.purchase(0,'A');m.purchase(1,'B');
 assert.equal(m.sellPrice(0),25);assert.ok(m.sell(0));assert.equal(p.shells,100);assert.equal(m.data.fish.length,1);assert.equal(m.data.fish[0].name,'B');
 next();assert.equal(m.sellPrice(1),50);assert.ok(m.purchase(0,'C'));assert.equal(m.data.fish.at(-1).id,0);
 assert.ok(m.sell(1));assert.equal(p.shells,125);assert.equal(m.sell(1),false);
});
test('Bubbulator unlocks capacity 20, then attractor, then food upgrade on later days',()=>{
 const {p,m,next}=fixture(100000);assert.ok(m.purchase(2));assert.equal(m.capacity,20);assert.equal(p.shells,80000);
 assert.equal(m.purchase(2),false);next();assert.equal(m.data.offers[2].kind,'attractor');assert.ok(m.purchase(2));assert.ok(m.data.attractorOn);
 assert.ok(m.setAttractor(false));next();assert.equal(m.data.offers[2].kind,'food-upgrade');assert.ok(m.purchase(2));assert.equal(p.shells,10000);assert.ok(m.data.foodUpgrade);
 next();assert.equal(m.data.offers[2].name,'Cookie');assert.equal(m.purchase(2),false);
});
test('Tank capacity counts owned fish, not transient food, and refuses debit when full',()=>{
 const {p,m,next}=fixture(999999);for(let i=0;i<5;i++){assert.ok(m.purchase(0,'A'+i));assert.ok(m.purchase(1,'B'+i));next();}
 assert.equal(m.data.fish.length,10);const before=p.shells;assert.equal(m.purchase(0,'Full'),false);assert.equal(p.shells,before);
 assert.ok(m.purchase(2));assert.ok(m.purchase(0,'Extra'));assert.equal(m.data.fish.length,11);
});
test('Background purchase/sale, last background protected and selection persisted',()=>{
 const {p,m}=fixture(20000);const o=m.data.offers[7];assert.equal(o.kind,'background');assert.ok(m.purchase(7));
 assert.equal(m.data.background,o.background);assert.equal(p.shells,5000);assert.ok(!m.setBackground(99));assert.ok(m.setBackground(1));assert.ok(m.setBackground(o.background));
 assert.ok(m.sellBackground());assert.equal(p.shells,15000);assert.deepEqual(m.data.backgrounds,[1]);assert.equal(m.sellBackground(),false);
 m.setShowNames(false);assert.equal(m.data.showNames,false);
});
test('Care is daily-limited, growth thresholds, happiness and missed-day decay; owned fish never starve to death',()=>{
 const {p,m,next}=fixture();m.purchase(0,'A');const f=m.data.fish[0];f.growthNeeded=12;
 for(let day=0;day<4;day++){for(let j=0;j<8;j++)m.feedFish(f);assert.equal(f.fedToday,3);if(day<3)next();}
 assert.equal(f.size,1);assert.equal(f.growth,0);assert.equal(f.mood,6);
 for(let i=0;i<5000;i++)m.tick();assert.equal(f.hunger,-1000);assert.equal(m.data.fish.length,1);assert.equal(p.shells,175);
 next(4);assert.equal(f.mood,3);assert.equal(f.fedToday,0);assert.equal(m.data.fish.length,1);
});
test('Special feeding supplies only required diets and cannot consume purchased fish',()=>{
 const {p,m}=fixture();m.purchase(0,'A');m.purchase(1,'B');assert.deepEqual(m.requiredFoods,['guppy']);assert.equal(m.feedSpecial(),1);assert.equal(m.feedSpecial(),0);
 const f=m.data.fish[1],food=m.data.food[0];for(let i=0;i<40;i++)m.tick();assert.equal(food.prey.delay,0);f.x=food.x-40;f.y=food.y-40;f.hunger=0;m.tick();
 assert.equal(m.data.food.length,0);assert.equal(f.fedToday,1);assert.equal(m.data.fish.length,2);
});
test('Shell production uses mood-adjusted native cadence; hungry fish cannot produce; collection pays once',()=>{
 const {p,m}=fixture();m.purchase(0,'A');const f=m.data.fish[0];f.coinInterval=4320;f.mood=3;f.coinTicks=2699;f.hunger=500;m.tick();
 assert.equal(m.data.shells.length,0); // ordinary small guppy earns no shells
 f.size=1;f.coinTicks=2699;m.tick();assert.equal(m.data.shells.length,1);assert.equal(m.data.shells[0].value,1);const c=m.data.shells[0];assert.ok(m.collect(c.x,c.y));assert.equal(p.shells,175);assert.equal(m.collect(c.x,c.y),false);for(let i=0;i<40;i++)m.tick();assert.equal(p.shells,176);
 f.hunger=-1;f.coinTicks=2700;m.tick();assert.equal(m.data.shells.length,0);
});
test('Virtual pet limit respects actual purchased cap, locked and duplicate IDs rejected',()=>{
 const {p,m}=fixture();assert.equal(m.petLimit,0);assert.equal(m.setPets([1]),false);
 p.unlockedPets=Array.from({length:24},(_,i)=>i);p.bonusItemId=6;
 assert.equal(m.petLimit,7);assert.ok(m.setPets([0,1,2,3,4,5,6]));assert.equal(m.setPets([1,1]),false);assert.equal(m.setPets([0,1,2,3,4,5,6,7]),false);
});
test('Virtual backup includes fish movement, growth, shop, food, shells, settings, and validates malformed state before writes',()=>{
 const {p,m}=fixture(50000);m.purchase(0,'Nemo');m.purchase(2);m.purchase(7);m.dropFood(250,100);
 const f=m.data.fish[0];m.feedFish(f);f.coinTicks=5000;f.hunger=500;m.tick();m.setShowNames(false);
 const a=storage(),b=storage();saveProfile(p,a);
 const raw=exportBackup('Player',a);importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup('Player',b),raw);
 for(const patch of [{fish:[{...f,x:Infinity}]},{fish:[f,f]},{background:9},{pets:[19]},{bought:[true]},{food:[{x:0,y:0,diet:'bad',age:0}]}]){
  const invalid=structuredClone(raw);Object.assign(invalid.profile.virtualTank,patch);
  assert.throws(()=>importBackup(JSON.stringify(invalid),b));assert.deepEqual(exportBackup('Player',b),raw);
 }
});
test('Normal mouse feeding and collection earns shells with no injected balance or hunger',()=>{
 const {p,m,next}=fixture();assert.ok(m.purchase(0,'A'));let drops=0,earned=0;
 // Age by real daily boundaries in an injected test clock, with no growth or balance overrides.
 for(let day=0;day<8;day++){
 for(let i=0;i<6500;i++){
  const f=m.data.fish[0];
  if(f.hunger<420&&!m.data.food.length){if(m.dropFood(f.x+40,f.y+40))drops++;}
  for(const c of [...m.data.shells])if(m.collect(c.x,c.y))earned+=c.value;
  m.tick();
 }
 if(day<7)next();
 }
 assert.ok(m.data.fish[0].size>=1&&drops>3&&earned>0);assert.equal(p.shells,175+earned);assert.equal(m.data.fish[0].fedToday,3);
 console.log('Virtual normal-care:',{ticks:m.data.tick,drops,earned,balance:p.shells,happiness:m.data.fish[0].mood});
});
