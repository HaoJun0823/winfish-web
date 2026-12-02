// SPDX-License-Identifier: AGPL-3.0-only
// GameObject.cpp::Unk02 / UpdateHungerCounter / IsHungryVisible;
// species OnFoodAte methods. Permanent fish and temporary prey still have
// distinct ownership and starvation rules.
import type {VirtualSpecies,VirtualDiet,VirtualFish} from './VirtualTank.js';
export const hungryThreshold=(species:VirtualSpecies)=>species==='penta'||species==='grubber'?900:500;
export const ownedHungryVisible=(f:VirtualFish,always=false)=>f.hunger<301&&(f.fedToday<3||always);
export function initialVirtualHunger(species:VirtualSpecies){
 return species==='penta'||species==='grubber'?1000:species==='oscar'||species==='ultra'?700:500;
}
export function hungerAfterMeal(hunger:number,species:VirtualSpecies,diet:VirtualDiet){
 const h=Math.max(300,hunger);
 if(species==='oscar'||species==='ultra'||species==='penta')return Math.min(1300,h+900);
 if(species==='grubber')return Math.min(1400,h+1000);
 if(['gekko','bi','ball','sylvester'].includes(species))return Math.min(1000,h+700);
 // The original VT upgrade is gFoodType=2: +500 hunger / +2 growth,
 // not Adventure's +700 or +1100 food. Live exotic prey is a separate
 // reference-source casting path; retain the old Web increment there.
 return ['guppy','oscar','ultra'].includes(diet)?Math.min(1300,h+900):Math.min(800,h+500);
}
