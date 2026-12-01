// SPDX-License-Identifier: AGPL-3.0-only
// WinFish HighScoreMgr.cpp: 21 per-level lists; regular levels retain
// the fastest single entry; final boss retains three highest survivor counts.
import type {ClassicProfile,ProfileStorage} from './Profile.js';
import type {TrialScore} from './TimeTrial.js';
export type AdventureRecords=TrialScore[][];
export const ADVENTURE_RECORDS_KEY='winfish-web:adventure-scores:v1';
const names=['HomerJay','Zelda','lala','DixieWriter','samspade','baasi1','DaveDude','Bubgrl','Illyria','hermitcrab','kane','ClaireBear','wuggies','jebksb1977','firedog','WoodRat','Meatboy','Splam11','WendigoWolf','bugsymcd24'];
export function adventureIndex(tank:number,level:number){
 if(!Number.isInteger(tank)||!Number.isInteger(level)||tank<1||tank>5||level<1||level>5||tank===5&&level!==1)throw Error('Invalid Adventure level');
 return (tank-1)*5+level-1;
}
export function defaultAdventureRecords():AdventureRecords{return [...names.map((name,i)=>[{name,score:3300+i%5*60}]),[]];}
export function validAdventureScore(n:unknown,i:number,missing=false):n is number{
 return typeof n==='number'&&Number.isSafeInteger(n)&&n>=(missing?-1:0)&&n<=(i===20?18:9999999);
}
export function validateAdventureRecords(raw:unknown):AdventureRecords{
 if(!Array.isArray(raw)||raw.length!==21||!raw.every((a,i)=>Array.isArray(a)&&a.length<=(i===20?3:1)&&a.every(e=>e&&typeof e.name==='string'&&e.name.length>0&&e.name.length<=64&&validAdventureScore(e.score,i))))throw Error('Invalid Adventure records');
 return raw.map((a:TrialScore[],i)=>a.map(e=>({name:e.name,score:e.score})).sort((a,b)=>i===20?b.score-a.score:a.score-b.score));
}
export function loadAdventureRecords(storage?:ProfileStorage):AdventureRecords{
 try{const raw=storage?.getItem(ADVENTURE_RECORDS_KEY);return raw?validateAdventureRecords(JSON.parse(raw)):defaultAdventureRecords();}catch{return defaultAdventureRecords();}
}
export function saveAdventureRecords(records:AdventureRecords,storage?:ProfileStorage){storage?.setItem(ADVENTURE_RECORDS_KEY,JSON.stringify(validateAdventureRecords(records)));}
export function recordAdventureResult(p:ClassicProfile,tank:number,level:number,score:number,records:AdventureRecords){
 const i=adventureIndex(tank,level);if(!validAdventureScore(score,i))throw Error('Invalid Adventure score');
 const personal=p.adventureScores??Array(21).fill(-1),better=(old:number)=>i===20?score>old:score<old;
 if(personal[i]===-1||better(personal[i]))personal[i]=score;p.adventureScores=personal;
 const list=records[i],pos=list.findIndex(e=>better(e.score)),limit=i===20?3:1;
 if(pos>=0)list.splice(pos,0,{name:p.name,score});else if(list.length<limit)list.push({name:p.name,score});
 list.splice(limit);return personal[i];
}
export type Trophy='silver'|'gold';
/** Native selector displays silver after the sixth bonus purchase, gold after
 * the final (33rd) story is granted. The result screen shows a gold preview
 * once the first 32 stories are collected. */
export function earnedTrophy(p:{bonusItemId?:number;stories?:number[]}):Trophy|null{
 return (p.bonusItemId??0)<6?null:p.stories?.includes(32)?'gold':'silver';
}
export function trophyPreview(p:{bonusItemId?:number;stories?:number[]}):Trophy|null{
 return (p.bonusItemId??0)<6?null:Array.from({length:32},(_,i)=>i).every(i=>p.stories?.includes(i))?'gold':'silver';
}
