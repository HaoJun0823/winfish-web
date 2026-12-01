// SPDX-License-Identifier: AGPL-3.0-only
import type {SelectorProfile} from '../screens/GameSelector.js';
export interface ClassicProfile extends SelectorProfile{unlockedPets:number[];bossLosses?:number;bossCasualties?:number[];}
export interface ProfileStorage{getItem(key:string):string|null;setItem(key:string,value:string):void;}
export function newProfile(name:string):ClassicProfile{
  return {name,tank:1,level:1,finishedGame:false,shells:200,unlockedPets:[]};
}
export function profileKey(name:string){return 'winfish-web:classic:v1:'+encodeURIComponent(name);}
export function loadProfile(name:string,storage?:ProfileStorage):ClassicProfile{
  if(!storage)return newProfile(name);
  const raw=storage.getItem(profileKey(name));if(!raw)return newProfile(name);
  const value=JSON.parse(raw);
  if(value?.version!==1||value.name!==name||!((value.tank===1&&[1,2,3,4,5,6].includes(value.level))||(value.tank===2&&[1,2,3,4,5,6].includes(value.level))||(value.tank===3&&[1,2,3,4,5,6].includes(value.level))||(value.tank===4&&[1,2,3,4,5].includes(value.level))||(value.tank===5&&[1,2].includes(value.level)))||
    !Number.isInteger(value.shells)||value.shells<0||value.shells>9999999||
    value.finishedGame!==(value.tank===5&&value.level===2)||!Array.isArray(value.unlockedPets)||
    JSON.stringify(value.unlockedPets)!==JSON.stringify(Array.from({length:value.tank===5?18+value.level:(value.tank-1)*5+value.level-1},(_,i)=>i)))
    throw new Error('Unsupported or invalid classic profile checkpoint');
  if(value.bossLosses!==undefined&&(!Number.isSafeInteger(value.bossLosses)||value.bossLosses<0))throw Error('Invalid boss loss count');
  if(value.bossCasualties!==undefined&&(!value.finishedGame||!validCasualties(value.bossCasualties)))throw Error('Invalid boss casualty record');
  return {name,tank:value.tank,level:value.level,finishedGame:value.finishedGame,shells:value.shells,unlockedPets:[...value.unlockedPets],...(value.bossLosses!==undefined?{bossLosses:value.bossLosses}:{}),...(value.bossCasualties!==undefined?{bossCasualties:[...value.bossCasualties]}:{})};
}
export function saveProfile(profile:ClassicProfile,storage?:ProfileStorage):boolean{
  if(!storage)return false;
  storage.setItem(profileKey(profile.name),JSON.stringify({version:1,...profile}));return true;
}
export function completeLevel(profile:ClassicProfile,level:number):number{
  if(profile.level!==level||!(profile.tank===1&&[1,2,3,4,5].includes(level)||profile.tank===2&&[1,2,3,4,5].includes(level)||profile.tank===3&&[1,2,3,4,5].includes(level)||profile.tank===4&&[1,2,3,4,5].includes(level)))throw new Error('Invalid level completion');
  if(profile.tank===4&&level===5){profile.tank=5;profile.level=1;return 999;}
  const pet=(profile.tank-1)*5+level-1;profile.level++;if(!profile.unlockedPets.includes(pet))profile.unlockedPets.push(pet);
  return pet;
}

export function completeBonus(profile:ClassicProfile,reward:number):void{
  if(![1,2,3].includes(profile.tank)||profile.level!==6||!Number.isSafeInteger(reward)||reward<0)throw Error('Invalid bonus completion');
  profile.shells=Math.min(9999999,profile.shells+reward);profile.tank++;profile.level=1;
}

function validCasualties(ids:unknown):ids is number[]{
  return Array.isArray(ids)&&ids.length<18&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<18)&&new Set(ids).size===ids.length;
}
export function completeBoss(profile:ClassicProfile,casualties:readonly number[]):19{
  if(profile.tank!==5||profile.level!==1||profile.finishedGame||!validCasualties(casualties))throw Error('Invalid final battle completion');
  profile.level=2;profile.finishedGame=true;profile.unlockedPets.push(19);
  profile.shells=Math.min(9999999,profile.shells+5000);profile.bossCasualties=[...casualties];
  return 19;
}
export function recordBossLoss(profile:ClassicProfile,damage:number){
  if(profile.tank===5&&profile.level===1&&!profile.finishedGame&&damage>1000)profile.bossLosses=(profile.bossLosses??0)+1;
}
