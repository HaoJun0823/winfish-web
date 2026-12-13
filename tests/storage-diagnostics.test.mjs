// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureRecoveryReport,captureRecoveryJournal,recoveryExport} from '../examples/classic/storage-diagnostics.mjs';
import {SaveCoordinator,RECOVERY_KEY} from '../examples/classic/storage-coordination.mjs';
import {ProfileManager,newProfile,profileKey,saveProfile,parseBackup} from '../dist/index.js';
const alice=profileKey('Alice'),bob=profileKey('Bob'),selected='winfish-web:selected-profile:v1',trial='winfish-web:time-trial-scores:v1',challenge='winfish-web:challenge-scores:v1',adventure='winfish-web:adventure-scores:v1';
function store(){
 const map=new Map(),writes=[],reads=[];
 return {map,writes,reads,get length(){return map.size;},key:i=>[...map.keys()][i]??null,
  getItem(k){reads.push(k);return map.get(k)??null;},setItem(k,v){writes.push(k);map.set(k,v);},removeItem(k){writes.push(k);map.delete(k);}};
}
const journal=entries=>JSON.stringify({version:1,entries});
const snap=s=>[...s.map].sort();
const entry=(r,k)=>r.entries.find(e=>e.key===k);
test('Invalid journal and malformed profile strings export verbatim without unrelated storage',()=>{
 const raw=store(),bad='\\u0000'+String.fromCharCode(0xd800)+'{"partial":',profile='bad JSON\n';
 raw.map.set(RECOVERY_KEY,bad);raw.map.set(alice,profile);raw.map.set('winfish-web:classic:v1:%zz','invalid key');raw.map.set('unrelated-secret','not part of save data');
 const before=snap(raw),r=captureRecoveryReport(raw);
 assert.equal(r.journal.status,'invalid');assert.equal(entry(r,alice).diagnosis,'invalid-profile');
 assert.equal(entry(r,'winfish-web:classic:v1:%zz').diagnosis,'noncanonical-key');
 assert.equal(entry(r,RECOVERY_KEY).value,bad);assert.equal(entry(r,alice).value,profile);
 const j=captureRecoveryJournal(raw),output=recoveryExport(j);
 assert.equal(JSON.parse(output.text).value,bad);assert.equal(JSON.parse(recoveryExport(r).text).entries.find(e=>e.key===alice).value,profile);
 assert.ok(!raw.reads.includes('unrelated-secret'));assert.equal(entry(r,'unrelated-secret'),undefined);
 assert.deepEqual(raw.writes,[]);assert.deepEqual(snap(raw),before);
});
test('Report distinguishes invalid records from missing default records',()=>{
 const raw=store();saveProfile(newProfile('Alice'),raw);raw.map.set(selected,'Alice');
 raw.map.set(trial,'[[],[],[],[]]');raw.map.set(challenge,'not json');raw.map.set(adventure,'[]');
 raw.writes.length=0;const r=captureRecoveryReport(raw);
 assert.equal(entry(r,alice).diagnosis,'valid-profile');assert.equal(entry(r,selected).diagnosis,'valid-selection');
 assert.equal(entry(r,trial).diagnosis,'valid-records');assert.equal(entry(r,challenge).diagnosis,'invalid-records');assert.equal(entry(r,adventure).diagnosis,'invalid-records');
 assert.deepEqual(raw.writes,[]);
 raw.map.delete(challenge);assert.equal(entry(captureRecoveryReport(raw),challenge).diagnosis,'missing');
});
test('Deleted journal participants are included and classified with exact null',()=>{
 const raw=store(),a=JSON.stringify({version:1,...newProfile('Alice')}),b=JSON.stringify({version:1,...newProfile('Bob')});
 raw.map.set(RECOVERY_KEY,journal([[alice,a,null],[bob,null,b],[selected,'Alice','Bob']]));
 raw.map.set(bob,b);raw.map.set(selected,'Alice');
 const r=captureRecoveryReport(raw);
 assert.equal(r.journal.status,'partial');assert.equal(entry(r,alice).status,'missing');
 assert.deepEqual(r.journal.participants.map(x=>x.relation),['after','after','before']);
 raw.map.set(selected,'Bob');assert.equal(captureRecoveryReport(raw).journal.status,'complete-after');
 raw.map.set(alice,a);raw.map.delete(bob);raw.map.set(selected,'Alice');
 assert.equal(captureRecoveryReport(raw).journal.status,'complete-before');
 raw.map.set(alice,'new external data');assert.equal(captureRecoveryReport(raw).journal.status,'conflict');
 assert.deepEqual(raw.writes,[]);
});
test('Unreadable values are reported without inventing absent values or defaults',()=>{
 const raw=store();raw.map.set(alice,'value');raw.map.set(RECOVERY_KEY,journal([[alice,'before','after']]));
 const get=raw.getItem.bind(raw);raw.getItem=k=>{if(k===alice)throw Error('read denied');return get(k);};
 const r=captureRecoveryReport(raw);assert.equal(r.consistency,'partial');assert.equal(r.journal.status,'unreadable');
 assert.equal(entry(r,alice).status,'read-error');assert.equal('value' in entry(r,alice),false);
 assert.deepEqual(raw.writes,[]);
});
test('Capture reports observed change instead of asserting an atomic cross-tab snapshot',()=>{
 const raw=store();let n=0;raw.map.set(alice,'x');const get=raw.getItem.bind(raw);
 raw.getItem=k=>k===alice?'value '+(++n):get(k);
 assert.equal(captureRecoveryReport(raw).consistency,'changed-during-capture');assert.deepEqual(raw.writes,[]);
});
test('Enumeration failure retains individually readable fixed keys',()=>{
 const raw=store();raw.map.set(RECOVERY_KEY,'broken');raw.key=()=>{throw Error('enumeration denied');};
 const r=captureRecoveryReport(raw);
 assert.equal(r.consistency,'partial');assert.ok(r.enumerationErrors.length);
 assert.equal(entry(r,RECOVERY_KEY).value,'broken');
});
test('Diagnostic exports never inspect arbitrary journal-supplied keys',()=>{
 const raw=store();raw.map.set(RECOVERY_KEY,journal([['secret','a','b']]));raw.map.set('secret','private');
 assert.equal(captureRecoveryReport(raw).journal.status,'invalid');assert.ok(!raw.reads.includes('secret'));
});
test('Recovery reports are not accepted as playable save backups',()=>{
 const raw=store();raw.map.set(RECOVERY_KEY,'bad');
 for(const r of [captureRecoveryReport(raw),captureRecoveryJournal(raw)])assert.throws(()=>parseBackup(recoveryExport(r).text),/Unsupported/);
});
test('Journal-only export distinguishes missing, denied and oversized data',()=>{
 const raw=store();assert.throws(()=>captureRecoveryJournal(raw),/No recovery journal/);
 raw.map.set(RECOVERY_KEY,'x'.repeat(16*1024*1024+1));assert.throws(()=>captureRecoveryJournal(raw),/exceeds/);
 raw.getItem=()=>{throw Error('denied');};assert.throws(()=>captureRecoveryJournal(raw),/could not be read/);
});
test('Inspection during recovery lock does not change coordinator or enable writes',()=>{
 const raw=store();raw.map.set(RECOVERY_KEY,'invalid');const c=new SaveCoordinator(raw);
 const before=snap(raw);const r=captureRecoveryReport(c.storage,{writerState:c.state});
 assert.equal(r.journal.status,'invalid');assert.equal(c.canRecover,false);assert.equal(c.writable,false);
 assert.deepEqual(snap(raw),before);assert.deepEqual(raw.writes,[]);
});

import {extractPlayableBackup} from '../tools/qa/salvage-recovery-report.mjs';
test('Offline extraction validates explicitly chosen current, before or after profile state',()=>{
 const raw=store(),before=JSON.stringify({version:1,...newProfile('Alice'),shells:900}),after=JSON.stringify({version:1,...newProfile('Alice'),shells:1200});
 raw.map.set(alice,after);raw.map.set(RECOVERY_KEY,journal([[alice,before,after]]));
 const report=captureRecoveryReport(raw);
 assert.equal(extractPlayableBackup(report,'Alice','before').backup.profile.shells,900);
 assert.equal(extractPlayableBackup(report,'Alice','after').backup.profile.shells,1200);
 const current=extractPlayableBackup(report,'Alice','current');
 assert.equal(current.backup.profile.shells,1200);assert.deepEqual(current.defaultedMissingRecords,[trial,challenge]);
 assert.deepEqual(raw.writes,[]);
});
test('Offline extraction refuses invalid profile, corrupt records, conflicting journal or unstable report',()=>{
 const raw=store(),a=JSON.stringify({version:1,...newProfile('Alice')});
 raw.map.set(alice,a);raw.map.set(trial,'bad records');
 assert.throws(()=>extractPlayableBackup(captureRecoveryReport(raw),'Alice','current'));
 raw.map.delete(trial);raw.map.set(RECOVERY_KEY,journal([[alice,'not a profile','not current']]));
 assert.throws(()=>extractPlayableBackup(captureRecoveryReport(raw),'Alice','before'),/conflicts/);
 raw.map.delete(RECOVERY_KEY);raw.map.set(alice,'{"name":"Alice"}');
 assert.throws(()=>extractPlayableBackup(captureRecoveryReport(raw),'Alice','current'),/identity or version/);
 raw.map.set(alice,a);const r=captureRecoveryReport(raw);r.consistency='changed-during-capture';
 assert.throws(()=>extractPlayableBackup(r,'Alice','current'),/not observed-stable/);
});
