import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,validateVirtualTank,virtualDay,virtualFishPrice,saveProfile,loadProfile,exportBackup,importBackup,namedFishOffer,dailyAttribute} from '../dist/index.js';
import {StoreRandom,legacyStoreSeed} from '../dist/gameplay/StoreRandom.js';
import {generateVirtualStock} from '../dist/gameplay/VirtualStoreStock.js';
import {applyStoreAttribute,specialSpeciesAllowed} from '../dist/gameplay/VirtualSpecialFish.js';
import {hungerAfterMeal,ownedHungryVisible,hungryThreshold} from '../dist/gameplay/VirtualCare.js';
const DAY=86400000,START=new Date(2026,0,15,23,45).getTime();
function fixture(){
 let now=START;
 const p={...newProfile('NativeCare'),shells:900000};
 const m=new VirtualTankModel(p,()=>{},()=>.5,()=>now);
 return {p,m,setNow:x=>{now=x;m.refreshDay();},now:()=>now};
}
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function roundTrip(p){
 const a=storage(),b=storage();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
function buy(m,species,extra={}){
 m.data.offers[5]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal'),...extra};
 m.data.bought[5]=false;assert.ok(m.purchase(5,'Care '+species));return m.data.fish.at(-1);
}
test('MT19937 matches native 31-bit output across successive 624-word blocks and seed zero fallback',()=>{
 // Independent standard MT19937 sequence, masked as MTRand::NextNoAssert.
 const expected={0:1351727964,1:581869302,2:1742863086,3:1438850937,4:545404204,5:2013771743,6:1775435781,7:949333985,8:568478650,9:1323567403,622:79864659,623:1872842239,624:2031410264,625:610818241,1247:390727111,1248:358555951,1299:1015641615};
 const r=new StoreRandom(5489);
 for(let i=0;i<1300;i++){const v=r.next();assert.ok(v>=0&&v<=0x7fffffff);if(i in expected)assert.equal(v,expected[i]);}
 const a=new StoreRandom(0),b=new StoreRandom(4357);
 for(let i=0;i<100;i++)assert.equal(a.next(),b.next());
});
test('daily shop preserves stable seed, stock and purchases through rename, migration and backup',()=>{
 const {m,p,setNow}=fixture(),d=m.data,seed=d.storeSeed;
 assert.equal(seed,legacyStoreSeed(p.name));const old=structuredClone(d.offers);
 assert.ok(m.purchase(0,'Fish'));p.name='Renamed';
 const loaded=roundTrip(p);assert.equal(loaded.virtualTank.storeSeed,seed);assert.deepEqual(loaded.virtualTank.offers,old);
 setNow(START+DAY);assert.deepEqual(d.offers,generateVirtualStock(d,virtualDay(START+DAY),seed));assert.equal(d.bought[0],false);
 const legacy=structuredClone(d);delete legacy.storeSeed;legacy.bought[0]=true;
 const oldProfile={...p,virtualTank:validateVirtualTank(legacy,p)};
 const migrated=new VirtualTankModel(oldProfile,()=>{},()=>.9,()=>START+DAY);
 assert.equal(migrated.data.storeSeed,legacyStoreSeed(p.name));assert.deepEqual(migrated.data.offers,legacy.offers);assert.ok(migrated.data.bought[0]);
});
test('native weighted stock offers distinct types and legal attributes, including ordinary slot-six fish and both BiFish variants',()=>{
 const {m,p}=fixture(),d=m.data,variants=new Set(),normal=new Set(),colors=new Set(),named=new Set();
 for(let i=0;i<1000;i++){
  const day=d.day+i,o=generateVirtualStock(d,day,d.storeSeed);d.offers=o;
  assert.doesNotThrow(()=>validateVirtualTank(d,p));
  assert.equal(o[0].species,'guppy');assert.equal(o[1].species,'oscar');
  assert.ok(!['guppy','oscar'].includes(o[5].species));
  if(!o[6].specialId){
   assert.notEqual(o[5].species,o[6].species);
   assert.ok(o[6].traits?.length||o[6].exoticDiet);
   if(dailyAttribute(day)<7)assert.ok(specialSpeciesAllowed(o[6].species,dailyAttribute(day)));
   if(['guppy','oscar'].includes(o[6].species)){if(o[6].color==='normal')normal.add(o[6].species);else colors.add(o[6].species);}
  }else named.add(o[6].specialId);
  for(const fish of o)if(fish.species==='bi')variants.add(fish.biVariant);
 }
 assert.equal(variants.size,2);assert.equal(normal.size,2);assert.equal(colors.size,2);assert.equal(named.size,4);
});
test('multi-attribute table contains original fixed combinations and trait-plus-diet; rerolls invalid combinations',()=>{
 const base={kind:'fish',species:'guppy',color:'normal',tint:0xffffff,price:25};
 const expected=[['invisible','voracious'],['invisible','singing'],['voracious','singing'],['backward','speedy'],['voracious','speedy'],['invisible','voracious','singing']];
 for(let i=0;i<6;i++){const o=applyStoreAttribute(base,7,()=>i);assert.deepEqual(o.traits,expected[i]);assert.equal(o.price,40000);}
 const sequence=[6,2,1,0];const mixed=applyStoreAttribute(base,7,n=>sequence.shift()??0);
 assert.deepEqual(mixed.traits,['speedy']);assert.equal(mixed.diet,'pizza');assert.equal(mixed.exoticDiet,true);assert.equal(mixed.price,40000);
 const rolls=[0,1];const penta=applyStoreAttribute({...base,species:'penta'},7,()=>rolls.shift()??1);
 assert.deepEqual(penta.traits,['invisible','singing']);
});
test('after all upgrades and Cookie, both fallback store slots can sell special or ordinary stock',()=>{
 const {m,p}=fixture(),d=m.data;d.bubbulator=true;d.attractor=true;d.foodUpgrade=true;d.backgrounds=[1,2,3,4,5,6];
 d.offers[2]=namedFishOffer('cookie');assert.ok(m.purchase(2,'Renamed Cookie'));
 const attrs=[new Set(),new Set()];
 for(let i=0;i<500;i++){
  d.offers=generateVirtualStock(d,d.day+i,d.storeSeed);
  for(const [j,slot] of [2,7].entries()){const o=d.offers[slot];assert.equal(o.kind,'fish');assert.notEqual(o.specialId,'cookie');attrs[j].add(!!(o.traits?.length||o.exoticDiet));}
  assert.doesNotThrow(()=>validateVirtualTank(d,p));
 }
 assert.equal(attrs[0].size,2);assert.equal(attrs[1].size,2);
});
test('refund survives midnight, expires at 24 hours, and cannot reappear after clock rollback',()=>{
 const {m,p,setNow}=fixture();assert.ok(m.purchase(1,'Refund'));const f=m.data.fish[0];
 setNow(START+30*60000);assert.equal(m.sellPrice(f.id),100);assert.equal(f.refundExpired,undefined);
 setNow(START+DAY-1);assert.equal(m.sellPrice(f.id),100);
 setNow(START+DAY);assert.equal(m.sellPrice(f.id),50);assert.ok(f.refundExpired);
 setNow(START+60000);assert.equal(m.sellPrice(f.id),50);assert.equal(roundTrip(p).virtualTank.fish[0].refundExpired,true);
});
test('species-specific feeding restores native hunger floor and caps, even beyond three daily meals',()=>{
 const {m}=fixture();
 for(const [species,expected] of [['guppy',800],['breeder',800],['oscar',1200],['ultra',1200],['penta',1200],['grubber',1300],['gekko',1000],['bi',1000],['ball',1000],['sylvester',1000]]){
  const f=buy(m,species);f.hunger=-1000;m.feedFish(f);assert.equal(f.hunger,expected,species);
  f.fedToday=3;const mood=f.mood;f.hunger=-500;m.feedFish(f);assert.equal(f.hunger,expected);assert.equal(f.fedToday,3);assert.equal(f.mood,mood);
 }
 assert.equal(hungryThreshold('penta'),900);assert.equal(hungryThreshold('grubber'),900);assert.equal(hungryThreshold('oscar'),500);
 assert.equal(hungerAfterMeal(1000,'oscar','pizza'),1300);
});
test('Starcatcher produces one rising five-shell reward per three meals, not elapsed time; persists meal progress',()=>{
 const {m,p}=fixture(),f=buy(m,'penta');f.hunger=900;
 f.coinTicks=f.coinInterval;m.tick();assert.equal(m.data.shells.length,0);
 m.feedFish(f);m.feedFish(f);assert.equal(f.pentaMeals,2);assert.equal(m.data.shells.length,0);
 const q=roundTrip(p),resumed=new VirtualTankModel(q,()=>{},()=>.5,()=>START);
 resumed.feedFish(resumed.data.fish[0]);assert.equal(resumed.data.fish[0].pentaMeals,0);assert.equal(resumed.data.shells.length,1);assert.equal(resumed.data.shells[0].value,5);assert.equal(resumed.data.shells[0].rising,true);
 for(let i=0;i<3;i++)resumed.feedFish(resumed.data.fish[0]);assert.equal(resumed.data.shells.length,2);assert.equal(resumed.data.fish[0].fedToday,3);
});
test('hungry indicator respects daily care quota and persists explicit always-show setting',()=>{
 const {m,p}=fixture(),f=buy(m,'guppy');f.hunger=300;f.fedToday=2;
 assert.ok(ownedHungryVisible(f));f.fedToday=3;assert.equal(ownedHungryVisible(f),false);
 m.setAlwaysShowHungry(true);assert.ok(ownedHungryVisible(f,m.data.alwaysShowHungry));f.hunger=301;assert.equal(ownedHungryVisible(f,true),false);
 assert.equal(roundTrip(p).virtualTank.alwaysShowHungry,true);
});
test('new store/care state validates types and species restrictions; BiFish variants survive purchase and backup',()=>{
 const {m,p}=fixture();const f=buy(m,'bi',{biVariant:0});assert.equal(f.biVariant,0);assert.equal(roundTrip(p).virtualTank.fish[0].biVariant,0);
 const base=structuredClone(m.data);
 for(const mutate of [v=>v.storeSeed=-1,v=>v.alwaysShowHungry=1,v=>v.fish[0].biVariant=2,v=>v.fish[0].pentaMeals=2,v=>v.fish[0].refundExpired=false,v=>v.fish[0].hunger=-1001,v=>v.offers[0].biVariant=0]){
  const v=structuredClone(base);mutate(v);assert.throws(()=>validateVirtualTank(v,p));
 }
});
