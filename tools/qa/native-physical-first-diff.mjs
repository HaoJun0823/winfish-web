// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {breederCases} from '../compare-breeder-feeding.mjs';
import {levelSeeds} from '../compare-level-matrix.mjs';
import {makeActionDriver} from './native-physical-driver.mjs';
const root=resolve(process.argv[2]),out=resolve(process.argv[3]);mkdirSync(out,{recursive:true});
const read=p=>gunzipSync(readFileSync(p)).toString().trim().split('\n').filter(Boolean).map(JSON.parse);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const result=[];
function fields(a,b,p='',out=[]){
 if(isDeepStrictEqual(a,b))return out;
 if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
  for(const k of new Set([...Object.keys(a),...Object.keys(b)]))fields(a[k],b[k],p+'.'+k,out);
 }else out.push(p);
 return out;
}
for(const order of ['rtl','ltr'])for(const policy of ['legacy','above'])for(const spec of breederCases)for(const seed of levelSeeds){
 const key=[order,policy,spec.id,seed].join('-');
 const paths=['diagnostic',process.argv[4]??'physical'].map(name=>join(root,name,key+'.jsonl.gz'));
 if(paths.some(p=>!existsSync(p)))continue;
 const [a,b]=paths.map(read);
 let i=0;while(i<a.length&&i<b.length&&a[i].semanticHash===b[i].semanticHash)i++;
 const rec={key,diagnosticActions:a.length,physicalActions:b.length,commonPrefix:i,firstDifference:null};
 if(i===a.length&&i===b.length){result.push(rec);continue;}
 assert.ok(a[i]&&b[i],'one path ended without a comparable first action');
 const m=[false,true].map(()=>new Tank1Model(makeNativeModalRandom(seed,seed,order),spec.level,spec.pets,spec.tank));
 let seen=[null,null];
 const d=m.map((model,j)=>makeActionDriver({model,physical:!!j,retainTrace:false,onAction:r=>seen[j]=r}));
 // Replay all common intents and active ticks, with original action
 // coordinates, not a restored/corrected model or modified random stream.
 let before=null,after=null,terminal=null;
 for(let k=0;k<=i;k++){
  const intent=a[k];
  for(let j=0;j<2;j++){
   while(m[j].tickCount<intent.tick){d[j].drainEvents();d[j].tick();assert.ok(!m[j].paused&&!m[j].won,'unexpected terminal before action');}
   assert.equal(m[j].tickCount,intent.tick);
  }
  if(k===i)before=m.map(captureRun);
  for(let j=0;j<2;j++){
   const row=k===i?[a,b][j][k]:intent;
   // For first divergent intent, retain the separately recorded request
   // if the policy itself selected a different target.
   if(row.intent==='collect'){d[j].pointerDown(...row.args);d[j].pointerUp();}
   else d[j][row.intent](...row.args);
   assert.equal(seen[j].semanticHash,[a,b][j][k].semanticHash,key+' '+k+' '+j);
  }
  if(k===i){after=m.map(x=>x.paused&&x.won?null:captureRun(x));terminal=seen.map(x=>x);}
 }
 const exactBefore=isDeepStrictEqual(before[0],before[1]);
 const beforeFields=fields(before[0],before[1]);
 const afterFields=fields(after[0],after[1]);
 rec.firstDifference={seq:i,tick:a[i].tick,sameIntent:isDeepStrictEqual([a[i].intent,a[i].args],[b[i].intent,b[i].args]),exactBefore,exactAfter:isDeepStrictEqual(after[0],after[1]),beforeFields,afterFields,diagnostic:a[i],physical:b[i],beforeHash:before.map(hash),afterHash:after.map(hash)};
 writeFileSync(join(out,key+'.checkpoints.json.gz'),gzipSync(JSON.stringify({key,before,after,terminal}),{level:6}));
 for(const x of d)x.finish('first-difference');
 result.push(rec);
 console.log(key,'prefix',i,'tick',a[i].tick,'before identical',exactBefore,'intent',a[i].intent,'receiver',b[i].receivers,b[i].outer);
}
writeFileSync(join(out,'first-differences.json'),JSON.stringify(result,null,2));
