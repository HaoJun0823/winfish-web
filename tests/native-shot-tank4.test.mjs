// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {makeNativeShotRandom,makeNativeInputRandom} from '../dist/gameplay/NativeRandom.js';
import {spawnNativeShot,tickNativeShot,nativeShotDraw,nativeShotLimit,nativeShotSize,drawNativeShotQueue} from '../dist/gameplay/NativeShot.js';
import {nativeOscarHunt} from '../dist/gameplay/NativeOscar.js';
import {nativeUltraHunt} from '../dist/gameplay/NativeUltra.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Graphics} from '../node_modules/poplib-web/dist/graphics.js';
import {Color} from '../node_modules/poplib-web/dist/math.js';
import {Image} from '../node_modules/poplib-web/dist/image.js';
const make=(pets=[],old=false)=>{const m=new Tank1Model((old?makeNativeInputRandom:makeNativeShotRandom)(101,101),4,pets,4);m.money=200;m.breeders[0].x=510;m.breeders[0].y=110;return m;};
const add=(m,t,x=200,y=200)=>m.spawnUnifiedShot(x,y,t,t===0);
const alien=(m,kind='balrog',x=200,y=200)=>{m.spawnNativeInvader(kind,x,y);const a=m.aliens.at(-1);a.spawn=0;a.health=5000;return a;};
const fish=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const audio=m=>m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name);

test('new mode uses one queue, older input mode retains three arrays',()=>{
 const m=make(),o=make([],true);
 assert.deepEqual(m.nativeShotList,[]);assert.equal(m.nativeOscarShots,undefined);assert.equal(m.nativeGusShots,undefined);
 assert.equal(o.nativeShotList,undefined);assert.deepEqual(o.nativeGusShots,[]);assert.deepEqual(o.nativeOscarShots,[]);
 assert.equal(captureRun(o).state.nativeShotList,undefined);
});
test('constructor exact dimensions, integer coords, laser alpha and RNG gate',()=>{
 const q=[],draw=[],pick=(n,site)=>{draw.push([n,site]);return 101;};
 for(let type=0;type<=8;type++){const s=spawnNativeShot(q,-.5,199.9,type,pick,type===0);assert.deepEqual([s.x,s.y,s.age,s.frame,s.delay,s.alpha],[0,199,0,0,0,type===0?255:151]);}
 assert.deepEqual(Array.from({length:9},(_,i)=>nativeShotSize(i)),[[80,80],[50,30],[80,80],[80,80],[60,60],[80,80],[40,40],[60,60],[40,40]]);
 assert.equal(draw.length,8);
});
test('all types expire at the source threshold and finish final frame after immediate Remove',()=>{
 for(let type=0;type<=8;type++)for(const alpha of type===0?[255]:[150,151]){
  const m=make(),s=add(m,type);s.alpha=alpha;s.age=nativeShotLimit(type);s.frame=(type===0?s.age:Math.floor(s.age/2))-1;
  m.tickUnifiedShot(s);assert.equal(m.nativeShotList.length,0);
  assert.ok(s.age>nativeShotLimit(type));assert.equal(s.frame,(type===0?s.age:Math.floor(s.age/2))-1);
  const final=s.age;m.tickUnifiedShot(s);assert.equal(s.age,final);
 }
});
test('delay, pause, invisible type2, first particle update frame minus one and smoke translation',()=>{
 const m=make(),s=add(m,6),p=add(m,1),invisible=add(m,2);
 s.delay=2;p.alpha=50;m.paused=true;m.tickUnifiedShot(s);assert.equal(s.delay,2);
 m.paused=false;m.tickUnifiedShot(s);m.tickUnifiedShot(s);assert.equal(s.age,0);assert.equal(s.y,200);
 m.tickUnifiedShot(s);assert.deepEqual([s.age,s.y,s.frame],[1,198,-1]);
 assert.equal(nativeShotDraw(p,2).length,1);m.tickUnifiedShot(p);assert.equal(p.frame,-1);assert.deepEqual(nativeShotDraw(p,2),[]);
 assert.deepEqual(nativeShotDraw(invisible,2),[]);
});
test('strict alpha threshold only speeds the correct explosion and missile-smoke types',()=>{
 for(let t=1;t<=8;t++)for(const alpha of [150,151]){
  const s={x:1,y:5,type:t,age:0,frame:0,delay:0,alpha};tickNativeShot(s);
  assert.equal(s.age,alpha>150&&[3,4,5,8].includes(t)?2:1);
  assert.equal(s.y,[6,7].includes(t)?3:5);
 }
});
test('twenty total entries reject particles but allow any number of laser entries',()=>{
 const m=make();for(let i=0;i<19;i++)add(m,1);
 const trace=[];m.random.native.seed.trace=d=>trace.push(d.raw);
 assert.ok(add(m,3));assert.equal(add(m,4),undefined);assert.equal(trace.length,1);
 for(let i=0;i<4;i++)add(m,0);
 assert.equal(m.nativeShotList.length,24);assert.equal(add(m,8),undefined);assert.equal(trace.length,1);
});
test('ordinary attack creates type2 before laser, and actual queue preserves creation order',()=>{
 const m=make();alien(m);add(m,1);assert.ok(m.shoot(240,240));
 assert.deepEqual(m.nativeShotList.map(s=>s.type),[1,2,0]);
 assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[240,240]);
});
test('actual Oscar and Ultra captures append type1 to existing battle and laser objects',()=>{
 const m=make();add(m,3);add(m,0);
 const f=fish(m),o=m.createNativeOscar(200,200);o.hunger=250;o.specialTimer=0;
 assert.ok(nativeOscarHunt(o,m.nativeOscarContext(o)));assert.ok(f.dead);
 assert.deepEqual(m.nativeShotList.slice(0,2).map(s=>s.type),[3,0]);assert.ok(m.nativeShotList.slice(2).every(s=>s.type===1));
 const prey=m.createNativeOscar(240,240);m.oscars.push(prey);
 const u=m.createNativeUltra(200,190);u.hunger=250;u.specialTimer=0;
 const before=m.nativeShotList.length;assert.ok(nativeUltraHunt(u,m.nativeUltraContext(u)));
 assert.ok(m.nativeShotList.length>before);assert.ok(m.nativeShotList.slice(before).every(s=>s.type===1));
});
test('capped Oscar burst consumes coordinate requests but no accepted-shot alpha',()=>{
 const m=make();for(let i=0;i<20;i++)add(m,0);const f=fish(m),o=m.createNativeOscar(200,200);o.hunger=250;o.specialTimer=0;
 const sites=[];m.random.native.seed.trace=d=>sites.push(d.site);
 assert.ok(nativeOscarHunt(o,m.nativeOscarContext(o)));assert.ok(f.dead);assert.equal(m.nativeShotList.length,20);
 assert.ok(sites.some(s=>s==='Oscar::OnFoodAte/shotCount'));assert.ok(sites.some(s=>s==='Oscar::OnFoodAte/shotX'));assert.ok(!sites.includes('Shot::Shot/alpha'));
});
test('actual targeted missile hit, removal and energy reflection share particle queue',()=>{
 const m=make();const q=m.spawnNativeMissile(200,200,m.breeders[0],false);q.shield=0;add(m,0);
 assert.ok(m.shoot(240,240));assert.ok(q.removed);assert.equal(m.missiles.length,0);
 const types=m.nativeShotList.map(s=>s.type);assert.equal(types[0],0);assert.equal(types.at(-2),2);assert.equal(types.at(-1),0);assert.ok(types.slice(1,-2).every(t=>t>=3&&t<=5));
});
test('source live traversal: early producers create shots that update this frame',()=>{
 const m=make();let shot;
 m.updateFish=()=>{if(!shot)shot=add(m,1);};m.tickProjectedWidgets();
 assert.equal(shot.age,1);assert.equal(shot.frame,-1);assert.equal(m.nativeShotSchedule,undefined);
});
test('source live traversal: expired object immediately frees a slot for late coin producer',()=>{
 const m=make(),c=m.createBoardCoin(300,300,'silver');m.coins.push(c);
 const expired=add(m,2);expired.age=29;expired.frame=13;for(let i=0;i<19;i++)add(m,0);
 let late;m.tickBoardCoin=()=>{late=add(m,3);};m.updateFish=()=>{};
 m.tickProjectedWidgets();assert.ok(!m.nativeShotList.includes(expired));assert.ok(late);assert.equal(m.nativeShotList.length,20);
 // The actual source-backed late-coin fixture visits this newly sorted
 // shot during the same frame, exactly once.
 assert.equal(late.age,late.alpha>150?2:1);
});
test('ordinary Amp click generates capped typed explosions, not fake lasers, in source sound order',()=>{
 const m=make([16]),a=m.amp;a.x=200;a.y=200;a.chargeTicks=a.chargeInterval;a.clicks=0;
 for(let i=0;i<3;i++)fish(m,100+i*10,160);
 m.tickCount=10;m.drainEvents();const sites=[];m.random.native.seed.trace=d=>sites.push(d.site);
 for(let i=0;i<3;i++){m.pointerDown(240,240);m.pointerUp();}
 assert.equal(m.fish.length,0);assert.equal(m.deadFish.length,3);assert.equal(m.coins.length,3);assert.equal(m.nativeShotList.length,3);
 assert.ok(m.nativeShotList.every(s=>s.type>=3&&s.type<=5));assert.deepEqual(audio(m),['EEL3','EEL1','DIE']);
 assert.equal(sites.filter(s=>s==='FishTypePet::HandleMouseDown/ampShotType').length,3);
 assert.equal(a.chargeTicks,-20);assert.equal(a.clicks,0);
});
test('Amp still draws type for every victim at cap; fallback buys one guppy if needed',()=>{
 const m=make([16]);m.breeders=[];const a=m.amp;a.x=a.y=200;a.chargeTicks=a.chargeInterval;a.clicks=2;
 fish(m,100,160);for(let i=0;i<20;i++)add(m,0);
 const sites=[];m.random.native.seed.trace=d=>sites.push(d.site);
 assert.ok(m.nativeClickAmp(a,240,240));assert.equal(m.nativeShotList.length,20);assert.equal(m.fish.length,1);assert.ok(m.fish[0].bought>=45);
 assert.equal(sites.filter(s=>s==='FishTypePet::HandleMouseDown/ampShotType').length,1);assert.ok(!sites.includes('Shot::Shot/alpha'));
});
test('laser rendering uses three correctly coloured layers for all weapon levels',()=>{
 const s={x:200,y:200,type:0,age:0,frame:0,delay:0,alpha:255};
 const cores=[[255,255,255],[255,255,255],[255,255,100],[255,255,255],[255,255,0],[255,255,100],[255,255,255],[255,255,255],[100,255,255],[180,225,70],[0,255,0]];
 for(let w=2;w<=12;w++){
  const d=nativeShotDraw(s,w);assert.equal(d.length,3);assert.deepEqual(d.map(x=>x.additive),[false,true,true]);assert.equal(d[0].rgba[3],100);
  assert.deepEqual(d[2].rgba,[...cores[w-2],255]);assert.equal(d[2].row,w>=10?5:w>6?3:1);
 }
});
test('actual PopLib Graphics queue draw produces ordered colour/alpha/blend commands and restores state',()=>{
 const m=make(),laser=add(m,0),boom=add(m,3),hidden=add(m,2),chomp=add(m,1);
 boom.alpha=151;chomp.alpha=100;
 const assets=new Map(),im=name=>{if(!assets.has(name)){const i=new Image(name==='LASERS'?1200:800,name==='LASERS'?480:80);i.mNumCols=name==='LASERS'?15:10;i.mNumRows=name==='LASERS'?6:1;assets.set(name,i);}return assets.get(name);};
 const g=new Graphics(640,480);g.SetColor(new Color(9,8,7,6));g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(false);
 drawNativeShotQueue(g,m.nativeShotList,12,im,rgba=>new Color(...rgba),Graphics.DRAWMODE_NORMAL,Graphics.DRAWMODE_ADDITIVE);
 assert.equal(g.commands.length,5);
 assert.deepEqual(g.commands.map(c=>[c.color.mRed,c.color.mGreen,c.color.mBlue,c.color.mAlpha,c.mode]),[[235,0,215,100,0],[235,0,215,255,1],[0,255,0,255,1],[255,255,255,151,1],[255,255,255,100,0]]);
 assert.deepEqual(g.commands.map(c=>c.image),[im('LASERS'),im('LASERS'),im('LASERS'),im('EXPLOSION'),im('CHOMP')]);
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_ADDITIVE);assert.equal(g.GetColorizeImages(),false);assert.equal(g.GetColor().mAlpha,6);
});
test('snapshot keeps mixed insertion order and rejects malformed or duplicated particle storage',()=>{
 const m=make();for(const t of [3,0,1,2,8,7])add(m,t);m.tick();const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(r.nativeShotList,m.nativeShotList);assert.deepEqual(captureRun(r),s);
 for(let i=0;i<45;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 for(const alter of [x=>delete x.state.nativeShotList,x=>x.state.nativeShotList[0].type=9,x=>x.state.nativeShotList[0].frame=99,x=>x.state.nativeShotList[0].delay=-1,x=>x.state.nativeShotList[0].alpha=0,x=>x.state.nativeGusShots=[],x=>x.state.nativeOscarShots=[],x=>x.state.shots.push({x:0,y:0,age:0,hit:true}),x=>x.rng.algorithm='native-mt-tank4-input-experiment']){
  const b=JSON.parse(JSON.stringify(s));alter(b);assert.throws(()=>restoreRun(b));
 }
});
test('new unified snapshot accepts more than twenty laser entries without imposing particle cap on saves',()=>{
 const m=make();for(let i=0;i<24;i++)add(m,0);assert.equal(add(m,1),undefined);
 const r=restoreRun(captureRun(m));assert.equal(r.nativeShotList.length,24);assert.deepEqual(captureRun(r),captureRun(m));
});
