// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNativeGuppyRandom,makeNativePetRandom} from '../dist/gameplay/NativeRandom.js';
import {Tank1Model,Food} from '../dist/gameplay/Tank1Model.js';
import {Gus,Sylv} from '../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../dist/gameplay/Bilaterus.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
const make=(seed=2026,order='rtl')=>new Tank1Model(makeNativeGuppyRandom(seed,seed,order),4,[],4);
const fish=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
test('newborn constructor uses six global draws and one Board shadow draw',()=>{
 const m=make(),draws=[];
 for(const stream of ['seed','global'])m.random.native[stream].trace=d=>draws.push([stream,d.site]);
 const f=fish(m,210.75,240.99);
 assert.deepEqual([f.x,f.y,f.nativeGuppyRate],[210,240,0]);
 assert.equal(draws.filter(x=>x[0]==='global').length,6);assert.equal(draws.filter(x=>x[0]==='seed').length,1);
 assert.ok(f.vx===0||f.vx===-.1);
});
test('ordinary guppy state timer consumes only global RNG',()=>{
 const m=make(),f=fish(m);f.hunger=800;f.stateTimer=20;const draws=[];
 for(const stream of ['seed','global'])m.random.native[stream].trace=d=>draws.push([stream,d.site]);
 m.updateFish(f);assert.ok(draws.some(x=>x[0]==='global'&&x[1]==='Fish::Update/stateChance'));
 assert.ok(draws.every(x=>x[0]==='global'));assert.equal(f.stateTimer,0);
});
test('meal floor, single collision, immediate removal, actual growth and hunger fade',()=>{
 const m=make(),f=fish(m,200.8,200.5);f.hunger=101;f.foodNeeded=4;f.foodAte=3;f.specialTimer=0;f.hungerFade=0;
 const a=new Food(220.99,220.9,0,4,0),b=new Food(221,220,0,4,2);m.food.push(a,b);
 m.updateFish(f);
 assert.equal(f.hunger,800);assert.equal(f.size,1);assert.equal(f.growth,9);assert.equal(f.eat,7);
 assert.equal(f.hungerFade,5);assert.equal(f.timesFed,1);assert.deepEqual(m.food,[b]);assert.equal(a.removed,true);
});
test('delayed and picked-up pellets skipped; outer collision retains longer animation on later meal',()=>{
 const m=make(),f=fish(m);f.hunger=200;f.specialTimer=0;
 const a=new Food(245,210,0,4,0),b=new Food(220,220,2,4,0),c=new Food(220,220,0,4,1);b.pickedUp=true;
 m.food.push(a,b,c);m.updateFish(f);
 assert.equal(f.hunger,1000);assert.equal(f.eat,19);assert.deepEqual(m.food,[a,b]);
});
test('Gus and Bilaterus-only suppress feeding; ordinary alien permits feeding without hunger decay',()=>{
 for(const type of ['gus','bil','other']){
  const m=make(),f=fish(m);f.hunger=200;f.specialTimer=0;const pellet=new Food(220,220,0,4,0);m.food.push(pellet);
  m.aliens.push(type==='gus'?new Gus(100,100,1):type==='bil'?new Bilaterus(100,100,1):new Sylv(100,100,1));
  m.updateFish(f);assert.equal(f.hunger,type==='other'?800:200);assert.equal(pellet.removed,type==='other');
 }
});
test('coin drop uses prior displayed position and new coin is updated by live scheduler',()=>{
 const m=make(),f=fish(m,200,200);f.x=200.75;f.y=200.9;f.size=1;f.hunger=800;f.coinTicks=f.coinInterval-1;f.vx=2;f.state=0;f.specialTimer=0;
 m.tick();assert.ok(m.coins.some(c=>c.kind==='silver'&&c.x===205&&c.age===1));assert.equal(f.coinTicks,0);
});
test('native purchase bubble draws including capped constructor behavior',()=>{
 const m=make(17);const f=m.spawn(true);f.bought=54;f.vy=22;f.size=1;f.hunger=800;f.state=0;
 m.nativeRuntime.bubbles=[];const draws=[];
 m.random.native.global.trace=d=>draws.push(d.site);
 m.updateFish(f);assert.equal(f.bought,53);assert.equal(m.nativeRuntime.bubbles.length,2);
 assert.ok(draws.includes('Fish::Update/boughtBubbleChance'));assert.ok(draws.includes('Bubble::Bubble'));
 m.nativeRuntime.bubbles=Array.from({length:30},()=>({...m.nativeRuntime.bubbles[0]}));draws.length=0;
 m.updateFish(f);assert.equal(m.nativeRuntime.bubbles.length,30);assert.ok(!draws.includes('Bubble::Bubble'));
});
test('starvation preserves native deferred update tail without retaining live membership',()=>{
 const m=make(),f=fish(m);f.hunger=1;f.size=1;f.coinTicks=f.coinInterval-1;f.stateTimer=20;
 m.updateFish(f);assert.equal(f.dead,true);assert.equal(f.stateTimer,0);assert.equal(m.deadFish.length,1);assert.equal(m.coins.length,1);
});
test('VXAbs is independent of instantaneous velocity; turn completion preserves native frame math',()=>{
 const m=make(),f=fish(m);f.hunger=800;f.vx=3;f.prevVX=3;f.nativeGuppyRate=0;f.swim=3;f.state=0;f.specialTimer=1;
 m.updateFish(f);assert.equal(f.swim,4);assert.equal(f.frame,2);
});
test('crown threshold and full save round trip in isolated new mode',()=>{
 const m=make(),f=fish(m);f.hunger=200;f.size=2;f.foodNeeded=4;f.foodAte=57;f.specialTimer=0;
 m.food.push(new Food(220,220,0,4,2));m.updateFish(f);assert.equal(f.size,4);
 const s=captureRun(m),b=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.equal(s.rng.algorithm,'native-mt-tank4-guppy-experiment');
 for(let i=0;i<100;i++){m.tick();b.tick();assert.deepEqual(captureRun(m),captureRun(b));}
 const invalid=JSON.parse(JSON.stringify(s));delete invalid.entities.find(e=>e.tag==='Fish').state.nativeGuppyRate;assert.throws(()=>restoreRun(invalid));
 const old=JSON.parse(JSON.stringify(s));old.rng.algorithm='native-mt-tank4-pet-experiment';assert.throws(()=>restoreRun(old));
});
