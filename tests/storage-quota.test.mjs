// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import * as coordination from '../examples/classic/storage-coordination.mjs';
import {ProfileManager,profileKey,newProfile,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
const {SaveCoordinator,RECOVERY_KEY,openClientStorage}=coordination;
const alice=profileKey('Alice'),carol=profileKey('Carol'),selected='winfish-web:selected-profile:v1';
const quota=()=>Object.assign(Error('fixture capacity exceeded'),{name:'QuotaExceededError'});
function storage(){
 const map=new Map(),writes=[];
 const size=()=>[...map].reduce((n,[k,v])=>n+k.length+v.length,0);
 return {map,writes,size,limit:Infinity,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  setItem(k,v){
   writes.push(['set',k,v]);const old=map.get(k);
   const next=size()-(old===undefined?0:k.length+old.length)+k.length+v.length;
   if(next>this.limit)throw quota();
   map.set(k,v);
  },removeItem(k){writes.push(['remove',k]);map.delete(k);}};
}
const snapshot=s=>[...s.map].sort((a,b)=>a[0].localeCompare(b[0]));
function seed(){const s=storage();new ProfileManager(s).create('Alice');return s;}
const journal=entries=>JSON.stringify({version:1,entries});
test('Readable full persistent storage is retained without a write probe',()=>{
 const raw=seed(),before=snapshot(raw);raw.limit=raw.size();raw.writes.length=0;
 const choice=openClientStorage(()=>raw);
 assert.equal(choice.storage,raw);assert.equal(choice.transient,false);assert.deepEqual(raw.writes,[]);
 assert.deepEqual(snapshot(raw),before);assert.deepEqual(new ProfileManager(choice.storage).names(),['Alice']);
});
test('Inaccessible persistent reads retain the explicitly transient fallback',()=>{
 for(const get of [()=>{throw Error('denied');},()=>({get length(){throw Error('denied');}})]){
  const choice=openClientStorage(get);assert.equal(choice.transient,true);
  const c=new SaveCoordinator(choice.storage,{transient:choice.transient});new ProfileManager(c.storage).create('Alice');
  assert.deepEqual(new ProfileManager(c.storage).names(),['Alice']);assert.equal(choice.storage.getItem(RECOVERY_KEY),null);
 }
});
test('No-op selection at exact quota does not create a journal or issue a write',()=>{
 const raw=seed(),c=new SaveCoordinator(raw),before=snapshot(raw);raw.limit=raw.size();raw.writes.length=0;
 assert.equal(new ProfileManager(c.storage).select('Alice').name,'Alice');
 assert.deepEqual(raw.writes,[]);assert.deepEqual(snapshot(raw),before);assert.equal(c.writable,true);
});
test('No-op transactions still refuse stale external preimages',()=>{
 const raw=seed(),c=new SaveCoordinator(raw);
 raw.setItem(selected,'Carol'); // the stale coordinator must not bless this
 saveProfile(newProfile('Carol'),raw);
 assert.throws(()=>new ProfileManager(c.storage).select('Carol'),/Another page/);
 assert.equal(c.conflicted,true);assert.equal(raw.getItem(RECOVERY_KEY),null);
});
test('Identical backup import performs no durable writes after canonicalization',()=>{
 const raw=seed(),c=new SaveCoordinator(raw);
 const b=JSON.stringify(exportBackup('Alice',c.storage));importBackup(b,c.storage);
 const identical=JSON.stringify(exportBackup('Alice',c.storage)),before=snapshot(raw);
 raw.limit=raw.size();raw.writes.length=0;importBackup(identical,c.storage);
 assert.deepEqual(raw.writes,[]);assert.deepEqual(snapshot(raw),before);
});
test('Changed backup journals only changed bytes, not unchanged global records',()=>{
 const raw=seed(),c=new SaveCoordinator(raw);importBackup(JSON.stringify(exportBackup('Alice',c.storage)),c.storage);
 const backup=exportBackup('Alice',c.storage);backup.profile.shells=4321;
 raw.writes.length=0;importBackup(JSON.stringify(backup),c.storage);
 assert.equal(raw.writes[0][1],RECOVERY_KEY);
 const entries=JSON.parse(raw.writes[0][2]).entries;
 assert.deepEqual(entries.map(e=>e[0]),[alice]);assert.deepEqual(raw.writes.map(e=>e[1]),[RECOVERY_KEY,alice,RECOVERY_KEY]);
 assert.equal(loadProfile('Alice',c.storage).shells,4321);
});
test('True journal quota refusal preserves preimages and gives a specific error',()=>{
 const raw=seed(),c=new SaveCoordinator(raw),before=snapshot(raw);raw.limit=raw.size();raw.writes.length=0;
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Carol'),e=>/Not enough storage space to record/.test(e.message)&&e.cause?.name==='QuotaExceededError');
 assert.deepEqual(snapshot(raw),before);assert.equal(c.writable,true);assert.deepEqual(raw.writes.map(e=>e[1]),[RECOVERY_KEY]);
});
test('Full-quota rename recovery removes newly created profile before restoring old bytes',()=>{
 const raw=seed(),before=snapshot(raw),a=raw.getItem(alice),b=JSON.stringify({...JSON.parse(a),name:'Carol'});
 raw.setItem(carol,b);raw.removeItem(alice);raw.setItem(selected,'Carol');
 raw.setItem(RECOVERY_KEY,journal([[carol,null,b],[alice,a,null],[selected,'Alice','Carol']]));
 const c=new SaveCoordinator(raw);raw.limit=raw.size();raw.writes.length=0;
 c.recover('restore');assert.deepEqual(snapshot(raw),before);assert.equal(c.writable,true);
 assert.equal(raw.writes[0][0],'remove');assert.equal(raw.writes[0][1],carol);
});
test('Recovery with insufficient space keeps journal and retries after unrelated bytes are freed',()=>{
 const raw=seed(),a=raw.getItem(alice)+' '.repeat(4096),b=raw.getItem(alice);
 raw.setItem('fixture-unrelated','X'.repeat(8192));raw.setItem(RECOVERY_KEY,journal([[alice,a,b]]));
 const expected=raw.getItem(RECOVERY_KEY),c=new SaveCoordinator(raw);raw.limit=raw.size();
 assert.throws(()=>c.recover('restore'),/Not enough storage space to restore/);
 assert.equal(raw.getItem(RECOVERY_KEY),expected);assert.equal(raw.getItem(alice),b);assert.equal(c.canRecover,true);
 raw.removeItem('fixture-unrelated');c.recover('restore');
 assert.equal(raw.getItem(alice),a);assert.equal(raw.getItem(RECOVERY_KEY),null);assert.equal(c.writable,true);
});
test('Recovery still rejects a third value before reclaiming any profile space',()=>{
 const raw=seed(),a=raw.getItem(alice),b=JSON.stringify({...JSON.parse(a),name:'Carol'});
 raw.setItem(carol,b);raw.setItem(alice,JSON.stringify({...JSON.parse(a),shells:9876}));
 raw.setItem(RECOVERY_KEY,journal([[carol,null,b],[alice,a,null]]));
 const c=new SaveCoordinator(raw),before=snapshot(raw);raw.writes.length=0;
 assert.throws(()=>c.recover('restore'),/outside/);assert.deepEqual(snapshot(raw),before);assert.deepEqual(raw.writes,[]);
});
