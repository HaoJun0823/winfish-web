// SPDX-License-Identifier: AGPL-3.0-only
// Offline extraction only. Never connects to a browser or mutates storage.
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {profileKey,validatePlayerName,parseBackup,defaultTrialRecords,defaultChallengeRecords} from '../../dist/index.js';
import {RECOVERY_KEY,isSaveKey,decodeJournal} from '../../examples/classic/storage-coordination.mjs';
const TRIAL='winfish-web:time-trial-scores:v1',CHALLENGE='winfish-web:challenge-scores:v1',ADVENTURE='winfish-web:adventure-scores:v1';
const maxSize=16*1024*1024;
export function extractPlayableBackup(report,name,side){
 validatePlayerName(name);
 if(report?.format!=='winfish-web-recovery-diagnostic'||report.version!==1||!Array.isArray(report.entries)||report.entries.length>1024)
  throw Error('A complete recovery diagnostic envelope is required');
 if(report.consistency!=='observed-stable')throw Error('Diagnostic capture is not observed-stable; preserve raw data for manual inspection');
 if(!['current','before','after'].includes(side))throw Error('Choose current, before or after explicitly');
 const entries=new Map();
 for(const e of report.entries){
  if(typeof e?.key!=='string'||entries.has(e.key)||(!isSaveKey(e.key)&&e.key!==RECOVERY_KEY&&!e.key.startsWith('winfish-web:classic:v1:')))throw Error('Invalid diagnostic key');
  if(!['missing','readable','read-error'].includes(e.status)||e.status==='missing'&&e.value!==null||e.status==='readable'&&typeof e.value!=='string')throw Error('Invalid diagnostic entry');
  entries.set(e.key,e);
 }
 const get=key=>{
  const e=entries.get(key);
  if(!e||e.status==='read-error')throw Error('Missing or unreadable diagnostic entry: '+key);
  return e.value;
 };
 const values=new Map();
 if(side!=='current'){
  const marker=get(RECOVERY_KEY);
  if(marker===null)throw Error('No recovery journal');
  const journal=decodeJournal(marker);
  for(const [key,before,after] of journal){
   const current=get(key);
   if(current!==before&&current!==after)throw Error('Journal conflicts with captured data: '+key);
   values.set(key,side==='before'?before:after);
  }
 }
 const pick=key=>values.has(key)?values.get(key):get(key);
 const rawProfile=pick(profileKey(name));
 if(rawProfile===null)throw Error('Selected profile is absent in the requested state');
 const rawTrial=pick(TRIAL),rawChallenge=pick(CHALLENGE),rawAdventure=pick(ADVENTURE);
 const input={format:'winfish-web-checkpoint',version:1,profile:JSON.parse(rawProfile),
  timeTrialRecords:rawTrial===null?defaultTrialRecords():JSON.parse(rawTrial),
  challengeRecords:rawChallenge===null?defaultChallengeRecords():JSON.parse(rawChallenge),
  ...(rawAdventure===null?{}:{adventureRecords:JSON.parse(rawAdventure)})};
 // Unlike parseBackup's normal legacy import, require the original profile
 // version and identity rather than supplying a missing version.
 if(input.profile?.name!==name||input.profile?.version!==1)throw Error('Profile identity or version mismatch');
 const backup=parseBackup(JSON.stringify(input));
 return {backup,defaultedMissingRecords:[...(rawTrial===null?[TRIAL]:[]),...(rawChallenge===null?[CHALLENGE]:[])]};
}
function main(args){
 if(args.length!==4)throw Error('Usage: node tools/qa/salvage-recovery-report.mjs <diagnostic.json> <player> <current|before|after> <new-backup.json>');
 const [input,name,side,out]=args;
 if(statSync(input).size>maxSize)throw Error('Diagnostic file exceeds export limit');
 const {backup,defaultedMissingRecords}=extractPlayableBackup(JSON.parse(readFileSync(input,'utf8')),name,side);
 writeFileSync(out,JSON.stringify(backup),{encoding:'utf8',flag:'wx'});
 console.log(JSON.stringify({player:name,side,out,defaultedMissingRecords,scope:'Offline validated backup extraction; no browser writes, no journal clearing'},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{main(process.argv.slice(2));}catch(error){console.error(error.message);process.exitCode=1;}}
