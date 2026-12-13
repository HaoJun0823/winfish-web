// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {isDeepStrictEqual} from 'node:util';
import {captureRun,restoreRun} from '../../dist/gameplay/RunSnapshot.js';
import {makeActionDriver} from './native-physical-driver.mjs';
const dir=process.argv[2],out=process.argv[3];
const diffs=JSON.parse(readFileSync(join(dir,'first-differences.json'),'utf8'));
const result=[];
for(const row of diffs){
 const d=row.firstDifference;
 if(!d||!d.physical.outer[0]?.[1]?.startsWith('Button#'))continue;
 const data=JSON.parse(gunzipSync(readFileSync(join(dir,row.key+'.checkpoints.json.gz'))));
 assert.deepEqual(data.before[0],data.before[1]);
 const m=data.before.map(restoreRun),actual=[];
 for(let i=0;i<2;i++){
  const a=makeActionDriver({model:m[i],physical:!!i,retainTrace:false,onAction:r=>actual[i]=r});
  const ret=a[d.diagnostic.intent](...d.diagnostic.args);
  assert.equal(ret,d.diagnostic.accepted);
  a.finish('checkpoint-recheck');
 }
 const after=m.map(captureRun);
 assert.deepEqual(after[0],after[1],row.key);
 assert.deepEqual(after[0],data.after[0],row.key+' original diagnostic result');
 result.push({key:row.key,tick:d.tick,point:d.diagnostic.args,oldReceiver:d.physical.outer[0][1],newReceiver:actual[1].receivers[0][1],drop:actual[1].drops,exactAfter:isDeepStrictEqual(after[0],after[1]),originalDiagnosticAfter:true});
}
writeFileSync(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
assert.equal(result.length,6);
