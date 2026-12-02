import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {newProfile,VirtualTankModel,validateVirtualTank,virtualFishPrice,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {newVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
import {virtualPetPose,drawVirtualPet,drawVirtualPetNotes} from '../dist/screens/VirtualPetDrawing.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(pets=[]){
 const p={...newProfile('NativePet'),shells:200000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6},sounds=[];
 const m=new VirtualTankModel(p,()=>{},()=>.5,now,s=>sounds.push(s));assert.ok(m.setPets(pets));
 return {p,m,sounds};
}
function buy(m,species,slot=5){
 m.data.offers[slot]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal')};
 assert.ok(m.purchase(slot,species));return m.data.fish.at(-1);
}
function ticks(m,n){for(let i=0;i<n;i++)m.tick();}
function clone(p){
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 saveProfile(p,store);const backup=exportBackup(p.name,store);
 const destMap=new Map(),dst={getItem:k=>destMap.get(k)??null,setItem:(k,v)=>destMap.set(k,v),removeItem:k=>destMap.delete(k)};
 importBackup(JSON.stringify(backup),dst);
 assert.deepEqual(exportBackup(p.name,dst),backup);
 const q=loadProfile(p.name,dst);return {q,m:new VirtualTankModel(q,()=>{},()=>.5,now)};
}
function setPet(m,slot,x,y,right=true,extra={}){
 m.data.petRuntime??=Array.from({length:24},newVirtualPetRuntime);
 Object.assign(m.data.petRuntime[slot],{x,y,right},extra);
 return m.data.petRuntime[slot];
}
test('natural Grubber larvae are produced even without Gekko, become clickable at native height and award seven shells after arrival',()=>{
 const {m,p}=fixture(),f=buy(m,'grubber');
 f.x=200;f.y=350;f.vx=0;f.vy=0;f.hunger=500;f.coinTicks=f.coinInterval;
 m.tick();const larva=m.data.food.find(f=>f.diet==='larva');assert.ok(larva?.naturalLarva);
 assert.equal(m.requiredFoods.includes('larva'),false);assert.equal(m.collect(larva.x,larva.y),false);
 while(larva.y>=356)m.tick();
 const balance=p.shells;assert.ok(m.collect(larva.x,larva.y));assert.equal(p.shells,balance);
 assert.equal(m.collect(larva.x,larva.y),false);ticks(m,5);
 const copy=clone(p);assert.ok(copy.m.data.food[0].pickedUp);
 ticks(m,40);ticks(copy.m,40);
 assert.equal(p.shells,balance+7);assert.equal(copy.q.shells,balance+7);assert.equal(m.data.food.length,0);assert.equal(copy.m.data.food.length,0);
 ticks(m,40);assert.equal(p.shells,balance+7);
});
test('free and legacy larvae remain food-only; a hungry Gekko can eat an uncollected natural larva but never a picked-up larva',()=>{
 const {m,p}=fixture(),f=buy(m,'gekko');
 assert.ok(m.feedOneSpecial('larva'));const free=m.data.food[0];free.y=300;
 assert.equal(m.collect(free.x,free.y),false);
 f.x=free.x-40;f.y=free.y-40;f.hunger=100;m.tick();assert.equal(m.data.food.length,0);
 const bal=p.shells;const natural={x:300,y:250,diet:'larva',age:20,naturalLarva:true};m.data.food.push(natural);
 f.x=260;f.y=210;f.hunger=100;assert.ok(m.collect(300,250));m.tick();
 assert.equal(m.data.food[0],natural);assert.equal(p.shells,bal);ticks(m,40);assert.equal(p.shells,bal+7);
 m.data.food.push({x:300,y:250,diet:'larva',age:20,naturalLarva:true});
 f.x=260;f.y=210;f.hunger=100;m.tick();assert.equal(m.data.food.length,0);assert.equal(p.shells,bal+7);
});
test('clicked shells persist in flight across backup, credit exactly once, and do not credit until arrival',()=>{
 const {m,p}=fixture();const c={x:200,y:330,value:5,age:0,bottom:0};m.data.shells.push(c);
 const balance=p.shells;assert.ok(m.collect(c.x,c.y));assert.equal(p.shells,balance);assert.equal(m.collect(c.x,c.y),false);
 ticks(m,3);assert.ok(c.x>200&&c.y<330);const copy=clone(p);
 ticks(m,40);ticks(copy.m,40);assert.equal(p.shells,balance+5);assert.equal(copy.q.shells,balance+5);
 assert.equal(m.data.shells.length,0);assert.equal(copy.m.data.shells.length,0);
});
test('ordinary stars and shells stop at native bottom and fade for five ticks; Seymour extends hold to 200',()=>{
 for(const slow of [false,true]){
  const {m}=fixture(slow?[10]:[]),limit=slow?200:20;
  const c={x:200,y:406,value:2,age:0,bottom:limit-1},star={x:300,y:406,diet:'star',age:0,bottom:limit-1};
  m.data.shells.push(c);m.data.food.push(star);m.tick();
  assert.equal(c.fade,5);assert.equal(star.fade,5);assert.equal(c.y,406);assert.equal(star.y,406);
  ticks(m,4);assert.equal(c.fade,1);assert.equal(star.fade,1);m.tick();
  assert.equal(m.data.shells.length,0);assert.equal(m.data.food.length,0);
 }
});
test('Penta eats a collectible shell star but cannot eat a star already picked up by the player',()=>{
 const {m,p}=fixture(),f=buy(m,'penta');f.x=200;f.y=200;f.hunger=100;f.vx=0;f.vy=0;
 m.data.shells.push({x:240,y:240,value:3,age:1,bottom:0});m.tick();
 assert.equal(m.data.shells.length,0);assert.equal(f.fedToday,1);
 const balance=p.shells;const c={x:240,y:240,value:3,age:1,bottom:0};m.data.shells.push(c);assert.ok(m.collect(c.x,c.y));
 f.hunger=100;m.tick();assert.ok(c.pickedUp);assert.equal(f.fedToday,1);
 ticks(m,40);assert.equal(p.shells,balance+3);
});
test('Stinky and Clyde must physically reach coins; Stinky retracts while aliens are present; Nimbus raises rather than collecting',()=>{
 const {m,p}=fixture([0]);const st=setPet(m,0,100,360);const c={x:500,y:400,value:2,age:0,bottom:0};m.data.shells=[c];
 const balance=p.shells;m.tick();assert.equal(p.shells,balance);assert.ok(st.x>100&&st.x<120);
 st.x=460;m.data.attractor=true;m.data.attractorOn=true;m.data.combat.alien=spawnVirtualAlien('sylv',1);
 ticks(m,9);assert.equal(st.hide,9);assert.equal(virtualPetPose(m,0).row,2);assert.equal(p.shells,balance);
 m.data.combat.alien=null;m.data.attractorOn=false;ticks(m,9);assert.equal(st.hide,0);
 // In this fixture the existing coin has not expired, so Stinky can collect
 // it exactly when the final hide frame ends.
 assert.equal(p.shells,balance+2);assert.equal(m.data.shells.length,0);
 assert.ok(m.setPets([5]));const clyde=setPet(m,5,100,200);m.data.shells=[{x:500,y:240,value:5,age:0,bottom:0}];
 m.tick();assert.equal(p.shells,balance+2);clyde.x=460;clyde.y=200;m.tick();assert.equal(p.shells,balance+7);
 assert.ok(m.setPets([15]));setPet(m,15,200,320);const rising={x:240,y:360,value:1,age:0,bottom:0};m.data.shells=[rising];m.tick();
 assert.ok(rising.rising);assert.equal(p.shells,balance+7);const y=rising.y;m.tick();assert.ok(rising.y<y);
});
test('Prego births temporary prey, uses native crowd thresholds and independent Presto timers',()=>{
 const {m,sounds}=fixture([3,19]);assert.ok(m.morphPresto(3));
 for(let i=0;i<5;i++)m.data.food.push({x:120+i*50,y:250,diet:'guppy',age:10});
 m.data.petTimers[3]=929;m.tick();assert.equal(m.data.fish.length,0);assert.equal(m.data.food.length,6);
 const newborn=m.data.food.at(-1);assert.equal(newborn.prey.delay,40);assert.equal(m.petRuntime(3).birthInterval,1230);assert.equal(m.data.petTimers[3],0);
 assert.equal(m.data.petTimers[19],1);assert.equal(m.petRuntime(19).birthInterval,undefined);assert.ok(sounds.includes('BABY'));
 m.data.petTimers[3]=1020-1;m.tick();assert.equal(m.data.petTimers[3],720); // surplus prey postpones birth by 300
 m.data.petTimers[3]=1034;assert.equal(virtualPetPose(m,3).row,3);
 assert.equal(virtualPetPose(m,19).row,0);
});
test('Zorf spits at its own position; Meryl sings in the source atlas row; hunger stops during invasion',()=>{
 const {m,sounds}=fixture([4,8]),f=buy(m,'guppy');f.hunger=100;
 m.data.petTimers[4]=64;m.data.petTimers[8]=1299;
 m.tick();const [x,y]=m.petPosition(4),food=m.data.food.find(f=>f.diet==='pellet');
 assert.ok(food);assert.ok(Math.abs(food.x-x-35)<1&&Math.abs(food.y-y-30)<1);assert.equal(m.petRuntime(4).spit,10);
 assert.equal(virtualPetPose(m,4).row,2);assert.equal(virtualPetPose(m,8).row,1);assert.ok(sounds.includes('SING'));
 assert.ok(Number.isFinite(m.petRuntime(8).noteX));
 m.data.food=[];m.data.attractor=true;m.data.attractorOn=true;m.data.combat.alien=spawnVirtualAlien('sylv',1);f.hunger=200;
 m.data.petTimers[4]=0;m.tick();assert.equal(f.hunger,200);
});
test('picked-up free larvae and impossible coin states are rejected on import; old checkpoints still validate',()=>{
 const {m,p}=fixture();const old=structuredClone(m.data);
 assert.doesNotThrow(()=>validateVirtualTank(old,p));
 for(const food of [{diet:'larva',x:200,y:200,age:0,pickedUp:true},{diet:'pellet',x:200,y:200,age:0,naturalLarva:true}]){
  const v=structuredClone(old);v.food=[food];assert.throws(()=>validateVirtualTank(v,p));
 }
 const v=structuredClone(old);v.shells=[{x:200,y:200,value:5,age:0,bottom:0,pickedUp:true,fade:5}];
 assert.throws(()=>validateVirtualTank(v,p));
});
test('native pet sprite rows and additive overlays use bounded cels and restore draw state',()=>{
 const {m}=fixture([2,3,8,12,18,20,23]);m.data.attractor=true;m.data.attractorOn=true;m.data.combat.alien=spawnVirtualAlien('sylv',1);
 const rows={ITCHY:4,PREGO:4,MERYL:4,GUMBO:2,GUMBOLIGHT:2,ANGIE:2,HALO:2,BRINKLEY:2,WALTER:3};
 const images=new Map(),res={GetImageThrow(id){if(!images.has(id)){const im=new Image(800,80*(rows[id.slice(6)]??1));im.mNumCols=10;im.mNumRows=rows[id.slice(6)]??1;images.set(id,im);}return images.get(id);}};
 m.data.petRuntime=Array.from({length:24},newVirtualPetRuntime);m.data.petRuntime[2].turn=12;m.data.petRuntime[20].brinkRest=50;m.data.petRuntime[23].walterTicks=25;
 m.data.petTimers[8]=1301;m.data.petRuntime[8].noteX=200;m.data.petRuntime[8].noteY=200;
 assert.equal(virtualPetPose(m,2).row,3);assert.equal(virtualPetPose(m,8).row,1);
 assert.equal(virtualPetPose(m,20).row,0);assert.equal(virtualPetPose(m,23).row,2);
 const g=new Graphics(640,480);drawVirtualPet(g,res,m,12);drawVirtualPet(g,res,m,18);
 assert.ok(g.commands.some(c=>c.image===images.get('IMAGE_GUMBOLIGHT')&&c.mode===Graphics.DRAWMODE_ADDITIVE));
 assert.ok(g.commands.some(c=>c.image===images.get('IMAGE_HALO')&&c.mode===Graphics.DRAWMODE_ADDITIVE));
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);assert.equal(g.GetColorizeImages(),false);
});
