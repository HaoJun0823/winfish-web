// SPDX-License-Identifier: AGPL-3.0-only
// Compare the Web launch sub-step with independently transcribed C++
// arithmetic, not the original executable/constructor.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {advanceFoodLaunch} from '../../dist/gameplay/FoodMotion.js';
const [exe,out]=process.argv.slice(2);
if(!exe||!out)throw Error('Usage: node tools/qa/food-launch-cross-runtime.mjs <compiled-cpp> <new-output>');
mkdirSync(out);
const hash=b=>createHash('sha256').update(b).digest('hex'),bits=x=>{const b=Buffer.alloc(8);b.writeDoubleLE(x);return b.readBigUInt64LE().toString(16);};
const lines=[],expected=[];
let id=0;
const modes=[-2147483648,-858993460,-1,0,1,2,3,4,2147483647];
for(const mode of modes)for(const x of [19.5,20,21,300,549.5,550,551])
 for(const vx of [-3,-.05,-.02,0,.02,.05,3])for(const vy of [-2,-1.5,-1,-.5,0]){
  const f={x,y:150.25,vx},launch={mode,vy};id++;
  lines.push([id,mode,80,x,f.y,vx,vy].join(' '));
  for(let t=1;t<=80;t++){
   advanceFoodLaunch(f,launch);
   expected.push([id,t,...[f.x,f.y,f.vx,launch.vy].map(bits)].join(' '));
  }
 }
const input=lines.join('\n')+'\n',js=expected.join('\n')+'\n';
const r=spawnSync(resolve(exe),[],{input,maxBuffer:32*1024*1024,timeout:30000});
assert.equal(r.status,0,`${r.error??''} ${r.stderr}`);
const native=r.stdout.toString('utf8').replace(/\r\n/g,'\n');
assert.equal(native,js,'C++/TypeScript arithmetic bit mismatch');
writeFileSync(join(out,'inputs.txt'),input);writeFileSync(join(out,'cpp-output.txt.gz'),gzipSync(native));
writeFileSync(join(out,'web-output.txt.gz'),gzipSync(js));
const report={scope:'Independent C++ transcription of conditional launch sub-step; explicit inputs; no original WinFish execution or initialization inference',modes,cases:id,steps:expected.length,words:expected.length*4,allBitsEqual:true,inputSha256:hash(input),cppSha256:hash(native),webSha256:hash(js)};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
