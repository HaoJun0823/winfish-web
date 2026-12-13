import {Localizer,validLocale,type Locale} from '../i18n/Localizer.js';
// SPDX-License-Identifier: AGPL-3.0-only
import type {VirtualFish} from './VirtualTank.js';
export interface FishBiographySeed{town:number;likes:[number,number,number];happiest:number;}
export interface FishBiographyCatalog{format:'winfish-fish-bios';version:1;language?:Locale;hometowns:string[];likes:string[];}
const namedTowns={rocky:'Philadelphia, Pa.',ludwig:'Vienna, Austria',cookie:'Biloxi, Miss.','johnny-v':'Rensselaer, Ind.',kilgore:'Los Angeles, Calif.',santa:'North Pole'};
const namedNotes={rocky:'Doctor-ordered low-carb, high-Ultravore diet.',ludwig:'Enjoys monster trucks, kickboxing and Beethoven.',cookie:'Helps feed other exotic fish.','johnny-v':'Trying to give up pizza and fast food.',kilgore:'Intimidates others with Wagner.',santa:'Enjoys delivering toys to children.'};
const normalMood=['Horribly Depressed','Feeling Neglected','Quite Hungry','Contented','Happy','Chipper'];
const happiest=['Super Pumped',"Lovin' It!",'High on Life','Totally Stoked','Fish-tastic!'];
const traitLike={invisible:'stealth',voracious:'eating',speedy:'quickness',singing:'singing',backward:'swimming backwards'};
export function makeFishBiographySeed(f:Pick<VirtualFish,'id'|'boughtAt'|'species'>):FishBiographySeed{
 // Separate deterministic stream; biography generation does not perturb the simulation RNG.
 let state=(Math.floor(f.boughtAt/1000) ^ Math.imul(f.id+1,0x9e3779b9))>>>0;
 for(const c of f.species)state=(Math.imul(state,31)+c.charCodeAt(0))>>>0;
 const rand=(max:number)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%max;};
 const town=1+rand(374),likes:number[]=[];
 while(likes.length<3){const v=rand(331);if(!likes.includes(v))likes.push(v);}
 return {town,likes:likes as [number,number,number],happiest:rand(1000)};
}
export function validateFishBiographySeed(value:unknown):FishBiographySeed{
 const v=value as FishBiographySeed,integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
 if(!v||!integer(v.town,0,374)||!integer(v.happiest,0,999)||!Array.isArray(v.likes)||v.likes.length!==3||new Set(v.likes).size!==3||v.likes.some(x=>!integer(x,0,330)))throw Error('Invalid fish biography seed');
 return {town:v.town,likes:[...v.likes],happiest:v.happiest};
}
export function parseFishBiographyCatalog(text:string):FishBiographyCatalog{
 if(typeof text!=='string'||text.length>262144)throw Error('Fish biography catalog exceeds limit');
 const v=JSON.parse(text),valid=(a:unknown,n:number)=>Array.isArray(a)&&a.length===n&&a.every(s=>typeof s==='string'&&s.length>0&&s.length<=160&&!/[\x00-\x1f\x7f]/.test(s));
 if(v?.format!=='winfish-fish-bios'||v.version!==1||v.language!==undefined&&!validLocale(v.language)||!valid(v.hometowns,375)||!valid(v.likes,331))throw Error('Invalid fish biography catalog');
 return {format:v.format,version:1,...(v.language!==undefined?{language:v.language}:{}),hometowns:[...v.hometowns],likes:[...v.likes]};
}
export function fishBiography(f:VirtualFish,catalog?:FishBiographyCatalog,language=new Localizer()){
 const b=f.bio??makeFishBiographySeed(f),d=new Date(f.boughtAt);
 const date=Number.isFinite(d.getTime())?`${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`:'Unknown';
 const attributes=(f.traits??[]).map(t=>language.t(traitLike[t]));if(f.exoticDiet)attributes.push(language.t(f.diet));
 const interests=b.likes.map(i=>catalog?.likes[i]??'');
 if(attributes.length)interests[2]=attributes.length>1?language.t('being different'):attributes[0];
 const notes=f.specialId?language.t(namedNotes[f.specialId]):catalog?language.t('Likes {0}, {1}, and {2}.',...interests):attributes.length?language.t('Likes {0}. Original interests require the local biography catalog.',attributes.join(', ')):language.t('Import the local biography catalog to view original interests.');
 return {date,label:language.t(f.born?'Date of Birth':'Purchase Date'),town:f.specialId?language.t(namedTowns[f.specialId]):catalog?.hometowns[b.town]??language.t('Not loaded'),mood:language.t(f.mood===6?happiest[b.happiest%5]:normalMood[f.mood]??'Unknown'),notes};
}
