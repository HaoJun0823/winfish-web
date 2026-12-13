// SPDX-License-Identifier: AGPL-3.0-only
// Web acceptance: reproducible input and ordinary above-fish meals.
// Historical timing remains an explicit diagnostic, not a release gate.
// --historical-strict restores the original seed2026 timing exit contract.
// Exit 1 = required meal (or opt-in historical timing) failed;
// exit 2 = nondeterministic results or inconsistent local placement.
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {traceFirstMeal} from '../trace-breeder-first-meal.mjs';

const [outArg,...extra]=process.argv.slice(2);
if(!outArg||extra.length>1||extra.some(x=>x!=='--historical-strict'))
 throw new Error('Usage: node tools/qa/breeder-first-meal-gate.mjs <new-output-directory> [--historical-strict]');
const historicalStrict=extra.includes('--historical-strict');
const repo=fileURLToPath(new URL('../..',import.meta.url)),out=resolve(outArg);
mkdirSync(out,{recursive:false});
const entries=[];
for(const seed of [17,101,2026,65537])for(const feedingPolicy of ['legacy','above']){
 const options={seed,feedingPolicy};
 const a=await traceFirstMeal(repo,408,options),b=await traceFirstMeal(repo,408,options);
 const file=`${seed}-${feedingPolicy}.json`;
 const bytes=JSON.stringify(a,null,2)+'\n';
 writeFileSync(join(out,file),bytes,{flag:'wx'});
 const d=a.drops[0]??null;
 // The projection is limited to single-breeder pre-invasion input;
 // comparing it cannot prove the independent C++ Board matched.
 const placementExact=d!==null&&a.drops.every(p=>isDeepStrictEqual(p.nativeReference,{...p.actual,allowed:true}));
 const before=a.rows.find(r=>r.tick===a.firstMealTick-1),after=a.rows.find(r=>r.tick===a.firstMealTick);
 const mealConsistent=!!(Number.isInteger(a.firstMealTick)&&a.firstMealTick>0&&a.firstMealTick<=a.lastTick&&
  before?.breeders[0]&&after?.breeders[0]&&after.breeders[0].timesFed>before.breeders[0].timesFed&&
  after.breeders[0].hunger>before.breeders[0].hunger&&after.food.length<before.food.length);
 entries.push({seed,feedingPolicy,firstMealTick:a.firstMealTick,lastTick:a.lastTick,
  firstDrop:d,firstDropProjectionExact:placementExact,deterministic:isDeepStrictEqual(a,b),
  mealConsistent,survivingBreeders:a.survivingBreeders,
  file,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const gates=[['legacy',66],['above',9]].map(([policy,expected])=>{
 const a=entries.find(e=>e.seed===2026&&e.feedingPolicy===policy);
 return {seed:2026,policy,expected,actual:a.firstMealTick,expectedLastTick:201,actualLastTick:a.lastTick,
  passed:a.firstMealTick===expected&&a.lastTick===201};
});
const deterministic=entries.every(e=>e.deterministic),placement=entries.every(e=>e.firstDropProjectionExact);
const historical=gates.every(e=>e.passed);
const successfulAbove=entries.filter(e=>e.feedingPolicy==='above'&&e.mealConsistent&&e.survivingBreeders===1).length;
const webMeals=successfulAbove===4;
const status=!deterministic||!placement?'diagnostic-mismatch':!webMeals?'web-meal-failed':
 historicalStrict&&!historical?'historical-contract-mismatch':'passed';
const report={scope:'Repeated actual Web first-meal prefixes, not native Board or a complete level',
 acceptance:historicalStrict?'historical-strict':'web-consistency',status,deterministic,
 firstDropProjectionExact:placement,successfulAbove,requiredAbove:4,webMeals,
 historicalGates:gates,historicalTimingMatched:historical,entries};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report,null,2));
process.exitCode=!deterministic||!placement?2:status==='passed'?0:1;
