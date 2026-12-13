// SPDX-License-Identifier: AGPL-3.0-only
import {StorageRollbackError,profileKey,validatePlayerName} from '../../dist/index.js';

export const SAVE_LOCK='winfish-web:save-writer:v1';
export const RECOVERY_KEY='winfish-web:save-recovery:v1';
/** A full/read-only persistent store is still the player's real store.
 * Only inaccessible reads justify a transient fallback. Never mutate a
 * probe key, which can consume quota or obscure an interrupted journal. */
export function openClientStorage(getPersistent){
 try{
  const storage=getPersistent();
  void storage.length;storage.getItem('winfish-web:storage-probe');
  return {storage,transient:false};
 }catch{
  const data=new Map();
  return {transient:true,storage:{get length(){return data.size;},key:i=>[...data.keys()][i]??null,
   getItem:k=>data.get(String(k))??null,setItem:(k,v)=>data.set(String(k),String(v)),removeItem:k=>data.delete(String(k))}};
 }
}
const isQuotaError=error=>error?.name==='QuotaExceededError'||error?.name==='NS_ERROR_DOM_QUOTA_REACHED';
const quotaMessage='Not enough storage space to record a safe save transaction. Export backups before freeing storage.';
const entryCost=(key,value)=>value===null?0:key.length+value.length;

const PREFIX='winfish-web:classic:v1:';
const fixed=new Set(['winfish-web:selected-profile:v1','winfish-web:time-trial-scores:v1',
 'winfish-web:challenge-scores:v1','winfish-web:adventure-scores:v1']);
export function isSaveKey(key){
 if(fixed.has(key))return true;
 if(typeof key!=='string'||!key.startsWith(PREFIX))return false;
 try{const name=decodeURIComponent(key.slice(PREFIX.length));validatePlayerName(name);return profileKey(name)===key;}catch{return false;}
}
const valueOK=value=>value===null||typeof value==='string';
const MAX_JOURNAL_CHARS=4*1024*1024;
export function decodeJournal(raw){
 if(typeof raw!=='string'||raw.length>MAX_JOURNAL_CHARS)throw Error('Invalid recovery journal');
 const j=JSON.parse(raw);
 if(j?.version!==1||!Array.isArray(j.entries)||!j.entries.length||j.entries.length>205)throw Error('Invalid recovery journal');
 const keys=new Set();
 for(const e of j.entries){
  if(!Array.isArray(e)||e.length!==3||!isSaveKey(e[0])||keys.has(e[0])||!valueOK(e[1])||!valueOK(e[2]))throw Error('Invalid recovery journal');
  keys.add(e[0]);
 }
 return j.entries;
}

/** A page-lifetime writer lock, with a fail-closed journal in persistent
 * storage. Transient mode needs neither disk journal nor cross-page lock.
 * In fallback mode the storage event is advisory, not a mutex. */
export class SaveCoordinator{
 constructor(raw,{locks=null,transient=false,onChange,onConflict}={}){
  this.raw=raw;this.locks=transient?null:locks;this.transient=transient;this.onChange=onChange;this.onConflict=onConflict;
  this.state=this.locks?'waiting':'fallback';this.ended=false;this.activeJournal=null;this.conflicted=false;
  this.release=null;this.request=null;this.recoveryRaw=null;this.recoveryError=null;
  this.expected=new Map();
  this.inspectRecovery();this.snapshot();
  const owner=this;
  this.storage={
   get length(){return raw.length;},key:i=>raw.key(i),getItem:k=>raw.getItem(k),
   setItem(k,v){owner.write(String(k),String(v));},
   removeItem(k){owner.write(String(k),null);},
   get transactionJournal(){return owner.transient?undefined:owner.journal;}
  };
  this.journal={begin:(before,after)=>this.begin(before,after),finish:committed=>this.finish(committed),abandon:()=>this.quarantine()};
 }
 get writable(){return !this.ended&&!this.conflicted&&!this.recoveryError&&this.recoveryRaw===null&&(this.state==='owned'||this.state==='fallback');}
 get canRecover(){return !this.ended&&!this.conflicted&&!this.activeJournal&&!this.recoveryError&&this.recoveryRaw!==null&&(this.state==='owned'||this.state==='fallback');}
 notify(){try{this.onChange?.();}catch(error){console.warn('Save coordination:',error);}}
 inspectRecovery(){
  try{this.recoveryRaw=this.raw.getItem(RECOVERY_KEY);this.recoveryError=null;
   if(this.recoveryRaw!==null)decodeJournal(this.recoveryRaw);
  }catch(error){this.recoveryError=error;}
 }
 snapshot(){
  this.expected.clear();
  if(this.transient)return;
  try{
   for(let i=0;i<this.raw.length;i++){
    const key=this.raw.key(i);
    if(isSaveKey(key)||key===RECOVERY_KEY)this.expected.set(key,this.raw.getItem(key));
   }
  }catch(error){this.recoveryError=error;}
 }
 expectedValue(key){return this.expected.get(key)??null;}
 remember(key,value){if(value===null)this.expected.delete(key);else this.expected.set(key,value);}
 matches(key){return this.raw.getItem(key)===this.expectedValue(key);}
 checkKey(key){
  if(this.transient)return;
  let matches=false;
  try{matches=this.matches(key);}catch{}
  if(!matches){const error=Error('Another page changed saved game data');this.conflict(error);throw error;}
 }
 start(){
  if(this.request||!this.locks||this.ended)return this.request;
  // Queue rather than poll. No lock-stealing or time-based eviction.
  const abort=new AbortController();this.abort=abort;
  try{
   this.request=Promise.resolve(this.locks.request(SAVE_LOCK,{mode:'exclusive',signal:abort.signal},async lock=>{
    if(this.ended)return;
    if(!lock)throw Error('Save writer lock unavailable');
    const hold=new Promise(resolve=>{this.release=resolve;});
    this.state='owned';this.inspectRecovery();this.snapshot();this.notify();
    await hold;
   })).catch(error=>{
    if(this.ended)return;
    this.state='unavailable';this.recoveryError=error;this.notify();
   });
  }catch(error){this.state='unavailable';this.recoveryError=error;this.notify();}
  return this.request;
 }
 stop(){
  if(this.ended)return;
  this.ended=true;this.state='closed';
  if(this.release)this.release();else this.abort?.abort();
 }
 conflict(error){
  if(this.conflicted||this.ended)return;
  this.conflicted=true;this.notify();try{this.onConflict?.(error);}catch{}
 }
 storageChanged(event){
  if(this.ended||this.transient)return;
  if(event.storageArea&&event.storageArea!==this.raw)return;
  if(event.key!==null&&event.key!==RECOVERY_KEY&&!isSaveKey(event.key))return;
  if(this.state==='waiting'){
   // Waiting clients have no running game; refresh only upon lock grant.
   return;
  }
  if(this.state==='owned'||this.state==='fallback'){
   // A queued event from the former lock holder may arrive after grant.
   // Compare actual bytes with the newly captured/current baseline.
   try{
    if(event.key!==null){if(this.matches(event.key))return;}
    else{
     const keys=new Set(this.expected.keys());
     for(let i=0;i<this.raw.length;i++){const k=this.raw.key(i);if(isSaveKey(k)||k===RECOVERY_KEY)keys.add(k);}
     if([...keys].every(k=>this.matches(k)))return;
    }
   }catch{}
   this.conflict(Error('Another page changed saved game data'));
  }
 }
 assertWriter(){
  if(this.ended||this.conflicted||!['owned','fallback'].includes(this.state))throw Error('Saved game writes are blocked');
  if(this.recoveryError||this.recoveryRaw!==null&&!this.activeJournal)throw Error('Saved game recovery is required');
  if(!this.transient){
   const current=this.raw.getItem(RECOVERY_KEY);
   if(current!==(this.activeJournal??this.recoveryRaw)){
    const error=Error('Saved game recovery journal changed externally');
    this.conflict(error);throw error;
   }
  }
 }
 write(key,value){
  if(key===RECOVERY_KEY)throw Error('Recovery journal is reserved');
  if(!isSaveKey(key)){if(value===null)this.raw.removeItem(key);else this.raw.setItem(key,value);return;}
  this.assertWriter();this.checkKey(key);
  let failure,threw=false;
  try{if(value===null)this.raw.removeItem(key);else this.raw.setItem(key,value);}
  catch(error){threw=true;failure=error;}
  if(!this.transient){
   // A failed API can have written the requested bytes. Recognize only
   // the prior or requested state, never adopt an unrelated value.
   let actual;
   try{actual=this.raw.getItem(key);}catch(error){this.conflict(error);throw error;}
   if(actual===value)this.remember(key,value);
   else if(actual!==this.expectedValue(key)){
    const error=Error('Another page changed saved game data');this.conflict(error);throw error;
   }else if(!threw){throw Error('Saved game write could not be verified');}
  }
  if(threw)throw failure;
 }
 begin(before,after){
  this.assertWriter();
  if(this.activeJournal)throw Error('Nested save transaction');
  if(before.length!==after.length||before.some(([k],i)=>k!==after[i][0]))throw Error('Invalid save transaction');
  for(const [key,value] of before){this.checkKey(key);if(this.raw.getItem(key)!==value)throw Error('Save transaction preimage changed');}
  const entries=before.map(([k,v],i)=>[k,v,after[i][1]]);
  if(entries.some(([k,b,a])=>!isSaveKey(k)||!valueOK(b)||!valueOK(a)))throw Error('Invalid save transaction');
  const changed=entries.filter(([,b,a])=>b!==a);
  if(!changed.length)return false;
  const encoded=JSON.stringify({version:1,entries:changed});
  if(encoded.length>MAX_JOURNAL_CHARS)throw Error(quotaMessage);
  decodeJournal(encoded);
  // Journal is written and read back before any profile mutation.
  try{this.raw.setItem(RECOVERY_KEY,encoded);}
  catch(error){
   // A faulting implementation can write then throw. Keep the marker
   // visible and fail closed instead of assuming it is absent.
   this.inspectRecovery();this.snapshot();this.notify();
   if(this.recoveryRaw!==null||this.recoveryError)throw new StorageRollbackError('Recovery journal could not be verified',[],error);
   if(isQuotaError(error))throw Error(quotaMessage,{cause:error});
   throw error;
  }
  try{
   if(this.raw.getItem(RECOVERY_KEY)!==encoded)throw Error('Recovery journal could not be verified');
  }catch(error){
   this.inspectRecovery();this.snapshot();this.notify();throw new StorageRollbackError('Recovery journal could not be verified',[],error);
  }
  this.remember(RECOVERY_KEY,encoded);this.activeJournal=encoded;return true;
 }
 finish(committed){
  const expected=this.activeJournal;
  if(!expected)throw Error('No active save transaction');
  const entries=decodeJournal(expected);
  try{
   for(const [key,before,after] of entries){
    this.checkKey(key);
    if(this.raw.getItem(key)!==(committed?after:before))throw Error('Save transaction readback failed');
   }
  }catch(error){
   this.quarantine();throw new StorageRollbackError('Backup write failed; storage rollback also failed. Keep your exported backup.',[],error);
  }
  this.activeJournal=null;
  this.clearJournal(expected);
 }
 clearJournal(expected){
  let cause;
  try{
   if(this.raw.getItem(RECOVERY_KEY)!==expected)throw Error('Recovery journal changed');
   this.raw.removeItem(RECOVERY_KEY);
  }catch(error){cause=error;}
  let cleared=false;
  try{cleared=this.raw.getItem(RECOVERY_KEY)===null;}catch(error){cause??=error;}
  this.inspectRecovery();
  if(!cleared||this.recoveryError||this.recoveryRaw!==null){
   const error=new StorageRollbackError('Backup write failed; storage rollback also failed. Keep your exported backup.',[],cause);
   this.notify();throw error;
  }
  this.remember(RECOVERY_KEY,null);this.notify();
 }
 // Called on an uncertain rollback to turn the in-flight marker into a
 // recovery-required state. Do not clear it or invent a successful commit.
 quarantine(){
  this.activeJournal=null;this.inspectRecovery();this.snapshot();this.notify();
 }
 recover(action){
  if(!this.canRecover)throw Error('Recovery requires the save writer lock');
  const raw=this.recoveryRaw;
  if(this.raw.getItem(RECOVERY_KEY)!==raw)throw Error('Recovery journal changed');
  const entries=decodeJournal(raw);
  const current=entries.map(([k])=>this.raw.getItem(k));
  if(entries.some(([,before,after],i)=>current[i]!==before&&current[i]!==after))throw Error('Saved data changed outside this transaction. Export readable backups.');
  if(action==='keep'){
   if(!entries.every(([,before],i)=>current[i]===before)&&!entries.every(([, ,after],i)=>current[i]===after))
    throw Error('Incomplete transaction. Restore the previous saved data.');
  }else if(action==='restore'){
   // Reclaim space before restoring values which grow storage. This
   // handles rename and import recovery even when the journal itself
   // consumes the remaining quota. Reverse-order ties stay deterministic.
   const ordered=entries.map((entry,i)=>({entry,i,delta:entryCost(entry[0],entry[1])-entryCost(entry[0],current[i])}))
    .sort((a,b)=>a.delta-b.delta||b.i-a.i);
   for(const {entry:[key,before,after]} of ordered){
    if(this.raw.getItem(RECOVERY_KEY)!==raw)throw Error('Recovery journal changed');
    const actual=this.raw.getItem(key);
    if(actual!==before&&actual!==after)throw Error('Saved data changed outside this transaction. Export readable backups.');
    if(actual!==before){
     let cause;
     try{if(before===null)this.raw.removeItem(key);else this.raw.setItem(key,before);}catch(error){cause=error;}
     if(this.raw.getItem(key)!==before){
      if(isQuotaError(cause))throw Error('Not enough storage space to restore saved data. The recovery journal has been retained.',{cause});
      throw Error('Recovery could not restore '+key,{cause});
     }
    }
    this.remember(key,before);
   }
   if(!entries.every(([key,before])=>this.raw.getItem(key)===before))throw Error('Recovery readback failed');
  }else throw Error('Unknown recovery action');
  this.clearJournal(raw);this.snapshot();this.notify();
 }
}
