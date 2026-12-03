// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {selectLevelTasks,writeLevelJournal,executeLevelTask} from '../tools/level-case-journal.mjs';
import {runLevelMatrix,levelCases} from '../tools/compare-level-matrix.mjs';
const repo=fileURLToPath(new URL('..',import.meta.url));
const read=path=>readFileSync(path,'utf8').trim().split('\n').map(JSON.parse);
test('Journal defaults reproduce the sixteen breeder cases in original order',()=>{
 const tasks=selectLevelTasks();assert.equal(tasks.length,16);
 assert.deepEqual(tasks.slice(0,4).map(x=>[x.spec.id,x.seed,x.feedingPolicy]),
 [17,101,2026,65537].map(s=>['4-3-breeder',s,'legacy']));
 assert.equal(tasks[8].feedingPolicy,'above');assert.equal(tasks[15].spec.id,'4-4-ground');
});
test('Journal selection rejects invalid suite, case, policy, seed and duplicate identities',()=>{
 for(const options of [{suite:'missing'},{cases:['wrong']},{policies:['wrong']},{seeds:[-1]},{seeds:[1.5]},{seeds:[4294967296]},{seeds:[17,17]},{policies:['legacy','legacy']}]){
  assert.throws(()=>selectLevelTasks(options));
 }
});
test('Journal commits each result before starting next case and distinguishes process timeout from gameplay timeout',()=>{
 const dir=mkdtempSync(join(tmpdir(),'winfish-journal-')),path=join(dir,'cases.jsonl');
 try{
  const result=writeLevelJournal({directory:repo,output:path,suite:'levels',cases:['1-1'],seeds:[17,101,2026],timeoutMs:1000},(_,task)=>{
   const previous=read(path);assert.equal(previous.at(-1).kind,'start');
   if(task.seed===17)return {status:'completed',result:{case:'1-1',seed:17,outcome:'timeout'}};
   if(task.seed===101){assert.equal(previous.at(-2).result.outcome,'timeout');return {status:'process-timeout'};}
   assert.equal(previous.at(-2).status,'process-timeout');throw Error('fixture error');
  });
  assert.deepEqual(result,{kind:'footer',planned:3,completed:1,errors:1,processTimeouts:1});
  const rows=read(path);assert.equal(rows.length,8);assert.equal(rows[6].status,'error');
  assert.throws(()=>writeLevelJournal({directory:repo,output:path}),/EEXIST/);
  assert.deepEqual(read(path),rows);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('Isolated real worker returns exactly the original normal-action result',async()=>{
 const task=selectLevelTasks({suite:'levels',cases:['1-1'],seeds:[17]})[0];
 const actual=executeLevelTask(repo,task,30000);
 assert.equal(actual.status,'completed',JSON.stringify(actual));
 assert.deepEqual(actual.result,(await runLevelMatrix(repo,[levelCases[0]],[17]))[0]);
});
test('Worker startup failure is an infrastructure error and does not invent a game result',()=>{
 const task=selectLevelTasks({suite:'levels',cases:['1-1'],seeds:[17]})[0];
 const d=mkdtempSync(join(tmpdir(),'winfish-no-dist-'));
 try{
  const result=executeLevelTask(d,task,10000);
  assert.equal(result.status,'error');assert.equal(result.result,undefined);
 }finally{rmSync(d,{recursive:true,force:true});}
});
