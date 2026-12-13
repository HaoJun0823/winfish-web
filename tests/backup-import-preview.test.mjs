// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,profileKey,saveProfile,loadProfile,exportBackup,prepareBackupImport,assertBackupImportPreview,importBackup,BackupPreviewChangedError} from '../dist/index.js';
const alice=profileKey('Alice'),trial='winfish-web:time-trial-scores:v1',challenge='winfish-web:challenge-scores:v1',adventure='winfish-web:adventure-scores:v1',selected='winfish-web:selected-profile:v1';
function store(){
 const map=new Map(),writes=[];
 return {map,writes,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  setItem(k,v){writes.push(k);map.set(k,v);},removeItem(k){writes.push(k);map.delete(k);}};
}
function fixture(){
 const storage=store();saveProfile({...newProfile('Alice'),shells:642},storage);
 storage.setItem(selected,'Alice');const b=exportBackup('Alice',storage);b.profile.shells=200;
 storage.writes.length=0;return {storage,b,text:JSON.stringify(b)};
}
test('Read-only preview identifies existing progress and exact affected keys',()=>{
 const f=fixture(),p=prepareBackupImport(f.text,f.storage);
 assert.equal(p.targetStatus,'valid');assert.equal(p.existing.shells,642);assert.equal(p.backup.profile.shells,200);
 assert.deepEqual(p.before.map(e=>e[0]),[alice,trial,challenge,selected]);
 assert.deepEqual(p.changedKeys,[alice,trial,challenge]);assert.deepEqual(f.storage.writes,[]);
 assert.ok(Object.isFrozen(p.before)&&p.before.every(Object.isFrozen));
 importBackup(p.text,f.storage,p);assert.equal(loadProfile('Alice',f.storage).shells,200);
});
test('A changed target profile after preview refuses import before any write',()=>{
 const f=fixture(),p=prepareBackupImport(f.text,f.storage);
 saveProfile({...newProfile('Alice'),shells:999},f.storage);f.storage.writes.length=0;
 assert.throws(()=>importBackup(p.text,f.storage,p),BackupPreviewChangedError);
 assert.equal(loadProfile('Alice',f.storage).shells,999);assert.deepEqual(f.storage.writes,[]);
});
test('Changed shared records or selected player invalidate the preview',()=>{
 for(const key of [trial,challenge,selected]){
  const f=fixture(),p=prepareBackupImport(f.text,f.storage);
  f.storage.setItem(key,'external');f.storage.writes.length=0;
  assert.throws(()=>assertBackupImportPreview(p,f.storage),BackupPreviewChangedError);
  assert.throws(()=>importBackup(p.text,f.storage,p),BackupPreviewChangedError);assert.deepEqual(f.storage.writes,[]);
 }
});
test('Adventure records not included in a legacy backup remain outside its write set',()=>{
 const f=fixture(),p=prepareBackupImport(f.text,f.storage);
 f.storage.setItem(adventure,'preserve original raw value');f.storage.writes.length=0;
 assertBackupImportPreview(p,f.storage);importBackup(p.text,f.storage,p);
 assert.equal(f.storage.getItem(adventure),'preserve original raw value');assert.ok(!f.storage.writes.includes(adventure));
});
test('Adventure records included in a backup are guarded',()=>{
 const f=fixture();f.b.adventureRecords=Array.from({length:21},()=>[]);
 const p=prepareBackupImport(JSON.stringify(f.b),f.storage);
 assert.ok(p.before.some(e=>e[0]===adventure));f.storage.setItem(adventure,'changed');f.storage.writes.length=0;
 assert.throws(()=>importBackup(p.text,f.storage,p),BackupPreviewChangedError);assert.deepEqual(f.storage.writes,[]);
});
test('New and corrupt destinations are distinguished without normalization',()=>{
 const f=fixture();f.storage.map.delete(alice);
 assert.equal(prepareBackupImport(f.text,f.storage).targetStatus,'new');
 f.storage.map.set(alice,'broken JSON');const p=prepareBackupImport(f.text,f.storage);
 assert.equal(p.targetStatus,'unreadable');assert.equal(p.before[0][1],'broken JSON');
 assert.equal(f.storage.getItem(alice),'broken JSON');assert.deepEqual(f.storage.writes,[]);
});
test('A preview cannot be reused for different backup content',()=>{
 const f=fixture(),p=prepareBackupImport(f.text,f.storage);
 f.b.profile.shells=777;
 assert.throws(()=>importBackup(JSON.stringify(f.b),f.storage,p),BackupPreviewChangedError);
 assert.deepEqual(f.storage.writes,[]);
});
