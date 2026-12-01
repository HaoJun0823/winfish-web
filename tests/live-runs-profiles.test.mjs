import test from 'node:test';
import assert from 'node:assert/strict';
import {
 Tank1Model,BonusRound,BonusShell,Fish,Oscar,Ultra,Breeder,Grubber,Gekko,Penta,Food,Coin,
 HomingMissile,EnergyBall,Sylv,Destructor,Psychosquid,Bilaterus,Cyrax,MiniSylv,
 makeRunRandom,captureRun,restoreRun,validateLiveRuns,pendingRunEvent,
 ProfileManager,newProfile,loadProfile,saveProfile,profileKey,exportBackup,importBackup,MAX_PROFILES,
} from '../dist/index.js';
function storage(){
 const map=new Map();
 return {map,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
const unlocked=Array.from({length:24},(_,i)=>i);
function completed(name='Player'){
 return {...newProfile(name),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:[...unlocked],challengeCleared:[true,true,true,true]};
}
const roundTrip=m=>restoreRun(JSON.parse(JSON.stringify(captureRun(m))));
function advance(m,n){for(let i=0;i<n;i++){m.tick();if(m instanceof Tank1Model)m.drainEvents();}}
test('Directory discovers legacy players, creates with native 200 shells and remembers selection',()=>{
 const s=storage();saveProfile({...newProfile('Old User'),shells:1234},s);
 const pm=new ProfileManager(s);assert.deepEqual(pm.names(),['Old User']);
 const p=pm.create(' Alice ');assert.equal(p.name,'Alice');assert.equal(p.shells,200);
 assert.equal(pm.selected,'Alice');assert.equal(pm.ensure('alice').name,'Alice');assert.throws(()=>pm.create('ALICE'),/already exists/);
 assert.equal(pm.select('Old User').shells,1234);assert.equal(new ProfileManager(s).selected,'Old User');
 assert.deepEqual(pm.entries().map(e=>e.name),['Alice','Old User']);assert.equal(pm.create('中文').name,'中文');
});
test('Rename preserves progress, settings and all live slots; delete does not affect other profiles',()=>{
 const s=storage(),pm=new ProfileManager(s),p=pm.create('Original');
 const m=new Tank1Model(makeRunRandom(9));advance(m,60);p.liveRuns={adventure:captureRun(m)};p.shells=1234;
 p.settings={musicVolume:.2,sfxVolume:.5,customCursors:false,pauseOnBlur:true};saveProfile(p,s);
 pm.create('Other');pm.select('Original');const renamed=pm.rename('Original','Renamed');
 assert.equal(pm.selected,'Renamed');assert.equal(s.getItem(profileKey('Original')),null);
 assert.deepEqual(renamed,{...p,name:'Renamed'});assert.deepEqual(loadProfile('Renamed',s),renamed);
 assert.throws(()=>pm.rename('Renamed','OTHER'),/already exists/);
 pm.delete('Renamed');assert.equal(pm.selected,'Other');assert.equal(loadProfile('Other',s).shells,200);
 assert.equal(s.getItem(profileKey('Renamed')),null);assert.deepEqual(pm.names(),['Other']);
});
test('Directory cap preserves every existing user, malformed saves are listed and not overwritten',()=>{
 const s=storage(),pm=new ProfileManager(s);
 for(let i=0;i<MAX_PROFILES;i++)saveProfile(newProfile('P'+i),s);
 assert.throws(()=>pm.create('New'),/limit/);assert.equal(pm.names().length,200);
 s.setItem(profileKey('P0'),'{broken');assert.equal(pm.entries().find(p=>p.name==='P0').profile,null);
 assert.throws(()=>pm.ensure('P0'));assert.equal(s.getItem(profileKey('P0')),'{broken');pm.delete('P0');assert.equal(pm.names().length,199);pm.create('New');
});
test('Failed rename/create/delete transactions restore the original exact keys',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');
 const original=JSON.stringify([...s.map]);const set=s.setItem,remove=s.removeItem;
 let fail=true;s.removeItem=k=>{if(fail&&k===profileKey('Alice')){fail=false;throw Error('write denied');}remove(k);};
 assert.throws(()=>pm.rename('Alice','Bob'),/write denied/);assert.deepEqual([...s.map].sort(),JSON.parse(original).sort());
 fail=true;s.setItem=(k,v)=>{if(fail&&k.includes('selected-profile')){fail=false;throw Error('quota');}set(k,v);};
 assert.throws(()=>pm.create('Bob'),/quota/);assert.equal(s.getItem(profileKey('Bob')),null);assert.equal(pm.selected,'Alice');
 fail=true;assert.throws(()=>pm.delete('Alice'),/write denied/);assert.equal(pm.selected,'Alice');assert.ok(s.getItem(profileKey('Alice')));
});
test('Legacy case aliases are preserved, new conflicting imports are rejected',()=>{
 const s=storage(),pm=new ProfileManager(s);saveProfile(newProfile('Alice'),s);saveProfile(newProfile('ALICE'),s);
 assert.equal(pm.names().length,2);assert.throws(()=>pm.ensure('alice'),/legacy/);
 const b=storage();saveProfile(newProfile('alice'),b);const backup=exportBackup('alice',b);
 assert.throws(()=>importBackup(JSON.stringify(backup),s),/conflicts/);
 assert.equal(pm.names().length,2);
});
test('All board families and bonus shell states round-trip, deterministic RNG continues exactly',()=>{
 for(const mode of ['adventure','time-trial','challenge'])for(const tank of mode==='adventure'?[1,2,3,4,5]:[1,2,3,4]){
  const m=new Tank1Model(makeRunRandom(2026),tank===5?1:5,[0,1,2],tank,0,false,unlocked,3,mode);
  advance(m,200);const snap=captureRun(m),n=restoreRun(JSON.parse(JSON.stringify(snap)));
  assert.ok(n instanceof Tank1Model);assert.deepEqual(captureRun(n),snap);
  advance(m,60);advance(n,60);assert.deepEqual(captureRun(n),captureRun(m),mode+' '+tank);
 }
 for(const tank of [1,2,3,4]){
  const m=new BonusRound(makeRunRandom(99),()=>{},tank,6);advance(m,300);const n=roundTrip(m);
  assert.ok(n instanceof BonusRound);assert.deepEqual(captureRun(n),captureRun(m));advance(m,100);advance(n,100);assert.deepEqual(captureRun(n),captureRun(m));
 }
});
test('In-flight coin, food, two missiles and Stanley target retain identities and methods',()=>{
 const m=new Tank1Model(makeRunRandom(11),5,[19,22,18],3,0,true,unlocked,3);
 assert.ok(m.morphPresto(6));m.prestoCooldown=100;
 const f=m.fish[0];m.oscars.push(new Oscar(200,180,()=>0));
 m.food.push(new Food(250,180,5,3,2));m.coins.push(new Coin(280,240,'diamond'));m.coins[0].collected=true;
 const a=new Destructor(270,1),b=new Psychosquid(350,210,-1,n=>m.random()*n|0),c=new Bilaterus(200,190,1);
 m.aliens=[a,b,c];const missile=new HomingMissile(200,190,f),ball=new EnergyBall(220,200,f);ball.reflected=true;
 m.missiles=[missile,ball];m.stanleyBalls.push({x:150,y:150,age:3,variant:1,target:a,intercept:missile});
 const n=roundTrip(m);
 assert.equal(n.missiles[0].target,n.fish[0]);assert.equal(n.missiles[1].target,n.fish[0]);assert.equal(n.stanleyBalls[0].target,n.aliens[0]);assert.equal(n.stanleyBalls[0].intercept,n.missiles[0]);
 assert.ok(n.aliens[1] instanceof Psychosquid);assert.ok(n.aliens[2] instanceof Bilaterus);assert.equal(n.aliens[2].bones.length,6);
 assert.ok(n.prestoForm);assert.equal(n.prestoId,6);assert.equal(n.prestoCooldown,100);
 assert.deepEqual(captureRun(n),captureRun(m));advance(m,60);advance(n,60);assert.deepEqual(captureRun(n),captureRun(m));
});
test('Snapshot keeps final boss, casualty targets, healing alien and reflected projectile references',()=>{
 const m=new Tank1Model(makeRunRandom(222),1,undefined,5,2,false,unlocked);
 advance(m,330);assert.ok(m.boss instanceof Cyrax);
 m.boss.health-=70;m.bossPets[4].dead=true;m.zorf=null;
 m.miniAliens.push(new MiniSylv(200,150,1,()=>1));m.missiles.push(new HomingMissile(120,180,m.bossPets[0]));
 const n=roundTrip(m);assert.ok(n.boss instanceof Cyrax);assert.equal(n.boss.health,m.boss.health);
 assert.equal(n.missiles[0].target,n.bossPets[0]);assert.deepEqual(n.lostPets,[4]);
 advance(m,45);advance(n,45);assert.deepEqual(captureRun(n),captureRun(m));
});
test('All regular fish classes and all selected pets can be captured with their original prototypes',()=>{
 for(let i=0;i<24;i+=3){
  const pets=unlocked.slice(i,i+3),m=new Tank1Model(makeRunRandom(5),5,pets,4,0,true,unlocked,3);
  m.fish.push(new Fish(100,200,()=>0));m.oscars.push(new Oscar(200,200,()=>0));m.pentas.push(new Penta(300,()=>0));m.grubbers.push(new Grubber(350,()=>0));m.gekkos.push(new Gekko(400,200,()=>0));m.ultras.push(new Ultra(100,200,()=>0));
  const n=roundTrip(m);assert.deepEqual(captureRun(n),captureRun(m));
  assert.ok(n.pentas[0] instanceof Penta);assert.ok(n.ultras[0] instanceof Ultra);assert.ok(n.breeders[0] instanceof Breeder);
  advance(n,3);
 }
});
test('Pending warning survives as a modal event, held mouse and normal pause are not replayed',()=>{
 const m=new Tank1Model(makeRunRandom(42),2,[0],1,0,false,[0]);m.alienTimer=277;m.tick();
 // Source warning check is at 277 before decrement.
 if(!m.paused){m.alienTimer=277;m.tick();}
 assert.ok(m.paused);const n=roundTrip(m);assert.deepEqual(pendingRunEvent(n),{kind:'warning',tip:0});
 n.acceptWarning();assert.equal(n.paused,false);assert.equal(pendingRunEvent(n),null);
 n.setPaused(true);const q=roundTrip(n);assert.equal(q.paused,false);assert.equal(q.hold,null);
});
test('Bonus flight and combo continue without crediting collected shell twice',()=>{
 const m=new BonusRound(makeRunRandom(17),()=>{},2,6);m.start();m.shells.push(new BonusShell(250,250,3,2));
 m.click(280,280);advance(m,3);assert.equal(m.reward,0);const n=roundTrip(m);
 assert.equal(n.shells[0].flight,3);advance(m,25);advance(n,25);assert.deepEqual(captureRun(n),captureRun(m));assert.ok(n.reward>=10);
});
test('Independent per-mode slots and Bonus Adventure/bonus phase survive portable profile backup',()=>{
 const s=storage(),b=storage(),p=completed();
 const adv=new Tank1Model(makeRunRandom(1),1,[19,20,21,22],1,0,true,unlocked,4);
 const trial=new Tank1Model(makeRunRandom(2),5,[0,1,2],2,0,false,unlocked,3,'time-trial');
 const challenge=new Tank1Model(makeRunRandom(3),5,[0,1,2],4,0,false,unlocked,3,'challenge');
 p.liveRuns={adventure:captureRun(adv),'time-trial':captureRun(trial),challenge:captureRun(challenge)};
 saveProfile(p,s);const raw=exportBackup('Player',s);importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup('Player',b),raw);
 p.pendingBonus=true;p.liveRuns.adventure=captureRun(new BonusRound(makeRunRandom(5),()=>{},1,1));saveProfile(p,s);
 assert.equal(loadProfile('Player',s).liveRuns.adventure.kind,'bonus');
 assert.throws(()=>validateLiveRuns({adventure:captureRun(adv)},p),/progression/);
});
test('Malformed graph, unknown field, missing reference and invalid progression cannot overwrite a valid checkpoint',()=>{
 const s=storage(),p=newProfile('Player'),m=new Tank1Model(makeRunRandom(1));p.liveRuns={adventure:captureRun(m)};saveProfile(p,s);const raw=exportBackup('Player',s);
 const edits=[
  s=>s.rng=-1,s=>s.state.tank=2,s=>s.state.money=-1,s=>s.state.fish=[999],s=>s.entities[0].tag='constructor',
  s=>s.entities[0].state.speedMod=0,s=>delete s.entities[0].state.hunger,s=>s.state.extra=0,s=>s.state.fish.push(s.state.fish[0]),
  s=>Object.defineProperty(s.entities[0].state,'__proto__',{value:{polluted:true},enumerable:true}),
 ];
 for(const edit of edits){const bad=structuredClone(raw);edit(bad.profile.liveRuns.adventure);assert.throws(()=>importBackup(JSON.stringify(bad),s));assert.deepEqual(exportBackup('Player',s),raw);}
 assert.equal({}.polluted,undefined);
 m.won=true;assert.throws(()=>captureRun(m),/Terminal/);
});

test('A purchase backed by a coin still flying to the counter preserves its temporarily negative cash balance',()=>{
 const m=new Tank1Model(makeRunRandom(3));m.money=0;m.guppyUnlocked=true;
 const c=new Coin(250,260,'diamond');c.collected=true;m.coins.push(c);
 assert.ok(m.buyGuppy());assert.equal(m.money,-100);assert.equal(m.pendingMoney,200);
 const n=roundTrip(m);assert.equal(n.money,-100);assert.equal(n.pendingMoney,200);
 advance(m,50);advance(n,50);assert.deepEqual(captureRun(n),captureRun(m));assert.equal(n.money,100);
});
