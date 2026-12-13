// SPDX-License-Identifier: AGPL-3.0-only
import type {ProfileStorage} from './Profile.js';
type Entry=readonly [string,string|null];
export interface StorageTransactionJournal{
 /** Return false for a verified no-op; no finish/abandon follows. */
 begin(before:readonly Entry[],after:readonly Entry[]):boolean;
 finish(committed:boolean):void;
 abandon():void;
}
export interface MutableProfileStorage extends ProfileStorage{
 removeItem(key:string):void;readonly transactionJournal?:StorageTransactionJournal;
}
export class StorageRollbackError extends Error{
 constructor(message:string,readonly uncertainKeys:readonly string[],cause:unknown){
  super(message,{cause});this.name='StorageRollbackError';
 }
}
/** Synchronous local-storage transaction. Not a multi-tab lock or crash
 * journal. Restore only attempted keys, including the write that threw.
 * A throwing rollback operation is not proof of failure if readback
 * confirms the original bytes are already present. */
export function commitStorageChanges(storage:MutableProfileStorage,changes:readonly (readonly [string,string|null])[],rollbackMessage:string):void{
 const seen=new Set<string>();
 const before=changes.map(([k])=>{
  if(seen.has(k))throw Error('Duplicate storage transaction key');seen.add(k);
  return [k,storage.getItem(k)] as const;
 });
 const journal=storage.transactionJournal;
 if(journal&&!journal.begin(before,changes))return;
 // Unwrapped callers retain their original write/rollback sequence.
 // Journaled transactions omit identical values from both execution
 // and durable payload, after the journal validates all preimages.
 const work=changes.map(([k,v],i)=>({key:k,value:v,before:before[i][1]}))
  .filter(entry=>!journal||entry.value!==entry.before);
 let attempted=0;
 try{
  for(const {key:k,value:v} of work){
   attempted++;
   if(v===null)storage.removeItem(k);else storage.setItem(k,v);
  }
 }catch(error){
  const uncertain:string[]=[];
  for(const {key:k,before:v} of work.slice(0,attempted).reverse()){
   let matches=false;
   try{matches=storage.getItem(k)===v;}catch{}
   if(!matches){
    try{if(v===null)storage.removeItem(k);else storage.setItem(k,v);}catch{}
    try{matches=storage.getItem(k)===v;}catch{matches=false;}
   }
   if(!matches)uncertain.push(k);
  }
  if(uncertain.length){journal?.abandon();throw new StorageRollbackError(rollbackMessage,uncertain,error);}
  journal?.finish(false);
  throw error;
 }
 journal?.finish(true);
}
