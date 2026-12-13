// SPDX-License-Identifier: AGPL-3.0-only
// Exact v1 serialized journal limit, with synthetic raw values. This
// does not estimate a browser's actual remaining persistent quota.
import assert from 'node:assert/strict';
import {SaveCoordinator,RECOVERY_KEY} from '../../examples/classic/storage-coordination.mjs';
import {commitStorageChanges} from '../../dist/gameplay/StorageTransaction.js';
import {profileKey} from '../../dist/index.js';
const key=profileKey('Alice'),limit=4*1024*1024;
const journal=(before,after)=>JSON.stringify({version:1,entries:[[key,before,after]]});
function store(value){
 const map=new Map([[key,value]]),writes=[];
 return {map,writes,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  setItem(k,v){writes.push([k,v.length]);map.set(k,v);},removeItem(k){writes.push([k,null]);map.delete(k);}};
}
const next='B',overhead=journal('',next).length,results=[];
for(const delta of [-1,0,1]){
 const before='A'.repeat(limit-overhead+delta),raw=store(before),c=new SaveCoordinator(raw);
 const length=journal(before,next).length;
 assert.equal(length,limit+delta);
 if(delta<=0){
  commitStorageChanges(c.storage,[[key,next]],'rollback failed');
  assert.equal(raw.getItem(key),next);assert.equal(raw.getItem(RECOVERY_KEY),null);
  assert.deepEqual(raw.writes,[[RECOVERY_KEY,length],[key,1],[RECOVERY_KEY,null]]);
 }else{
  assert.throws(()=>commitStorageChanges(c.storage,[[key,next]],'rollback failed'),/Not enough storage space/);
  assert.equal(raw.getItem(key),before);assert.equal(raw.getItem(RECOVERY_KEY),null);assert.deepEqual(raw.writes,[]);
 }
 results.push({journalChars:length,allowed:delta<=0,actualWrites:raw.writes.length,expected:delta<=0?'commit':'refuse without mutation'});
}
const large='A'.repeat(limit+1),raw=store(large),c=new SaveCoordinator(raw);
commitStorageChanges(c.storage,[[key,large]],'rollback failed');
assert.equal(raw.getItem(key),large);assert.deepEqual(raw.writes,[]);
console.log(JSON.stringify({scope:'Synthetic serialized journal character-cap test, not browser disk quota',limit,results,oversizedNoOpWrites:raw.writes.length},null,2));
