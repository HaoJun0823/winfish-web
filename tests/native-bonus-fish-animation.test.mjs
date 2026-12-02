import test from 'node:test';
import assert from 'node:assert/strict';
import {BonusRound,BonusShell,captureRun,restoreRun,makeRunRandom,newProfile,VirtualTankModel,validateVirtualTank,virtualFishPrice,namedFishOffer,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {fishAnimation,advanceOwnedFishAnimation,ownedFishMirror,ownedFishGrowthScale,revealInvisible,validateFishAnimation} from '../dist/gameplay/VirtualFishAnimation.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(){
 const p={...newProfile('NativeAnimation'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6,finishedGame:true};
 const m=new VirtualTankModel(p,()=>{},()=>.5,now);
 return {p,m,d:m.data};
}
function buy(m,species,extra={}){
 m.data.offers[5]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal'),...extra};
 m.data.bought[5]=false;assert.ok(m.purchase(5,'Fish '+species));return m.data.fish.at(-1);
}
function store(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
function backup(p){
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);
 return loadProfile(p.name,b);
}
test('Bonus chain follows original 1..9,25 multipliers, rising pitch and five max-chain notes',()=>{
 const calls=[],m=new BonusRound(makeRunRandom(17),(name,options)=>calls.push({name,...options}));m.start();
 const shells=[];
 for(let i=0;i<10;i++){
  const s=new BonusShell(250,250,2,1.5);m.shells.push(s);shells.push(s);m.click(286,286);
  assert.equal(s.combo,i===9?25:i+1);assert.equal(m.reward,0);
 }
 assert.deepEqual(m.notes.map(n=>n.multiplier),[1,2,3,4,5,6,7,8,9,25]);
 assert.deepEqual(calls.slice(0,9).map(c=>c.semitones),[0,1,2,3,4,5,6,7,8]);
 assert.deepEqual(calls.slice(9),Array.from({length:5},(_,i)=>({name:'DIAMOND',semitones:9,delayMs:i*200})));
 for(let i=0;i<5;i++)m.tick();
 assert.equal(m.reward,350);assert.ok(shells.every(s=>s.removed));assert.equal(m.lastKind,-1);
});
test('Bonus same-kind shell moves above overlapping different kind, and a blank click does not break chain',()=>{
 const m=new BonusRound(()=>.5);m.start();
 const first=new BonusShell(100,150,1,1),same=new BonusShell(250,200,1,1),different=new BonusShell(250,200,3,1);
 m.shells=[first,same,different];m.click(130,180);m.click(20,90);
 assert.equal(m.chain,1);assert.equal(m.orderedShells.at(-1),same);
 m.click(280,230);assert.equal(same.combo,2);assert.equal(same.collected,true);assert.equal(different.collected,false);
 m.click(280,230);assert.equal(different.combo,1);assert.equal(m.lastKind,3);
});
test('Bonus floating reward notes survive save and fade without paying again; legacy note-less snapshots remain valid',()=>{
 const m=new BonusRound(makeRunRandom(9));m.start();m.shells=[new BonusShell(200,200,2,1)];m.click(235,235);
 for(let i=0;i<3;i++)m.tick();
 const raw=captureRun(m),restored=restoreRun(raw);
 assert.deepEqual(restored.notes,m.notes);assert.equal(restored.notes[0].age,3);assert.equal(restored.notes[0].y,197);
 for(let i=0;i<50;i++){m.tick();restored.tick();}
 assert.equal(m.reward,5);assert.equal(restored.reward,5);assert.equal(m.notes,undefined);assert.deepEqual(captureRun(restored),captureRun(m));
 const old=structuredClone(raw);delete old.state.notes;assert.deepEqual(captureRun(restoreRun(old)),old);
 for(const patch of [{multiplier:10},{age:51},{kind:5},{x:Infinity}]){
  const bad=structuredClone(raw);Object.assign(bad.state.notes[0],patch);assert.throws(()=>restoreRun(bad));
 }
});
test('Permanent guppy turn retains previous facing, then changes direction; backward fish reverses its art',()=>{
 const {m}=fixture(),f=buy(m,'guppy');const a=fishAnimation(f);
 assert.equal(a.right,true);f.vx=-.6;advanceOwnedFishAnimation(f);
 assert.equal(a.turn,19);assert.equal(f.frame,0);assert.equal(ownedFishMirror(f),true);
 for(let i=0;i<19;i++)advanceOwnedFishAnimation(f);
 assert.equal(a.turn,0);assert.equal(ownedFishMirror(f),false);
 f.traits=['backward'];assert.equal(ownedFishMirror(f),true);f.vx=.6;advanceOwnedFishAnimation(f);
 assert.equal(a.turn,-19);assert.equal(ownedFishMirror(f),true);
});
test('Permanent fish meal and size transition persist and complete independently of care quota',()=>{
 const {p,m}=fixture(),f=buy(m,'guppy');f.growth=f.growthNeeded-1;f.hunger=100;m.feedFish(f);
 assert.equal(f.size,1);assert.equal(f.animation.eat,8);assert.equal(f.animation.grow,10);assert.equal(f.animation.hungerFade,5);assert.equal(ownedFishGrowthScale(f),.5);
 const q=backup(p),copy=new VirtualTankModel(q,()=>{},()=>.5,now);
 for(let i=0;i<10;i++){m.tick();copy.tick();}
 assert.equal(f.animation.grow,0);assert.equal(f.animation.eat,0);assert.equal(f.animation.hungerFade,0);assert.equal(ownedFishGrowthScale(f),1);
 assert.deepEqual(copy.data.fish,m.data.fish);
 f.fedToday=3;f.hunger=100;m.feedFish(f);assert.equal(f.fedToday,3);assert.ok(f.animation.eat>0);
});
test('All ten permanent species have bounded animation frames; bottom species are not mirrored',()=>{
 const {m,p}=fixture();
 for(const species of ['guppy','oscar','penta','grubber','gekko','breeder','ultra','bi','ball','sylvester']){
  const f=buy(m,species);if(species==='bi')f.biVariant=0;
  fishAnimation(f);m.feedFish(f);f.vx=-1.7;
  for(let i=0;i<140;i++){
   if(i%31===0)f.vx=-f.vx;
   advanceOwnedFishAnimation(f);assert.ok(f.frame>=0&&f.frame<=9);assert.doesNotThrow(()=>validateFishAnimation(f.animation,species));
   if(species==='penta'||species==='grubber')assert.equal(ownedFishMirror(f),false);
  }
 }
 assert.deepEqual(validateVirtualTank(m.data,p).fish,m.data.fish);
});
test('Invisible fish reveal holds the active fade instead of restarting from zero',()=>{
 const {m}=fixture(),f=buy(m,'guppy',{traits:['invisible'],price:30000});
 revealInvisible(f);assert.equal(f.visibleTicks,1);f.visibleTicks=7;revealInvisible(f);assert.equal(f.visibleTicks,7);
 f.visibleTicks=66;revealInvisible(f);assert.equal(f.visibleTicks,10);
});
test('Cookie gives source-derived warning glow at tick 504 and supplies one required food after 540',()=>{
 const {m,d}=fixture();d.offers[5]=namedFishOffer('cookie');assert.ok(m.purchase(5));
 const cookie=d.fish[0];buy(m,'oscar');cookie.coinTicks=503;m.tick();
 assert.equal(cookie.animation.grow,72);assert.equal(d.food.length,0);
 for(let i=0;i<37;i++)m.tick();
 assert.ok(d.food.some(f=>f.diet==='guppy'));assert.equal(cookie.coinTicks,0);assert.ok(cookie.animation.grow>0);
});
test('Amp rewards rise as the original special diamond; owned fish are never removed',()=>{
 const {m,d,p}=fixture();buy(m,'guppy');assert.ok(m.setPets([16]));d.petTimers[16]=3000;
 const [x,y]=m.petPosition(16);
 d.food=[{x:260,y:280,diet:'guppy',age:0,prey:{vx:0,vy:0,hunger:550,delay:0,entry:0}}];
 for(let i=0;i<3;i++)assert.ok(m.clickPet(x+20,y+20));
 assert.equal(d.fish.length,1);assert.equal(d.food.length,0);assert.equal(d.shells.length,1);
 const c=d.shells[0];assert.deepEqual([c.x,c.y,c.value,c.rising],[271,286,5,true]);
 const copy=backup(p);assert.ok(copy.virtualTank.shells[0].rising);
 m.tick();assert.ok(c.y<286);
});
test('Coin clicks use the native 72-pixel rectangle and still shoot an overlapping alien',()=>{
 const {m,d,p}=fixture();d.attractor=true;d.attractorOn=true;
 const a=d.combat.alien=spawnVirtualAlien('sylv',1);a.x=200;a.y=170;a.age=200;a.health=100;a.hit=0;
 d.shells=[{x:240,y:230,value:5,age:0,bottom:0}];
 const balance=p.shells;assert.ok(m.collect(273,230));assert.equal(a.health,76);assert.ok(d.shells[0].pickedUp);assert.equal(p.shells,balance);
 assert.equal(m.collect(273,230),false);
 for(let i=0;i<45;i++)m.tick();assert.equal(p.shells,balance+5);
});
test('Virtual Tank never inherits Bonus Round chain multipliers; native fish drop offsets are used',()=>{
 const {m,d,p}=fixture(),f=buy(m,'oscar');f.x=200;f.y=200;f.vx=0;f.vy=0;f.hunger=700;f.coinTicks=f.coinInterval;
 m.tick();const c=d.shells[0];assert.equal(c.x,241);assert.equal(c.value,5);
 d.shells.push({x:300,y:250,value:5,age:0,bottom:0});
 const balance=p.shells;for(const shell of d.shells)assert.ok(m.collect(shell.x,shell.y));
 for(let i=0;i<50;i++)m.tick();assert.equal(p.shells,balance+10);
});
test('Old permanent fish saves remain valid without animation; malformed new state is rejected',()=>{
 const {m,p}=fixture(),f=buy(m,'guppy');const legacy=structuredClone(m.data);
 assert.equal(legacy.fish[0].animation,undefined);assert.deepEqual(validateVirtualTank(legacy,p),legacy);
 fishAnimation(f);
 for(const patch of [{turn:21},{eat:-1},{grow:11},{swim:120},{right:0},{hungerFade:6},{biFlip:true}]){
  const v=structuredClone(m.data);Object.assign(v.fish[0].animation,patch);assert.throws(()=>validateVirtualTank(v,p));
 }
});
