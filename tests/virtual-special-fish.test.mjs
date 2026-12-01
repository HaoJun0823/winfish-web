import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,namedFishOffer,NAMED_DEFINITIONS,VT_TRAITS,traitAllowed,exoticDietAllowed,decorateSpecialOffer,dailyAttribute,specialPrice,fishVisibility,virtualDay,validateVirtualTank,nativeFishPalette,renderedFishPalette,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const DAY=86400000,start=new Date(2026,0,15,12).getTime();
function fixture(shells=900000){
 let now=start,seed=2026;const sounds=[];
 const p={...newProfile('Player'),shells},m=new VirtualTankModel(p,()=>{},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},()=>now,s=>sounds.push(s));
 return {p,m,sounds,next:()=>{now+=DAY;m.refreshDay();},now:()=>now};
}
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const offer=(species='guppy',traits=[],diet)=>({kind:'fish',species,color:'normal',tint:0xffffff,traits,...(diet?{exoticDiet:true,diet}:{}),price:specialPrice(25,{traits,exoticDiet:!!diet},diet)});
test('Native special prices and allowed trait restrictions',()=>{
 for(const t of VT_TRAITS)assert.equal(specialPrice(25,{traits:[t]}),['invisible','singing'].includes(t)?30000:25000);
 assert.equal(specialPrice(500,{traits:['speedy','singing']}),40000);
 assert.equal(specialPrice(1000,{exoticDiet:true},'pizza'),25000);assert.equal(specialPrice(1000,{exoticDiet:true},'ultra'),30000);
 assert.equal(specialPrice(1000,{specialId:'rocky'}),50000);
 assert.equal(traitAllowed('ball','voracious'),false);assert.equal(traitAllowed('grubber','backward'),false);
 assert.equal(exoticDietAllowed('ultra','oscar'),false);assert.equal(exoticDietAllowed('sylvester','guppy'),true);assert.equal(exoticDietAllowed('ball','pizza'),false);
});
test('Daily attribute table has five named-offer days per 100; all generated stock is valid across a year',()=>{
 assert.deepEqual(Array.from({length:100},(_,i)=>i).filter(i=>dailyAttribute(i)===8),[10,30,50,70,90]);
 const {p,m,next}=fixture();let named=0;const seen=new Set();
 for(let i=0;i<366;i++){const d=validateVirtualTank(m.data,p),o=d.offers[6];if(o.specialId){named++;seen.add(o.specialId);}
  assert.equal(o.kind,'fish');assert.ok(o.specialId||o.traits?.length||o.exoticDiet);next();}
 assert.ok(named>=15);assert.equal(seen.size,4);
});
test('Named store offers match source species/diet, exact price, and stable identity despite user rename',()=>{
 const {p,m}=fixture();
 for(const [i,id] of ['rocky','ludwig','cookie','johnny-v','kilgore'].entries()){
  const o=namedFishOffer(id),d=NAMED_DEFINITIONS[id];assert.equal(o.price,50000);assert.equal(o.species,d.species);assert.equal(o.diet,d.diet);
  m.data.offers[5]=o;m.data.bought[5]=false;assert.ok(m.purchase(5,'Alias'+i));
  assert.equal(m.data.fish[i].specialId,id);assert.ok(m.rename(i,'Renamed'+i));assert.equal(m.data.fish[i].specialId,id);
  m.data.bought[5]=false;assert.equal(m.purchase(5),false);assert.equal(m.data.fish.length,i+1);
 }
 assert.equal(p.shells,650000);assert.deepEqual(validateVirtualTank(m.data,p).fish,m.data.fish);
});
test('Santa is created from ordinary guppy purchase name, case-insensitively and uniquely; rename is not a purchase hook',()=>{
 const {p,m,next}=fixture();assert.ok(m.purchase(0,'SaNtA'));const a=m.data.fish[0];
 assert.equal(a.specialId,'santa');assert.equal(a.price,25);assert.equal(a.growthNeeded,1);assert.ok(a.traits.includes('singing'));
 m.feedFish(a);assert.equal(a.size,1);m.feedFish(a);assert.equal(a.size,2);
 a.coinTicks=a.coinInterval;a.hunger=500;m.tick();assert.ok(m.data.shells.some(s=>s.value===20));
 next();assert.ok(m.purchase(0,'Santa'));assert.equal(m.data.fish[1].specialId,undefined);assert.ok(m.rename(1,'Santa'));assert.equal(m.data.fish[1].specialId,undefined);
 assert.equal(p.shells,899950);assert.equal(validateVirtualTank(m.data,p).fish[0].specialId,'santa');
});
test('Rocky eats temporary ultravore food, does not grow, and produces twenty-shell treasure',()=>{
 const {m}=fixture();m.data.offers[5]=namedFishOffer('rocky');assert.ok(m.purchase(5));const a=m.data.fish[0];
 assert.deepEqual(m.requiredFoods,['ultra']);assert.equal(m.feedSpecial(),1);const food=m.data.food[0];
 for(let i=0;i<40;i++)m.tick();assert.equal(food.prey.delay,0);
 a.x=food.x-40;a.y=food.y-40;a.hunger=0;m.tick();assert.equal(a.fedToday,1);assert.equal(a.growth,0);assert.equal(a.size,0);
 a.coinTicks=a.coinInterval;a.hunger=500;m.tick();assert.equal(m.data.shells[0].value,20);assert.equal(m.data.fish.length,1);
});
test('Cookie consumes pellets, supplies missing exotic food every 541 ticks, not pearls, and does not duplicate stock after rename',()=>{
 const {m,next}=fixture();
 assert.ok(m.purchase(2));next();assert.ok(m.purchase(2));next();assert.ok(m.purchase(2));next();
 assert.equal(m.data.offers[2].specialId,'cookie');assert.ok(m.purchase(2,'Chef'));const c=m.data.fish[0];
 assert.equal(c.diet,'pellet');assert.ok(m.purchase(1,'Hunter'));assert.deepEqual(m.requiredFoods,['guppy']);
 m.setAttractor(false);for(let i=0;i<541;i++)m.tick();assert.ok(m.data.food.some(f=>f.diet==='guppy'));assert.equal(m.data.shells.length,0);
 assert.ok(m.rename(c.id,'Another'));next();assert.notEqual(m.data.offers[2].specialId,'cookie');
});
test('Named fish stock excludes identities already owned even when their display names differ',()=>{
 const {m,p}=fixture();const a={kind:'fish',species:'guppy',color:'normal',tint:0xffffff,price:25};
 for(const id of ['rocky','ludwig','johnny-v','kilgore']){
  m.data.offers[5]=namedFishOffer(id);m.data.bought[5]=false;assert.ok(m.purchase(5,'Different'));
 }
 const fallback=decorateSpecialOffer(a,10,m.data.fish,()=>.1);
 assert.equal(fallback.specialId,undefined);assert.equal(fallback.traits.length,2);assert.equal(fallback.price,40000);
});
test('Invisibility fade, backward attribute, fast swimming and singing effects are persistent',()=>{
 const {m,sounds}=fixture();m.data.offers[5]=offer('guppy',['invisible','speedy','backward','singing']);assert.ok(m.purchase(5,'Rare'));const a=m.data.fish[0];
 assert.equal(fishVisibility(a),0);m.feedFish(a);assert.equal(a.visibleTicks,1);assert.equal(a.songTicks,150);assert.ok(sounds.includes('TONE'));
 a.x=200;a.y=200;a.vx=1;a.vy=0;const oldHunger=a.hunger;
 m.tick();assert.ok(a.x>203);assert.equal(a.hunger,oldHunger);assert.equal(a.songTicks,149);
 assert.equal(fishVisibility({...a,visibleTicks:10}),255);assert.equal(fishVisibility({...a,visibleTicks:65}),127);assert.equal(fishVisibility({...a,visibleTicks:80}),0);
 assert.ok(a.traits.includes('backward'));
});
test('Special name 1SingingFish adds singing to the purchased fish without increasing its purchase price',()=>{
 const {p,m}=fixture();assert.ok(m.purchase(0,'1SingingFish'));assert.equal(m.data.fish[0].price,25);assert.deepEqual(m.data.fish[0].traits,['singing']);assert.equal(p.shells,899975);
});
test('Breeder child inherits the implemented special traits and diet but not unique identity',()=>{
 const {m}=fixture();m.data.offers[5]={kind:'fish',species:'breeder',color:'normal',tint:0xffffff,price:40000,traits:['speedy','invisible']};assert.ok(m.purchase(5,'Mom'));
 const a=m.data.fish[0];a.size=2;a.birthTicks=599;a.hunger=500;m.tick();
 const child=m.data.fish[1];assert.ok(child.born);assert.deepEqual(child.traits,a.traits);assert.notEqual(child.traits,a.traits);assert.equal(child.specialId,undefined);
});
test('Backup round trip preserves special traits, diet, named identity and runtime counters; invalid special state rejected',()=>{
 const {p,m}=fixture();m.data.offers[5]=namedFishOffer('ludwig');assert.ok(m.purchase(5,'Beethoven'));m.feedFish(m.data.fish[0]);
 const a=storage(),b=storage();saveProfile(p,a);const raw=exportBackup('Player',a);importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup('Player',b),raw);
 for(const patch of [{specialId:'unknown'},{traits:['invented']},{diet:'pizza'},{songTicks:-1}]){
  const bad=structuredClone(raw);Object.assign(bad.profile.virtualTank.fish[0],patch);assert.throws(()=>importBackup(JSON.stringify(bad),b));assert.deepEqual(exportBackup('Player',b),raw);
 }
});
test('Legacy Cookie offer and purchased fish migrate from v0.16 chicken diet to pellet with stable identity',()=>{
 const {m,p}=fixture();const legacy={kind:'fish',species:'gekko',name:'Cookie',price:50000,diet:'chicken',color:'normal',tint:0xffffff};
 m.data.offers[5]=legacy;assert.ok(m.purchase(5,'Former Cookie'));const migrated=validateVirtualTank(m.data,p);
 assert.equal(migrated.fish[0].specialId,'cookie');assert.equal(migrated.fish[0].diet,'pellet');assert.equal(migrated.offers[5].specialId,'cookie');
 assert.deepEqual(validateVirtualTank(migrated,p),migrated);
});

test('Native guppy/carnivore color tables and rainbow phase provide independent mask colors',()=>{
 assert.deepEqual(nativeFishPalette('guppy',0),[0x82d7ff,0x3773d7]);
 assert.deepEqual(nativeFishPalette('oscar',0),[0xaad7d7,0x505050,0x2d8282]);
 assert.deepEqual(renderedFishPalette('guppy','colored',0,0,[0xffffff,0xff0000]),[0xffffff,0xff0000,0]);
 const a=renderedFishPalette('oscar','rainbow',123,0),b=renderedFishPalette('oscar','rainbow',123,60);
 assert.equal(a.length,3);assert.equal(new Set(a).size,3);assert.notDeepEqual(a,b);
 assert.equal(namedFishOffer('johnny-v').color,'rainbow');
});
test('Kilgore waits until hungry and sings before feeding rather than beginning his song after eating',()=>{
 const {m,sounds}=fixture();m.data.offers[5]=namedFishOffer('kilgore');assert.ok(m.purchase(5));const a=m.data.fish[0];
 a.hunger=291;m.tick();assert.equal(a.hunger,290);assert.equal(a.songTicks,150);assert.ok(sounds.includes('TONE'));
 for(let i=0;i<150;i++)m.tick();assert.equal(a.songTicks,0);m.tick();assert.equal(a.hunger,289);assert.equal(a.songTicks,0);
 m.feedFish(a);assert.equal(a.songTicks,0);
});
