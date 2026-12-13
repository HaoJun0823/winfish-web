// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {ProfileManager,StorageRollbackError,newProfile,saveProfile,loadProfile,profileKey,exportBackup,importBackup} from '../dist/index.js';
const selected='winfish-web:selected-profile:v1',trial='winfish-web:time-trial-scores:v1',challenge='winfish-web:challenge-scores:v1';
function storage(){
 const map=new Map(),writes=[];
 const s={map,writes,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
 setItem(k,v){writes.push(['set',k,v]);map.set(k,v);},removeItem(k){writes.push(['remove',k]);map.delete(k);}};
 return s;
}
const snap=s=>[...s.map].sort();
test('Persistent selection-write denial does not manufacture rollback failure on an unchanged key',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');const before=snap(s),error=Error('selection denied');
 const set=s.setItem.bind(s);s.setItem=(k,v)=>{if(k===selected)throw error;set(k,v);};
 assert.throws(()=>pm.rename('Alice','Bob'),e=>e===error);
 assert.deepEqual(snap(s),before);assert.equal(pm.selected,'Alice');assert.deepEqual(pm.names(),['Alice']);
});
test('Failed backup stops before untouched leaderboard writes; rollback restores exact prior profile bytes',()=>{
 const s=storage();saveProfile({...newProfile('Player'),shells:900},s);
 s.setItem(challenge,'[[],[],[],[]]');const before=snap(s),error=Error('trial quota'),set=s.setItem.bind(s);
 const calls=[];s.setItem=(k,v)=>{calls.push(k);if(k===trial||k===challenge)throw error;set(k,v);};
 const raw=exportBackup('Player',s);raw.profile.shells=100;
 assert.throws(()=>importBackup(JSON.stringify(raw),s),e=>e===error);
 assert.deepEqual(snap(s),before);assert.deepEqual(calls,[profileKey('Player'),trial,profileKey('Player')]);
});
test('Write then throw is included in rollback, not treated as untouched',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');const before=snap(s),error=Error('partial write');
 const set=s.setItem.bind(s);let once=true;s.setItem=(k,v)=>{set(k,v);if(once&&k===selected){once=false;throw error;}};
 assert.throws(()=>pm.create('Bob'),e=>e===error);
 assert.deepEqual(snap(s),before);assert.equal(pm.selected,'Alice');
});
test('Unrestorable key reports typed rollback uncertainty and preserves restored siblings',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');const before=snap(s),error=Error('selection denied');
 const set=s.setItem.bind(s),remove=s.removeItem.bind(s);let failing=false;
 s.setItem=(k,v)=>{if(k===selected){failing=true;throw error;}if(failing&&k===profileKey('Alice'))throw Error('rollback denied');set(k,v);};
 assert.throws(()=>pm.rename('Alice','Bob'),e=>{
  assert.ok(e instanceof StorageRollbackError);assert.equal(e.cause,error);
  assert.deepEqual(e.uncertainKeys,[profileKey('Alice')]);return true;
 });
 assert.equal(s.getItem(profileKey('Alice')),null);assert.equal(s.getItem(profileKey('Bob')),null);
 assert.equal(s.getItem(selected),'Alice');assert.equal(before.length,2);
});
test('Rollback write which throws after restoring bytes is verified as successful',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');const before=snap(s),error=Error('commit denied');
 const set=s.setItem.bind(s);let rollback=false;
 s.setItem=(k,v)=>{if(k===selected&&!rollback){rollback=true;throw error;}set(k,v);if(rollback&&k===profileKey('Alice'))throw Error('restored but threw');};
 assert.throws(()=>pm.rename('Alice','Bob'),e=>e===error);assert.deepEqual(snap(s),before);
});
test('Failure while reading transaction preimage causes no writes',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');const before=snap(s),writes=s.writes.length,error=Error('read denied'),get=s.getItem.bind(s);
 s.getItem=k=>{if(k===profileKey('Bob'))throw error;return get(k);};
 assert.throws(()=>pm.create('Bob'),e=>e===error);assert.equal(s.writes.length,writes);assert.deepEqual(snap(s),before);
});
test('Backup rollback uncertainty is typed and only identifies failed restoration keys',()=>{
 const s=storage();saveProfile({...newProfile('Player'),shells:900},s);
 const raw=exportBackup('Player',s);raw.profile.shells=100;
 const set=s.setItem.bind(s);let rollback=false;const error=Error('records denied');
 s.setItem=(k,v)=>{if(k===trial){rollback=true;throw error;}if(rollback&&k===profileKey('Player'))throw Error('profile restore denied');set(k,v);};
 assert.throws(()=>importBackup(JSON.stringify(raw),s),e=>{
  assert.ok(e instanceof StorageRollbackError);assert.equal(e.cause,error);assert.deepEqual(e.uncertainKeys,[profileKey('Player')]);return true;
 });
 assert.equal(loadProfile('Player',s).shells,100);assert.equal(s.getItem(trial),null);assert.equal(s.getItem(challenge),null);
});
