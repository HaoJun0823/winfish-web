// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {SaveCoordinator,SAVE_LOCK,RECOVERY_KEY,isSaveKey} from '../examples/classic/storage-coordination.mjs';
import {ProfileManager,StorageRollbackError,profileKey,saveProfile,loadProfile,newProfile,exportBackup,importBackup} from '../dist/index.js';
const selected='winfish-web:selected-profile:v1',alice=profileKey('Alice'),bob=profileKey('Bob');
function storage(){
 const map=new Map(),writes=[];
 return {map,writes,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  setItem(k,v){writes.push(['set',k,v]);map.set(k,v);},removeItem(k){writes.push(['remove',k]);map.delete(k);}};
}
function lockQueue(){
 let holder=null;const queue=[];
 const pump=()=>{
  if(holder)return;
  const item=queue.shift();if(!item)return;
  item.signal.removeEventListener('abort',item.abort);
  holder=item;Promise.resolve().then(()=>item.callback({name:SAVE_LOCK,mode:'exclusive'})).then(item.resolve,item.reject).finally(()=>{holder=null;pump();});
 };
 return {request(name,options,callback){
  assert.equal(name,SAVE_LOCK);assert.equal(options.mode,'exclusive');
  return new Promise((resolve,reject)=>{
   const item={callback,resolve,reject,signal:options.signal,abort:()=>{
    const i=queue.indexOf(item);if(i>=0){queue.splice(i,1);reject(Error('aborted'));}
   }};
   queue.push(item);item.signal.addEventListener('abort',item.abort,{once:true});pump();
  });
 }};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const journal=(entries)=>JSON.stringify({version:1,entries});
const setup=()=>{const raw=storage();new ProfileManager(raw).create('Alice');return raw;};
test('One writer at a time, handoff refreshes saved bytes and ignores delayed events',async()=>{
 const raw=setup(),locks=lockQueue(),first=new SaveCoordinator(raw,{locks}),second=new SaveCoordinator(raw,{locks});
 first.start();second.start();await tick();
 assert.equal(first.writable,true);assert.equal(second.writable,false);
 assert.throws(()=>new ProfileManager(second.storage).create('Bob'),/blocked/);
 const p=loadProfile('Alice',first.storage);p.shells=4321;saveProfile(p,first.storage);
 second.storageChanged({key:alice,storageArea:raw});assert.equal(second.conflicted,false);
 first.stop();await first.request;await tick();
 assert.equal(second.writable,true);assert.equal(loadProfile('Alice',second.storage).shells,4321);
 second.storageChanged({key:alice,oldValue:'old',newValue:'older',storageArea:raw});
 second.storageChanged({key:RECOVERY_KEY,storageArea:raw});assert.equal(second.conflicted,false);
 assert.throws(()=>saveProfile(p,first.storage),/blocked/);
 second.stop();await second.request;
});
test('Cancelled queued writer never receives ownership and third writer proceeds',async()=>{
 const raw=storage(),locks=lockQueue(),a=new SaveCoordinator(raw,{locks}),b=new SaveCoordinator(raw,{locks}),c=new SaveCoordinator(raw,{locks});
 a.start();b.start();c.start();await tick();b.stop();await b.request;
 a.stop();await a.request;await tick();
 assert.equal(b.state,'closed');assert.equal(c.writable,true);c.stop();await c.request;
});
test('Lock request rejection fails closed, not silently downgraded to unlocked writes',async()=>{
 const raw=storage(),c=new SaveCoordinator(raw,{locks:{request:()=>Promise.reject(Error('denied'))}});
 c.start();await c.request;assert.equal(c.state,'unavailable');assert.equal(c.writable,false);
 assert.throws(()=>new ProfileManager(c.storage).create('Alice'),/blocked/);assert.equal(raw.map.size,0);
});
test('Raw external change is caught before stale checkpoint even without storage event',()=>{
 const raw=setup(),errors=[],c=new SaveCoordinator(raw,{onConflict:e=>errors.push(e)});
 const stale=loadProfile('Alice',c.storage);saveProfile({...stale,shells:700},raw);
 assert.throws(()=>saveProfile({...stale,shells:300},c.storage),/Another page/);
 assert.equal(loadProfile('Alice',raw).shells,700);assert.equal(c.writable,false);assert.equal(errors.length,1);
});
test('External storage events affect only protected keys and ignore unrelated preferences',()=>{
 const raw=setup(),c=new SaveCoordinator(raw);raw.setItem('winfish-web:language:v1','zh-CN');
 c.storageChanged({key:'winfish-web:language:v1',storageArea:raw});assert.equal(c.writable,true);
 raw.removeItem(alice);c.storageChanged({key:alice,storageArea:raw});
 assert.equal(c.conflicted,true);assert.throws(()=>new ProfileManager(c.storage).create('Bob'),/blocked/);
});
test('Successful rename writes journal first, verifies results and clears journal last',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),pm=new ProfileManager(c.storage);
 raw.writes.length=0;pm.rename('Alice','Bob');
 assert.equal(raw.writes[0][1],RECOVERY_KEY);assert.deepEqual(raw.writes.at(-1),['remove',RECOVERY_KEY]);
 const j=JSON.parse(raw.writes[0][2]);assert.equal(j.version,1);assert.equal(j.entries.length,3);
 assert.equal(raw.getItem(alice),null);assert.equal(pm.selected,'Bob');assert.equal(raw.getItem(RECOVERY_KEY),null);assert.equal(c.writable,true);
});
test('Quota denial before journal creation causes no profile changes',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),before=[...raw.map],set=raw.setItem.bind(raw),err=Error('quota');
 raw.setItem=(k,v)=>{if(k===RECOVERY_KEY)throw err;set(k,v);};
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Bob'),e=>e===err);
 assert.deepEqual([...raw.map],before);assert.equal(c.writable,true);
});
test('Write-then-throw on journal creation leaves explicit recovery without profile mutation',()=>{
 const raw=setup(),before=raw.getItem(alice),c=new SaveCoordinator(raw),set=raw.setItem.bind(raw);
 raw.setItem=(k,v)=>{set(k,v);if(k===RECOVERY_KEY)throw Error('journal after-write error');};
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Bob'),StorageRollbackError);
 assert.equal(raw.getItem(alice),before);assert.equal(raw.getItem(bob),null);assert.equal(c.canRecover,true);
 c.recover('keep');assert.equal(raw.getItem(RECOVERY_KEY),null);assert.equal(c.writable,true);
});
test('Verified rollback clears journal and rethrows original error',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),before=raw.getItem(alice),set=raw.setItem.bind(raw),err=Error('selection denied');
 raw.setItem=(k,v)=>{if(k===selected)throw err;set(k,v);};
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Bob'),e=>e===err);
 assert.equal(raw.getItem(alice),before);assert.equal(raw.getItem(bob),null);assert.equal(raw.getItem(RECOVERY_KEY),null);assert.equal(c.writable,true);
});
test('Uncertain rollback is durable and a fresh coordinator restores exact original bytes',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),before=raw.getItem(alice),set=raw.setItem.bind(raw);let failing=false;
 raw.setItem=(k,v)=>{if(k===selected){failing=true;throw Error('selection denied');}if(failing&&k===alice)throw Error('restore denied');set(k,v);};
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Bob'),StorageRollbackError);
 assert.equal(c.activeJournal,null);assert.equal(c.writable,false);assert.equal(c.canRecover,true);assert.ok(raw.getItem(RECOVERY_KEY));
 assert.throws(()=>saveProfile(newProfile('Alice'),c.storage),/recovery/);
 raw.setItem=set;const fresh=new SaveCoordinator(raw);assert.equal(fresh.canRecover,true);
 fresh.recover('restore');assert.equal(raw.getItem(alice),before);assert.equal(raw.getItem(selected),'Alice');assert.equal(raw.getItem(bob),null);assert.equal(raw.getItem(RECOVERY_KEY),null);
});
test('Mixed interrupted transaction cannot be kept; restoration can be retried after a failure',()=>{
 const raw=setup(),before=raw.getItem(alice),after=JSON.stringify({...JSON.parse(before),name:'Bob'});
 raw.setItem(bob,after);raw.removeItem(alice);raw.setItem(RECOVERY_KEY,journal([[bob,null,after],[alice,before,null],[selected,'Alice','Bob']]));
 const c=new SaveCoordinator(raw);assert.throws(()=>c.recover('keep'),/Incomplete/);
 const set=raw.setItem.bind(raw);raw.setItem=(k,v)=>{if(k===alice)throw Error('denied');set(k,v);};
 assert.throws(()=>c.recover('restore'),/could not restore/);assert.ok(raw.getItem(RECOVERY_KEY));
 raw.setItem=set;c.recover('restore');assert.equal(raw.getItem(alice),before);assert.equal(raw.getItem(bob),null);assert.equal(c.writable,true);
});
test('Complete transaction may be kept after journal removal failure',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),remove=raw.removeItem.bind(raw);
 raw.removeItem=k=>{if(k===RECOVERY_KEY)throw Error('remove denied');remove(k);};
 assert.throws(()=>new ProfileManager(c.storage).rename('Alice','Bob'),StorageRollbackError);
 const after=raw.getItem(bob);assert.ok(after);assert.equal(c.writable,false);
 raw.removeItem=remove;const fresh=new SaveCoordinator(raw);fresh.recover('keep');
 assert.equal(raw.getItem(bob),after);assert.equal(raw.getItem(alice),null);assert.equal(raw.getItem(selected),'Bob');
});
test('Unrelated newer bytes prevent recovery without overwriting anything',()=>{
 const raw=setup(),before=raw.getItem(alice),after=JSON.stringify({...JSON.parse(before),shells:900});
 raw.setItem(RECOVERY_KEY,journal([[alice,before,after]]));saveProfile({...newProfile('Alice'),shells:888},raw);
 const c=new SaveCoordinator(raw),old=[...raw.map];assert.throws(()=>c.recover('restore'),/outside/);assert.throws(()=>c.recover('keep'),/outside/);assert.deepEqual([...raw.map],old);
});
test('Corrupt, duplicate and non-save journal keys fail closed',()=>{
 for(const invalid of ['bad',journal([[alice,null,'a'],[alice,null,'b']]),journal([['winfish-web:language:v1',null,'en']]),journal([[RECOVERY_KEY,null,'x']])]){
  const raw=storage();raw.setItem(RECOVERY_KEY,invalid);const c=new SaveCoordinator(raw);
  assert.equal(c.writable,false);assert.equal(c.canRecover,false);assert.ok(c.recoveryError);assert.throws(()=>c.recover('restore'));
 }
 assert.equal(isSaveKey(profileKey('你好')),true);assert.equal(isSaveKey('winfish-web:classic:v1:%zz'),false);
});
test('Transient fallback does not persist a journal or require shared locks',()=>{
 const raw=storage(),c=new SaveCoordinator(raw,{transient:true,locks:{request(){throw Error('must not call');}}});
 new ProfileManager(c.storage).create('Alice');assert.equal(c.writable,true);assert.equal(raw.getItem(RECOVERY_KEY),null);
 c.storageChanged({key:alice});assert.equal(c.conflicted,false);
});
test('Backup imports journal both profile and global records',()=>{
 const raw=setup(),c=new SaveCoordinator(raw),backup=exportBackup('Alice',c.storage);backup.profile.shells=1234;
 raw.writes.length=0;importBackup(JSON.stringify(backup),c.storage);
 const j=JSON.parse(raw.writes[0][2]);assert.equal(raw.writes[0][1],RECOVERY_KEY);
 assert.ok(j.entries.some(e=>e[0]==='winfish-web:time-trial-scores:v1'));assert.ok(j.entries.some(e=>e[0]==='winfish-web:challenge-scores:v1'));
 assert.equal(loadProfile('Alice',c.storage).shells,1234);assert.equal(raw.getItem(RECOVERY_KEY),null);
});
