import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {Tank1Model,Sylv,newProfile,VirtualTankModel,validateVirtualTank,virtualPetPosition} from '../dist/index.js';
import {spawnAlienDeath,activeEffects,deathPose} from '../dist/gameplay/ClassicEffects.js';
import {drawDeadAliens,drawDeathBursts,drawFloorLighting,drawShadow,shadowGeometry,drawBubbulator,petShadow,BUBBULATOR_POS} from '../dist/screens/TankAtmosphere.js';
const resources=()=>{
 const images=new Map(),res={GetImageThrow:id=>{
  if(!images.has(id)){
   const cols=id==='IMAGE_BUBBULATOR'||id.startsWith('IMAGE_SMOKE')?20:id==='IMAGE_SHADOW'||id.startsWith('IMAGE_TANK')?1:10;
   const w=id==='IMAGE_SHADOW'?80:id.startsWith('IMAGE_TANK')?640:id==='IMAGE_SYLV'?160:80;
   const im=new Image(w*cols,id==='IMAGE_SYLV'?160:40);im.mNumCols=cols;im.mNumRows=1;images.set(id,im);
  }return images.get(id);
 }};
 return {res,images};
};
test('native floor shadows depend on object height, size and tank tint',()=>{
 const top=shadowGeometry(100,100,0,80,40),bottom=shadowGeometry(100,350,0,80,40),big=shadowGeometry(100,100,2,80,40);
 assert.ok(top.alpha<bottom.alpha);assert.ok(top.w>bottom.w);assert.ok(big.w>top.w);assert.equal(big.alpha,top.alpha*2);
 const g=new Graphics(640,480),{res}=resources();
 drawShadow(g,res,4,100,350,1);
 assert.equal(g.commands.length,1);assert.equal(g.commands[0].color.rgb,0x0f493a);assert.equal(g.commands[0].dest.mY,412);
 assert.equal(petShadow(1),null);assert.equal(petShadow(16),2);assert.equal(petShadow(7),1);
});
test('three scrolling lighting layers use native opacities and final mask',()=>{
 const g=new Graphics(640,480),{res,images}=resources();drawFloorLighting(g,res,3,45);
 assert.equal(g.commands.length,7);
 assert.deepEqual(g.commands.slice(0,6).map(c=>c.color.mAlpha),[40,40,100,100,70,70]);
 assert.equal(g.commands[6].image,images.get('IMAGE_TANKMASK3'));assert.equal(g.commands[6].mode,Graphics.DRAWMODE_NORMAL);
});
test('dead alien uses frozen cel, initial additive flash, sinking and expiry',()=>{
 const owner={}, {res,images}=resources();spawnAlienDeath(owner,100,'SYLV',150,150,6,true);
 const d=activeEffects(owner,100).deaths[0];
 assert.equal(deathPose(d,0).alpha,255);assert.equal(deathPose(d,20).alpha,255);assert.equal(deathPose(d,70).alpha,0);
 assert.ok(deathPose(d,50).y>150);
 const g=new Graphics(640,480);drawDeadAliens(g,res,owner,104);
 assert.equal(g.commands.length,6);assert.equal(g.commands[0].image,images.get('IMAGE_SYLV'));assert.equal(g.commands[0].src.mX,960);
 assert.equal(g.commands[0].mirror,true);
 drawDeathBursts(g,res,owner,104);assert.ok(g.commands.length>6);
 assert.equal(activeEffects(owner,225).deaths.length,0);
});
test('combat removal creates a cosmetic death event and preserves diamond reward',()=>{
 const m=new Tank1Model(()=>.5,3);const a=new Sylv(150,150,1);m.aliens=[a];a.health=1;m.shoot(200,200);
 assert.equal(m.aliens.length,0);assert.equal(activeEffects(m,m.tickCount).deaths.length,1);
 assert.ok(m.coins.some(c=>c.kind==='diamond'));
});
test('bubbulator coordinates and native 13/33/53 frame cadence',()=>{
 const g=new Graphics(640,480),{res,images}=resources();drawBubbulator(g,res,4,33);
 assert.deepEqual(BUBBULATOR_POS[3],[10,325]);assert.equal(g.commands[1].image,images.get('IMAGE_BUBBULATOR'));assert.equal(g.commands[1].src.mX,13*80);
});
test('Niko has source positions, a stationary 10-shell pearl and 217-tick expiry',()=>{
 const p={...newProfile('Niko'),shells:200,unlockedPets:[0,1]},m=new VirtualTankModel(p,()=>{},()=>.5,()=>new Date(2026,0,1,12).getTime());
 m.setPets([1]);m.data.background=3;m.data.backgrounds=[1,3];
 assert.deepEqual(virtualPetPosition(m.data,1).slice(0,2),[65,156]);
 m.data.petTimers[1]=1232;m.tick();const pearl=m.data.shells.find(c=>c.nikoSlot===1);
 assert.ok(pearl);assert.equal(pearl.value,10);
 for(let i=0;i<30;i++)m.tick();
 assert.deepEqual([pearl.x,pearl.y],[102,190]);assert.equal(pearl.age,30);
 assert.equal(validateVirtualTank(JSON.parse(JSON.stringify(m.data)),p).shells[0].nikoSlot,1);
 const balance=p.shells;assert.ok(m.collect(pearl.x,pearl.y));assert.equal(p.shells,balance);assert.ok(pearl.pickedUp);for(let i=0;i<40;i++)m.tick();assert.equal(p.shells,balance+10);
 m.data.petTimers[1]=1232;m.tick();for(let i=0;i<217;i++)m.tick();
 assert.equal(m.data.shells.some(c=>c.nikoSlot===1),false);
});
