// SPDX-License-Identifier: AGPL-3.0-only
// Usage: node tools/check-full-virtual-tank.mjs QA-Virtual-30-Day.json
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VirtualTankModel,virtualDay,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,earnedTrophy,vtAlienSize} from '../dist/index.js';
assert.equal(process.argv.length,3);
const input=JSON.parse(readFileSync(process.argv[2],'utf8')),initial=input.profile;
assert.equal(earnedTrophy(initial),'gold');assert.equal(initial.virtualTank.fish.length,9);
assert.equal(initial.virtualTank.tick,195000);assert.equal(initial.virtualTank.backgrounds.length,2);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const start=initial.virtualTank.day;
const clock=day=>new Date(1970,0,1+start+day,12).getTime();
let now=clock(0);assert.equal(virtualDay(now),start);
const load=()=>{
 const s=storage();importBackup(JSON.stringify(input),s);const p=loadProfile(initial.name,s);
 return {s,p,m:new VirtualTankModel(p,()=>{},undefined,()=>now)};
};
let a=load(),b=load(),earned=0,spent=0,resale=0,fullTicks=0,restores=0,battleRestores=0,spitRestores=0;
let maxFood=0,maxShells=0,maxProjectiles=0,spitSeen=0,fullRejections=0;
const days=[],checkpoints=[],transactions=[];
const compare=()=>{
 const x=validateVirtualTank(a.m.data,a.p),y=validateVirtualTank(b.m.data,b.p);
 assert.deepEqual(y,x);assert.equal(a.p.shells,b.p.shells);
 assert.equal(a.p.shells,initial.shells+earned+resale-spent);
};
const both=fn=>{const x=fn(a.m),y=fn(b.m);assert.deepEqual(y,x);return x;};
const restore=reason=>{
 compare();saveProfile(b.p,b.s);const backup=exportBackup(b.p.name,b.s),s=storage();
 importBackup(JSON.stringify(backup),s);assert.deepEqual(exportBackup(b.p.name,s),backup);
 const p=loadProfile(b.p.name,s);b={s,p,m:new VirtualTankModel(p,()=>{},undefined,()=>now)};
 compare();restores++;
 if(a.m.data.combat.alien)battleRestores++;
 if(a.m.data.food.some(f=>f.spitVX!==undefined))spitRestores++;
 checkpoints.push({tick:a.m.data.tick,day:a.m.data.day-start,reason,fish:a.m.data.fish.length,sha256:digest(backup)});
};
const buy=(day,slot,name)=>{
 const offer=a.m.data.offers[slot];assert.ok(both(m=>m.purchase(slot,name)),`day ${day}: cannot buy ${slot}`);
 spent+=offer.price;transactions.push({day,action:'buy',slot,offer,name,balance:a.p.shells});compare();
};
const rejectFull=()=>{
 assert.equal(a.m.data.fish.length,20);const before=a.p.shells;
 assert.equal(both(m=>m.purchaseProblem(0)),'Your fishtank is full.');
 assert.equal(both(m=>m.purchase(0,'No room')),false);assert.equal(a.p.shells,before);fullRejections++;
};
const clamp=(v,l,r)=>Math.max(l,Math.min(r,v));
const player=m=>{
 const d=m.data,enemy=d.combat.alien;
 for(const c of [...d.shells])if(!c.pickedUp)m.collect(c.x,c.y);
 for(const f of [...d.food])if(!f.pickedUp&&(f.diet==='snot'||f.diet==='larva'&&f.naturalLarva&&f.y<356))m.collect(f.x,f.y);
 if(enemy){
  for(const p of [...d.combat.projectiles])if(p.age>=15&&!p.reflected)m.shoot(p.x,p.y);
  const half=vtAlienSize(enemy)/2;
  if(enemy.kind==='gus'){
   if(d.tick%25===0){m.feedSpecial();m.dropFood(clamp(enemy.x+half,20,620),clamp(enemy.y+half,65,405));}
  }else if(!enemy.hit&&!enemy.healing)m.shoot(clamp((enemy.worldX??enemy.x)+half,20,620),clamp((enemy.worldY??enemy.y)+half,65,405));
 }else if(d.tick%20===0){
  if(d.tick%40===0)m.feedSpecial();
  const hungry=m.activeFish.filter(f=>f.diet==='pellet'&&f.hunger<450).sort((a,b)=>a.hunger-b.hunger);
  if(hungry.length&&d.food.filter(f=>f.diet==='pellet').length<Math.min(6,m.foodLimit)){
   const f=hungry[0];m.dropFood(clamp(f.x+40,20,620),clamp(f.y+40,65,405));
  }
 }
 m.tick();
};
assert.ok(both(m=>m.setPets([1,4,10,15,19,20,21])));assert.ok(both(m=>m.morphPresto(4)));
const firstWins=a.m.data.combat.wins,firstEscaped=a.m.data.combat.escaped;
const originalIds=a.m.data.fish.map(f=>({id:f.id,name:f.name}));
for(let day=0;day<=16;day++){
 now=clock(day);both(m=>m.refreshDay());compare();
 if(day===1){
  assert.ok(both(m=>m.sellBackground()));resale+=10000;transactions.push({day,action:'sell-background',price:10000,balance:a.p.shells});
  buy(day,0,'1SingingFish');buy(day,1,'Hunter A');buy(day,3,'Color A');
 }
 if(day===2){buy(day,0,'Guppy A');buy(day,1,'Hunter B');}
 if(day===3){buy(day,0,'Guppy B');buy(day,1,'Hunter C');buy(day,4,'Color B');}
 if(day===4){buy(day,0,'Guppy C');buy(day,1,'Hunter D');assert.equal(a.m.data.fish.length,19);}
 if(day===12){
  assert.ok(a.m.data.offers[6].traits?.includes('invisible'));
  buy(day,6,'Invisible');assert.equal(a.m.data.fish.length,20);rejectFull();
  both(m=>m.setAllFishShown(false));assert.equal(a.m.activeFish.length,0);rejectFull();
  restore('full hidden inventory');both(m=>m.setAllFishShown(true));
  assert.equal(a.m.activeFish.length,20);
  both(m=>m.setAttractor(true));
 }
 if(day===13){rejectFull();assert.ok(both(m=>m.morphPresto(15)));}
 if(day===14){rejectFull();assert.ok(both(m=>m.morphPresto(20)));}
 if(day===15){rejectFull();assert.ok(both(m=>m.morphPresto(4)));}
 if(day===16){
  rejectFull();const f=a.m.data.fish.find(f=>f.name==='Hunter D'),price=a.m.sellPrice(f.id);
  assert.equal(b.m.sellPrice(f.id),price);assert.ok(both(m=>m.sell(f.id)));resale+=price;
  transactions.push({day,action:'sell-fish',name:f.name,price,balance:a.p.shells});
  buy(day,1,'Hunter E');assert.ok(a.m.data.fish.some(g=>g.id===f.id&&g.name==='Hunter E'));
  assert.equal(a.m.data.fish.length,20);rejectFull();
 }
 restore('day boundary');
 const steps=day>=12?8000:3500;let spit=false,battle=false;
 for(let i=0;i<steps;i++){
  const before=a.p.shells;player(a.m);player(b.m);earned+=a.p.shells-before;
  const d=a.m.data;
  assert.ok(d.fish.length<=20&&d.food.length<=32&&d.shells.length<=100&&d.combat.projectiles.length<=64);
  if(d.fish.length===20)fullTicks++;
  maxFood=Math.max(maxFood,d.food.length);maxShells=Math.max(maxShells,d.shells.length);maxProjectiles=Math.max(maxProjectiles,d.combat.projectiles.length);
  if(d.food.some(f=>f.spitVX!==undefined))spitSeen++;
  if(!spit&&d.food.some(f=>f.spitVX!==undefined)){restore('active Zorf pellet');spit=true;}
  if(!battle&&d.combat.alien){restore('active encounter');battle=true;}
  if(i%1000===0)compare();
  if(i===Math.floor(steps/2))restore('mid-session');
 }
 restore('end of day');const d=a.m.data;
 days.push({day,ticks:d.tick,fish:d.fish.length,active:a.m.activeFish.length,pets:[...d.pets],prestoForm:d.prestoForm,
  balance:a.p.shells,wins:d.combat.wins,escaped:d.combat.escaped,food:d.food.length,shells:d.shells.length});
 console.error('Day',day,JSON.stringify(days.at(-1)));
}
compare();const d=a.m.data;
assert.equal(d.fish.length,20);assert.equal(fullTicks,40000);assert.ok(spitSeen>0&&spitRestores>0&&battleRestores>0);
assert.equal(fullRejections,7);assert.equal(d.pets.length,7);
assert.ok(d.fish.some(f=>f.traits?.includes('invisible'))&&d.fish.some(f=>f.name==='1SingingFish'&&f.traits?.includes('singing')));
for(const f of originalIds)assert.ok(d.fish.some(g=>g.id===f.id&&g.name===f.name));
assert.deepEqual(a.p.adventureScores,initial.adventureScores);assert.deepEqual(a.p.stories,initial.stories);
saveProfile(a.p,a.s);saveProfile(b.p,b.s);const final=exportBackup(a.p.name,a.s);
assert.deepEqual(exportBackup(b.p.name,b.s),final);
console.log(JSON.stringify({status:'passed',scope:'17 simulated local dates from the actual 30-day QA backup; normal inventory purchases/sales and model actions, two identical saved trajectories, 20 fish and seven pet slots; no injected balance, growth or combat spawns.',
 inputSha256:digest(input),days,transactions,checkpoints,restores,battleRestores,spitRestores,spitSeen,
 fullTicks,fullRejections,maxFood,maxShells,maxProjectiles,finalFish:d.fish.length,petSlots:d.pets.length,
 updates:d.tick-initial.virtualTank.tick,wins:d.combat.wins-firstWins,escaped:d.combat.escaped-firstEscaped,
 economy:{initial:initial.shells,earned,spent,resale,final:a.p.shells},finalBackup:final,finalBackupSha256:digest(final)}));
