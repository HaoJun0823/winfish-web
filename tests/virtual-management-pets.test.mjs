import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,spawnVirtualAlien,makeFishBiographySeed,fishBiography,parseFishBiographyCatalog,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const DAY=86400000,start=new Date(2026,0,15,12).getTime();
function fixture(pets=[],shells=900000){
 let now=start,seed=2026;const sounds=[];
 const p={...newProfile('Player'),shells};
 const m=new VirtualTankModel(p,()=>{},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},()=>now,s=>sounds.push(s));
 p.unlockedPets=Array.from({length:24},(_,i)=>i);p.finishedGame=true;p.bonusItemId=6;
 assert.ok(m.setPets(pets));
 return {p,m,sounds,next:()=>{now+=DAY;m.refreshDay();},now:()=>now};
}
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const catalog=()=>parseFishBiographyCatalog(JSON.stringify({format:'winfish-fish-bios',version:1,hometowns:Array.from({length:375},(_,i)=>'Town '+i),likes:Array.from({length:331},(_,i)=>'Interest '+i)}));
test('Hidden fish remain owned, pause movement, hunger, growth and production, and do not demand food',()=>{
 const {p,m}=fixture();m.purchase(0,'Guppy');m.purchase(1,'Hunter');
 const a=m.data.fish[0],b=m.data.fish[1];assert.ok(m.setFishShown(a.id,false));assert.ok(m.setFishShown(b.id,false));
 const snapshot=structuredClone(m.data.fish),balance=p.shells;
 for(let i=0;i<5000;i++)m.tick();
 assert.deepEqual(m.data.fish,snapshot);assert.equal(p.shells,balance);assert.equal(m.activeFish.length,0);assert.deepEqual(m.requiredFoods,[]);assert.equal(m.feedSpecial(),0);assert.equal(m.data.fish.length,2);
 assert.ok(m.setFishShown(b.id,true));assert.deepEqual(m.requiredFoods,['guppy']);assert.equal(m.activeFish.length,1);assert.ok(m.sell(a.id));assert.equal(m.data.fish.length,1);
});
test('Hidden owned fish still occupy shop capacity; hide/show all and day rollover are persisted',()=>{
 const {p,m,next}=fixture();
 for(let i=0;i<5;i++){m.purchase(0,'A'+i);m.purchase(1,'B'+i);next();}
 m.setAllFishShown(false);assert.equal(m.data.fish.length,10);assert.equal(m.activeFish.length,0);
 const balance=p.shells;assert.equal(m.purchase(0,'Full'),false);assert.equal(p.shells,balance);
 const a=storage();saveProfile(p,a);const q=loadProfile('Player',a);
 assert.ok(q.virtualTank.fish.every(f=>f.hidden));m.setAllFishShown(true);assert.equal(m.activeFish.length,10);
});
test('Breeder-linked junior inherits biography and visibility; selling mother keeps and detaches child',()=>{
 const {m}=fixture();m.data.offers[5]={kind:'fish',species:'breeder',color:'normal',tint:0xffffff,price:5000};assert.ok(m.purchase(5,'Mama'));
 const mom=m.data.fish[0];mom.size=2;mom.birthTicks=599;mom.hunger=500;m.tick();const child=m.data.fish[1];
 assert.equal(child.parentId,mom.id);assert.deepEqual(child.bio,mom.bio);assert.notEqual(child.bio,mom.bio);
 m.setFishShown(mom.id,false);assert.ok(child.hidden);m.setFishShown(mom.id,true);assert.ok(!child.hidden);
 assert.ok(m.sell(mom.id));assert.equal(m.data.fish.length,1);assert.equal(child.parentId,undefined);assert.ok(child.born);
});
test('Biography seeds do not consume simulation RNG and remain stable after rename; original catalog is optional',()=>{
 const {p,m}=fixture();m.purchase(0,'Nemo');const f=m.data.fish[0],b=makeFishBiographySeed(f);
 assert.deepEqual(f.bio,b);assert.equal(new Set(b.likes).size,3);
 const info=fishBiography(f,catalog());assert.equal(info.town,'Town '+b.town);assert.equal(info.mood,'Contented');assert.match(info.notes,/Interest/);
 assert.ok(m.rename(f.id,'Goldie'));assert.deepEqual(fishBiography(f,catalog()),info);
 assert.equal(fishBiography(f).town,'Not loaded');f.mood=6;assert.notEqual(fishBiography(f).mood,'Unknown');
 const old=structuredClone(m.data);delete old.fish[0].bio;assert.deepEqual(fishBiography(validateVirtualTank(old,p).fish[0],catalog()),fishBiography(f,catalog()));
 assert.throws(()=>parseFishBiographyCatalog('{"format":"winfish-fish-bios","version":1,"hometowns":[]}'));
});
test('Amp charges from 300 and uses three clicks, destroys only temporary guppies and creates collectible shells',()=>{
 const {m,sounds}=fixture([16]);m.purchase(0,'Permanent');m.purchase(1,'Hunter');
 assert.equal(m.data.petTimers[16],300);
 const click=()=>{const [x,y]=m.petPosition(16);return m.clickPet(x+40,y+25);};
 assert.equal(click(),false);
 for(let i=0;i<2700;i++)m.tick();assert.ok(sounds.includes('EEL2'));assert.ok(m.data.petTimers[16]>=3000);
 m.data.food=[{x:250,y:250,diet:'guppy',age:100},{x:290,y:250,diet:'guppy',age:100},{x:300,y:250,diet:'oscar',age:100}];
 assert.ok(click());assert.equal(m.petRuntime(16).ampClicks,1);assert.ok(click());assert.equal(m.petRuntime(16).ampClicks,2);
 assert.ok(click());assert.equal(m.petRuntime(16).ampClicks,0);assert.equal(m.data.petTimers[16],0);assert.equal(m.data.fish.length,2);
 assert.deepEqual(m.data.food.map(f=>f.diet),['oscar']);assert.equal(m.data.corpses.length,2);assert.equal(m.data.shells.filter(s=>s.value===5).length,2);
 assert.equal(click(),false);assert.equal(m.petRuntime(16).ampCool,20);
});
test('Presto as Amp maintains independent charge and clicks',()=>{
 const {m}=fixture([16,19]);m.morphPresto(16);
 assert.equal(m.data.petTimers[19],300);m.data.petTimers[19]=3001;m.data.petTimers[16]=3001;
 const [x,y]=m.petPosition(19);assert.ok(m.clickPet(x+20,y+20));assert.equal(m.petRuntime(19).ampClicks,1);assert.equal(m.petRuntime(16)?.ampClicks??0,0);
 m.morphPresto(6);assert.equal(m.petRuntime(19).ampClicks,0);
});
test('Walter punch charges nearby eligible fish, has a 40-update animation, and does not affect hidden inventory',()=>{
 const {m,sounds}=fixture([23]);m.purchase(0,'Target');m.purchase(1,'Hidden');
 const f=m.data.fish[0],g=m.data.fish[1],[x,y,right]=m.petPosition(23);
 f.x=x+(right?65:-65);f.y=y;g.x=f.x;g.y=f.y;g.coinTicks=123;m.setFishShown(g.id,false);
 assert.ok(m.clickPet(x+40,y+40));assert.equal(f.coinTicks,f.coinInterval-5);assert.equal(f.punchTicks,50);assert.equal(g.coinTicks,123);assert.ok(sounds.includes('PUNCH'));
 assert.equal(m.petRuntime(23).walterTicks,40);assert.ok(m.clickPet(x+40,y+40));
 for(let i=0;i<40;i++)m.tick();assert.equal(m.petRuntime(23).walterTicks,0);assert.equal(m.data.fish.length,2);
});
test('Brinkley pursues temporary food, waits between meals, and produces 3/5/10/20-shell tiers',()=>{
 const {m}=fixture([20]);
 const feed=()=>{
  const [x,y]=m.petPosition(20);m.data.food.push({x:x+40,y:y+40,diet:'pellet',age:0});
  m.tick();for(let i=0;i<108;i++)m.tick();
 };
 for(let i=0;i<3;i++)feed();assert.equal(m.petRuntime(20).brinkMeals,3);
 // Place the next meals at the actual current pet position; retain the normal
 // cooldown and test all source reward boundaries independently.
 for(const [count,value] of [[14,5],[44,10],[134,20]]){
  m.petRuntime(20).brinkMeals=count;const [x,y]=m.petPosition(20);
  m.data.food.push({x:x+40,y:y+40,diet:'pellet',age:0});m.tick();
  assert.ok(m.data.shells.some(c=>c.value===value));for(let i=0;i<108;i++)m.tick();
 }
});
test('Nostradamus produces collectible snot worth one shell; eaten snot does not count as a care meal',()=>{
 const {p,m,sounds}=fixture([21]);m.purchase(0,'A');
 const interval=m.petOutputInterval(21);for(let i=0;i<interval;i++)m.tick();let f=m.data.food.find(p=>p.diet==='snot');assert.ok(f);assert.ok(sounds.includes('SNEEZE'));
 const balance=p.shells;assert.ok(m.collect(f.x,f.y));assert.equal(p.shells,balance);assert.equal(m.collect(f.x,f.y),false);for(let i=0;i<40;i++)m.tick();assert.equal(p.shells,balance+1);
 const a=m.data.fish[0];a.hunger=100;const fed=a.fedToday;
 m.data.food.push({x:a.x+40,y:a.y+40,diet:'snot',age:21});m.tick();assert.ok(a.hunger<=30);assert.equal(a.fedToday,fed);
});
test('Shrapnel bomb is collectible only manually; bomb collision kills temporary prey but not purchased fish',()=>{
 const {m,p}=fixture([11,5]);m.purchase(0,'A');
 m.petOutputInterval(11);m.data.petRuntime[11].outputInterval=1223;m.data.petTimers[11]=1222;m.tick();let c=m.data.shells.find(s=>s.bomb);assert.ok(c);
 m.data.petTimers[5]=39;m.tick();assert.ok(m.data.shells.includes(c));
 const before=p.shells;assert.ok(m.collect(c.x,c.y));assert.equal(p.shells,before);for(let i=0;i<40;i++)m.tick();assert.equal(p.shells,before+5);
 m.data.shells.push({x:250,y:220,value:5,age:31,bottom:0,bomb:true});m.data.food.push({x:250,y:220,diet:'guppy',age:0});m.tick();
 assert.equal(m.data.food.length,0);assert.equal(m.data.corpses.length,1);assert.equal(m.data.fish.length,1);
});
test('Angie revives a fresh temporary prey corpse, not a purchased fish',()=>{
 const {m}=fixture([18]);m.purchase(0,'Permanent');const [x,y]=m.petPosition(18);
 m.data.corpses=[{x:x+40,y:y+40,diet:'guppy',remaining:125,revive:0}];
 for(let i=0;i<12;i++)m.tick();
 assert.equal(m.data.corpses.length,0);assert.ok(m.data.food.some(f=>f.diet==='guppy'));assert.equal(m.data.fish.length,1);
});
test('Wadsworth approaches shelter without teleporting, Gumbo follows its actual position, and Gash hunts temporary prey',()=>{
 const {m}=fixture([9,12,17]);m.purchase(0,'Owned');m.data.attractor=true;m.data.attractorOn=true;
 m.data.combat.alien=spawnVirtualAlien('sylv',1);
 m.data.food=[{x:280,y:230,diet:'guppy',age:0}];m.tick();
 assert.equal(m.data.food[0].sheltered,false);assert.equal(m.data.fish.length,1);
 for(let i=0;i<160&&!m.data.food[0].sheltered;i++)m.tick();
 assert.equal(m.data.food[0].sheltered,true);assert.equal(m.data.fish.length,1);
 m.setPets([12]);const f=m.data.food[0],old={x:f.x,y:f.y};for(let i=0;i<5;i++)m.tick();assert.ok(!f.sheltered);assert.ok(f.x!==old.x||f.y!==old.y);
 m.setAttractor(false);m.data.combat.alien=null;m.setPets([17]);m.data.petTimers[17]=1571;
 const [x,y]=m.petPosition(17);m.data.food=[{x:x+40,y:y+40,diet:'guppy',age:0}];m.tick();
 assert.equal(m.data.food.length,0);assert.equal(m.data.fish.length,1);
});
test('Stanley intercepts an aged missile instead of firing only a generic damage tick',()=>{
 const {m}=fixture([22]);m.data.attractor=true;m.data.attractorOn=true;m.data.combat.alien=spawnVirtualAlien('destructor',1);
 m.data.food=[{x:540,y:150,diet:'guppy',age:100,preyId:1}];
 m.data.combat.projectiles=[{kind:'missile',x:100,y:340,vx:0,vy:0,age:20,reflected:false,targetId:1}];m.data.petTimers[22]=99;
 m.tick();assert.equal(m.data.combat.projectiles.length,1);assert.ok(m.data.combat.projectiles[0].intercept);assert.equal(m.data.petTimers[22],0);
 for(let i=0;i<60&&m.data.combat.projectiles.length;i++)m.tick();
 assert.equal(m.data.combat.projectiles.length,0);assert.equal(m.data.food.length,1);
});
test('Hidden fish, parent relationships, biography and pet states round-trip; malformed fields cannot overwrite save',()=>{
 const {m,p}=fixture([16]);m.purchase(0,'A');m.setFishShown(0,false);m.data.petTimers[16]=3001;
 const [x,y]=m.petPosition(16);m.clickPet(x+30,y+20);
 m.data.corpses=[{x:200,y:200,diet:'guppy',remaining:110,revive:0}];m.data.food.push({x:250,y:200,diet:'snot',age:30});m.data.shells.push({x:250,y:200,value:5,bomb:true,age:50,bottom:0});
 // Profile with all bonus items unlocked uses the valid progression schema.
 p.tank=1;p.level=1;p.cyraxWins=1;
 const a=storage(),b=storage();saveProfile(p,a);const raw=exportBackup('Player',a);
 assert.equal(raw.profile.virtualTank.fish[0].hidden,true);importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup('Player',b),raw);
 for(const edit of [d=>d.fish[0].hidden='yes',d=>d.fish[0].bio.likes=[1,1,1],d=>d.fish[0].parentId=9,d=>d.petRuntime[16].ampClicks=3,d=>d.corpses[0].remaining=-1,d=>d.shells[0].value=20]){
  const bad=structuredClone(raw);edit(bad.profile.virtualTank);assert.throws(()=>importBackup(JSON.stringify(bad),b));assert.deepEqual(exportBackup('Player',b),raw);
 }
});
