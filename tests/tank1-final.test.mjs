import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Sylv,Itchy,Prego,BonusRound,BonusShell,newProfile,completeLevel,completeBonus,saveProfile,loadProfile,validatePetSelection,petPosition} from '../dist/index.js';
function rng(seed=17){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
test('Tank 1-4 starts with all three unlocked pets and native Balrog stats',()=>{
 const m=new Tank1Model(rng(),4);
 assert.deepEqual(m.selectedPets,[0,1,2]);assert.ok(m.itchy instanceof Itchy);
 assert.equal(m.prego,null);assert.equal(m.eggPrice,3000);assert.equal(m.alienTimer,3000);
 m.alienTimer=1;m.tick();assert.equal(m.alien.balrog,true);
 assert.equal(m.alien.health,130);assert.equal(m.alien.speedMod,1.2);
});
test('Tank 1-5 selection limits and original pet grid',()=>{
 assert.deepEqual(petPosition(0),[25,41]);assert.deepEqual(petPosition(4),[25,373]);assert.deepEqual(petPosition(23),[323,373]);
 assert.deepEqual(validatePetSelection([0,1,2,3],[3,0,2]),[3,0,2]);
 assert.throws(()=>validatePetSelection([0,1,2,3],[0,1,2,3]));
 assert.throws(()=>validatePetSelection([0,1,2,3],[0,0]));
 assert.throws(()=>validatePetSelection([0,1,2,3],[4]));
 const m=new Tank1Model(rng(),5,[0,1,3]);
 assert.equal(m.eggPrice,5000);assert.ok(m.stinky&&m.niko&&m.prego);assert.equal(m.itchy,null);
 assert.equal(new Tank1Model(rng(),5,[]).stinky,null);
});
test('level five may spawn two aliens; feeding and countdown resume only after last is defeated',()=>{
 const m=new Tank1Model(rng(),5,[0,1,3]);m.nextDouble=true;m.alienTimer=1;m.tick();
 assert.equal(m.aliens.length,2);assert.equal(m.aliens[0].health,50);assert.equal(m.aliens[1].health,130);
 assert.equal(m.aliens[1].balrog,true);m.weaponLevel=12;
 const [first,second]=m.aliens;Object.assign(first,{x:50,y:100,health:1});Object.assign(second,{x:350,y:160});
 assert.ok(m.shoot(130,180));assert.equal(m.aliens.length,1);assert.equal(m.alien,second);
 assert.equal(m.dropFood(200,200),false);assert.equal(m.coins.filter(c=>c.kind==='diamond').length,1);
 const t=m.alienTimer;m.tick();assert.equal(m.alienTimer,t);
 second.health=1;second.hitFlash=0;assert.ok(m.shoot(second.x+80,second.y+80));
 assert.equal(m.aliens.length,0);assert.equal(m.alienTimer,3000);
 assert.equal(m.coins.filter(c=>c.kind==='diamond').length,2);assert.equal(m.dropFood(200,200),false);
});
test('Itchy attacks nearest alien by collision, one point per collision; pet kill awards diamond',()=>{
 const m=new Tank1Model(rng(),4);const a=new Sylv(200,150,1,false,true);a.health=2;
 m.alien=a;Object.assign(m.itchy,{x:240,y:190,vx:0,vy:0});
 m.tick();assert.equal(a.health,1);
 Object.assign(m.itchy,{x:a.x+40,y:a.y+40,vx:0,vy:0});
 m.tick();assert.equal(m.alien,null);assert.equal(m.coins.filter(c=>c.kind==='diamond').length,1);
});
test('Prego births at 930, changes timer by population and freezes reproduction in battle',()=>{
 const p=new Prego(200,200);let n=5,births=0;const birth=()=>{births++;n++;};
 for(let i=0;i<930;i++)p.tick(()=>.5,()=>n,birth);
 assert.equal(births,1);assert.equal(p.birthInterval,1230);
 for(let i=0;i<100;i++)p.tick(()=>.5,()=>n,birth,true);
 assert.equal(p.birthTicks,0);
 n=10;for(let i=0;i<1230;i++)p.tick(()=>.5,()=>n,birth);
 assert.equal(births,2);assert.equal(p.birthInterval,2000);
 const m=new Tank1Model(rng(),5,[0,1,3]);m.prego.birthTicks=929;
 m.tick();assert.equal(m.fish.length,3);assert.equal(m.fish.at(-1).size,0);
});
test('bonus 15-second timer, shell flight and 10-chain x25 payout',()=>{
 const m=new BonusRound(rng());for(let i=0;i<160;i++)m.tick();assert.equal(m.startedAt,160);
 assert.equal(m.remaining,15);
 for(let i=0;i<10;i++){
   const s=new BonusShell(260,250,2,1);m.shells.push(s);m.click(290,280);
   assert.equal(s.combo,i===9?25:i+1);
   for(let j=0;j<s.duration;j++)m.reward+=s.tick();
 }
 assert.equal(m.reward,350);assert.equal(m.lastKind,-1);
 const s=new BonusShell(260,250,1,1);m.shells.push(s);m.click(290,280);assert.equal(s.combo,1);
 for(let i=0;i<1200&&!m.finished;i++)m.tick();
 assert.ok(m.finished);assert.equal(m.shells.length,0);
});
test('first five hatch checkpoints plus bonus advance to Tank 2-1, add shells once and preserve old data',()=>{
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const p=newProfile('Player');for(let l=1;l<=5;l++)assert.equal(completeLevel(p,l),l-1);
 assert.equal(p.level,6);assert.deepEqual(p.unlockedPets,[0,1,2,3,4]);
 saveProfile(p,store);assert.deepEqual(loadProfile('Player',store),p);
 completeBonus(p,350);assert.equal(p.shells,550);assert.equal(p.tank,2);assert.equal(p.level,1);
 assert.throws(()=>completeBonus(p,350));saveProfile(p,store);assert.deepEqual(loadProfile('Player',store),p);
});
function play(level,pets,seed){
 const m=new Tank1Model(rng(seed),level,pets);
 let kills=0,boughtOscar=false,upgrades=0,births=0;
 for(let i=0;i<180000&&!m.won;i++){
   for(const e of m.drainEvents()){
     if(e.kind==='gameover')throw Error(`All fish died: level ${level}, tick ${m.tickCount}`);
     if(e.kind==='sound'&&e.name==='BABY')births++;
     if(e.kind==='sound'&&e.name==='EXPLOSION1')kills++;
   }
   // Aim at the alien's lower side to push away from nearby fish if needed.
   for(const a of [...m.aliens])if(!a.hitFlash&&m.aliens.includes(a)){
     const fish=[...m.fish,...m.oscars].sort((f,g)=>((f.x+40-a.x-80)**2+(f.y+40-a.y-80)**2)-((g.x+40-a.x-80)**2+(g.y+40-a.y-80)**2))[0];
     if(a.x<120||a.x>410||!fish)m.shoot(a.x+80,a.y+80);
     else m.shoot(a.x+(fish.x+40<a.x+80?35:125),a.y+80);
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed)m.pointerDown(c.x+36,c.y+36);
   if(!m.paused){
     if(m.oscarUnlocked&&!boughtOscar&&m.money>=1150)boughtOscar=m.buyOscar();
     if(m.weaponUnlocked&&m.weaponLevel<6&&m.money>=1400){if(m.buyWeapon())upgrades++;}
     if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=300)m.buyFoodQuality();
     if(m.foodQuantityUnlocked&&m.foodLimit<3&&m.money>=400)m.buyFoodQuantity();
     if(m.guppyUnlocked&&m.money>=200&&m.fish.length<3)m.buyGuppy();
     if(m.eggUnlocked&&m.money>=m.eggPrice+300)m.buyEgg();
     if(!m.alien&&!m.won&&m.food.length<m.foodLimit){
       const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
       if(target&&target.hunger<490)m.dropFood(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
     }
   }
   m.tick();
 }
 assert.ok(m.won,JSON.stringify({level,money:m.money,egg:m.eggPieces,fish:m.fish.length,oscars:m.oscars.length,ticks:m.tickCount,kills,births}));
 assert.ok(boughtOscar&&upgrades>0&&kills>0);
 return {ticks:m.tickCount,kills,upgrades,births};
}
test('Tank 1-4 normal-action run',()=>{console.log('Tank 1-4:',play(4,undefined,2026));});
test('Tank 1-5 normal-action run with Prego',()=>{const result=play(5,[0,1,3],2026);assert.ok(result.births>0);console.log('Tank 1-5:',result);});
