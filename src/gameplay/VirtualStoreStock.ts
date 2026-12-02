// SPDX-License-Identifier: AGPL-3.0-only
// StoreScreen.cpp::InitializeStoreButtons / CommonFishStoreSlots /
// ColorfulFishStoreSlots / SpecialFishStoreSlots / ItemsStoreSlots.
import {StoreRandom} from './StoreRandom.js';
import {dailyAttribute,availableNamedFish,namedFishOffer,applyStoreAttribute,specialSpeciesAllowed} from './VirtualSpecialFish.js';
import {nativeFishPalette} from './VirtualColors.js';
import {virtualFishPrice,type VirtualTankData,type FishOffer,type VirtualOffer,type VirtualSpecies,type VirtualColor} from './VirtualTank.js';
const TABLE:readonly (readonly [number,VirtualSpecies])[]=[[26,'penta'],[25,'grubber'],[25,'gekko'],[10,'breeder'],[5,'ultra'],[3,'bi'],[3,'ball'],[3,'sylvester']];
export function generateVirtualStock(d:VirtualTankData,day:number,seed:number):VirtualOffer[]{
 const random=new StoreRandom((seed+day)>>>0),pick=(n:number)=>random.pick(n);
 const fish=(species:VirtualSpecies,color:VirtualColor='normal'):FishOffer=>{
  const palette=color==='normal'?undefined:nativeFishPalette(species,pick(1000));
  return {kind:'fish',species,color,tint:palette?.[0]??0xffffff,price:virtualFishPrice(species,color),...(palette?{palette}:{}),...(species==='bi'?{biVariant:pick(2) as 0|1}:{})};
 };
 const colored=(species:'guppy'|'oscar')=>fish(species,pick(30)===0?'rainbow':'colored');
 const special=(classic:boolean,skip?:VirtualSpecies,attr=9):FishOffer=>{
  if(classic&&pick(100)<=75){const species=pick(2)===0?'guppy':'oscar';return pick(100)<=75?colored(species):fish(species);}
  for(let i=0;i<100;i++){
   let roll=pick(100),species:VirtualSpecies='penta';
   for(const [weight,type] of TABLE){if(roll<weight){species=type;break;}roll-=weight;}
   if(species!==skip&&specialSpeciesAllowed(species,attr))return fish(species);
  }
  return special(false,undefined,9);
 };
 // Separate calls match the native ordering, including palette selection.
 const ordinary=fish('guppy'),oscar=fish('oscar'),cg=colored('guppy'),co=colored('oscar');
 const a=special(false),attr=dailyAttribute(day),available=attr===8?availableNamedFish(d.fish):[];
 const b=available.length?namedFishOffer(available[pick(available.length)]):applyStoreAttribute(special(true,a.species,attr),attr,pick);
 const randomItem=(classic:boolean)=>{
  const offer=special(classic);return pick(2)===0?applyStoreAttribute(offer,undefined,pick):offer;
 };
 const item:VirtualOffer=!d.bubbulator?{kind:'bubbulator',price:20000}:!d.attractor?{kind:'attractor',price:50000}:!d.foodUpgrade?{kind:'food-upgrade',price:20000}:!d.fish.some(f=>f.specialId==='cookie')?namedFishOffer('cookie'):randomItem(false);
 const candidates=[1,2,3,4,5,6].filter(i=>!d.backgrounds.includes(i)&&(i!==6||pick(5)===0));
 const bg:VirtualOffer=candidates.length?{kind:'background',price:15000,background:candidates[((day%candidates.length)+candidates.length)%candidates.length]}:randomItem(true);
 return [ordinary,oscar,item,cg,co,a,b,bg];
}
