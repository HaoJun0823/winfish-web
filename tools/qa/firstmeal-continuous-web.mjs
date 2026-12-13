// SPDX-License-Identifier: AGPL-3.0-only
// Record the isolated Breeder/Food random deliveries of actual historical
// Web runs. C++ gets constructor inputs, external clicks and bounded RNG
// values, NEVER a per-tick creature or Food state as replay input.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {createBreederState} from '../../dist/gameplay/BreederKernel.js';
const fields={mXD:'x',mYD:'y',mVX:'vx',mVY:'vy',mPrevVX:'prevVX',mSpeedMod:'speedMod',
 mXDirection:'direction',mHunger:'hunger',m0x1a4:'foodAte',m0x1a8:'foodNeeded',m0x1b8:'stateTimer',
 m0x1d0:'birthTicks',m0x1d4:'birthInterval',mMovementState:'state',mSize:'size',
 mSpecialMovementStateChangeTimer:'specialTimer',mVXAbs:'swimSpeed',mSwimAnimationTimer:'swim',
 mAnimationIndex:'frame',mTurnAnimationTimer:'turn',mEatingAnimationTimer:'eat',mGrowthAnimationTimer:'growth',
 mBoughtTimer:'bought',mSpeedySpeedState:'speedyTimer'};
function state(f){
 const s={...createBreederState(),mX:Math.trunc(f.x),mY:Math.trunc(f.y),mWidth:80,mHeight:80,
 mXMin:10,mXMax:540,mYMin:95,mYMax:370,mMouseVisible:1,mHungerAnimationTimer:f.hungerFade,mHungerShown:+f.hungerWasVisible};
 for(const [k,v] of Object.entries(fields))s[k]=f[v];return s;
}
const [plans,out]=process.argv.slice(2);assert.ok(plans&&out);
const data=JSON.parse(readFileSync(plans)),runs=[];
assert.equal(data.schema,1);assert.ok(data.cases.length>0);
for(const c of data.cases){
 assert.equal(c.level,3);assert.deepEqual(c.pets,[3,13,16]);assert.ok(c.limit<=408);
 let raw=c.seed>>>0,draws=0;
 const rng=()=>{raw=(Math.imul(raw,1664525)+1013904223)>>>0;draws++;return raw/4294967296;};
 const origRand=Tank1Model.prototype.rand,ctor=[];
 Tank1Model.prototype.rand=function(n){const v=origRand.call(this,n);ctor.push([n,v]);return v;};
 let m;try{m=new Tank1Model(rng,3,c.pets,4);}finally{Tank1Model.prototype.rand=origRand;}
 const f=m.breeders[0],initialTape=ctor.slice(-6);
 assert.deepEqual(initialTape.map(x=>x[0]),[2,3,200,2,10,400]);
 assert.deepEqual(ctor.slice(-8,-6).map(x=>x[0]),[520,265]);
 assert.deepEqual([f.x,f.y],[ctor.at(-8)[1]+20,ctor.at(-7)[1]+105]);
 assert.equal(f.foodAte,2);
 const ids=new WeakMap();let nextId=1;
 const id=o=>{if(!ids.has(o))ids.set(o,nextId++);return ids.get(o);};
 const snapshot=()=>({state:state(f),money:m.money,dead:+f.dead,meals:f.timesFed,
  food:m.food.filter(q=>!q.removed).map(q=>({id:id(q),x:q.x,y:q.y,delay:q.delay,frameDelay:q.frameDelay,
   type:q.type,age:q.age%(q.frameDelay*10),fade:q.fade,ix:Math.trunc(q.x),iy:Math.trunc(q.y)}))});
 const phases=[],initial={x:f.x,y:f.y,money:m.money,foodLimit:m.foodLimit,foodType:m.foodType,
  tape:initialTape,externalConstructorDraws:ctor.slice(0,-6),expected:snapshot()};
 let ordinal=0;
 function observe(fn){
  const tape=[];m.rand=function(n){const v=origRand.call(this,n);tape.push([n,v]);return v;};
  try{return {value:fn(),tape};}finally{delete m.rand;}
 }
 // Only the Breeder update's actual random deliveries are replayed in
 // C++; pet/ambient/Board random effects outside this scope are not
 // replayed or claimed to be the original MT algorithm.
 const update=m.updateFish;
 let captured=null;
 m.updateFish=function(fish){
  assert.equal(fish,f,'unexpected extra fish outside prefix scope');
  assert.equal(captured,null,'duplicate Breeder update');
  captured=observe(()=>update.call(this,fish)).tape;
 };
 for(let tick=0;tick<c.limit;tick++){
  assert.equal(m.tickCount,tick);assert.ok(!m.alien&&!m.missiles.length&&!m.fish.length&&!f.dead&&f.size===0);
  while(ordinal<c.actions.length&&c.actions[ordinal].tick===tick){
   const a=c.actions[ordinal++];assert.equal(Math.trunc(a.x),a.x);assert.equal(Math.trunc(a.y),a.y);
   const r=observe(()=>m.dropFood(a.x,a.y));
   phases.push({kind:'input',tick,x:a.x,y:a.y,tape:r.tape,accepted:r.value,expected:snapshot()});
  }
  captured=null;m.tick();assert.ok(captured,'missing Breeder delivery');
  phases.push({kind:'update',tick:tick+1,tape:captured,expected:snapshot()});
  if(f.dead){assert.equal(tick+1,c.limit,'unexpected early death');break;}
  assert.ok(!m.fish.length&&!m.aliens.length&&f.size===0,'unsupported birth, growth, or invasion');
 }
 assert.equal(ordinal,c.actions.length);assert.equal(m.tickCount,c.limit);
 runs.push({case:c.id,seed:c.seed,initial,phases,externalRandomDraws:draws-initialTape.length-phases.reduce((sum,p)=>sum+p.tape.length,0),
  firstMeal:phases.find(p=>p.expected.meals>0)?.tick??null,death:phases.find(p=>p.expected.dead)?.tick??null});
}
writeFileSync(out,JSON.stringify({scope:'Actual historical Web single-Breeder prefix, externally captured bounded RNG deliveries',runs},null,2)+'\n',{flag:'wx'});
