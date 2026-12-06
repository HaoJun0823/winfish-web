// SPDX-License-Identifier: AGPL-3.0-only
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix,levelSeeds} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeActionDriver} from './native-physical-driver.mjs';
const repo=fileURLToPath(new URL('../..',import.meta.url));
const out=resolve(process.argv[2]??'physical-report');mkdirSync(out,{recursive:true});
const path=process.argv[3]??'physical';if(!['diagnostic','physical'].includes(path))throw Error('path');
const orders=process.argv.includes('--smoke')?['rtl']:['rtl','ltr'];
const seeds=process.argv.includes('--smoke')?[17]:levelSeeds;
const cases=process.argv.includes('--smoke')?[breederCases[0]]:breederCases;
const result={path,results:{}};
for(const order of orders)for(const feedingPolicy of ['legacy','above']){
 const rows=[];result.results['modal-'+order]??={};result.results['modal-'+order][feedingPolicy]={results:rows};
 for(const spec of cases)for(const seed of seeds){
  const key=[order,feedingPolicy,spec.id,seed].join('-');
  const batch=await runLevelMatrix(repo,[spec],[seed],{feedingPolicy,randomFactory:s=>makeNativeModalRandom(s,s,order),
    makeDriver:ctx=>makeActionDriver({...ctx,physical:path==='physical',tracePath:join(out,key)})});
  rows.push(...batch);writeFileSync(join(out,'matrix.json'),JSON.stringify(result,null,2));
  console.log(path,key,batch[0].outcome,batch[0].ticks,batch[0].coverage);
 }
}
