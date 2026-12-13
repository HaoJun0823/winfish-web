// SPDX-License-Identifier: AGPL-3.0-only
import {loadProfile,validateAdventureRecords} from '../../dist/index.js';
import {isSaveKey,RECOVERY_KEY,decodeJournal} from './storage-coordination.mjs';

const PREFIX='winfish-web:classic:v1:';
const SELECTED='winfish-web:selected-profile:v1';
const TRIAL='winfish-web:time-trial-scores:v1',CHALLENGE='winfish-web:challenge-scores:v1',ADVENTURE='winfish-web:adventure-scores:v1';
const fixed=[SELECTED,TRIAL,CHALLENGE,ADVENTURE,RECOVERY_KEY];
const inScope=k=>typeof k==='string'&&(fixed.includes(k)||k.startsWith(PREFIX));
const maxKeys=1024,maxChars=16*1024*1024;
const problem=error=>String(error?.message??error).slice(0,512);
function read(storage,key){
 try{const value=storage.getItem(key);if(value!==null&&typeof value!=='string')throw Error('Invalid Storage value');
  return {key,status:value===null?'missing':'readable',value};}
 catch(error){return {key,status:'read-error',error:problem(error)};}
}
function capture(storage){
 const keys=new Set(fixed),errors=[];
 try{
  const length=storage.length;
  if(!Number.isSafeInteger(length)||length<0||length>100000)throw Error('Storage key count exceeds diagnostic limit');
  for(let i=0;i<length;i++){
   const key=storage.key(i);
   if(inScope(key))keys.add(key);
   if(keys.size>maxKeys)throw Error('Save key count exceeds diagnostic limit');
  }
 }catch(error){errors.push(problem(error));}
 // Include absent transaction participants even if the key disappeared.
 const marker=read(storage,RECOVERY_KEY);
 if(marker.status==='readable')try{
  for(const [key] of decodeJournal(marker.value))keys.add(key);
 }catch{/* invalid marker is exported verbatim, not trusted for key lookup */}
 if(keys.size>maxKeys)throw Error('Save key count exceeds diagnostic limit');
 let chars=0;
 const entries=[...keys].sort().map(key=>{
  const entry=key===RECOVERY_KEY?marker:read(storage,key);
  chars+=key.length+(entry.value?.length??0);
  if(chars>maxChars)throw Error('Recovery diagnostic exceeds export limit');
  return entry;
 });
 return {entries,errors};
}
const validRecords=value=>Array.isArray(value)&&value.length===4&&value.every(a=>Array.isArray(a)&&a.length<=5&&a.every(e=>e&&typeof e.name==='string'&&e.name.length>0&&e.name.length<=64&&Number.isSafeInteger(e.score)&&e.score>=0&&e.score<=9999999));
function validate(entry,byKey){
 if(entry.status!=='readable')return entry.status;
 const {key,value}=entry;
 try{
  if(key===RECOVERY_KEY){decodeJournal(value);return 'valid-journal';}
  if(key.startsWith(PREFIX)){
   if(!isSaveKey(key))return 'noncanonical-key';
   const name=decodeURIComponent(key.slice(PREFIX.length));
   loadProfile(name,{getItem:k=>k===key?value:null,setItem(){throw Error('Read only');}});
   return 'valid-profile';
  }
  if(key===SELECTED){
   const selected=[...byKey.values()].find(e=>e.key.startsWith(PREFIX)&&isSaveKey(e.key)&&decodeURIComponent(e.key.slice(PREFIX.length))===value);
   return selected?.status==='readable'&&validate(selected,byKey)==='valid-profile'?'valid-selection':'invalid-selection';
  }
  if(key===ADVENTURE)validateAdventureRecords(JSON.parse(value));
  else if(!validRecords(JSON.parse(value)))return 'invalid-records';
  return 'valid-records';
 }catch{return key===RECOVERY_KEY?'invalid-journal':key.startsWith(PREFIX)?'invalid-profile':'invalid-records';}
}
/** Read twice to detect observed changes. A report is not a transactional
 * snapshot of a noncooperating page. Never read journal-supplied arbitrary
 * keys or replace invalid records with default scores. */
export function captureRecoveryReport(storage,{writerState='unknown',transient=false}={}){
 const first=capture(storage),second=capture(storage);
 const changed=JSON.stringify(first.entries)!==JSON.stringify(second.entries);
 const byKey=new Map(second.entries.map(e=>[e.key,e]));
 const entries=second.entries.map(e=>({...e,diagnosis:validate(e,byKey)}));
 const marker=byKey.get(RECOVERY_KEY);
 let journal={status:marker.status,participants:[]};
 if(marker.status==='readable'){
  try{
   journal.participants=decodeJournal(marker.value).map(([key,before,after])=>{
    const current=byKey.get(key);
    const relation=!current||current.status==='read-error'?'unreadable':current.value===before&&current.value===after?'both':current.value===before?'before':current.value===after?'after':'other';
    return {key,relation};
   });
   const relations=journal.participants.map(p=>p.relation);
   journal.status=relations.some(r=>r==='unreadable')?'unreadable':relations.some(r=>r==='other')?'conflict':relations.every(r=>r==='before'||r==='both')?'complete-before':relations.every(r=>r==='after'||r==='both')?'complete-after':'partial';
  }catch{journal.status='invalid';}
 }
 return {format:'winfish-web-recovery-diagnostic',version:1,writerState,transient,
  consistency:changed?'changed-during-capture':first.errors.length||second.errors.length||entries.some(e=>e.status==='read-error')?'partial':'observed-stable',
  enumerationErrors:[...first.errors,...second.errors],journal,entries};
}
export function captureRecoveryJournal(storage){
 const entry=read(storage,RECOVERY_KEY);
 if(entry.status==='missing')throw Error('No recovery journal to export.');
 if(entry.status!=='readable')throw Error('Recovery journal could not be read.');
 if(entry.value.length>maxChars)throw Error('Recovery diagnostic exceeds export limit');
 return {format:'winfish-web-recovery-journal',version:1,key:RECOVERY_KEY,value:entry.value};
}
// Native bridge accepts a single JSON document with its existing strict
// filename and 1 MiB byte cap. Do not bypass it or silently truncate.
export function recoveryExport(report,encoder=new TextEncoder()){
 const text=JSON.stringify(report),bytes=encoder.encode(text).byteLength;
 if(text.length>maxChars||bytes>maxChars)throw Error('Recovery diagnostic exceeds export limit');
 return {text,bytes,filename:report.format==='winfish-web-recovery-journal'?'winfish-recovery-journal-save.json':'winfish-recovery-diagnostic-save.json'};
}
