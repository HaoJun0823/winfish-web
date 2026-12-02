// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Gus,Fish,Food,Sylv,Tank1Model,makeRunRandom,captureRun,restoreRun,VirtualTankModel,newProfile,spawnVirtualAlien} from '../dist/index.js';
import {newAlienMotion} from '../dist/gameplay/AlienMotion.js';
import {tickVirtualCombat} from '../dist/gameplay/VirtualCombat.js';
const now=()=>new Date(2026,0,15,12).getTime();
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function actor(){return Object.assign(new Gus(160,120,1),{spawn:0,age:200,vx:0,vy:0});}
function fixture(kind='gus'){
 const m=new VirtualTankModel({...newProfile('GusLaunch'),shells:900000},()=>{},()=>.5,now);
 const d=m.data,a=d.combat.alien=spawnVirtualAlien(kind,1);
 Object.assign(a,{x:160,y:120,vx:0,vy:0,age:200});a.motion=newAlienMotion(a);
 const h={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
 return {d,a,h};
}
const prey=(x,y)=>({x,y,diet:'guppy',age:200,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}});
test('Gus hidden phase holds pose, position and flash, even with nearby food',()=>{
 const a=new Gus(160,120,1),f=new Food(220,180,0,3);a.hitFlash=10;
 for(let i=0;i<6;i++){
  a.tickWithFood([], [f],()=>{});assert.equal(a.x,160);assert.equal(a.worldX,undefined);assert.equal(a.hitFlash,10);assert.equal(f.removed,false);
 }
 a.tickWithFood([], [f],()=>{});assert.equal(a.spawn,8);assert.equal(a.hitFlash,9);assert.ok(Number.isFinite(a.worldX));
});
test('Gus ignores live prey until the 100 processed-update delay has elapsed',()=>{
 const a=actor(),f=new Fish(200,160,()=>0);
 a.age=105;assert.equal(a.tick([f]),undefined);assert.equal(a.health,100);
 assert.equal(a.tick([f]),f);assert.equal(a.health,85);assert.equal(a.hitFlash,9);
});
test('Gus uses the original ordered food bias and the retained food flag on a closer fish',()=>{
 const a=actor(),food=new Food(350,230,0,3),f=new Fish(235,195,()=>0);
 // The fish is closer than the biased food threshold. Its +20
 // tracking point is right/down of Gus; it uses .3 vertical acceleration.
 const result=a.tickWithFood([f],[food],()=>{});
 near(a.vx,.1);near(a.vy,.3);assert.equal(result,f);assert.equal(a.health,85);
});
test('Gus uses float snack contact before Move and integer fish contact before Move',()=>{
 const a=actor();a.worldX=160.75;a.worldY=120.25;
 const snack=new Food(176,180,0,3);
 const victim=new Fish(200,160,()=>0);
 const sounds=[];assert.equal(a.tickWithFood([victim],[snack],s=>sounds.push(s)),victim);
 assert.equal(snack.removed,true);assert.equal(a.health,81);assert.equal(a.hitFlash,9);
 assert.deepEqual(sounds,['SLURP']);
});
test('Gus protects delayed, collected, removed and snot food',()=>{
 const a=actor();
 const f=[new Food(220,180,1,3),new Food(220,180,0,3),new Food(220,180,0,3),new Food(220,180,0,3)];
 f[1].pickedUp=true;f[2].removed=true;f[3].snot=true;
 a.tickWithFood([],f,()=>{});
 assert.equal(a.health,100);assert.deepEqual(f.map(p=>p.removed),[false,false,true,false]);
});
test('Gus potion damage produces explosion and slurp before flash decrement',()=>{
 const a=actor(),f=new Food(220,180,0,3,3),sounds=[];
 a.tickWithFood([], [f],s=>sounds.push(s));
 assert.equal(a.health,80);assert.equal(a.hitFlash,9);assert.deepEqual(sounds,['EXPLODE','SLURP']);
});
test('Gus normal-mode board does not charge the returned fish twice, and settles fatal double feeding once',()=>{
 const m=new Tank1Model(makeRunRandom(2026),5,[],2);
 m.fish=[new Fish(200,160,()=>0),new Fish(500,320,()=>0)];m.fish.forEach(f=>f.hunger=900);
 const a=actor();m.aliens=[a];m.food=[new Food(220,180,0,3)];
 m.tick();assert.equal(a.health,81);assert.equal(m.fish.length,1);
 const b=actor();b.health=18;m.aliens=[b];m.fish.push(Object.assign(new Fish(200,160,()=>0),{hunger:900}));m.food=[new Food(220,180,0,3)];
 m.tick();assert.equal(b.health,-1);assert.equal(m.aliens.length,0);assert.equal(m.fish.length,1);
 assert.equal(m.coins.filter(c=>c.kind==='diamond').length,1);
});
test('Adventure and VT Gus share trajectory and food/temporary-prey damage in a controlled scene',()=>{
 const classic=actor(),{a,d,h}=fixture();
 const f=new Food(380,240,0,3,2);d.food=[{x:400,y:260,diet:'pellet',age:20}];d.foodUpgrade=true;
 const fish=new Fish(470,300,()=>0);d.food.push(prey(510,340));
 for(let i=0;i<80;i++){
  const victim=classic.tickWithFood(fish.dead?[]:[fish],f.removed?[]:[f],()=>{});
  if(victim)victim.dead=true;
  tickVirtualCombat(d,h,[]);
  for(const k of ['x','y','vx','vy','worldX','worldY','health'])near(classic[k],a[k]);
  assert.equal(classic.hitFlash,a.hit);assert.equal(classic.frame,a.motion.frame);
  // No targetless wandering comparison: Adventure still uses its own
  // idle adapter, and both start with identical stationary targets.
  if(f.removed&&fish.dead)break;
 }
});
test('Gus float positions survive actual Adventure snapshot restore and old records migrate lazily',()=>{
 const m=new Tank1Model(makeRunRandom(2026),5,[],2);
 const a=actor();m.aliens=[a];const food=new Food(400,260,0,3);m.food=[food];
 for(let i=0;i<17;i++)a.tickWithFood([],m.food,()=>{});
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<30;i++){a.tickWithFood([],m.food,()=>{});copy.aliens[0].tickWithFood([],copy.food,()=>{});assert.deepEqual(captureRun(copy),captureRun(m));}
 const old=structuredClone(snap),node=old.entities.find(e=>e.tag==='Gus');delete node.state.worldX;delete node.state.worldY;
 const legacy=restoreRun(old);assert.equal(legacy.aliens[0].worldX,undefined);legacy.aliens[0].tickWithFood([],legacy.food,()=>{});
 assert.ok(Number.isFinite(legacy.aliens[0].worldX));
 for(const change of [s=>delete s.worldY,s=>{s.worldX=s.x+100;},s=>{s.worldX=Infinity;}]){
  const bad=structuredClone(snap);change(bad.entities.find(e=>e.tag==='Gus').state);assert.throws(()=>restoreRun(bad));
 }
});
test('VT ground launch ranks prey by old display center, not the newly integrated world position',()=>{
 const {a,d,h}=fixture('destructor');Object.assign(a,{x:200,y:280,vx:3,launch:75,worldX:200,worldY:280});a.motion.targetVX=3;
 // Old center (280,360): right prey is farther. After the positive
 // movement, left prey would be farther. Only the old ranking is valid.
 const left=prey(180,360),right=prey(382,360),center=prey(280,360);
 d.food=[left,right,center];tickVirtualCombat(d,h,[]);
 assert.ok(a.x>200);assert.equal(d.combat.projectiles.length,2);
 assert.deepEqual(d.combat.projectiles.map(p=>p.targetId),[right.preyId,left.preyId]);
 assert.equal(center.preyId,undefined);
 // Destructor's first classic missile center before its own .25px
 // steering step is old x+130, old y+5.
 const p=d.combat.projectiles[0];near(p.x,330.25);near(p.y,285.25);
});
test('Ulysees uses the same pre-Move launch origin and post-step heading',()=>{
 const {a,d,h}=fixture('ulysees');Object.assign(a,{x:200,y:280,vx:3,launch:75,launchFlash:10,worldX:203.9,worldY:280});
 a.motion.targetVX=3;d.food=[prey(500,390)];tickVirtualCombat(d,h,[]);
 assert.equal(a.x,203);assert.equal(d.combat.projectiles.length,1);
 const p=d.combat.projectiles[0];assert.equal(p.kind,'energy');near(p.x,310.25);near(p.y,296.25);
});
