// SPDX-License-Identifier: AGPL-3.0-only
// Headless comparison through the real Breeder constructor and Tank1Model
// methods. This is not a whole-Board native comparison.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Tank1Model,Breeder,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeRunRandom} from '../../dist/gameplay/RunSnapshot.js';
import {Gus,Sylv} from '../../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
import {Gumbo} from '../../dist/gameplay/Tank1Pets.js';
const dir=process.argv[2];if(!dir)throw Error('Usage: node tools/qa/breeder-board-projection.mjs <native-run>');
const read=n=>fs.readFileSync(path.join(dir,n));
const digest=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(read('report.json'));
if(!report.referencePinned||report.status!=='native-generated')throw Error('Pinned native run required');
const inBytes=read('inputs.jsonl'),outBytes=read('native.jsonl');
if(digest(inBytes)!==report.inputsSha256||digest(outBytes)!==report.nativeSha256)throw Error('Native evidence hash mismatch');
const lines=b=>b.toString().trim().split(/\r?\n/).map(JSON.parse);
const inputs=lines(inBytes),expected=lines(outBytes);
if(inputs.length!==report.caseCount||expected.length!==inputs.length)throw Error('Incomplete native run');
const fields={
 mXD:'x',mYD:'y',mVX:'vx',mVY:'vy',mPrevVX:'prevVX',mSpeedMod:'speedMod',
 mXDirection:'direction',mHunger:'hunger',m0x1a4:'foodAte',m0x1a8:'foodNeeded',
 m0x1b8:'stateTimer',m0x1d0:'birthTicks',m0x1d4:'birthInterval',
 mMovementState:'state',mSize:'size',mSpecialMovementStateChangeTimer:'specialTimer',
 mVXAbs:'swimSpeed',mSwimAnimationTimer:'swim',mAnimationIndex:'frame',
 mTurnAnimationTimer:'turn',mEatingAnimationTimer:'eat',mGrowthAnimationTimer:'growth',
 mBoughtTimer:'bought',mSpeedySpeedState:'speedyTimer'
};
const ctorFields=Object.keys(fields);
const motionFields=ctorFields.filter(k=>k!=='m0x1d0'); // Birth is real in Board, stubbed in oracle.
const huntFields=['mXD','mYD','mVX','mVY','mVXAbs','mSpecialMovementStateChangeTimer','mEatingAnimationTimer'];
const counts=Object.create(null),excluded=Object.create(null),first=[];
const eq=(a,b)=>typeof a==='number'&&typeof b==='number'?Math.abs(a-b)<=1e-9:JSON.stringify(a)===JSON.stringify(b);
function fixture(input) {
 const m=new Tank1Model(makeRunRandom(17),3,[],4),f=new Breeder(input.state.mXD,input.state.mYD,()=>0),s=input.state,w=input.world;
 for(const [k,v] of Object.entries(fields))f[v]=s[k];
 m.breeders=[f];m.fish=[];m.aliens=[];m.gumbo=null;
 if(w.alien)m.aliens.push(w.alien===1?new Gus(200,180,true,false):new Sylv(200,180,true,false));
 if(w.bilaterus)m.aliens.push(new Bilaterus(200,180,true));
 if(w.gumbo){m.gumbo=new Gumbo(w.gumboX,w.gumboY);m.gumbo.battle=true;}
 const food=input.food.map(p=>{const f=new Food(p.x,p.y,p.cantEatTimer,3);f.snot=p.exoticType===2;return f;});
 m.food=[...food];
 let n=0;m.rand=bound=>{if(n>=input.seed.length)throw Error('Board RNG tape exhausted');return input.seed[n++]%bound;};
 return {m,f,food,consumed:()=>n};
}
for(let i=0;i<inputs.length;i++){
 const c=inputs[i],e=expected[i],s=c.state,w=c.world;
 if(c.id!==e.id||c.family!==e.family)throw Error('Native row identity mismatch');
 let kind=null,actual={},want={},f;
 // Compare the ordinary production constructor; virtual and sized
 // constructors are tested by the isolated compiled kernel separately.
 if(c.family==='init'&&w.mode===0){
   kind='constructor';let n=0;
   f=new Breeder(w.initX,w.initY,bound=>c.seed[n++]%bound);
   for(const k of ctorFields){actual[k]=f[fields[k]];want[k]=e.state[k];}
   actual.seedCalls=n;want.seedCalls=e.seedCalls;
 }else if(c.family==='motion'&&w.mode===0&&w.board&&!w.pause&&!w.special&&!c.food.length&&
    !s.mSpeedy&&s.mYMax===370&&s.mXMin===10&&s.mXMax===540&&s.mYMin===95&&
    s.mHunger>0&&s.m0x1d0+1<s.m0x1d4){
   kind='motion';const a=fixture(c);f=a.f;
   // The oracle's counters and hunger decrement are no-ops. Supply the
   // pre-Board value so the real update reaches the same input stage.
   if(!w.alien&&!w.bilaterus)f.hunger++;
   if(f.speedyTimer>0)f.speedyTimer++;
   a.m.updateFish(f);
   for(const k of motionFields){actual[k]=f[fields[k]];want[k]=e.state[k];}
   actual.seedCalls=a.consumed();want.seedCalls=e.seedCalls;
 }else if(c.family==='hunt'&&s.mHunger<500&&!s.mExoticDietFoodType){
   kind='hunt';const a=fixture(c);f=a.f;
   actual.return=+a.m.chase(f);want.return=e.return;
   for(const k of huntFields){actual[k]=f[fields[k]];want[k]=e.state[k];}
   actual.meals=f.timesFed;want.meals=e.events.filter(x=>x[0]==='meal').length;
   actual.remainingFood=a.m.food.filter(p=>!p.removed).map(p=>c.food[a.food.indexOf(p)].id);
   want.remainingFood=e.remainingFood;
   // The real meal changes hunger/food progress and clears Speedy.
   // Compare the Speedy selection state when no meal took place.
   if(want.meals===0){actual.mSpeedySpeedState=f.speedyTimer;want.mSpeedySpeedState=e.state.mSpeedySpeedState;}
 }
 if(kind===null){excluded[c.family]=(excluded[c.family]||0)+1;continue;}
 const group=counts[kind]??={total:0,matched:0,different:0};group.total++;
 const bad=Object.keys(want).filter(k=>!eq(actual[k],want[k]));
 if(bad.length){group.different++;if(first.length<20)first.push({id:c.id,family:kind,fields:bad.map(k=>({field:k,native:want[k],board:actual[k]})),input:c});}
 else group.matched++;
}
const different=Object.values(counts).reduce((n,x)=>n+x.different,0);
if(Object.values(counts).reduce((n,x)=>n+x.total,0)+Object.values(excluded).reduce((n,x)=>n+x,0)!==inputs.length)throw Error('Projection accounting mismatch');
console.log(JSON.stringify({status:different?'different':'matched-projection',scope:'real ordinary constructor, no-food Board motion and hungry pursuit; projected fields; no-op native meal side effects excluded',
 counts,excluded,different,firstDifferences:first},null,2));
process.exitCode=different?1:0;
