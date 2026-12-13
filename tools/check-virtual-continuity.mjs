// SPDX-License-Identifier: AGPL-3.0-only
// Usage: node tools/check-virtual-continuity.mjs QA-Collection-Gold.json
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VirtualTankModel,virtualDay,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,earnedTrophy,vtAlienSize} from '../dist/index.js';
assert.equal(process.argv.length,3);
const input=JSON.parse(readFileSync(process.argv[2],'utf8')),initial=input.profile;
assert.equal(earnedTrophy(initial),'gold');assert.equal(initial.unlockedPets.length,24);
assert.equal(initial.virtualTank,undefined);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
let now=new Date(2026,0,15,12).getTime();
const load=()=>{
 const s=storage();importBackup(JSON.stringify(input),s);
 const profile=loadProfile(initial.name,s);return {s,p:profile,m:new VirtualTankModel(profile,()=>{},undefined,()=>now)};
};
let a=load(),b=load();
let restores=0,earned=0,spent=0,resale=0,pearlFlights=0,battleRestores=0,offspringSeen=0;
const days=[],purchases=[],sales=[],checkpoints=[];
const compare=()=>{
 const left=validateVirtualTank(a.m.data,a.p),right=validateVirtualTank(b.m.data,b.p);
 assert.deepEqual(right,left);assert.equal(b.p.shells,a.p.shells);
 assert.equal(a.p.shells,initial.shells+earned+resale-spent);
};
const restore=(reason)=>{
 compare();saveProfile(b.p,b.s);const backup=exportBackup(b.p.name,b.s),s=storage();
 importBackup(JSON.stringify(backup),s);assert.deepEqual(exportBackup(b.p.name,s),backup);
 const p=loadProfile(b.p.name,s);
 b={s,p,m:new VirtualTankModel(p,()=>{},undefined,()=>now)};compare();restores++;
 checkpoints.push({day:virtualDay(now),tick:a.m.data.tick,reason,fish:a.m.data.fish.length,
  rng:a.m.data.randomState,sha256:digest(backup)});
 if(a.m.data.shells.some(c=>c.pickedUp&&c.nikoSlot!==undefined))pearlFlights++;
 if(a.m.data.combat.alien)battleRestores++;
};
const both=(fn)=>{const x=fn(a.m),y=fn(b.m);assert.deepEqual(y,x);return x;};
const buy=(day,slot,name)=>{
 const o=a.m.data.offers[slot],before=a.p.shells;
 assert.ok(both(m=>m.purchase(slot,name)),`day ${day}: purchase ${slot}`);
 spent+=o.price;assert.equal(a.p.shells,before-o.price);
 purchases.push({day,slot,offer:o,name,balance:a.p.shells});compare();
};
const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
const player=m=>{
 const d=m.data,enemy=d.combat.alien;
 for(const c of [...d.shells])if(!c.pickedUp)m.collect(c.x,c.y);
 for(const f of [...d.food])if(!f.pickedUp&&(f.diet==='snot'||f.diet==='larva'&&f.naturalLarva&&f.y<356))m.collect(f.x,f.y);
 if(enemy){
  for(const p of [...d.combat.projectiles])if(p.age>=15&&!p.reflected)m.shoot(p.x,p.y);
  const half=vtAlienSize(enemy)/2;
  if(enemy.kind==='gus'){
   if(d.tick%30===0)m.dropFood(clamp(enemy.x+half,20,620),clamp(enemy.y+half,65,405));
  }else if(!enemy.hit&&!enemy.healing)m.shoot(clamp((enemy.worldX??enemy.x)+half,20,620),clamp((enemy.worldY??enemy.y)+half,65,405));
 }else if(d.tick%20===0){
  if(d.tick%40===0)m.feedSpecial();
  const hungry=m.activeFish.filter(f=>f.diet==='pellet'&&f.hunger<450).sort((a,b)=>a.hunger-b.hunger);
  if(hungry.length&&d.food.filter(f=>f.diet==='pellet').length<3){
   const f=hungry[0];m.dropFood(clamp(f.x+40,20,620),clamp(f.y+40,65,405));
  }
 }
 m.tick();
};
for(let day=0;day<30;day++){
 now=new Date(2026,0,15+day,12).getTime();both(m=>m.refreshDay());compare();
 if(day===0){
  buy(day,0,'Santa');buy(day,1,'Oscar');buy(day,2);buy(day,5,'LarvaMaker');
  assert.ok(both(m=>m.setPets([1,3,4,6,15,19,20])));assert.ok(both(m=>m.morphPresto(6)));
 }
 if(day===1){buy(day,2);both(m=>m.setAttractor(false));buy(day,0,'Guppy');}
 if(day===2){buy(day,2);buy(day,0,'Golden');}
 if(day===6&&a.m.data.offers[5].species==='gekko')buy(day,5,'Beetle');
 if(day===12){assert.equal(a.m.data.offers[5].species,'breeder');buy(day,5,'Mama');}
 if(day===13&&a.m.data.offers[5].species==='penta')buy(day,5,'Stars');
 if(day===15){assert.ok(both(m=>m.setPets([0,1,4,6,15,19,21])));assert.ok(both(m=>m.morphPresto(20)));}
 if(day===20){assert.ok(both(m=>m.setPets([1,4,6,8,15,19,21])));assert.ok(both(m=>m.morphPresto(1)));}
 if(day===24){
  const f=a.m.data.fish.find(f=>f.name==='Oscar');
  const price=a.m.sellPrice(f.id);assert.equal(b.m.sellPrice(f.id),price);
  assert.ok(both(m=>m.sell(f.id)));resale+=price;sales.push({day,name:f.name,price,balance:a.p.shells});
 }
 if(day===25)buy(day,1,'Oscar II');
 if(day===26&&a.m.data.offers[7].kind==='background'&&a.p.shells>=15000)buy(day,7);
 if(day===8||day===22)both(m=>m.setAttractor(true));
 if(day===9||day===23)both(m=>m.setAttractor(false));
 compare();restore('calendar and management');
 let inFlight=false,battle=false;
 const startBalance=a.p.shells,startFish=a.m.data.fish.length;
 for(let i=0;i<6500;i++){
  const before=a.p.shells;
  player(a.m);player(b.m);earned+=a.p.shells-before;
  if(i%1000===0)compare();
  if(!inFlight&&a.m.data.shells.some(c=>c.pickedUp&&c.nikoSlot!==undefined)){restore('pearl in flight');inFlight=true;}
  if(!battle&&a.m.data.combat.alien){restore('active encounter');battle=true;}
  if(i===3250)restore('mid-session');
 }
 restore('end of day');
 const d=a.m.data;
 offspringSeen=Math.max(offspringSeen,d.fish.filter(f=>f.born).length);
 days.push({day,ticks:d.tick,balance:a.p.shells,income:a.p.shells-startBalance,
  fish:d.fish.map(f=>({name:f.name,species:f.species,size:f.size,mood:f.mood,fed:f.fedToday,born:!!f.born})),
  born:d.fish.filter(f=>f.born).length,newFish:d.fish.length-startFish,
  wins:d.combat.wins,escaped:d.combat.escaped,food:d.food.length,shells:d.shells.length});
 console.error('Day',day,JSON.stringify({balance:a.p.shells,fish:d.fish.length,born:offspringSeen,wins:d.combat.wins,restores}));
}
compare();assert.ok(offspringSeen>=1,'Normal care and breeding did not produce an owned child');
assert.ok(earned>0);assert.ok(pearlFlights>0);assert.ok(battleRestores>0);
assert.equal(a.m.data.tick,195000);assert.equal(a.m.capacity,20);assert.ok(a.m.data.attractor&&a.m.data.foodUpgrade);
assert.equal(a.p.unlockedPets.length,24);assert.deepEqual(a.p.stories,initial.stories);assert.deepEqual(a.p.adventureScores,initial.adventureScores);
saveProfile(a.p,a.s);saveProfile(b.p,b.s);
const final=exportBackup(a.p.name,a.s);assert.deepEqual(exportBackup(b.p.name,b.s),final);
console.log(JSON.stringify({status:'passed',scope:'30 simulated local calendar days, normal model actions, actual previous earned gold-profile backup; no direct balance, hunger, growth or stock injection. Identical normalized saved state and RNG with periodic backup/import.',
 inputSha256:digest(input),days,purchases,sales,checkpoints,restores,pearlFlights,battleRestores,offspringSeen,
 economy:{initial:initial.shells,earned,spent,resale,final:a.p.shells},
 finalBackup:final,finalBackupSha256:digest(final),ticks:a.m.data.tick,capacity:a.m.capacity,wins:a.m.data.combat.wins,escaped:a.m.data.combat.escaped}));
