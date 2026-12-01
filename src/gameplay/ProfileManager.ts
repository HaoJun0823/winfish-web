// SPDX-License-Identifier: AGPL-3.0-only
// ProfileMgr.cpp: case-insensitive names, create/rename/delete, user-specific saves.
// Local browser storage replaces users.dat; no automatic eviction on reaching cap.
import {loadProfile,newProfile,profileKey,type ClassicProfile,type ProfileStorage} from './Profile.js';
export interface ProfileDirectoryStorage extends ProfileStorage{readonly length:number;key(index:number):string|null;removeItem(key:string):void;}
const PREFIX='winfish-web:classic:v1:',SELECTED='winfish-web:selected-profile:v1';
export const MAX_PROFILES=200;
const folded=(s:string)=>s.toLowerCase();
export function validatePlayerName(name:unknown):string{
 if(typeof name!=='string'||!/^[\x20-\x7e]{1,15}$/.test(name)||!name.trim())throw Error('Player name must contain 1–15 supported Latin characters.');
 return name;
}
export interface ProfileEntry{name:string;profile:ClassicProfile|null;error?:string;}
export function storedProfileNames(storage:Pick<ProfileDirectoryStorage,'length'|'key'>):string[]{
 const names=new Set<string>();
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);if(!key?.startsWith(PREFIX))continue;
  try{const name=decodeURIComponent(key.slice(PREFIX.length));if(profileKey(name)===key){validatePlayerName(name);names.add(name);}}catch{}
 }
 return [...names].sort((a,b)=>folded(a).localeCompare(folded(b))||a.localeCompare(b));
}
export class ProfileManager{
 constructor(private readonly storage:ProfileDirectoryStorage){}
 names(){return storedProfileNames(this.storage);}
 entries():ProfileEntry[]{return this.names().map(name=>{try{return {name,profile:loadProfile(name,this.storage)};}catch(e){return {name,profile:null,error:String(e)};}});}
 get selected(){const name=this.storage.getItem(SELECTED);return name&&this.names().includes(name)?name:null;}
 private require(name:string){if(!this.names().includes(name))throw Error('Player not found: '+name);return name;}
 private transaction(changes:readonly (readonly [string,string|null])[]){
  const before=changes.map(([k])=>[k,this.storage.getItem(k)] as const);
  try{for(const [k,v] of changes)if(v===null)this.storage.removeItem(k);else this.storage.setItem(k,v);}
  catch(e){let failed=false;for(const [k,v] of [...before].reverse())try{if(v===null)this.storage.removeItem(k);else this.storage.setItem(k,v);}catch{failed=true;}
   if(failed)throw Error('Profile operation failed and rollback failed. Keep your exported backups.');throw e;}
 }
 create(input:string){
  const name=validatePlayerName(input.trim()),names=this.names();
  if(names.some(n=>folded(n)===folded(name)))throw Error('A player with that name already exists.');
  if(names.length>=MAX_PROFILES)throw Error('Player limit reached. Export and delete an unwanted player first.');
  const profile=newProfile(name);
  this.transaction([[profileKey(name),JSON.stringify({version:1,...profile})],[SELECTED,name]]);
  return profile;
 }
 select(name:string){
  this.require(name);const profile=loadProfile(name,this.storage);
  this.transaction([[SELECTED,name]]);return profile;
 }
 ensure(input:string){
  const name=validatePlayerName(input.trim()),names=this.names();
  if(names.includes(name))return this.select(name);
  const matches=names.filter(n=>folded(n)===folded(name));
  if(matches.length>1)throw Error('Multiple legacy players differ only by case. Select the exact name.');
  return matches.length?this.select(matches[0]):this.create(name);
 }
 rename(oldName:string,input:string){
  this.require(oldName);const name=validatePlayerName(input.trim());
  if(name===oldName)return loadProfile(oldName,this.storage);
  if(this.names().some(n=>n!==oldName&&folded(n)===folded(name)))throw Error('A player with that name already exists.');
  const profile={...loadProfile(oldName,this.storage),name};
  const changes:[string,string|null][]=[[profileKey(name),JSON.stringify({version:1,...profile})],[profileKey(oldName),null]];
  changes.push([SELECTED,name]);
  this.transaction(changes);return profile;
 }
 transferShells(from:string,to:string,amount:number){
  this.require(from);this.require(to);
  if(from===to)throw Error('Choose a different player.');
  const source=loadProfile(from,this.storage),target=loadProfile(to,this.storage);
  if(!source.finishedGame&&source.tank===1)throw Error('Complete the first tank before transferring shells.');
  if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Enter a positive whole number of shells.');
  if(source.shells<amount)throw Error('Not enough shells.');
  if(target.shells+amount>9999999)throw Error('The recipient would exceed the shell limit.');
  source.shells-=amount;target.shells+=amount;
  this.transaction([[profileKey(from),JSON.stringify({version:1,...source})],[profileKey(to),JSON.stringify({version:1,...target})]]);
  return {source,target};
 }
 delete(name:string){
  this.require(name);const next=this.names().find(n=>n!==name)??null,changes:[string,string|null][]=[[profileKey(name),null]];
  if(this.selected===name)changes.push([SELECTED,next]);
  this.transaction(changes);return next;
 }
}
