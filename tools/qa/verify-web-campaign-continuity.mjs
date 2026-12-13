// SPDX-License-Identifier: AGPL-3.0-only
// Compares reports from actual complete campaigns, not an oracle or
// substitute for running the campaigns. No normalization of game state.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const paths=process.argv.slice(2);
assert.equal(paths.length,4,'Usage: node tools/qa/verify-web-campaign-continuity.mjs FIRST FIRST_RESUME REPEAT REPEAT_RESUME');
const summaries=[];
for(const [i,kind] of ['first','repeat'].entries()){
 const [a,b]=paths.slice(i*2,i*2+2).map(path=>JSON.parse(readFileSync(path,'utf8')));
 assert.equal(a.resumed,false);assert.equal(b.resumed,true);
 const withoutFlag=({resumed,...report})=>report;
 assert.deepEqual(withoutFlag(b),withoutFlag(a),`${kind}: resumed campaign differs`);
 assert.equal(a.results.length,20);assert.equal(a.totalRegularLevels,20);
 assert.equal(a.totalBonusRounds,kind==='first'?3:20);
 for(let j=0;j<20;j++){
  const row=a.results[j];assert.equal(row.tank,Math.floor(j/5)+1);assert.equal(row.level,j%5+1);
  assert.ok(row.ticks>0);
 }
 assert.equal(a.checkpoint.tank,5);assert.equal(a.checkpoint.level,2);
 assert.equal(a.checkpoint.cyraxWins,kind==='first'?1:2);
 assert.equal(a.finalBackup.profile.finishedGame,true);
 assert.equal(a.finalBackup.profile.liveRuns,undefined);
 assert.ok(a.finalBackup.profile.adventureScores.length===21&&a.finalBackup.profile.adventureScores.every(n=>n>=0));
 assert.equal(a.checkpoints.length,a.probes);assert.ok(a.probes>0);
 for(const c of a.checkpoints)assert.match(c.sha256,/^[a-f0-9]{64}$/);
 for(const row of a.results)assert.ok(a.checkpoints.some(c=>c.kind==='board'&&c.tank===row.tank&&c.level===row.level));
 assert.ok(a.checkpoints.some(c=>c.tank===5&&c.battle),'missing active Boss checkpoint');
 assert.equal(a.checkpoints.filter(c=>c.kind==='bonus').length,2*a.totalBonusRounds);
 summaries.push({kind,regularLevels:20,bonusRounds:a.totalBonusRounds,checkpoints:a.probes,
  battles:a.checkpoints.filter(c=>c.battle).length,food:a.checkpoints.filter(c=>c.food).length,
  retries:a.retries,final:a.checkpoint,boss:a.finalBoss,
  reportSha256:createHash('sha256').update(JSON.stringify(withoutFlag(a))).digest('hex')});
}
console.log(JSON.stringify({status:'passed',scope:'Actual model campaigns and backup export/import; not GUI or physical disk acceptance',
 campaigns:summaries,totalRestoredCheckpoints:summaries.reduce((n,x)=>n+x.checkpoints,0)},null,2));
