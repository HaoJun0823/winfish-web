// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playerSource,auditPlayer,PLAYER_SHA} from '../tools/qa/tank4-historical-player-audit.mjs';
const bytes=readFileSync(new URL('../tools/qa/fixtures/tank4-final.historical.mjs.txt',import.meta.url));
test('Historical audit requires the exact original player and changes only one declared aim for its control',()=>{
 const a=playerSource(bytes,'legacy'),b=playerSource(bytes,'above');
 assert.equal(a.source,bytes.toString().slice(bytes.toString().indexOf('function play(level,pets,seed){'),bytes.toString().indexOf("test('Tank 4-3 normal-action win")).trimEnd());
 assert.equal(a.originalSha256,a.executedSha256);assert.equal(a.changedAim,false);
 assert.equal(b.originalSha256,a.originalSha256);assert.notEqual(b.executedSha256,a.executedSha256);
 assert.equal(b.source.replace('...aimAbove(f)','Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18))'),a.source);
 assert.throws(()=>playerSource(Buffer.concat([bytes,Buffer.from('\n')]),'legacy'),/pin mismatch/);
 assert.throws(()=>playerSource(bytes,'adaptive'),/unknown control/);
});
test('Historical player audit preserves the pinned input and reports its actual outcome reproducibly',()=>{
 const a=auditPlayer(3,2026,'legacy'),b=auditPlayer(3,2026,'legacy');
 assert.equal(a.playerSha256,PLAYER_SHA);
 assert.ok(['win','gameover','timeout'].includes(a.outcome));
 assert.equal(a.assertionPassed,a.failure===null);
 if(a.outcome==='gameover'){
  assert.match(a.failure.message,/Game over Tank 4-3/);
  assert.ok(a.first.gameover||a.terminal.waiting==='gameover');
 }
 if(a.first.initialBreederLoss)assert.ok(a.first.initialBreederLoss.tick<=a.terminal.tick);
 assert.equal(a.rows.length,Math.min(a.terminal.tick,408)+1);
 assert.deepEqual(a,b);
});
test('Seed2026 coordinate-only control completes all three ordinary Tank4 levels and original feature assertions',()=>{
 for(const level of [3,4,5]){
  const a=auditPlayer(level,2026,'above');
  assert.equal(a.changedAim,true);assert.equal(a.outcome,'win');assert.equal(a.assertionPassed,true);
  assert.equal(a.counts.eggPurchases,3);assert.ok(a.counts.meals>0&&a.counts.babies>0&&a.counts.kills>0);
  if(level===3)assert.ok(a.counts.ampActivations>0&&a.result.gusFood>0);
  if(level===4)assert.ok(a.result.gashDamage>0&&a.result.heads>0&&a.result.dual>0);
  if(level===5)assert.ok(a.result.dual>0&&a.counts.heals>0);
 }
});
