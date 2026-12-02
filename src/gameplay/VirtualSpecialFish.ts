// SPDX-License-Identifier: AGPL-3.0-only
// StoreScreen.cpp:626-689,724-809,811-994; GameObject.cpp:900-1012.
// Stable identity is independent of the player's editable display name.
import {nativeFishPalette,type FishPalette} from './VirtualColors.js';
import type {VirtualSpecies,VirtualDiet,VirtualColor,FishOffer,VirtualFish} from './VirtualTank.js';
export const VT_TRAITS=['invisible','voracious','speedy','singing','backward'] as const;
export type FishTrait=typeof VT_TRAITS[number];
export const NAMED_FISH=['rocky','ludwig','cookie','johnny-v','kilgore','santa'] as const;
export type NamedFish=typeof NAMED_FISH[number];
export type FishSpecial={specialId?:NamedFish;traits?:FishTrait[];exoticDiet?:boolean;palette?:FishPalette;biVariant?:0|1};
export const TRAIT_LABEL:Record<FishTrait,string>={invisible:'Invisible',voracious:'Voracious',speedy:'Speedy',singing:'Singing',backward:'Backward swimming'};
type NamedDefinition={name:string;species:VirtualSpecies;diet:VirtualDiet;color:VirtualColor;tint:number;traits:FishTrait[];exoticDiet?:boolean;palette?:FishPalette};
export const NAMED_DEFINITIONS:Record<NamedFish,NamedDefinition>={
 rocky:{name:'Rocky',species:'guppy',diet:'ultra',color:'colored',tint:0x2288ff,palette:[0x2288ff,0xffffff],traits:['voracious'],exoticDiet:true},
 ludwig:{name:'Ludwig',species:'oscar',diet:'guppy',color:'colored',tint:0x8df5be,palette:[0x000000,0x8df5be,0x009ffa],traits:['singing']},
 cookie:{name:'Cookie',species:'gekko',diet:'pellet',color:'normal',tint:0xffffff,traits:[]},
 'johnny-v':{name:'Johnny V.',species:'oscar',diet:'pizza',color:'rainbow',tint:0xe6a276,palette:nativeFishPalette('oscar',3),traits:[],exoticDiet:true},
 kilgore:{name:'Kilgore',species:'ultra',diet:'oscar',color:'normal',tint:0xffaaff,traits:['voracious','singing']},
 santa:{name:'Santa',species:'guppy',diet:'pellet',color:'colored',tint:0xff5555,palette:[0xffffff,0xff0000],traits:['singing']},
};
export function namedFishOffer(id:Exclude<NamedFish,'santa'>):FishOffer{
 const d=NAMED_DEFINITIONS[id];
 return {kind:'fish',species:d.species,name:d.name,diet:d.diet,color:d.color,tint:d.tint,price:50000,specialId:id,traits:[...d.traits],...(d.palette?{palette:[...d.palette] as FishPalette}:{}),...(d.exoticDiet?{exoticDiet:true}:{})};
}
export function traitAllowed(species:VirtualSpecies,trait:FishTrait){
 return trait==='voracious'?species!=='ball'&&species!=='penta':trait==='backward'?!['penta','grubber','ball'].includes(species):true;
}
export function exoticDietAllowed(species:VirtualSpecies,diet:VirtualDiet){
 if(['pizza','ice-cream','chicken'].includes(diet))return species!=='ball';
 if(['guppy','oscar','ultra'].includes(diet)){
  if(species==='penta'||species==='grubber')return false;
  if(species==='ultra')return diet!=='oscar';
  if(species==='oscar'||species==='bi')return diet!=='guppy';
  if(species==='sylvester')return diet==='guppy';
  return true;
 }
 return false;
}
export function specialPrice(base:number,s:FishSpecial,diet?:VirtualDiet){
 if(s.specialId&&s.specialId!=='santa')return 50000;
 const t=s.traits??[],count=t.length+(s.exoticDiet?1:0);
 if(count>1)return 40000;
 if(s.exoticDiet)return ['guppy','oscar','ultra'].includes(diet??'')?30000:25000;
 if(t.length)return t[0]==='invisible'||t[0]==='singing'?30000:25000;
 return base;
}
// Native daily attribute table. The Web uses its own persisted profile
// seed and local day, even though the store PRNG now matches MTRand.
export function dailyAttribute(day:number){
 const i=((day%100)+100)%100;
 if(i%10===0)return (Math.floor(i/10)%2)+7;
 if(i%2===0)return 5;
 if(i%10===1||i%10===5)return 3;
 if(i%10===3)return 1;
 return i%20===7?2:i%20===9?0:i%20===17?6:4;
}
export type StorePick=(n:number)=>number;
const RANDOM_ATTRIBUTES=[[48,5],[20,1],[10,3],[5,2],[5,0],[5,6],[5,4],[2,7]] as const;
export function randomAttribute(pick:StorePick){
 let roll=pick(100);for(const [weight,id] of RANDOM_ATTRIBUTES){if(roll<weight)return id;roll-=weight;}return 5;
}
export function specialSpeciesAllowed(species:VirtualSpecies,attr:number){
 return attr===1?traitAllowed(species,'voracious'):attr===4?traitAllowed(species,'backward'):
  attr===5?species!=='ball':attr===6?!['penta','grubber'].includes(species):true;
}
const COMBINATIONS:readonly (readonly FishTrait[])[]=[
 ['invisible','voracious'],['invisible','singing'],['voracious','singing'],
 ['backward','speedy'],['voracious','speedy'],['invisible','voracious','singing']
];
function dietFor(species:VirtualSpecies,attr:number,pick:StorePick):VirtualDiet|undefined{
 const pool:VirtualDiet[]=attr===5?['pizza','ice-cream','chicken']:['guppy','oscar','ultra'];
 if(attr===6&&species==='sylvester')return 'guppy';
 if(!pool.some(d=>exoticDietAllowed(species,d)))return undefined;
 for(let i=0;i<100;i++){const d=pool[pick(3)];if(exoticDietAllowed(species,d))return d;}
 return pool.find(d=>exoticDietAllowed(species,d));
}
function attributeFields(species:VirtualSpecies,attr:number,pick:StorePick):{traits:FishTrait[];diet?:VirtualDiet;exoticDiet?:true}|undefined{
 if(attr<5){const t=VT_TRAITS[attr];return traitAllowed(species,t)?{traits:[t]}:undefined;}
 if(attr===5||attr===6){
  const diet=dietFor(species,attr,pick);return diet?{traits:[],diet,exoticDiet:true}:undefined;
 }
 // StoreScreen::SpecialId78SetUp has six specific trait combinations plus
 // one trait + a special diet; invalid combinations are rerolled.
 for(let i=0;i<100;i++){
  const choice=pick(7),traits=choice<6?[...COMBINATIONS[choice]]:[VT_TRAITS[pick(5)]];
  const diet=choice===6?dietFor(species,pick(2)===0?6:5,pick):undefined;
  if(traits.every(t=>traitAllowed(species,t))&&(choice!==6||diet))
   return {traits,...(diet?{diet,exoticDiet:true as const}:{})};
 }
 return undefined;
}
export function applyStoreAttribute(base:FishOffer,attr:number|undefined,pick:StorePick):FishOffer{
 for(let i=0;i<100;i++){
  const a=attr!==undefined&&i<51?attr:randomAttribute(pick);
  const fields=attributeFields(base.species,a,pick);
  if(fields)return {...base,...fields,price:specialPrice(base.price,fields,fields.diet)};
 }
 // Bounded equivalent of the native retry loop, for pathological injected RNGs.
 return {...base,traits:['singing'],price:30000};
}
export function availableNamedFish(owned:readonly VirtualFish[]){
 return (['rocky','ludwig','johnny-v','kilgore'] as const).filter(id=>!owned.some(f=>f.specialId===id));
}
export function decorateSpecialOffer(base:FishOffer,day:number,owned:readonly VirtualFish[],random:()=>number):FishOffer{
 const pick=(n:number)=>Math.min(n-1,Math.floor(random()*n)),attr=dailyAttribute(day);
 if(attr===8){const available=availableNamedFish(owned);if(available.length)return namedFishOffer(available[pick(available.length)]);}
 return applyStoreAttribute(base,attr,pick);
}
export function specialLabel(f:FishSpecial&{diet?:VirtualDiet}){
 const items=(f.traits??[]).map(t=>TRAIT_LABEL[t]);
 if(f.exoticDiet)items.push(`Diet: ${f.diet}`);
 return items.join(' / ');
}
export function fishVisibility(f:VirtualFish){
 if(!f.traits?.includes('invisible'))return 255;
 const t=f.visibleTicks??0;return t<=0?0:t<10?Math.floor(t*255/10):t<50?255:Math.max(0,Math.floor((80-t)*255/30));
}
