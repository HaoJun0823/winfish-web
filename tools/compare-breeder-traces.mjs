// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {selectFinalTankEntry} from './final-tank-entry.mjs';
import {compareBreederTraces} from './breeder-tank-replay.mjs';
function observation(path){
 const data=JSON.parse(readFileSync(path,'utf8'));
 if(data.observation?.columns)return data.observation;
 return selectFinalTankEntry(data,1,2).observation;
}
try{
 const [before,after,...rest]=process.argv.slice(2);
 if(!before||!after||rest.length)throw Error('Usage: node tools/compare-breeder-traces.mjs <before.json> <after.json>');
 console.log(JSON.stringify(compareBreederTraces(observation(before),observation(after)),null,2));
}catch(e){console.error(e.message);process.exitCode=2;}
