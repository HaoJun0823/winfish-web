import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {diagnosticFeedingPoint} from '../tools/bonus-adventure-replay.mjs';
import {Tank1Model,Fish,Breeder,Ultra,Oscar,Amp,Gash,Angie,Gus,Sylv,Destructor,Ulysees,Bilaterus,Psychosquid,EnergyBall,newProfile,completeLevel,completeBonus,saveProfile,loadProfile,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
const model=(l,pets=[],seed=17)=>new Tank1Model(makeRunRandom(seed),l,pets,4);
test('Amp charges only outside battle, sounds once, and requires three clicks',()=>{
 const m=model(3,[16]),p=m.amp;assert.ok(p instanceof Amp);
 p.chargeTicks=2999;m.alien=new Sylv(300,100,1);m.tick();assert.equal(p.chargeTicks,2999);
 m.alien=null;m.tick();assert.equal(p.chargeTicks,3000);assert.ok(p.ready);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='EEL2').length,1);
 m.fish.push(new Fish(200,150,()=>0));m.pointerDown(p.x+60,p.y+30);assert.equal(p.clicks,1);assert.equal(m.fish[0].dead,false);
 m.pointerDown(p.x+60,p.y+30);assert.equal(p.clicks,2);assert.equal(m.fish[0].dead,false);
 m.pointerDown(p.x+60,p.y+30);assert.equal(p.clicks,0);assert.equal(p.chargeInterval,3200);assert.equal(p.chargeTicks,-20);
 assert.ok(m.fish[0].dead);assert.equal(m.breeders[0].dead,false);assert.equal(m.coins[0].kind,'penta-diamond');assert.equal(m.deadFish[0].species,'guppy');
});
test('Amp diamond cap and emergency replacement guppy',()=>{
 const m=model(3,[16]);m.breeders=[];m.amp.chargeTicks=3000;
 for(let i=0;i<45;i++)m.fish.push(new Fish(100,150,()=>0));
 for(let i=0;i<3;i++)m.pointerDown(m.amp.x+40,m.amp.y+20);
 assert.equal(m.coins.length,40);assert.equal(m.deadFish.length,45);
 assert.equal(m.fish.filter(f=>!f.dead).length,1);
});
test('Gash waits 3121 non-battle ticks before eating a guppy and then resets its hunger clock',()=>{
 const m=model(4,[17]),p=m.gash;assert.ok(p instanceof Gash);assert.equal(p.hungerTicks,-1550);
 const f=new Fish(200,150,()=>0);f.size=2;m.fish.push(f);
 p.x=f.x;p.y=f.y;p.hungerTicks=1569;p.tick([],m.fish,()=>0,()=>{},g=>g.dead=true);
 assert.equal(f.dead,false);
 p.x=f.x;p.y=f.y;p.tick([],m.fish,()=>0,()=>{},g=>g.dead=true);
 assert.ok(f.dead);assert.equal(p.hungerTicks,0);
});
test('Gash attacks active Bilaterus head and ordinary aliens, but not healing Psychosquid',()=>{
 for(const [a,damage,half] of [[new Bilaterus(200,150,1),3,40],[new Sylv(200,150,1),3,80],[new Destructor(200,1),.5,80],[new Gus(200,150,1),.5,80]]){
  const m=model(4,[17]),p=m.gash;Object.assign(p,{x:a.x+half-40,y:a.y+half-40});
  m.alien=a;const h=a.health;m.tick();assert.equal(a.health,h-damage);
 }
 const m=model(4,[17]),a=new Psychosquid(200,150,1,()=>0);a.healing=true;
 Object.assign(m.gash,{x:240,y:190});m.alien=a;m.tick();assert.equal(a.health,260);
});
test('Angie revives a starvation corpse after a ten-tick animation and preserves species and size',()=>{
 const m=model(5,[18]),a=m.angie;assert.ok(a instanceof Angie);
 const f=new Breeder(200,200,()=>0);f.size=2;f.hunger=1;m.breeders.push(f);
 Object.assign(a,{x:200,y:200,vx:0,vy:0});m.tick();
 assert.ok(f.dead);assert.equal(m.deadFish[0].species,'breeder');assert.equal(m.deadFish[0].reviveTicks,9);
 for(let i=0;i<9;i++)m.tick();
 assert.equal(m.deadFish.length,0);assert.ok(m.breeders.some(g=>g!==f&&g.size===2&&g.hunger>0));
 assert.ok(m.drainEvents().some(e=>e.kind==='sound'&&e.name==='HEAL'));
});
test('Angie ignores expired or already reviving corpses',()=>{
 const a=new Angie(200,200);
 const old={x:200,y:200,row:0,mirror:false,age:31,remaining:95},newer={...old,remaining:120,reviveTicks:4};
 a.tick([old,newer],()=>0);
 assert.equal(old.reviveTicks,undefined);assert.equal(newer.reviveTicks,4);
});
test('4-3, 4-4 and 4-5 use the original invasion sets and combined enemy types',()=>{
 for(const [l,first,allowed] of [[3,'gus',['gus','psycho-balrog']],[4,'bilaterus',['bilaterus','destructor-ulysees']],[5,'bilaterus',['psycho-balrog','bilaterus','destructor-ulysees']]]){
   const m=model(l,[]);assert.equal(m.nextInvader,first);
   m.alienTimer=1;m.tick();assert.ok(allowed.includes(m.nextInvader));
 }
 const m=model(4,[]);m.nextInvader='destructor-ulysees';m.alienTimer=1;m.tick();
 assert.equal(m.aliens.length,2);assert.ok(m.aliens[0] instanceof Destructor);assert.ok(m.aliens[1] instanceof Ulysees);
 const n=model(5,[]);n.nextInvader='psycho-balrog';n.alienTimer=1;n.tick();
 assert.equal(n.aliens.length,2);assert.ok(n.aliens[0] instanceof Psychosquid);assert.ok(n.aliens[1].balrog);
});
test('4-5 reveals the mastermind, does not unlock Presto or create a fourth bonus',()=>{
 const p=newProfile('Player');for(let t=1;t<=3;t++){for(let l=1;l<=5;l++)completeLevel(p,l);completeBonus(p,100);}
 for(let l=1;l<=4;l++)assert.equal(completeLevel(p,l),14+l);
 assert.equal(completeLevel(p,5),999);assert.equal(p.tank,5);assert.equal(p.level,1);assert.equal(p.unlockedPets.length,19);assert.equal(p.finishedGame,false);
 assert.throws(()=>completeBonus(p,100));assert.throws(()=>completeLevel(p,5));
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 saveProfile(p,storage);assert.deepEqual(loadProfile('Player',storage),p);
});
function play(level,pets,seed,{resume=false}={}){
 let m=model(level,pets,seed);let births=0,oscarBought=false,ultraBought=false,treasures=0,kills=0,heads=0,discharges=0,gashDamage=0,revivals=0,reflections=0,gusFood=0,dual=0;
 const seen=new Set(),checkpointHash=createHash('sha256');
 let checkpoints=0,combatCheckpoints=0,feedingCheckpoints=0;
 for(let i=0;i<500000&&!m.won;i++){
  for(const e of m.drainEvents()){
    if(e.kind==='gameover')throw Error(`Game over Tank 4-${level} @ ${m.tickCount}`);
    if(e.kind==='sound'&&e.name==='BABY')births++;
    if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
    if(e.kind==='sound'&&e.name==='HEAL')revivals++;
  }
  // Save at a stable boundary after processing queued events and before
  // issuing the next player actions. Both runs hash the full save graph;
  // only the resumed run replaces the model using the real JSON codec.
  if(i===1||i%777===0){
   const snap=captureRun(m),serialized=JSON.stringify(snap);
   checkpointHash.update(serialized+'\n');checkpoints++;
   if(m.aliens.length||m.missiles.length)combatCheckpoints++;
   if(m.food.length)feedingCheckpoints++;
   if(resume){
    m=restoreRun(JSON.parse(serialized));
    assert.deepEqual(captureRun(m),snap,'save graph changed on restoration');
   }
  }
  for(const a of m.aliens)seen.add(a instanceof Ulysees?'ulysees':a instanceof Destructor?'destructor':a instanceof Bilaterus?'bilaterus':a instanceof Gus?'gus':a instanceof Psychosquid?'psychosquid':a.balrog?'balrog':'sylv');
  if(m.aliens.length>1)dual++;
  if(m.amp?.ready&&!m.alien&&m.fish.length>=12&&m.breeders.length>=5&&m.foodType===2&&m.oscars.length>=2&&m.ultras.length>=1&&discharges<1){
    for(let j=0;j<3;j++)m.pointerDown(m.amp.x+60,m.amp.y+30);
    discharges++;
  }
  if(m.alien instanceof Gus){
    const a=m.alien;if(m.food.length<m.foodLimit){const before=m.food.length;m.pointerDown(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>before)gusFood++;}
  }else{
    for(const b of [...m.missiles])if(!b.shield&&!b.removed){
      if(b instanceof EnergyBall){
        if(b.reflected)continue;
        const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
        const half=a instanceof Bilaterus?40:80,dx=a?a.x+half-b.x-40:0,dy=a?a.y+half-b.y-40:1,len=Math.hypot(dx,dy)||1;
        m.shoot(b.x+40-dx/len*25,b.y+40-dy/len*25);if(b.reflected)reflections++;
      }else m.shoot(b.x+40,b.y+40);
    }
    for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing)continue;
      const half=a instanceof Bilaterus?40:80;
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
      const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6),y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
      const was=a instanceof Bilaterus&&a.firstHeadDefeated;
      m.shoot(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
    }
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){m.pointerDown(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;}
  if(m.breederUnlocked&&m.breeders.length<7&&m.money>=350)m.buyBreeder();
  if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)m.buyFoodQuality();
  if(m.foodQuantityUnlocked&&m.foodLimit<9&&m.money>=600)m.buyFoodQuantity();
  if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<m.ultras.length*2+2&&m.fish.filter(f=>f.size===0).length>=2)oscarBought=m.buyOscar()||oscarBought;
  if(m.ultraUnlocked&&m.money>=12500&&m.ultras.length<4&&m.oscars.length>=2)ultraBought=m.buyUltra()||ultraBought;
  if(m.weaponUnlocked&&m.weaponLevel<10&&m.money>=6500)m.buyWeapon();
  if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&ultraBought&&treasures&&(level!==3||discharges))m.buyEgg();
  if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
    const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
    const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490){
     const {x,y}=diagnosticFeedingPoint(f,'above');m.dropFood(x,y);
    }
  }
  const hp=m.aliens.map(a=>[a,a.health]);m.tick();if(m.gash)gashDamage+=hp.filter(([a,h])=>h-a.health===3||h-a.health===.5).length;
 }
 assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,births,treasures,kills,heads,breeders:m.breeders.length,fish:m.fish.length,oscars:m.oscars.length,ultras:m.ultras.length,seen:[...seen]}));
 assert.ok(births&&oscarBought&&ultraBought&&treasures&&kills);
 if(level===3)assert.ok(discharges&&gusFood,JSON.stringify({discharges,gusFood,ticks:m.tickCount}));if(level===4)assert.ok(gashDamage&&heads&&dual);if(level===5)assert.ok(dual&&revivals);
 assert.equal(m.eggPieces,3);
 assert.ok(checkpoints>1&&combatCheckpoints>0&&feedingCheckpoints>0);
 return {ticks:m.tickCount,money:m.money,eggPieces:m.eggPieces,births,treasures,kills,heads,discharges,gashDamage,revivals,reflections,gusFood,dual,seen:[...seen],checkpoints,combatCheckpoints,feedingCheckpoints,checkpointSha256:checkpointHash.digest('hex')};
}
function verifyPlay(level,pets,seed=2026){
 const uninterrupted=play(level,pets,seed);
 const restored=play(level,pets,seed,{resume:true});
 assert.deepEqual(restored,uninterrupted,'restored play diverged');
 console.log(`Tank 4-${level}:`,uninterrupted);
}
test('Tank 4-3 normal-action win with Amp and changing invasions',()=>verifyPlay(3,[3,13,16]));
test('Tank 4-4 normal-action win with Gash and paired ground enemies',()=>verifyPlay(4,[3,13,17]));
test('Tank 4-5 normal-action win with Angie and variable combined invasions',()=>verifyPlay(5,[3,13,18]));
