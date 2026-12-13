import {commitStorageChanges} from './StorageTransaction.js';
import {validDisplayName} from './Names.js';
import {ADVENTURE_RECORDS_KEY,loadAdventureRecords,validateAdventureRecords,type AdventureRecords} from './AdventureRecords.js';
import {validLocale} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {loadProfile,profileKey,type ClassicProfile,type ProfileStorage} from './Profile.js';
import {storedProfileNames,MAX_PROFILES,type ProfileDirectoryStorage} from './ProfileManager.js';
import {loadTrialRecords,type TrialRecords} from './TimeTrial.js';
import {loadChallengeRecords} from './Challenge.js';
const TRIAL='winfish-web:time-trial-scores:v1',CHALLENGE='winfish-web:challenge-scores:v1';
export interface BackupStorage extends ProfileStorage{removeItem(key:string):void;}
export interface SaveBackup{
  format:'winfish-web-checkpoint';version:1;
  profile:ClassicProfile;timeTrialRecords:TrialRecords;challengeRecords:TrialRecords;adventureRecords?:AdventureRecords;
}
export function exportBackup(name:string,storage:ProfileStorage):SaveBackup{
  const b:SaveBackup={format:'winfish-web-checkpoint',version:1,profile:loadProfile(name,storage),
    timeTrialRecords:loadTrialRecords(storage),challengeRecords:loadChallengeRecords(storage),...(storage.getItem(ADVENTURE_RECORDS_KEY)!==null?{adventureRecords:loadAdventureRecords(storage)}:{})};
  if(JSON.stringify(b).length>1024*1024)throw Error('Backup exceeds 1 MiB');return b;
}
function parseRecords(raw:unknown,descending:boolean):TrialRecords{
 if(!Array.isArray(raw)||raw.length!==4||!raw.every(a=>Array.isArray(a)&&a.length<=5&&a.every(e=>e&&typeof e.name==='string'&&e.name.length>0&&e.name.length<=64&&Number.isSafeInteger(e.score)&&e.score>=0&&e.score<=9999999)))throw Error('Invalid backup leaderboard');
 return raw.map((a:{name:string;score:number}[])=>a.map(e=>({name:e.name,score:e.score})).sort((a,b)=>descending?b.score-a.score:a.score-b.score));
}
export function parseBackup(text:string):SaveBackup{
 if(text.length>1024*1024)throw Error('Backup exceeds 1 MiB');
 const raw=JSON.parse(text);
 if(!raw||raw.format!=='winfish-web-checkpoint'||raw.version!==1||!raw.profile||!validDisplayName(raw.profile.name))throw Error('Unsupported checkpoint backup');
 const name=raw.profile.name,serialized=JSON.stringify({...raw.profile,version:1});
 // Apply exactly the normal checkpoint validator, not arbitrary localStorage keys.
 const p=loadProfile(name,{getItem:key=>key===profileKey(name)?serialized:null,setItem:()=>{}});
 const timeTrialRecords=parseRecords(raw.timeTrialRecords,true),challengeRecords=parseRecords(raw.challengeRecords,false);
 return {format:'winfish-web-checkpoint',version:1,profile:p,timeTrialRecords,challengeRecords,...(raw.adventureRecords!==undefined?{adventureRecords:validateAdventureRecords(raw.adventureRecords)}:{})};
}
function backupChanges(b:SaveBackup):[string,string][]{
 return [
   [profileKey(b.profile.name),JSON.stringify({version:1,...b.profile})],
   [TRIAL,JSON.stringify(b.timeTrialRecords)],
   [CHALLENGE,JSON.stringify(b.challengeRecords)],
   ...(b.adventureRecords?[[ADVENTURE_RECORDS_KEY,JSON.stringify(b.adventureRecords)] as [string,string]]:[])
 ];
}
const SELECTED='winfish-web:selected-profile:v1';
export interface BackupImportPreview{
 readonly text:string;
 readonly backup:SaveBackup;
 readonly before:readonly (readonly [string,string|null])[];
 readonly changedKeys:readonly string[];
 readonly targetStatus:'new'|'valid'|'unreadable';
 readonly existing?:ClassicProfile;
}
export class BackupPreviewChangedError extends Error{
 constructor(){super('Saved data changed after preview. Choose the backup file again before importing.');this.name='BackupPreviewChangedError';}
}
/** Read-only preview of the exact destination data, including the separate
 * selected-player preference. This is not a multi-tab atomic snapshot. */
export function prepareBackupImport(text:string,storage:ProfileStorage):BackupImportPreview{
 const backup=parseBackup(text),changes=backupChanges(backup);
 const before=Object.freeze([...changes.map(([key])=>Object.freeze([key,storage.getItem(key)] as const)),
  Object.freeze([SELECTED,storage.getItem(SELECTED)] as const)]);
 const raw=before[0][1];
 let existing:ClassicProfile|undefined;
 if(raw!==null)try{existing=loadProfile(backup.profile.name,{getItem:()=>raw,setItem:()=>{throw Error('Read only');}});}catch{}
 return Object.freeze({text:JSON.stringify(backup),backup,before,
  changedKeys:Object.freeze(changes.filter(([,value],i)=>value!==before[i][1]).map(([key])=>key)),
  targetStatus:raw===null?'new':existing?'valid':'unreadable',existing});
}
export function assertBackupImportPreview(preview:BackupImportPreview,storage:ProfileStorage):void{
 if(preview.before.some(([key,value])=>storage.getItem(key)!==value))throw new BackupPreviewChangedError();
}
export function importBackup(text:string,storage:BackupStorage,preview?:BackupImportPreview):SaveBackup{
 const b=parseBackup(text);
 if(preview){
  if(JSON.stringify(b)!==preview.text)throw new BackupPreviewChangedError();
  assertBackupImportPreview(preview,storage);
 }
 const directory=storage as Partial<ProfileDirectoryStorage>;
 if(typeof directory.length==='number'&&typeof directory.key==='function'){
  const names=storedProfileNames(directory as ProfileDirectoryStorage);
  if(!names.includes(b.profile.name)&&names.some(n=>n.toLowerCase()===b.profile.name.toLowerCase()))throw Error('Backup name conflicts with an existing player; rename that player first.');
  if(!names.includes(b.profile.name)&&names.length>=MAX_PROFILES)throw Error('Player limit reached. Export and delete an unwanted player first.');
 }
 commitStorageChanges(storage,backupChanges(b),'Backup write failed; storage rollback also failed. Keep your exported backup.');
 return b;
}
export function parseStoryText(text:string):string[]{
 if(text.length>128*1024)throw Error('Story text exceeds 128 KiB');
 const v=JSON.parse(text);
 if(v?.format!=='winfish-story-text'||v.version!==1||v.language!==undefined&&!validLocale(v.language)||!Array.isArray(v.stories)||v.stories.length!==33||v.stories.some((s:unknown)=>typeof s!=='string'||s.length===0||s.length>3000))throw Error('Invalid story text pack');
 return [...v.stories];
}
