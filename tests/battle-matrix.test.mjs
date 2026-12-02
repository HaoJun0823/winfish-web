// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {runBattleMatrix,summarizeBattleMatrix,cases,seeds} from '../tools/compare-battle-matrix.mjs';
test('Independent battle matrix reports deterministic encounters and restores checkpoints',async()=>{
 const repo=fileURLToPath(new URL('..',import.meta.url));
 const selected=[cases[0],cases[6]],sample=[seeds[0]];
 const first=await runBattleMatrix(repo,selected,sample),second=await runBattleMatrix(repo,selected,sample);
 assert.deepEqual(first,second);
 assert.equal(first.length,2);
 for(const r of first){
  assert.equal(r.outcome,'clear');assert.ok(r.survivors>0);assert.ok(r.checkpointCount>0);
  assert.ok(r.continuationTicks>0);assert.match(r.traceHash,/^[0-9a-f]{64}$/);
 }
 assert.deepEqual(summarizeBattleMatrix(first).map(r=>r.cleared),[1,1]);
});
