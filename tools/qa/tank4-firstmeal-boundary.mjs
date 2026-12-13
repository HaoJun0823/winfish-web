// SPDX-License-Identifier: AGPL-3.0-only
// Run against separately built, exact committed trees. The output is
// an historical Web-to-Web comparison, not a native oracle.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {traceFirstMeal} from '../trace-breeder-first-meal.mjs';
const [out,...roots]=process.argv.slice(2);
assert.equal(roots.length,4,'Usage: node tank4-firstmeal-boundary.mjs OUTPUT STABLE BREEDER FOOD CURRENT');
const labels=['stable','breeder-integration','food-coupling','current'];
const pins=["362c6a4f74f8402fbdf316b0a36e059af17feeb8","cbad20220cf7cac1a7bc657372bb25c858db398e","37c46e0dbd7ce1d86d170faf4be9a6eb62a0bd97",null];
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const rows=[];
for(let i=0;i<roots.length;i++){
 const path=resolve(roots[i]),commit=git(path,'rev-parse','HEAD');
 if(pins[i])assert.equal(commit,pins[i],labels[i]+' revision mismatch');
 const poplib=git(path,'ls-tree','HEAD','poplib-web').split(/\s+/)[2];
 assert.equal(git(resolve(path,'poplib-web'),'rev-parse','HEAD'),poplib,'framework gitlink mismatch');
 for(const feedingPolicy of ['legacy','above']){
  const a=await traceFirstMeal(path,408,{seed:2026,feedingPolicy});
  rows.push({label:labels[i],commit,poplib,path,feedingPolicy,firstMealTick:a.firstMealTick,lastTick:a.lastTick,drops:a.drops,initial:a.rows[0],rows:a.rows});
 }
}
const report={scope:'Actual separately built historical Web revisions using the same diagnostic driver; no C++ execution',rows};
writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(rows.map(({label,commit,poplib,feedingPolicy,firstMealTick,lastTick})=>({label,commit,poplib,feedingPolicy,firstMealTick,lastTick})),null,2));
