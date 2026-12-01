import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Rect,Color,Image,Font,WidgetManager,Widget} from 'poplib-web';
import {newProfile,VirtualTankModel,validateVirtualTank} from '../dist/index.js';
import {spawnVirtualAlien,newVirtualCombat,tickVirtualCombat,preyReady,gusFoodDamage,VT_ATTRACTOR_COORDS} from '../dist/gameplay/VirtualCombat.js';
import {VirtualTankScreen} from '../dist/screens/VirtualTankScreens.js';
import {VirtualFoodSelector} from '../dist/screens/VirtualFoodSelector.js';
import {drawAlienAttractor} from '../dist/screens/TankAtmosphere.js';

const fixture=()=>{
 let now=new Date(2026,0,15,12).getTime();
 const sounds=[],p={...newProfile('NativeFeed'),shells:200000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true};
 const m=new VirtualTankModel(p,()=>{},()=>.5,()=>now,s=>sounds.push(s));
 return {p,m,sounds,next:()=>{now+=86400000;m.refreshDay();}};
};
const resources=()=>{
 const images=new Map(),dims={MAINBUTTON:[321,36,3],MENUBTNU:[57,60,1],MENUBTNO:[57,60,1],MENUBTND2:[57,60,1],TROPHYBUTTONS:[282,40,6],MENUBUTTONREFLECTION:[57,60,1],SMALLSWIM:[800,400,10,5],MONEY:[720,432,10,6],SCL_OSCAR:[400,40,10],SCL_ULTRA:[400,40,10],CHICKEN:[40,40,1],PIZZA:[40,40,1],ICECREAM:[24,40,1],AA_BEAM:[54,111,1],AA_BOTTOM:[84,70,1],AA_TOP1:[32,37,1],AA_TOP2:[32,37,1],AA_GLOW:[104,93,1]};
 const font=new class extends Font{StringWidth(t){return t.length*8;}}();font.mHeight=14;font.mAscent=11;
 return {GetImageThrow(id){if(!images.has(id)){const [w,h,c,r=1]=dims[id.replace('IMAGE_','')]??[80,80,1,1],im=new Image(w,h);im.mNumCols=c;im.mNumRows=r;im.mFilePath=id;images.set(id,im);}return images.get(id);},GetFontThrow:()=>font};
};
test('Feed uses native eight-slot counts for visible fish, temporary predators, pets and each alien',()=>{
 const {m,next}=fixture();
 assert.ok(m.purchase(1,'Hunter'));next();assert.ok(m.purchase(1,'Hunter2'));
 assert.equal(m.foodNeeds[0].required,2);
 assert.ok(m.setFishShown(m.data.fish[0].id,false));assert.equal(m.foodNeeds[0].required,1);
 assert.ok(m.setPets([16,17]));assert.equal(m.foodNeeds[0].required,3);
 m.data.food.push({diet:'oscar',age:0,x:200,y:220},{diet:'ultra',age:0,x:300,y:220});
 m.data.combat.alien=spawnVirtualAlien('gus',1);
 assert.deepEqual(m.foodNeeds.map(n=>n.required),[4,0,0,1,0,3,3,3]);
 assert.deepEqual(m.foodNeeds.map(n=>n.present),[0,0,0,1,1,0,0,0]);
 m.data.combat.alien=spawnVirtualAlien('bilaterus',1);
 assert.deepEqual(m.foodNeeds.map(n=>n.required),[5,0,0,2,1,0,0,0]);
});
test('single-food Feed click drops one even with multiple hungry fish; no inventory or shell charge',()=>{
 const {m,p,next}=fixture();assert.ok(m.purchase(1,'One'));next();assert.ok(m.purchase(1,'Two'));
 const screen=new VirtualTankScreen(resources(),m,()=>{},()=>{}),balance=p.shells;
 screen.requestFeed();assert.equal(m.data.food.length,1);assert.equal(m.data.food[0].diet,'guppy');
 screen.requestFeed();assert.equal(m.data.food.length,2);screen.requestFeed();assert.equal(m.data.food.length,2);
 assert.equal(m.data.fish.length,2);assert.equal(p.shells,balance);assert.ok(!screen.mWidgets.some(w=>w instanceof VirtualFoodSelector));
 assert.doesNotThrow(()=>validateVirtualTank(JSON.parse(JSON.stringify(m.data)),p));
});
test('multiple food selector uses original order, consumes one slot per click, supports close, does not pause tank',()=>{
 const {m}=fixture();m.data.attractor=true;m.data.attractorOn=true;m.data.combat.alien=spawnVirtualAlien('gus',1);
 const res=resources(),screen=new VirtualTankScreen(res,m,()=>{},()=>{}),manager=new WidgetManager(640,480);manager.AddWidget(screen);
 screen.requestFeed();const selector=screen.mWidgets.find(w=>w instanceof VirtualFoodSelector);
 assert.deepEqual(selector.diets,['chicken','pizza','ice-cream']);assert.equal(m.data.food.length,0);
 const click=(x,y)=>{manager.MouseDown(x,y);manager.MouseUp(x,y);};
 const x=300-3*28+25;click(x,92);click(x,92);click(x,92);click(x,92);
 assert.equal(m.data.food.length,3);assert.ok(m.data.food.every(f=>f.diet==='chicken'));
 const gfx=new Graphics(640,480);selector.Draw(gfx);assert.ok(gfx.commands.some(c=>c.image===res.GetImageThrow('IMAGE_PIZZA')));
 const tick=m.data.tick;manager.UpdateFrame();assert.equal(m.data.tick,tick+1);
 click(580,90);assert.ok(!screen.mWidgets.includes(selector));
});
test('Gus exotic foods follow original damage and 20-tick food protection',()=>{
 const {m}=fixture(),d=m.data;
 const hooks={random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}};
 for(const [diet,hp] of [['chicken',25],['pizza',30],['ice-cream',20],['pellet',4]]){
  const a=spawnVirtualAlien('gus',1);Object.assign(a,{x:200,y:180,vx:0,vy:0,age:101});d.combat.alien=a;
  const f={diet,age:19,x:280,y:260};d.food=[f];
  assert.equal(preyReady(f),false);tickVirtualCombat(d,hooks,[]);assert.equal(a.health,100);assert.equal(d.food.length,1);
  f.age=20;assert.equal(preyReady(f),true);tickVirtualCombat(d,hooks,[]);assert.equal(a.health,100-hp);assert.equal(d.food.length,0);
 }
 assert.equal(gusFoodDamage({diet:'pellet'},true),8);
});
test('Alien Attractor draws native offsets, warning pulse, beam and post-spawn transition',()=>{
 const res=resources(),combat=newVirtualCombat(),draw=(shown=true)=>{const g=new Graphics(640,480);drawAlienAttractor(g,res,1,shown,combat);return g.commands.filter(c=>c.kind==='image');};
 assert.equal(draw(false).length,0);
 const coords=c=>[c.image.mFilePath,c.dest.mX,c.dest.mY];
 assert.deepEqual(draw().map(coords),[['IMAGE_AA_BOTTOM',267,320],['IMAGE_AA_TOP1',292,294]]);
 combat.timer=280;assert.deepEqual(draw().map(coords),[['IMAGE_AA_BOTTOM',267,320],['IMAGE_AA_TOP2',292,294],['IMAGE_AA_TOP2',292,294]]);
 combat.timer=35;let c=draw();assert.deepEqual(coords(c.at(-1)),['IMAGE_AA_GLOW',256,270]);assert.equal(c.at(-1).color.mAlpha,191);
 combat.timer=29;c=draw();assert.ok(c.some(c=>c.image.mFilePath==='IMAGE_AA_BEAM'));assert.deepEqual(coords(c.at(-1)),['IMAGE_AA_GLOW',256,270]);
 combat.timer=0;combat.alien=spawnVirtualAlien('sylv',1);combat.alien.age=34;assert.ok(draw().some(c=>c.image.mFilePath==='IMAGE_AA_BEAM'));
 combat.alien.age=35;assert.deepEqual(draw().map(coords),[['IMAGE_AA_BOTTOM',267,320],['IMAGE_AA_TOP1',292,294]]);
});
test('Unleash sound is emitted at 33 remaining ticks, not again at spawn',()=>{
 const {m,sounds}=fixture();m.data.attractor=true;m.data.attractorOn=true;m.data.combat.timer=34;
 m.tick();assert.equal(sounds.filter(s=>s==='UNLEASH').length,1);
 for(let i=0;i<33;i++)m.tick();assert.ok(m.data.combat.alien);assert.equal(sounds.filter(s=>s==='UNLEASH').length,1);
});
test('temporary larvae use source upward velocity and are removed after passing y=64 top-left',()=>{
 const {m}=fixture();
 m.data.food.push({diet:'larva',x:580,y:101,age:100});m.tick();
 assert.equal(m.data.food[0].y,100);m.tick();assert.equal(m.data.food.length,0);
 m.data.food.push({diet:'larva',x:580,y:210,age:0});m.tick();
 assert.deepEqual([m.data.food[0].x,m.data.food[0].y],[566,209]);
});
