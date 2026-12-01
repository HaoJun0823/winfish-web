import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {Tank1Model,VirtualTankModel,newProfile,validateVirtualTank,Sylv} from '../dist/index.js';
import {activeEffects,spawnWarpEffect,spawnChompEffect,warpFrame,chompFrame} from '../dist/gameplay/ClassicEffects.js';
import {drawWarps,drawChomps} from '../dist/screens/ClassicEffectDrawing.js';
import {VirtualTankScreen} from '../dist/screens/VirtualTankScreens.js';

const fixture=()=>{const p={...newProfile('Tester'),shells:200000,unlockedPets:[0,1,2,3]};
 return {p,m:new VirtualTankModel(p,()=>{},()=>.5,()=>new Date(2026,0,1,12).getTime())};};
const fakeResources=()=>{
 const images=new Map();
 const font={StringWidth:s=>s.length*6,GetAscent:()=>10,GetHeight:()=>12,DrawString:()=>{}};
 const res={GetImageThrow:id=>{if(!images.has(id)){const w=id==='IMAGE_WARPHOLE'?60:id==='IMAGE_WARPGLOW'?100:id==='IMAGE_CHOMP'?50:80;
   const cols=id==='IMAGE_WARPHOLE'||id==='IMAGE_WARPGLOW'?17:id==='IMAGE_CHOMP'?5:20;
   const im=new Image(w*cols,800);im.mNumCols=cols;im.mNumRows=10;images.set(id,im);}return images.get(id);},GetFontThrow:()=>font};
 return {res,images};
};
test('warp uses native offset, 17 cels, additive glow and expires after 36 ticks',()=>{
 const owner={}, {res,images}=fakeResources();spawnWarpEffect(owner,10,100,180);
 assert.deepEqual(activeEffects(owner,10).warps,[{x:130,y:140,start:10}]);
 const g=new Graphics(640,480);drawWarps(g,res,owner,11);
 assert.equal(g.commands.length,2);assert.equal(g.commands[0].image,images.get('IMAGE_WARPHOLE'));
 assert.equal(g.commands[1].image,images.get('IMAGE_WARPGLOW'));
 assert.equal(g.commands[0].dest.mX,150);assert.equal(g.commands[1].dest.mX,130);
 assert.equal(g.commands[0].mode,Graphics.DRAWMODE_NORMAL);assert.equal(g.commands[1].mode,Graphics.DRAWMODE_ADDITIVE);assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);
 assert.equal(warpFrame(35),16);assert.equal(warpFrame(36),-1);assert.equal(activeEffects(owner,46).warps.length,0);
 spawnWarpEffect(owner,50,100,180,true);assert.deepEqual(activeEffects(owner,50).warps,[{x:90,y:110,start:50}]);
});
test('original CHOMP atlas draws 2–4 cosmetic sprites and expires without RNG consumption',()=>{
 const owner={}, {res,images}=fakeResources();spawnChompEffect(owner,10,100,160,160);
 const events=activeEffects(owner,10).chomps;assert.ok(events.length>=2&&events.length<=4);
 assert.ok(events.every(c=>c.x>=155&&c.x<=174&&c.y>=215&&c.y<=234));
 const g=new Graphics(640,480);drawChomps(g,res,owner,15);assert.equal(g.commands.length,events.length);
 assert.ok(g.commands.every(c=>c.image===images.get('IMAGE_CHOMP')&&c.src.mX>=0));
 assert.equal(chompFrame(11),4);assert.equal(chompFrame(12),-1);assert.equal(activeEffects(owner,24).chomps.length,0);
});
test('Adventure invasion emits an independent warp event and pauses with the simulation',()=>{
 const m=new Tank1Model(()=>.5,3);m.alienTimer=1;m.tick();assert.ok(m.aliens.length);
 assert.equal(activeEffects(m,m.tickCount).warps.length,m.aliens.length);
 m.setPaused(true);const tick=m.tickCount;for(let i=0;i<50;i++)m.tick();assert.equal(m.tickCount,tick);
 assert.ok(activeEffects(m,tick).warps.length);
});
test('feed button spawns protected live prey, which swims rather than fading at the bottom',()=>{
 const {p,m}=fixture();assert.ok(m.purchase(1,'Oscar'));m.data.fish[0].hunger=1300;
 assert.equal(m.feedSpecial(),1);const prey=m.data.food[0];
 assert.equal(prey.prey.delay,40);assert.equal(prey.y,70);
 const hunter=m.data.fish[0];hunter.x=prey.x-40;hunter.y=prey.y-40;hunter.hunger=0;
 m.tick();assert.ok(m.data.food.includes(prey));assert.equal(hunter.fedToday,0);hunter.hunger=1300;
 for(let i=0;i<44;i++)m.tick();assert.equal(prey.prey.delay,0);
 const {x,y}=prey;for(let i=0;i<80;i++)m.tick();assert.ok(m.data.food.includes(prey));assert.notDeepEqual([prey.x,prey.y],[x,y]);
 prey.age=601;prey.y=410;m.tick();assert.ok(m.data.food.includes(prey));assert.equal(prey.fade,undefined);
 const restored=validateVirtualTank(JSON.parse(JSON.stringify(m.data)),p);
 assert.deepEqual(restored.food[0].prey,prey.prey);assert.equal(restored.fish.length,1);
});
test('bottom pellet is within reach of a hungry fish; uneaten pellets fade and expire',()=>{
 const {m}=fixture();m.purchase(0,'Guppy');const f=m.data.fish[0];
 Object.assign(f,{x:200,y:370,hunger:0,vx:0,vy:0});
 m.data.food.push({x:240,y:430,age:250,diet:'pellet',fade:14});m.tick();assert.equal(f.fedToday,1);
 f.hunger=800;m.data.food.push({x:550,y:429,age:250,diet:'pellet'});m.tick();assert.equal(m.data.food[0].fade,15);
 for(let i=0;i<15;i++)m.tick();assert.equal(m.data.food.length,0);
});
test('VT predator consumes live prey with CHOMP effect, never permanent inventory',()=>{
 const {m}=fixture();m.purchase(0,'Permanent');m.purchase(1,'Hunter');const hunter=m.data.fish[1];
 Object.assign(hunter,{x:200,y:180,hunger:0});m.dropFood(240,220,'guppy');m.tick();
 assert.equal(m.data.food.length,0);assert.equal(m.data.fish.length,2);assert.ok(activeEffects(m,m.data.tick).chomps.length>=2);
});
test('VT attractor spawns warp at actual alien coordinates',()=>{
 const {m}=fixture();m.data.attractor=true;m.data.attractorOn=true;m.data.combat.timer=1;m.tick();
 const a=m.data.combat.alien;assert.ok(a);assert.deepEqual(activeEffects(m,m.data.tick).warps,[{x:a.x+30,y:a.y-40,start:m.data.tick}]);
});
test('VT draw order: real Niko behind guppy, shell collectible in front',()=>{
 const {m}=fixture();m.purchase(0,'Guppy');m.setPets([1]);m.data.shells.push({x:300,y:300,value:1,age:0,bottom:0});
 const {res,images}=fakeResources(),screen=new VirtualTankScreen(res,m,()=>{},()=>{},{rotateBackdrops:false,periodicDim:false,showShells:false,sound:false});
 const g=new Graphics(640,480);screen.Draw(g);
 const index=id=>g.commands.findIndex(c=>c.kind==='image'&&c.image===images.get('IMAGE_'+id));
 assert.ok(index('NIKO')>=0);assert.ok(index('NIKO')<index('SMALLSWIM'));assert.ok(index('SMALLSWIM')<index('SHELLS'));
});
