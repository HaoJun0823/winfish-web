// SPDX-License-Identifier: AGPL-3.0-only
// Actual DrawFrame plus unchanged held decision policy. All input and
// update/draw delivery is persisted; synthetic resources are geometry-only.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix,levelSeeds} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makeHeldLevelDriver,readHeldTrace,drawSchedules} from './native-held-level-driver.mjs';
const repo=fileURLToPath(new URL('../..',import.meta.url));
const [dest,schedule,...flags]=process.argv.slice(2);assert.ok(drawSchedules.includes(schedule));
const out=resolve(dest);mkdirSync(out,{recursive:true});
const smoke=flags.includes('--smoke'),orders=smoke?['rtl']:['rtl','ltr'];
const seeds=smoke?[17]:levelSeeds,cases=smoke?[breederCases[0]]:breederCases;
const result={scope:'Actual DrawFrame with synthetic command resources; independent adaptive held player, same policy as previous held matrix.',schedule,results:[]};
for(const order of orders)for(const feedingPolicy of ['legacy','above'])for(const spec of cases)for(const seed of seeds){
 const key=[order,feedingPolicy,spec.id,seed].join('-'),trace=join(out,key+'.json.gz');
 const [row]=await runLevelMatrix(repo,[spec],[seed],{feedingPolicy,weaponGoal:12,randomFactory:s=>makeNativeHeldDrawRandom(s,s,order),makeDriver:ctx=>makeHeldLevelDriver({...ctx,order,feedingPolicy,tracePath:trace,drawSchedule:schedule})});
 const {report}=readHeldTrace(trace);
 result.results.push({key,...row,held:report.tally,draw:report.draw});
 writeFileSync(join(out,'matrix.json'),JSON.stringify(result,null,2));
 console.log(key,row.outcome,row.ticks,'draws',report.draw.draws,'commands',report.draw.commands.commands,'sonar',report.draw.sonarDraws);
}
