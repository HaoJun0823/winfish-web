import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {newProfile,VirtualTankModel,validateVirtualTank,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {tickVirtualCombat,virtualShot} from '../dist/gameplay/VirtualCombat.js';
import {drawVirtualAlien} from '../dist/screens/VirtualAlienDrawing.js';
import {drawVirtualPrey} from '../dist/screens/VirtualPreyDrawing.js';
import {bilaterusBoneFrame,missileSteer} from '../dist/gameplay/CombatGeometry.js';
import {steerFeedingFish} from '../dist/gameplay/FishSteering.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(kind='bilaterus'){
 const p={...newProfile('CombatState'),shells:200000},m=new VirtualTankModel(p,()=>{},()=>.5,now);
 m.data.attractor=true;m.data.attractorOn=true;
 const d=m.data,a=d.combat.alien=spawnVirtualAlien(kind,1),sounds=[],rewards=[],chomps=[];
 const hooks={random:()=>.5,sound:s=>sounds.push(s),reward:(x,y)=>rewards.push([x,y]),changed:()=>{},chomp:f=>chomps.push(f)};
 const tick=()=>tickVirtualCombat(d,hooks,[]),shoot=(x,y)=>virtualShot(d,x,y,hooks);
 return {p,m,d,a,tick,shoot,sounds,rewards,chomps,hooks};
}
const prey=(x,y,diet='guppy',delay=0)=>({x,y,diet,age:100,prey:{vx:0,vy:0,hunger:500,entry:0,delay}});
function store(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function backup(p){
 const a=store(),b=store();saveProfile(p,a);const v=exportBackup(p.name,a);
 importBackup(JSON.stringify(v),b);assert.deepEqual(exportBackup(p.name,b),v);
 return loadProfile(p.name,b);
}
test('Bilaterus swaps distinct damaged heads and reverses six body segments; reward occurs once',()=>{
 const {a,d,tick,shoot,rewards,sounds}=fixture();a.age=200;
 a.health=64;a.x=220;a.y=220;a.body.passive={x:400,y:180,health:82,vx:0,vy:0,hit:0};
 a.body.bones=Array.from({length:6},(_,i)=>({x:240+i*20,y:220}));
 const tail=a.body.bones[5];a.body.switchTicks=999;tick();
 assert.equal(a.head,1);assert.equal(a.health,82);assert.equal(a.body.passive.health,64);
 assert.equal(a.body.bones[0],tail);assert.ok(sounds.includes('RATTLE'));
 a.hit=0;assert.ok(shoot(a.x+40,a.y+40));assert.equal(a.health,64);
 a.health=1;a.hit=0;const remaining=a.body.passive.health;
 shoot(a.x+40,a.y+40);assert.equal(a.heads,1);assert.equal(a.head,0);
 assert.equal(a.health,remaining);assert.equal(a.body.passive,null);assert.equal(a.body.bones.length,6);assert.equal(rewards.length,0);
 a.hit=0;a.health=1;shoot(a.x+40,a.y+40);assert.equal(d.combat.alien,null);
 assert.equal(d.combat.wins,1);assert.equal(rewards.length,1);
});
test('Bilaterus passive head alone is not shootable, and bones eat only unprotected temporary prey',()=>{
 const {a,d,tick,shoot,chomps}=fixture();a.age=300;a.x=100;a.y=180;a.vx=0;a.vy=0;
 a.body.bones=Array.from({length:6},(_,i)=>({x:118+i*18,y:180}));
 a.body.passive={x:236,y:180,vx:0,vy:0,health:100,hit:0};
 shoot(270,220);assert.equal(a.health,100);assert.equal(a.body.passive.health,100);
 const protectedFish=prey(215,220,'guppy',4),food=prey(205,220);d.food=[protectedFish,food];
 tick();assert.equal(d.food.includes(protectedFish),true);assert.equal(d.food.includes(food),false);assert.ok(chomps.includes(food));
});
test('Multipart state round trips and missing old body lazily upgrades without changing remaining head health',()=>{
 const {p,m,d,a,tick}=fixture();a.age=200;a.health=46;a.body.passive.health=71;a.body.switchTicks=432;
 const q=backup(p);assert.deepEqual(q.virtualTank.combat.alien.body,a.body);
 const old=structuredClone(d);delete old.combat.alien.body;old.combat.alien.heads=1;old.combat.alien.head=1;
 const migrated=validateVirtualTank(old,p);m.data.combat=migrated.combat;tick();
 assert.equal(m.data.combat.alien.health,46);assert.equal(m.data.combat.alien.body.passive,null);
 assert.equal(m.data.combat.alien.body.bones.length,6);
});
test('Destructor chooses up to three distinct farthest eligible prey, respects birth protection and keeps exact target IDs across reload',()=>{
 const {p,d,a,tick}=fixture('destructor');a.age=50;a.x=150;a.y=280;a.vx=0;a.vy=0;a.launch=75;
 const fishes=[prey(240,320),prey(100,150),prey(500,150),prey(540,160),prey(580,140,'guppy',40)];d.food=fishes;
 tick();const ps=d.combat.projectiles;
 assert.equal(ps.length,3);assert.deepEqual(ps.map(p=>p.targetId),[fishes[3].preyId,fishes[2].preyId,fishes[1].preyId]);
 assert.equal(fishes[4].preyId,undefined);assert.equal(a.reload,175);
 const restored=backup(p).virtualTank;assert.deepEqual(restored.combat.projectiles,ps);
 assert.deepEqual(restored.food.map(f=>f.preyId),fishes.map(f=>f.preyId));
 const lost=ps[0],id=lost.targetId;d.food=d.food.filter(f=>f.preyId!==id);tick();
 assert.ok(!d.combat.projectiles.includes(lost));assert.equal(d.combat.projectiles.length,2);
});
test('Ulysees begins launch pose fifteen ticks before reload and fires at most two independent energy balls',()=>{
 const {d,a,tick}=fixture('ulysees');a.age=50;a.x=150;a.y=280;a.launch=59;
 d.food=[prey(80,160),prey(480,180),prey(560,220)];
 tick();assert.equal(a.launchFlash,39);assert.equal(d.combat.projectiles.length,0);
 for(let i=0;i<16;i++)tick();
 assert.equal(d.combat.projectiles.length,2);assert.ok(d.combat.projectiles.every(p=>p.kind==='energy'));
 assert.equal(new Set(d.combat.projectiles.map(p=>p.targetId)).size,2);
});
test('Invalid multipart bodies, duplicate prey identities and duplicate missile references are rejected',()=>{
 const {p,d}=fixture(),base=structuredClone(d);
 for(const mutate of [
  v=>v.combat.alien.body.bones.pop(),
  v=>v.combat.alien.body.passive=null,
  v=>v.combat.alien.body.passive.health=101,
  v=>v.food=[{...prey(200,200),preyId:1},{...prey(250,200),preyId:1}],
  v=>v.combat.projectiles=[{kind:'missile',x:200,y:200,vx:0,vy:0,age:1,reflected:false,targetId:1},{kind:'missile',x:250,y:200,vx:0,vy:0,age:1,reflected:false,targetId:1}]
 ]){
  const v=structuredClone(base);mutate(v);assert.throws(()=>validateVirtualTank(v,p));
 }
});
test('Gus eats an eligible snack during early chase delay but not protected live prey',()=>{
 const {d,a,tick}=fixture('gus');a.x=200;a.y=180;a.age=50;a.vx=0;a.vy=0;
 const snack={diet:'pizza',x:280,y:260,age:20},f=prey(280,260);
 d.food=[snack,f];tick();assert.equal(a.health,70);assert.deepEqual(d.food,[f]);
});
test('Temporary prey has species-specific hunger, shared steering and turn/eat frames; no inventory fish created',()=>{
 const {m,d}=fixture('destructor');d.combat.alien=null;d.attractorOn=false;
 d.food=[prey(200,220,'oscar'),prey(225,220,'guppy')];
 d.food[0].prey.hunger=100;const hunter=d.food[0];m.tick();assert.equal(d.food.length,1);
 assert.equal(hunter.prey.hunger,1200);assert.ok(hunter.prey.eat>0);assert.equal(d.fish.length,0);
 const expected={vx:0,vy:0,hunger:250};steerFeedingFish(expected,'guppy',20,20);
 assert.deepEqual(expected,{vx:1.3,vy:1.3,hunger:250});
 assert.equal(missileSteer(0,100),.2);
 assert.equal(bilaterusBoneFrame(18,0),2);
 const loaded=backup(m.profile).virtualTank.food[0];assert.deepEqual(loaded.prey,hunter.prey);
});
test('Multipart renderer draws passive head, six geometry-selected bones, active head and native health bar; prey uses turn/eat rows',()=>{
 const {a}=fixture();a.age=50;a.x=100;a.y=180;
 a.body.bones=Array.from({length:6},(_,i)=>({x:118+i*18,y:180}));a.body.passive.x=236;a.body.passive.y=180;
 const sizes={BILATERUS:[800,640,10,8],HEALTHBAR:[100,8,1,1],HEALTHBARTUBE:[120,12,1,1],SMALLTURN:[800,400,10,5],HUNGRYEAT:[800,400,10,5],ULTRA:[1600,640,10,4]};
 const images=new Map(),res={GetImageThrow(id){if(!images.has(id)){const [w,h,c,r]=sizes[id.slice(6)],img=new Image(w,h);img.mNumCols=c;img.mNumRows=r;images.set(id,img);}return images.get(id);}};
 const g=new Graphics(640,480);drawVirtualAlien(g,res,a,true);
 const c=g.commands.filter(c=>c.image===images.get('IMAGE_BILATERUS'));assert.equal(c.length,8);
 assert.deepEqual(c.slice(1,7).map(c=>c.src.mY/80),[7,6,7,6,7,6]);
 assert.equal(c.at(-1).dest.mX,100);assert.equal(c[0].dest.mX,236);
 assert.ok(g.commands.some(c=>c.image===images.get('IMAGE_HEALTHBARTUBE')));
 const f=prey(200,220);f.prey.turn=12;
 drawVirtualPrey(g,res,f);assert.equal(g.commands.at(-1).image,images.get('IMAGE_SMALLTURN'));
 f.diet='oscar';f.prey.turn=0;f.prey.eat=8;f.prey.hunger=200;
 drawVirtualPrey(g,res,f);assert.equal(g.commands.at(-1).image,images.get('IMAGE_HUNGRYEAT'));assert.equal(g.commands.at(-1).src.mY,320);
 f.diet='ultra';drawVirtualPrey(g,res,f);assert.equal(g.commands.at(-1).src.mY,160);
});
