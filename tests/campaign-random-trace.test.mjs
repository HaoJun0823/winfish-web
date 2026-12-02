// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignRandomTrace,nextAuditState,assertAuditState,compareCampaignBoundaries,snapshotDigest} from '../tools/campaign-random-trace.mjs';
import {makeRunRandom} from '../dist/index.js';
test('Audit tracing is observational and preserves every existing LCG draw',()=>{
 const random=makeRunRandom(2026),trace=new CampaignRandomTrace(2026);
 let seed=2026;
 for(let i=0;i<4096;i++){
  const before=seed;seed=nextAuditState(seed);trace.record(before,seed);
  assert.equal(seed/4294967296,random());assert.equal(seed,random.snapshotState());
 }
 trace.mark('end',seed);
 const row=trace.records[0];assert.equal(row.totalDraws,4096);assert.equal(row.draws,4096);
 assert.equal(row.first.length,16);assert.equal(row.last.length,16);
 assert.equal(row.last.at(-1),seed);assert.equal(row.reseeds,0);
 trace.mark('empty',seed);assert.equal(trace.records[1].draws,0);
});
test('Trace detects externally reset state without consuming an extra draw',()=>{
 const t=new CampaignRandomTrace(17);let s=nextAuditState(17);t.record(17,s);
 t.mark('first',s);
 const next=nextAuditState(101);t.record(101,next);t.mark('second',next);
 assert.equal(t.total,2);assert.equal(t.records[1].reseeds,1);
 assert.deepEqual(t.records[1].reseedSamples,[{draw:1,from:s,to:101}]);
 t.mark('third',2026);assert.equal(t.records[2].draws,0);
 assert.equal(t.records[2].reseeds,1);
});
test('Boundary comparison aligns repeated attempts by label and occurrence',()=>{
 const row=(label,state,totalDraws,draws)=>({label,state,totalDraws,draws});
 const a=[row('a',1,4,4),row('b',2,8,4),row('b',3,10,2),row('c',4,12,2)];
 const b=[row('a',1,4,4),row('b',9,9,5),row('b',3,11,2)];
 const rows=compareCampaignBoundaries(a,b);
 assert.equal(rows[0].stateEqual,true);assert.equal(rows[1].stateEqual,false);
 assert.equal(rows[1].drawDelta,1);assert.equal(rows[2].occurrence,1);
 assert.equal(rows[2].phaseDrawDelta,0);assert.equal(rows[3].matched,false);
});
test('Trace rejects invalid uint32 states and non-LCG transitions',()=>{
 for(const x of [-1,4294967296,NaN,Infinity,1.5,'2026'])assert.throws(()=>assertAuditState(x));
 const t=new CampaignRandomTrace(0);assert.throws(()=>t.record(0,1),/transition/);
 assert.equal(t.total,0);assert.equal(assertAuditState(4294967295),4294967295);
 assert.equal(snapshotDigest({seed:2026}),snapshotDigest({seed:2026}));
 assert.notEqual(snapshotDigest({seed:2026}),snapshotDigest({seed:2027}));
});
