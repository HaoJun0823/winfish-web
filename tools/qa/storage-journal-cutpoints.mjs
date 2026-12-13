// SPDX-License-Identifier: AGPL-3.0-only
// Simulated interruption after every recorded storage write. This is not a
// process-kill/disk-durability experiment.
import assert from 'node:assert/strict';
import {SaveCoordinator,RECOVERY_KEY} from '../../examples/classic/storage-coordination.mjs';
import {ProfileManager,newProfile,saveProfile,exportBackup,importBackup} from '../../dist/index.js';
function store(entries=[]){
 const map=new Map(entries),writes=[];
 return {map,writes,get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  setItem(k,v){writes.push(['set',k,v]);map.set(k,v);},removeItem(k){writes.push(['remove',k]);map.delete(k);}};
}
const snap=s=>[...s.map].sort((a,b)=>a[0].localeCompare(b[0]));
function seed(){
 const raw=store(),pm=new ProfileManager(raw);pm.create('Alice');pm.create('Bob');pm.select('Alice');
 saveProfile({...newProfile('Alice'),tank:2,level:1,unlockedPets:[0,1,2,3,4],shells:5000},raw);
 raw.setItem('winfish-web:time-trial-scores:v1',JSON.stringify([[{name:'Alice',score:100}],[],[],[]]));
 return raw;
}
const scenarios=[
 ['create',(pm)=>pm.create('Carol')],
 ['select',(pm)=>pm.select('Bob')],
 ['rename',(pm)=>pm.rename('Alice','Carol')],
 ['delete',(pm)=>pm.delete('Alice')],
 ['transfer',(pm)=>pm.transferShells('Alice','Bob',100)],
 ['import',(_,s)=>{const b=exportBackup('Alice',s);b.profile.shells=800;importBackup(JSON.stringify(b),s);}]
];
const results=[];
for(const [name,action] of scenarios){
 const raw=seed(),before=snap(raw),c=new SaveCoordinator(raw),pm=new ProfileManager(c.storage);
 raw.writes.length=0;action(pm,c.storage);
 const after=snap(raw),writes=raw.writes.slice();
 assert.equal(writes[0][1],RECOVERY_KEY);assert.deepEqual(writes.at(-1),['remove',RECOVERY_KEY]);
 const journal=JSON.parse(writes[0][2]);let partial=0,complete=0;
 const reproduce=n=>{const s=store(before);for(const [op,k,v] of writes.slice(0,n))op==='set'?s.setItem(k,v):s.removeItem(k);return s;};
 for(let n=1;n<writes.length;n++){
  const interrupted=reproduce(n),original=snap(interrupted),recoverer=new SaveCoordinator(interrupted);
  assert.equal(recoverer.writable,false);assert.equal(recoverer.canRecover,true);
  const isBefore=journal.entries.every(([k,b])=>interrupted.getItem(k)===b),isAfter=journal.entries.every(([k,,a])=>interrupted.getItem(k)===a);
  if(isBefore||isAfter){
   const keep=reproduce(n),k=new SaveCoordinator(keep);k.recover('keep');
   assert.deepEqual(snap(keep),isBefore?before:after);complete++;
  }else{
   assert.throws(()=>recoverer.recover('keep'),/Incomplete transaction/);assert.deepEqual(snap(interrupted),original);partial++;
  }
  recoverer.recover('restore');assert.deepEqual(snap(interrupted),before);assert.equal(recoverer.writable,true);
 }
 results.push({scenario:name,writes:writes.length,cutpoints:writes.length-1,restored:writes.length-1,completeKeep:complete,partialKeepRejected:partial});
}
console.log(JSON.stringify({scope:'Actual write sequences replayed at synthetic interruption boundaries; no real disk or process crash',results,totalCutpoints:results.reduce((s,r)=>s+r.cutpoints,0),restored:results.reduce((s,r)=>s+r.restored,0),partialKeepRejected:results.reduce((s,r)=>s+r.partialKeepRejected,0)},null,2));
