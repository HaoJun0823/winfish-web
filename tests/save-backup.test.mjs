import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,saveProfile,loadProfile,profileKey,exportBackup,parseBackup,importBackup,parseStoryText,recordChallengeResult,defaultChallengeRecords,unlockChallengeStory} from '../dist/index.js';
function storage(){const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
test('Versioned backup round trip preserves profile and both local leaderboards',()=>{
 const a=storage(),b=storage(),p=newProfile('Player');p.shells=12000;p.timeTrialScores=[200,-1,-1,-1];saveProfile(p,a);
 const exported=exportBackup('Player',a);assert.equal(exported.format,'winfish-web-checkpoint');assert.equal(exported.version,1);
 saveProfile({...newProfile('Other'),shells:42},b);assert.deepEqual(importBackup(JSON.stringify(exported),b),exported);
 assert.deepEqual(exportBackup('Player',b),exported);assert.equal(loadProfile('Other',b).shells,42);
});
test('Invalid backup rejects before writes and preserves previous local data',()=>{
 const s=storage();saveProfile(newProfile('Player'),s);
 const raw=exportBackup('Player',s),before=[...s.m];
 for(const bad of [{...raw,version:2},{...raw,profile:{...raw.profile,shells:-1}},{...raw,profile:{...raw.profile,name:'../evil'}},{...raw,profile:{...raw.profile,unlockedPets:[19]}},{...raw,timeTrialRecords:[[{name:'A',score:-1}],[],[],[]]}]){
  // The name "../evil" is a harmless encoded local key, so use an actual invalid name instead.
  if(bad.profile.name==='../evil')bad.profile.name='bad\nname';
  assert.throws(()=>importBackup(JSON.stringify(bad),s));assert.deepEqual([...s.m],before);
 }
 assert.throws(()=>parseBackup('x'.repeat(1024*1024+1)));
});
test('Storage write failure rolls back previous values and newly created keys',()=>{
 const s=storage();saveProfile({...newProfile('Player'),shells:900},s);
 const other=storage();saveProfile({...newProfile('Player'),shells:100},other);const raw=exportBackup('Player',other);
 const before=[...s.m],set=s.setItem;let calls=0;s.setItem=(k,v)=>{if(++calls===2)throw Error('quota');set(k,v);};
 assert.throws(()=>importBackup(JSON.stringify(raw),s),/quota/);assert.deepEqual([...s.m],before);
});
test('Optional original story pack requires all 33 strings and compatible version',()=>{
 const good={format:'winfish-story-text',version:1,stories:Array.from({length:33},(_,i)=>`Story ${i}`)};
 assert.deepEqual(parseStoryText(JSON.stringify(good)),good.stories);assert.throws(()=>parseStoryText(JSON.stringify({...good,stories:[]})));
 assert.throws(()=>parseStoryText(JSON.stringify({...good,version:2})));
});

test('Completed profile backup retains pending challenge story and restores it once',()=>{
 const a=storage(),b=storage();
 const p={...newProfile('Player'),tank:5,level:2,finishedGame:true,unlockedPets:Array.from({length:20},(_,i)=>i)};
 const records=defaultChallengeRecords();recordChallengeResult(p,1,720,records);saveProfile(p,a);
 importBackup(JSON.stringify(exportBackup('Player',a)),b);
 const q=loadProfile('Player',b);assert.equal(q.pendingChallengeStory,1);
 assert.equal(unlockChallengeStory(q,1),0);assert.equal(q.pendingChallengeStory,undefined);assert.deepEqual(q.stories,[0]);
});
