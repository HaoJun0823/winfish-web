// SPDX-License-Identifier: AGPL-3.0-only
import type {ClassicProfile,ProfileStorage} from './Profile.js';
import type {TrialTank,TrialRecords,TrialScore} from './TimeTrial.js';
export interface ChallengeResult{tank:TrialTank;seconds:number;best:number;reward:number;}
export const CHALLENGE_REWARDS=[2000,5000,10000,20000] as const;
export const STORY_GROUPS=[[0,1,2,3,4,20,24,25],[5,6,7,8,9,21,26,27],[10,11,12,13,14,22,28,29],[15,16,17,18,19,23,30,31]] as const;
const KEY='winfish-web:challenge-scores:v1';
const NAMES=[['Shawn','Sukhbir','Tysen','Walter','jb63'],['MrsDbolt','Lexi','GrukX','cheryl','Rambobear'],['Kingdom','Inkmei','wolfpackmama','hottentots','Dyne'],['monkeyboy','lilith','HRACH','Lovedog','Syrinx']];
export function defaultChallengeRecords():TrialRecords{return NAMES.map(names=>names.map((name,i)=>({name,score:3300+i*60})));}
export function loadChallengeRecords(storage?:ProfileStorage):TrialRecords{
  try{
    const v=JSON.parse(storage?.getItem(KEY)??'null');
    if(!Array.isArray(v)||v.length!==4||!v.every((a:unknown)=>Array.isArray(a)&&a.length<=5&&a.every(e=>e&&typeof e.name==='string'&&e.name.length>0&&e.name.length<=64&&Number.isSafeInteger(e.score)&&e.score>=0&&e.score<=9999999)))return defaultChallengeRecords();
    return v.map(a=>a.sort((a:TrialScore,b:TrialScore)=>a.score-b.score));
  }catch{return defaultChallengeRecords();}
}
export function saveChallengeRecords(v:TrialRecords,s?:ProfileStorage){s?.setItem(KEY,JSON.stringify(v));}
export function challengeTankUnlocked(p:ClassicProfile,t:TrialTank){return [1,2,3,4].includes(t)&&p.finishedGame&&(t===1||p.challengeCleared?.[t-2]===true);}
export function recordChallengeResult(p:ClassicProfile,t:TrialTank,seconds:number,records:TrialRecords):ChallengeResult{
 if(!challengeTankUnlocked(p,t)||!Number.isSafeInteger(seconds)||seconds<0||seconds>9999999)throw Error('Invalid Challenge result');
 const i=t-1,best=p.challengeScores??[-1,-1,-1,-1];best[i]=best[i]<0?seconds:Math.min(best[i],seconds);p.challengeScores=best;
 const cleared=p.challengeCleared??[false,false,false,false];cleared[i]=true;p.challengeCleared=cleared;p.pendingChallengeStory=t;
 const list=records[i],pos=list.findIndex(e=>seconds<e.score);
 if(pos>=0)list.splice(pos,0,{name:p.name,score:seconds});else if(list.length<5)list.push({name:p.name,score:seconds});list.splice(5);
 const reward=CHALLENGE_REWARDS[i];p.shells=Math.min(9999999,p.shells+reward);
 return {tank:t,seconds,best:best[i],reward};
}
// The native story unlock happens after the reward screen, so a purchase can make
// the next bonus pet's story eligible. It is not an extra random unlock roll.
export function unlockChallengeStory(p:ClassicProfile,t:TrialTank,random=Math.random):number{
 if(!p.challengeCleared?.[t-1])throw Error('Challenge tank has not been completed');
 const seen=p.stories??[],group=STORY_GROUPS[t-1];
 const all=Array.from({length:32},(_,i)=>i).every(i=>seen.includes(i));
 let id:number;
 if(all&&(p.bonusItemId??0)>=6&&!seen.includes(32))id=32;
 else if(all){const pool=seen.filter(i=>i<=32);id=pool[Math.floor(random()*pool.length)];}
 else{
   const next=group.find(i=>!seen.includes(i)&&(i>23||p.unlockedPets.includes(i)));
   const pool=group.filter(i=>seen.includes(i));
   id=next??pool[Math.floor(random()*pool.length)]??group[0];
 }
 if(!seen.includes(id))p.stories=[...seen,id].sort((a,b)=>a-b);
 if(p.pendingChallengeStory===t)delete p.pendingChallengeStory;
 return id;
}
export function formatChallengeTime(seconds:number){return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
