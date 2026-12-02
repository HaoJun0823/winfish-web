import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image,Color} from 'poplib-web';
import {Tank1Model,makeRunRandom,captureRun,restoreRun,Sylv,Destructor,Ulysees,Psychosquid,Bilaterus,spawnVirtualAlien,newProfile,VirtualTankModel} from '../dist/index.js';
import {alienLaserDamage,applyAlienHitImpulse} from '../dist/gameplay/AlienMotion.js';
import {blipHungerVisible,blipHungerPosition,targetMarker,invasionPreviews} from '../dist/gameplay/CombatIndicators.js';
import {drawTargetMarker,drawBlipHunger,drawAlienHealthBar} from '../dist/screens/CombatIndicatorDrawing.js';
import {drawAlienSprite} from '../dist/screens/AlienSpriteDrawing.js';
import {drawVirtualAlien} from '../dist/screens/VirtualAlienDrawing.js';
import {virtualShot} from '../dist/gameplay/VirtualCombat.js';
const model=(mode='adventure',pets=[13],tank=3)=>new Tank1Model(makeRunRandom(2026),tank===5?1:5,pets,tank,0,false,Array.from({length:24},(_,i)=>i),3,mode);
const sizes={CROSSHAIR:[400,80,5,1],MISCITEMS:[216,72,3,1],HEALTHBAR:[120,8,1,1],HEALTHBARTUBE:[120,8,1,1],SYLV:[1600,320,10,2],GUS:[1600,480,10,3],MINISYLV:[800,160,10,2],PSYCHOSQUID:[1600,800,10,5],DESTRUCTOR:[1600,320,10,2]};
const images=new Map(),res={GetImageThrow(id){if(!images.has(id)){const [w,h,c,r]=sizes[id.slice(6)],im=new Image(w,h);im.mNumCols=c;im.mNumRows=r;images.set(id,im);}return images.get(id);}};
test('Laser damage keeps independent mode weapon levels, ground armor, two-head damage and boss healing exceptions',()=>{
 for(const w of [2,4,8,10,12]){
  assert.equal(alienLaserDamage('sylv',w),3*w);
  assert.equal(alienLaserDamage('balrog',w),3*w);
  for(const k of ['destructor','ulysees','bilaterus'])assert.equal(alienLaserDamage(k,w),2*w+2);
  assert.equal(alienLaserDamage('gus',w),0);
  assert.equal(alienLaserDamage('gus',w,false,true),3*w);
  assert.equal(alienLaserDamage('psychosquid',w,true),-3*w);
  assert.equal(alienLaserDamage('psychosquid',w,true,true),0);
 }
 for(const a of [new Sylv(200,180,1,true),new Destructor(200,1),new Ulysees(200,1),new Bilaterus(200,180,1)]){
  a.spawn=0;const hp=a.health;
  const half=a instanceof Bilaterus?40:80;
  assert.ok(a.shot(a.x+half,a.y+half,4));assert.equal(hp-a.health,a instanceof Sylv&&!(a instanceof Destructor)&&!(a instanceof Bilaterus)?12:10);
 }
});
test('Psychosquid Adventure adapter preserves old impulse and speed, while virtual mode retains its native special impulse',()=>{
 const a=new Psychosquid(200,180,1,()=>0);a.health=105;
 assert.ok(a.shot(220,200,4));assert.equal(a.health,93);assert.equal(a.speedMod,2);assert.equal(a.vx,1.25);
 const p={...newProfile('NativeVT'),shells:900000};
 const m=new VirtualTankModel(p,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 const b=m.data.combat.alien=spawnVirtualAlien('psychosquid',1);b.x=200;b.y=180;b.health=115;b.age=200;
 virtualShot(m.data,220,200,{random:()=>.5,sound:()=>{},reward:()=>{},changed:()=>{}});
 assert.equal(b.health,91);assert.equal(b.motion.speed,.5);assert.equal(b.vx,1.75);
 a.hitFlash=0;const hp=a.health;assert.ok(a.bossShot(a.x+80,a.y+80,10));assert.equal(a.health,hp);
});
test('Shared hit impulse preserves central no-push zone and ground launch suppression',()=>{
 const a={vx:1,vy:2};applyAlienHitImpulse(a,'swimmer',1.6,80,80);assert.deepEqual(a,{vx:1,vy:2});
 applyAlienHitImpulse(a,'ground',3.5,20,20,true);assert.deepEqual(a,{vx:1,vy:2});
 applyAlienHitImpulse(a,'ground',3.5,20,20);assert.deepEqual(a,{vx:10.5,vy:2});
});
test('Blip hunger threshold is 500 for Starcatcher, 900 only for Guppycruncher, and honors daily feeding',()=>{
 assert.equal(blipHungerVisible('penta',500,0,true),false);
 assert.equal(blipHungerVisible('penta',499,0,true),true);
 assert.equal(blipHungerVisible('grubber',899,0,true),true);
 assert.equal(blipHungerVisible('grubber',900,0,true),false);
 assert.equal(blipHungerVisible('guppy',100,3,true),false);
 assert.equal(blipHungerVisible('guppy',100,3,true,true),true);
 assert.equal(blipHungerVisible('guppy',100,0,false,true),false);
});
test('Every fish uses native hunger marker offsets in its own coordinate space',()=>{
 for(const [kind,dx,dy] of [['guppy',0,-5],['oscar',0,-10],['penta',0,-10],['grubber',0,0],['gekko',0,0],['ultra',40,0],['breeder',0,0],['bi',0,-10],['ball',0,-5],['sylvester',-10,-15]])
  assert.deepEqual(blipHungerPosition(kind,200,150),{x:200+dx,y:150+dy},kind);
});
test('Target marker is additive, centered, uses five four-tick cels, and restores drawing state',()=>{
 assert.deepEqual(targetMarker(200,150,80,0),{x:200,y:150,frame:0});
 assert.deepEqual(targetMarker(200,150,160,19),{x:240,y:190,frame:4});
 assert.equal(targetMarker(200,150,80,20).frame,0);
 const g=new Graphics(640,480);g.SetColorizeImages(true);g.SetColor(new Color(0xff9900));
 drawTargetMarker(g,res,200,150,160,8,2);
 const c=g.commands[0];assert.equal(c.src.mX,320);assert.equal(c.dest.mX,240);assert.equal(c.dest.mY,190);assert.equal(c.mode,Graphics.DRAWMODE_ADDITIVE);
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);assert.equal(g.GetColorizeImages(),true);
});
test('Paired invasion previews follow actual saved spawn points, ground positions and second marker phase',()=>{
 assert.deepEqual(invasionPreviews('destructor-ulysees',200,150,400,180),[{kind:'destructor',x:200,y:280,phase:0},{kind:'ulysees',x:400,y:280,phase:2}]);
 assert.deepEqual(invasionPreviews('balrog-bilaterus',200,150,400,180)[1],{kind:'bilaterus',x:400,y:180,phase:2});
 assert.equal(invasionPreviews('sylv',200,150,400,180,true).length,2);
 assert.equal(invasionPreviews('none',0,0,0,0).length,0);
});
test('Adventure, challenge and time trial show Blip warning only in final 225 ticks and emit sonar once on crossing',()=>{
 for(const mode of ['adventure','challenge','time-trial']){
  const m=model(mode);m.tickCount=400;m.blip.revealed=true;m.alienTimer=226;m.nextInvader='ulysees';m.alienSpawnX=200;m.alienSpawnY=150;
  m.drainEvents();assert.deepEqual(m.blipInvasionPreviews,[]);
  m.tick();assert.equal(m.alienTimer,225);assert.deepEqual(m.blipInvasionPreviews,[{x:200,y:280,kind:'ulysees',phase:0}]);
  assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='SONAR').length,1);
  m.tick();assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='SONAR').length,0);
  const snap=captureRun(m),copy=restoreRun(snap);assert.deepEqual(copy.blipInvasionPreviews,m.blipInvasionPreviews);
  assert.deepEqual(captureRun(copy),snap);
 }
 const no=model('adventure',[]);no.alienTimer=225;assert.deepEqual(no.blipInvasionPreviews,[]);
 const boss=model('adventure',[13],5);boss.alienTimer=225;assert.deepEqual(boss.blipInvasionPreviews,[]);
});
test('Blip sonar for menu reveal only plays if a valid slot was newly unlocked',()=>{
 const m=model();m.tickCount=200;
 const keys=['guppyUnlocked','breederUnlocked','foodQualityUnlocked','foodQuantityUnlocked','oscarUnlocked','potionUnlocked','pentaUnlocked','grubberUnlocked','gekkoUnlocked','ultraUnlocked','weaponUnlocked','eggUnlocked'];
 for(const [id,key] of keys.entries())m[key]=id in m.config.slotX;
 m.drainEvents();m.tick();assert.equal(m.blip.revealed,true);
 assert.equal(m.drainEvents().filter(e=>e.kind==='sound'&&e.name==='SONAR').length,0);
});
test('Shared sprite hides health tube during emergence, avoids Gus white flash, and clamps full overhealed bar',()=>{
 for(const age of [0,5,6,10,15]){
  const a=spawnVirtualAlien('sylv',1);a.age=age;
  const g=new Graphics(640,480);drawVirtualAlien(g,res,a,true);
  const bar=g.commands.filter(c=>c.kind==='image'&&c.image===res.GetImageThrow('IMAGE_HEALTHBARTUBE'));
  assert.equal(bar.length,age>=15?1:0);
  if(age===10)assert.equal(g.commands[0].dest.mWidth,80);
  if(age<6)assert.equal(g.commands.length,0);
 }
 const g=new Graphics(640,480);
 const pose={art:'GUS',x:200,y:150,size:160,row:2,frame:9,mirror:true,spawn:0,hit:10,gusFoodHit:true};
 assert.equal(drawAlienSprite(g,res,pose),true);assert.equal(g.commands.length,1);assert.equal(g.commands[0].src.mY,320);
 drawAlienHealthBar(g,res,200,150,160,500,260);assert.equal(g.commands.at(-2).src.mWidth,120);
});
test('Blip marker helper respects completed daily care and the always-show override',()=>{
 const g=new Graphics(640,480);drawBlipHunger(g,res,'ultra',200,150,100,3,true,false);assert.equal(g.commands.length,0);
 drawBlipHunger(g,res,'ultra',200,150,100,3,true,true);
 assert.equal(g.commands[0].src.mX,144);assert.equal(g.commands[0].dest.mX,240);assert.equal(g.commands[0].dest.mY,150);
});
