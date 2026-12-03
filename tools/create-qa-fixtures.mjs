// SPDX-License-Identifier: AGPL-3.0-only
// Synthetic disposable profiles for browser smoke tests. Import only into
// a separate browser profile: backup import also replaces shared scores.
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {newProfile,saveProfile,exportBackup,importBackup,defaultClassicSettings,Tank1Model,makeRunRandom,captureRun,loadProfile} from '../dist/index.js';
const out=resolve(process.argv[2]??'qa-fixtures');mkdirSync(out,{recursive:true});
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const settings={...defaultClassicSettings(),language:'zh-CN'};
const fixtures=[
 {...newProfile('QA-Classic'),tank:1,level:1,finishedGame:true,cyraxWins:1,shells:100000,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),challengeCleared:[true,true,true,true],stories:Array.from({length:32},(_,i)=>i),settings},
 {...newProfile('QA-Boss'),tank:5,level:1,unlockedPets:Array.from({length:19},(_,i)=>i),shells:5000,settings},
 {...newProfile('QA-Tank32'),tank:3,level:2,unlockedPets:Array.from({length:11},(_,i)=>i),settings},
 {...newProfile('QA-Tank43'),tank:4,level:3,unlockedPets:Array.from({length:17},(_,i)=>i),settings}
];
const resume={...newProfile('QA-Resume'),settings};
const m=new Tank1Model(makeRunRandom(20261201));
for(let i=0;i<250;i++){
 for(const c of [...m.coins])if(!c.collected&&!c.removed){m.pointerDown(c.x+36,c.y+36);m.pointerUp();}
 const f=m.fish.find(f=>f.hunger<500&&!f.dead);
 if(f&&m.food.length<m.foodLimit){m.pointerDown(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));m.pointerUp();}
 m.tick();m.drainEvents();
}
assert.equal(m.tickCount,250);assert.ok(!m.won&&!m.paused);resume.liveRuns={adventure:captureRun(m)};fixtures.push(resume);
for(const p of fixtures){
 const s=store(),dest=store();saveProfile(p,s);const b=exportBackup(p.name,s),raw=JSON.stringify(b,null,2)+'\n';
 importBackup(raw,dest);assert.deepEqual(loadProfile(p.name,dest),loadProfile(p.name,s));assert.deepEqual(exportBackup(p.name,dest),b);
 writeFileSync(resolve(out,p.name+'.json'),raw);console.log('Verified '+p.name);
}
