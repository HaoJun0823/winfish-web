// SPDX-License-Identifier: AGPL-3.0-only
// Normal-start independent economic levels, not the cumulative player.
// The diagnostic policy is never installed in the game runtime.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLevelMatrix,summarizeLevels,levelSeeds,groundLevelCases} from './compare-level-matrix.mjs';
export const breederCases=[
 {id:'4-3-breeder',tank:4,level:3,pets:[3,13,16],limit:180000,ultra:true},
 ...groundLevelCases
];
export async function compareBreederFeeding(directory,seeds=levelSeeds){
 const runs=[];
 for(const feedingPolicy of ['legacy','above']){
  const results=await runLevelMatrix(directory,breederCases,seeds,{feedingPolicy});
  runs.push({feedingPolicy,summary:summarizeLevels(results),results});
 }
 return runs;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dirs=process.argv.slice(2);
 if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const revisions=[];
 for(const directory of dirs)revisions.push({directory:resolve(directory),runs:await compareBreederFeeding(directory)});
 console.log(JSON.stringify({schema:1,cases:breederCases,seeds:levelSeeds,revisions},null,2));
}
