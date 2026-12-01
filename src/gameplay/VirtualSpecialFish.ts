// SPDX-License-Identifier: AGPL-3.0-only
// StoreScreen.cpp:626-689,724-809,811-994; GameObject.cpp:900-1012.
// Stable identity is independent of the player's editable display name.
import {nativeFishPalette,type FishPalette} from './VirtualColors.js';
import type {VirtualSpecies,VirtualDiet,VirtualColor,FishOffer,VirtualFish} from './VirtualTank.js';
export const VT_TRAITS=['invisible','voracious','speedy','singing','backward'] as const;
export type FishTrait=typeof VT_TRAITS[number];
export const NAMED_FISH=['rocky','ludwig','cookie','johnny-v','kilgore','santa'] as const;
export type NamedFish=typeof NAMED_FISH[number];
export type FishSpecial={specialId?:NamedFish;traits?:FishTrait[];exoticDiet?:boolean;palette?:FishPalette};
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
// Native daily attribute table. The Web day seed is intentionally not
// byte-for-byte compatible with native mSeedBase/MTRand.
export function dailyAttribute(day:number){
 const i=((day%100)+100)%100;
 if(i%10===0)return (Math.floor(i/10)%2)+7;
 if(i%2===0)return 5;
 if(i%10===1||i%10===5)return 3;
 if(i%10===3)return 1;
 return i%20===7?2:i%20===9?0:i%20===17?6:4;
}
export function decorateSpecialOffer(base:FishOffer,day:number,owned:readonly VirtualFish[],random:()=>number):FishOffer{
 const roll=dailyAttribute(day);
 if(roll===8){
  const available=(['rocky','ludwig','johnny-v','kilgore'] as const).filter(id=>!owned.some(f=>f.specialId===id));
  if(available.length)return namedFishOffer(available[Math.floor(random()*available.length)]);
 }
 const traits:FishTrait[]=[];
 let diet:VirtualDiet|undefined;
 if(roll<5){
  const trait=VT_TRAITS[roll];traits.push(traitAllowed(base.species,trait)?trait:'singing');
 }else if(roll===5||roll===6){
  const pool=(roll===5?['pizza','ice-cream','chicken']:['guppy','oscar','ultra']) as VirtualDiet[];
  const allowed=pool.filter(d=>exoticDietAllowed(base.species,d));
  if(allowed.length)diet=allowed[Math.floor(random()*allowed.length)];else traits.push('singing');
 }else{
  const allowed=VT_TRAITS.filter(t=>traitAllowed(base.species,t));
  traits.push(allowed.splice(Math.floor(random()*allowed.length),1)[0]);
  traits.push(allowed[Math.floor(random()*allowed.length)]);
 }
 const fields={traits,...(diet?{diet,exoticDiet:true}:{})};
 return {...base,...fields,price:specialPrice(base.price,fields,diet)};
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
