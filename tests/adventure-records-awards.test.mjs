import test from 'node:test';
import assert from 'node:assert/strict';
import {adventureIndex,defaultAdventureRecords,loadAdventureRecords,saveAdventureRecords,validateAdventureRecords,recordAdventureResult,earnedTrophy,trophyPreview,unlockChallengeStory,newProfile,saveProfile,loadProfile,profileKey,exportBackup,importBackup,ProfileManager,HELP_TOPICS,Localizer,LOCALES} from '../dist/index.js';
const storage=()=>{const m=new Map();return {m,get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
const completed=name=>({...newProfile(name),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),challengeCleared:[true,true,true,true]});
test('Original 21 Adventure indices and default scores; bonus phases have no score index',()=>{
 const r=defaultAdventureRecords();assert.equal(r.length,21);assert.equal(r[0][0].name,'HomerJay');assert.equal(r[19][0].name,'bugsymcd24');assert.deepEqual(r[20],[]);
 for(let t=1;t<=4;t++)for(let l=1;l<=5;l++)assert.equal(adventureIndex(t,l),(t-1)*5+l-1);
 assert.equal(adventureIndex(5,1),20);
 for(const [t,l] of [[0,1],[1,0],[1,6],[5,2],[6,1],[1.5,1]])assert.throws(()=>adventureIndex(t,l));
});
test('Fastest time wins; personal best is independent of shared record; equal times do not displace leader',()=>{
 const r=defaultAdventureRecords(),a=newProfile('Alice'),b=newProfile('Bob');
 recordAdventureResult(a,1,1,150,r);recordAdventureResult(a,1,1,175,r);recordAdventureResult(b,1,1,150,r);
 assert.equal(a.adventureScores[0],150);assert.equal(b.adventureScores[0],150);assert.deepEqual(r[0],[{name:'Alice',score:150}]);
 recordAdventureResult(b,1,1,120,r);assert.equal(r[0][0].name,'Bob');assert.equal(a.adventureScores[0],150);
 recordAdventureResult(b,2,4,4200,r);assert.equal(b.adventureScores[8],4200);assert.equal(r[8][0].score,3480);
});
test('Final boss score ranks surviving pets descending and retains only three results',()=>{
 const r=defaultAdventureRecords(),a=completed('Alice'),b=completed('Bob');
 for(const [p,n] of [[a,10],[b,18],[a,12],[a,8],[b,17]])recordAdventureResult(p,5,1,n,r);
 assert.deepEqual(r[20].map(x=>x.score),[18,17,12]);assert.equal(a.adventureScores[20],12);assert.equal(b.adventureScores[20],18);
 assert.throws(()=>recordAdventureResult(a,5,1,19,r));assert.throws(()=>recordAdventureResult(a,1,1,-1,r));
});
test('Adventure records survive backup, old backups do not erase new leaderboard, malformed scores cannot modify storage',()=>{
 const s=storage(),dest=storage(),p=completed('Alice'),r=defaultAdventureRecords();
 recordAdventureResult(p,1,2,51,r);recordAdventureResult(p,5,1,16,r);
 saveProfile(p,s);saveAdventureRecords(r,s);const b=exportBackup('Alice',s);
 assert.deepEqual(b.adventureRecords,r);importBackup(JSON.stringify(b),dest);assert.deepEqual(exportBackup('Alice',dest),b);
 const legacy=structuredClone(b);delete legacy.adventureRecords;delete legacy.profile.adventureScores;
 importBackup(JSON.stringify(legacy),dest);assert.deepEqual(loadAdventureRecords(dest),r);
 const before=[...s.m];
 for(const bad of [({...b,adventureRecords:[]}),({...b,profile:{...b.profile,adventureScores:Array(21).fill(19)}})]){
  assert.throws(()=>importBackup(JSON.stringify(bad),s));assert.deepEqual([...s.m],before);
 }
});
test('Silver trophy requires six bonus items; gold requires final story unlock, preview is distinct',()=>{
 const p=completed('Collector');p.bonusItemId=5;assert.equal(earnedTrophy(p),null);
 p.bonusItemId=6;assert.equal(earnedTrophy(p),'silver');p.stories=Array.from({length:32},(_,i)=>i);
 assert.equal(trophyPreview(p),'gold');assert.equal(earnedTrophy(p),'silver');
 assert.equal(unlockChallengeStory(p,1,()=>0),32);assert.equal(earnedTrophy(p),'gold');assert.equal(p.stories.length,33);
});
test('Transfers enforce first-tank gate, valid target, amount, sufficient funds and recipient limit',()=>{
 const s=storage(),pm=new ProfileManager(s),a=pm.create('Alice'),b=pm.create('Bob');
 assert.throws(()=>pm.transferShells('Alice','Bob',50),/first tank/);
 saveProfile({...completed('Alice'),shells:1000},s);
 for(const [to,n] of [['Alice',50],['Nobody',50],['Bob',0],['Bob',-3],['Bob',1.5],['Bob',1001]])assert.throws(()=>pm.transferShells('Alice',to,n));
 const result=pm.transferShells('Alice','Bob',350);assert.equal(result.source.shells,650);assert.equal(result.target.shells,550);
 assert.equal(loadProfile('Alice',s).shells+loadProfile('Bob',s).shells,1200);
 saveProfile({...b,shells:9999990},s);assert.throws(()=>pm.transferShells('Alice','Bob',10),/limit/);
 assert.equal(loadProfile('Alice',s).shells,650);
});
test('Transfer second-write failure rolls back both profiles and leaves selection untouched',()=>{
 const s=storage(),pm=new ProfileManager(s);pm.create('Alice');pm.create('Bob');pm.select('Alice');saveProfile({...completed('Alice'),shells:1000},s);
 const before=[...s.m],set=s.setItem;let fail=true;
 s.setItem=(k,v)=>{if(k===profileKey('Bob')&&fail){fail=false;throw Error('quota');}set(k,v);};
 assert.throws(()=>pm.transferShells('Alice','Bob',300),/quota/);assert.deepEqual([...s.m],before);assert.equal(pm.selected,'Alice');
});
test('All 9 help pages and descriptions have matching Chinese locale keys',()=>{
 assert.equal(HELP_TOPICS.length,9);
 for(const locale of ['zh-CN','zh-TW']){
  const l=new Localizer(locale);
  for(const [i,topic] of HELP_TOPICS.entries()){
   assert.match(l.t(topic.title),/[\u3400-\u9fff]/);
   for(const [title,desc] of topic.rows){assert.match(l.t(title),/[\u3400-\u9fff]/);if(i!==8)assert.match(l.t(desc),/[\u3400-\u9fff]/);}
  }
 }
});
