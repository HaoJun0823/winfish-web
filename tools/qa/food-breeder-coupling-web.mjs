// SPDX-License-Identifier: AGPL-3.0-only
// Instrument the UNCHANGED first-meal driver and real production methods.
// Only pre-invasion, single immature breeder, no launched food. Native RNG
// is not claimed: bounded draws actually consumed by Web are replayed.
import {Tank1Model,Breeder,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeRunRandom} from '../../dist/gameplay/RunSnapshot.js';
import {createBreederState} from '../../dist/gameplay/BreederKernel.js';
import {traceFirstMeal} from '../trace-breeder-first-meal.mjs';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const repo=fileURLToPath(new URL('../..',import.meta.url));
const fields={mXD:'x',mYD:'y',mVX:'vx',mVY:'vy',mPrevVX:'prevVX',mSpeedMod:'speedMod',
 mXDirection:'direction',mHunger:'hunger',m0x1a4:'foodAte',m0x1a8:'foodNeeded',
 m0x1b8:'stateTimer',m0x1d0:'birthTicks',m0x1d4:'birthInterval',mMovementState:'state',
 mSize:'size',mSpecialMovementStateChangeTimer:'specialTimer',mVXAbs:'swimSpeed',
 mSwimAnimationTimer:'swim',mAnimationIndex:'frame',mTurnAnimationTimer:'turn',
 mEatingAnimationTimer:'eat',mGrowthAnimationTimer:'growth',mBoughtTimer:'bought',mSpeedySpeedState:'speedyTimer'};
function state(f){
 const s={...createBreederState(),mX:Math.trunc(f.x),mY:Math.trunc(f.y),mWidth:80,mHeight:80,
 mXMin:10,mXMax:540,mYMin:95,mYMax:370,mMouseVisible:1,mHungerAnimationTimer:f.hungerFade,mHungerShown:+f.hungerWasVisible};
 for(const [k,v] of Object.entries(fields))s[k]=f[v];return s;
}
function pellet(p,id){return {id,x:p.x,y:p.y,delay:p.delay,frameDelay:p.frameDelay,type:p.type,
 age:p.age%(p.frameDelay*10),fade:p.fade,snot:+p.snot,picked:+p.pickedUp,rise:+p.bounceRise,removed:+p.removed,frame:p.frame};}
const rows=[],summaries=[];
const output=(family,metadata,input,expected)=>rows.push({id:rows.length,family,metadata,input,expected});
const P=Tank1Model.prototype,originalTick=P.tick,originalBreeder=P.updateBreeder;
let run=null,record=null;
P.updateBreeder=function(f){
 if(!record||record.f!==f)return originalBreeder.call(this,f);
 const rand=this.rand;
 this.rand=(n)=>{const v=rand.call(this,n);record.tape.push(v);return v;};
 try{record.updated=true;return originalBreeder.call(this,f);}finally{delete this.rand;}
};
P.tick=function(){
 const b=this.breeders[0];
 if(!run||!b||this.breeders.length!==1||b.size!==0||b.timesFed||this.fish.length||this.alien||this.missiles.length||b.hunger<=1)
  return originalTick.call(this);
 const refs=[...this.food];
 if(refs.some(p=>p.snot||p.pickedUp||p.vx!==0||p.type!==0||p.removed))throw Error('Unsupported coupled food');
 const r={f:b,tape:[],updated:false},initial=state(b),foods=refs.map(pellet),before=b.timesFed;
 record=r;
 try{originalTick.call(this);}finally{record=null;}
 if(!r.updated||this.alien||b.dead){run.skipped++;return;}
 if(this.food.some(p=>!refs.includes(p)))throw Error('Unexpected food creation during coupled tick');
 output('coupled',{seed:run.seed,policy:run.policy,tick:this.tickCount},
  {state:initial,food:foods,tape:r.tape},
  {state:state(b),food:this.food.map(p=>pellet(p,refs.indexOf(p))),meals:b.timesFed-before,rngCalls:r.tape.length});
 run.count++;
};
try{
 for(const seed of [17,101,2026,65537])for(const policy of ['legacy','above']){
  run={seed,policy,count:0,skipped:0};const t=await traceFirstMeal(repo,408,{seed,feedingPolicy:policy});
  summaries.push({...run,firstMealTick:t.firstMealTick,lastTick:t.lastTick,survivingBreeders:t.survivingBreeders});
 }
}finally{P.tick=originalTick;P.updateBreeder=originalBreeder;run=null;}
// Isolated actual OnFoodAte adapter: test all qualities, growth and caps.
for(const h of [1,199,299,300,301,499,800,1000])for(const quality of [0,1,2])for(const size of [0,1,2])for(const growth of [false,true]){
 const m=new Tank1Model(makeRunRandom(17),3,[],4),b=new Breeder(200,150,()=>0);
 Object.assign(b,{size,hunger:h,foodAte:growth?3:0,foodNeeded:4,hungerFade:0,hungerWasVisible:h<=300,speedyTimer:100,birthTicks:5});
 const p=new Food(220,170,0,3,quality),initial=state(b),tape=[];
 m.rand=n=>{const v=137%n;tape.push(v);return v;};m.ate(b,p);
 output('meal',{h,quality,size,growth},{state:initial,food:[pellet(p,0)],tape},
  {state:state(b),meals:b.timesFed,rngCalls:tape.length,breederUnlocked:+m.breederUnlocked});
}
// Actual Food.tick, replay existing lifecycle vectors without UI dependencies.
const foodRows=JSON.parse(readFileSync(0,'utf8'));
for(const [x,y,delay,frameDelay,type,age,fade,snot,pick,rise] of foodRows){
 const f=new Food(x,y,delay,frameDelay,type);Object.assign(f,{age,fade,snot:!!snot,pickedUp:!!pick,bounced:!!rise,bounceRise:!!rise});
 const before=pellet(f,0),e=f.tick();
 output('food',{}, {food:[before],tape:Array(20).fill(0)}, {food:[pellet(f,0)],explosion:+(e==='potion-explosion'),shells:+(f.snot&&f.pickedUp&&f.removed)});
}
console.log(JSON.stringify({rows,summaries}));
