import {validAdventureScore} from './AdventureRecords.js';
// SPDX-License-Identifier: AGPL-3.0-only
import {validateVirtualTank,type VirtualTankData} from './VirtualTank.js';
import {validateLiveRuns,type LiveRuns} from './RunSnapshot.js';
import {validateClassicSettings,type ClassicSettings} from './ClassicSettings.js';
import type {SelectorProfile} from '../screens/GameSelector.js';
export interface ClassicProfile extends SelectorProfile{
  virtualTank?:VirtualTankData;settings?:ClassicSettings;liveRuns?:LiveRuns;
  unlockedPets:number[];bossLosses?:number;bossCasualties?:number[];
  cyraxWins?:number;bonusItemId?:number;pendingBonus?:boolean;timeTrialScores?:number[];challengeScores?:number[];challengeCleared?:boolean[];stories?:number[];pendingChallengeStory?:number;adventureScores?:number[];
}
export interface ProfileStorage{getItem(key:string):string|null;setItem(key:string,value:string):void;}
export function newProfile(name:string):ClassicProfile{
  return {name,tank:1,level:1,finishedGame:false,shells:200,unlockedPets:[]};
}
export function profileKey(name:string){return 'winfish-web:classic:v1:'+encodeURIComponent(name);}
function validCasualties(ids:unknown):ids is number[]{
  return Array.isArray(ids)&&ids.length<18&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<18)&&new Set(ids).size===ids.length;
}
const initialPets=(p:ClassicProfile)=>p.finishedGame?20:p.tank===5?19:(p.tank-1)*5+p.level-1;
export const BONUS_ITEMS=[
 {name:'Brinkley',image:'BRINKLEY',egg:'EGGBRINKLEY',price:20000,pet:20},
 {name:'Nostradamus',image:'NOSTRADAMUS',egg:'EGGNOSTRADAMUS',price:25000,pet:21},
 {name:'Stanley',image:'STANLEY',egg:'EGGSTANLEY',price:30000,pet:22},
 {name:'Walter',image:'WALTER',egg:'EGGWALTER',price:35000,pet:23},
 {name:'4 Pet Limit',image:'PETLIMITEGG',price:40000,pet:null},
 {name:'7 Pet Virtual Tank Limit',image:'PETLIMITEGG',price:45000,pet:null},
] as const;
export function bonusItem(p:ClassicProfile){return BONUS_ITEMS[p.bonusItemId??0]??null;}
export function petLimit(p:ClassicProfile,virtual=false){return Math.min(virtual&&(p.bonusItemId??0)>=6?7:(p.bonusItemId??0)>=5?4:3,p.unlockedPets.length);}
export function purchaseBonus(p:ClassicProfile,expected=p.bonusItemId??0):boolean{
  const i=p.bonusItemId??0,item=BONUS_ITEMS[i];
  if(i!==expected||!item||p.shells<item.price)return false;
  p.shells-=item.price;p.bonusItemId=i+1;
  if(item.pet!==null){p.unlockedPets.push(item.pet);p.unlockedPets.sort((a,b)=>a-b);}
  return true;
}
export function loadProfile(name:string,storage?:ProfileStorage):ClassicProfile{
  if(!storage)return newProfile(name);
  const raw=storage.getItem(profileKey(name));if(raw===null)return newProfile(name);
  const value=JSON.parse(raw);if(!value||typeof value!=='object')throw Error('Invalid profile');const finish=value?.finishedGame===true,shop=value?.bonusItemId??0;
  const validLevel=finish?([1,2,3,4].includes(value.tank)&&[1,2,3,4,5].includes(value.level)||value.tank===5&&[1,2].includes(value.level)):
    ([1,2,3].includes(value.tank)&&[1,2,3,4,5,6].includes(value.level)||value.tank===4&&[1,2,3,4,5].includes(value.level)||value.tank===5&&value.level===1);
  if(value?.version!==1||value.name!==name||typeof value.finishedGame!=='boolean'||!validLevel||
    !Number.isInteger(value.shells)||value.shells<0||value.shells>9999999||
    !Number.isInteger(shop)||shop<0||shop>6||!Array.isArray(value.unlockedPets))
    throw Error('Unsupported or invalid classic profile checkpoint');
  const expected=[...Array.from({length:initialPets(value)},(_,i)=>i),...Array.from({length:Math.min(4,shop)},(_,i)=>i+20)];
  if(JSON.stringify(value.unlockedPets)!==JSON.stringify(expected))throw Error('Invalid unlocked pet list');
  if(value.bossLosses!==undefined&&(!Number.isSafeInteger(value.bossLosses)||value.bossLosses<0))throw Error('Invalid boss loss count');
  if(value.bossCasualties!==undefined&&(!finish||!validCasualties(value.bossCasualties)))throw Error('Invalid boss casualty record');
  if(value.cyraxWins!==undefined&&(!finish||!Number.isSafeInteger(value.cyraxWins)||value.cyraxWins<1))throw Error('Invalid boss victory count');
  if(value.pendingBonus!==undefined&&(typeof value.pendingBonus!=='boolean'||value.pendingBonus&&(!finish||value.tank===5)))throw Error('Invalid bonus phase');
  if(value.adventureScores!==undefined&&(!Array.isArray(value.adventureScores)||value.adventureScores.length!==21||value.adventureScores.some((n:unknown,i:number)=>!validAdventureScore(n,i,true))))throw Error('Invalid Adventure records');
  if(value.timeTrialScores!==undefined&&(!Array.isArray(value.timeTrialScores)||value.timeTrialScores.length!==4||value.timeTrialScores.some((n:unknown)=>typeof n!=='number'||!Number.isInteger(n)||n< -1||n>9999999)))throw Error('Invalid Time Trial records');
  if(value.challengeScores!==undefined&&(!Array.isArray(value.challengeScores)||value.challengeScores.length!==4||value.challengeScores.some((n:unknown)=>typeof n!=='number'||!Number.isSafeInteger(n)||n< -1||n>9999999)))throw Error('Invalid Challenge records');
  if(value.challengeCleared!==undefined&&(!finish||!Array.isArray(value.challengeCleared)||value.challengeCleared.length!==4||value.challengeCleared.some((n:unknown)=>typeof n!=='boolean')||value.challengeCleared.some((n:boolean,i:number)=>n&&i>0&&!value.challengeCleared[i-1])))throw Error('Invalid Challenge progression');
  if(value.stories!==undefined&&(!finish||!Array.isArray(value.stories)||new Set(value.stories).size!==value.stories.length||value.stories.some((n:unknown)=>typeof n!=='number'||!Number.isInteger(n)||n<0||n>32)))throw Error('Invalid story collection');
  if(value.pendingChallengeStory!==undefined&&(!Number.isInteger(value.pendingChallengeStory)||value.pendingChallengeStory<1||value.pendingChallengeStory>4||value.challengeCleared?.[value.pendingChallengeStory-1]!==true))throw Error('Invalid pending Challenge story');
  const result:ClassicProfile={name,tank:value.tank,level:value.level,finishedGame:finish,shells:value.shells,unlockedPets:[...value.unlockedPets]};
  for(const k of ['bossLosses','bossCasualties','cyraxWins','bonusItemId','pendingBonus','timeTrialScores','challengeScores','challengeCleared','stories','pendingChallengeStory','adventureScores'] as const)if(value[k]!==undefined)Object.assign(result,{[k]:value[k]});
  if(value.settings!==undefined)result.settings=validateClassicSettings(value.settings);
  if(value.virtualTank!==undefined)result.virtualTank=validateVirtualTank(value.virtualTank,result);
  if(value.liveRuns!==undefined)result.liveRuns=validateLiveRuns(value.liveRuns,result);
  return result;
}
export function saveProfile(profile:ClassicProfile,storage?:ProfileStorage):boolean{
  if(!storage)return false;
  storage.setItem(profileKey(profile.name),JSON.stringify({version:1,...profile}));return true;
}
export function completeLevel(profile:ClassicProfile,level:number):number{
  if(profile.finishedGame||profile.level!==level||![1,2,3,4].includes(profile.tank)||![1,2,3,4,5].includes(level))throw Error('Invalid level completion');
  if(profile.tank===4&&level===5){profile.tank=5;profile.level=1;return 999;}
  const pet=(profile.tank-1)*5+level-1;profile.level++;
  if(!profile.unlockedPets.includes(pet)){profile.unlockedPets.push(pet);profile.unlockedPets.sort((a,b)=>a-b);}
  return pet;
}
export function beginBonusAdventure(p:ClassicProfile):boolean{
  if(!p.finishedGame||p.tank!==5||p.level!==2)return false;
  p.tank=1;p.level=1;p.bossLosses=0;p.cyraxWins??=1;delete p.pendingBonus;return true;
}
export function beginLevelBonus(p:ClassicProfile,level:number){
  if(!p.finishedGame||p.pendingBonus||p.level!==level||![1,2,3,4].includes(p.tank)||level<1||level>5)throw Error('Invalid level bonus');
  p.pendingBonus=true;
}
export function completeBonus(profile:ClassicProfile,reward:number):void{
  if(!Number.isSafeInteger(reward)||reward<0)throw Error('Invalid bonus completion');
  if(profile.finishedGame){
    if(!profile.pendingBonus||![1,2,3,4].includes(profile.tank)||profile.level<1||profile.level>5)throw Error('Invalid bonus completion');
    delete profile.pendingBonus;
    if(++profile.level===6){profile.tank++;profile.level=1;}
  }else{
    if(![1,2,3].includes(profile.tank)||profile.level!==6)throw Error('Invalid bonus completion');
    profile.tank++;profile.level=1;
  }
  profile.shells=Math.min(9999999,profile.shells+reward);
}
export function completeBoss(profile:ClassicProfile,casualties:readonly number[]):19{
  if(profile.tank!==5||profile.level!==1||profile.finishedGame||!validCasualties(casualties))throw Error('Invalid final battle completion');
  profile.level=2;profile.finishedGame=true;profile.unlockedPets.push(19);profile.unlockedPets.sort((a,b)=>a-b);
  profile.shells=Math.min(9999999,profile.shells+5000);profile.bossCasualties=[...casualties];
  return 19;
}
export function completeRepeatBoss(p:ClassicProfile,casualties:readonly number[]):number{
  if(!p.finishedGame||p.tank!==5||p.level!==1||!validCasualties(casualties))throw Error('Invalid repeat boss completion');
  p.cyraxWins=(p.cyraxWins??1)+1;p.level=2;p.bossCasualties=[...casualties];
  const reward=Math.min(25000,Math.max(1,p.cyraxWins-1)*5000);
  p.shells=Math.min(9999999,p.shells+reward);return reward;
}
export function recordBossLoss(profile:ClassicProfile,damage:number){
  if(profile.tank===5&&profile.level===1&&damage>1000)profile.bossLosses=(profile.bossLosses??0)+1;
}
