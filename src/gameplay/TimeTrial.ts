// SPDX-License-Identifier: AGPL-3.0-only
// Board.cpp:700–710,2230–2235,3238–3261; BonusScreen.cpp:609–617;
// HighScoreMgr.cpp MakeDefaultHighScores and RecordTimeTrialHighScore.
import type {ClassicProfile,ProfileStorage} from './Profile.js';
export type TrialTank=1|2|3|4;
export interface TrialScore{ name:string; score:number; }
export type TrialRecords=TrialScore[][];
export interface TrialResult{tank:TrialTank;score:number;best:number;reward:number;}
const KEY='winfish-web:time-trial-scores:v1';
const NAMES=[['Amy','Ben','Brenna','Brian','Chad'],['Damon','Dave','Don','Eric','Greg'],
 ['Hans','Jason','Jeff','John','Josh'],['Juho','Kathy','Katrina','Mark','Nick']];
export function trialTankUnlocked(profile:ClassicProfile,tank:TrialTank){
  return [1,2,3,4].includes(tank)&&(profile.finishedGame||profile.tank>=tank+1);
}
export function defaultTrialRecords():TrialRecords{
  return NAMES.map(names=>names.map((name,i)=>({name,score:1000-i*100})));
}
const validScore=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=9999999;
export function loadTrialRecords(storage?:ProfileStorage):TrialRecords{
  try{
    const raw=storage?.getItem(KEY);if(!raw)return defaultTrialRecords();
    const data=JSON.parse(raw);
    if(!Array.isArray(data)||data.length!==4||!data.every((a:unknown)=>Array.isArray(a)&&a.length<=5&&a.every(e=>e&&typeof e.name==='string'&&e.name.length>0&&e.name.length<=64&&validScore(e.score))))return defaultTrialRecords();
    return data.map(a=>a.sort((a:TrialScore,b:TrialScore)=>b.score-a.score));
  }catch{return defaultTrialRecords();}
}
export function saveTrialRecords(records:TrialRecords,storage?:ProfileStorage){
  storage?.setItem(KEY,JSON.stringify(records));
}
// A results transaction is called exactly once by the board's terminal event.
// Unlike native binary files, the leaderboard is a separate browser-local JSON record.
export function recordTrialResult(profile:ClassicProfile,tank:TrialTank,score:number,records:TrialRecords):TrialResult{
  if(![1,2,3,4].includes(tank)||!validScore(score)||!trialTankUnlocked(profile,tank))throw Error('Invalid Time Trial result');
  const idx=tank-1,personal=profile.timeTrialScores??[-1,-1,-1,-1];
  personal[idx]=Math.max(personal[idx],score);profile.timeTrialScores=personal;
  const list=records[idx],position=list.findIndex(e=>score>e.score);
  if(position>=0)list.splice(position,0,{name:profile.name,score});
  else if(list.length<5)list.push({name:profile.name,score});
  list.splice(5);
  const reward=Math.floor(score*5/100);profile.shells=Math.min(9999999,profile.shells+reward);
  return {tank,score,best:personal[idx],reward};
}
