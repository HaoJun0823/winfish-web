// SPDX-License-Identifier: AGPL-3.0-only
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix,levelSeeds} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldLevelDriver,readHeldTrace} from './native-held-level-driver.mjs';
const repo=fileURLToPath(new URL('../..',import.meta.url));
const out=resolve(process.argv[2]);mkdirSync(out,{recursive:true});
const orders=process.argv.includes('--smoke')?['rtl']:['rtl','ltr'];
const seeds=process.argv.includes('--smoke')?[17]:levelSeeds;
const cases=process.argv.includes('--smoke')?[breederCases[0]]:breederCases;
const result={scope:'Separate held physical policy: hold 32 active ticks, upgrade weapon up to 12, pause/resume once at tick1000. Not the historical same-click comparison.',results:[]};
for(const order of orders)for(const feedingPolicy of ['legacy','above'])for(const spec of cases)for(const seed of seeds){
 const key=[order,feedingPolicy,spec.id,seed].join('-'),trace=join(out,key+'.json.gz');
 const [row]=await runLevelMatrix(repo,[spec],[seed],{feedingPolicy,weaponGoal:12,randomFactory:s=>makeNativeModalRandom(s,s,order),makeDriver:ctx=>makeHeldLevelDriver({...ctx,order,feedingPolicy,tracePath:trace})});
 const {report}=readHeldTrace(trace);
 result.results.push({key,...row,held:report.tally});
 writeFileSync(join(out,'matrix.json'),JSON.stringify(result,null,2));
 console.log(key,row.outcome,row.ticks,'repeat food',report.tally.repeatedFood,'repeat laser',report.tally.repeatedLaser,'weapon',row.end.weapon);
}
