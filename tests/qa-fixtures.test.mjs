// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseBackup,restoreRun,captureRun} from '../dist/index.js';
test('Release QA pack contains five valid isolated player backups with expected progression',()=>{
 const dir=mkdtempSync(join(tmpdir(),'winfish-qa-'));
 try{
  execFileSync(process.execPath,['tools/create-qa-fixtures.mjs',dir],{cwd:new URL('..',import.meta.url)});
  assert.deepEqual(readdirSync(dir).sort(),['QA-Boss.json','QA-Classic.json','QA-Resume.json','QA-Tank32.json','QA-Tank43.json']);
  const load=name=>parseBackup(readFileSync(join(dir,name+'.json'),'utf8')).profile;
  const boss=load('QA-Boss'),classic=load('QA-Classic'),resume=load('QA-Resume');
  assert.deepEqual([boss.tank,boss.level,boss.unlockedPets.length],[5,1,19]);
  assert.equal(classic.finishedGame,true);assert.equal(classic.unlockedPets.length,24);
  for(const [name,tank,level,count] of [['QA-Tank32',3,2,11],['QA-Tank43',4,3,17]]){
   const p=load(name);assert.deepEqual([p.tank,p.level,p.unlockedPets.length,p.finishedGame],[tank,level,count,false]);assert.equal(p.liveRuns,undefined);
  }
  const m=restoreRun(resume.liveRuns.adventure);
  assert.equal(m.tickCount,250);assert.deepEqual(captureRun(m),resume.liveRuns.adventure);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
