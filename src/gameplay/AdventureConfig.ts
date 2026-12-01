// SPDX-License-Identifier: AGPL-3.0-only
// Board.cpp DeterminePricesAndSlots, StartGame, MakeAndUnlockMenuButton.
export type AdventureLevel=1|2|3|4|5;
export type TankId=1|2|3|4|5;
export type Invader='none'|'weak-sylv'|'strong-sylv'|'balrog'|'gus'|'destructor'|'mixed'|'psychosquid'|'ulysees'|'bilaterus'|'psycho-balrog'|'destructor-ulysees'|'balrog-bilaterus'|'cyrax';
export interface AdventureConfig{
  tank:TankId;level:AdventureLevel;eggPrice:number;firstInvasion:number;invader:Invader;
  slotX:Readonly<Record<number,number>>;
}
const COMMON={0:18,2:87,3:144,10:363,11:436};
export function adventureConfig(tank:TankId,level:AdventureLevel):AdventureConfig{
  if(tank===1)return {tank,level,eggPrice:[150,500,2000,3000,5000][level-1],
    firstInvasion:level===2?1750:3000,invader:(['none','weak-sylv','strong-sylv','balrog','balrog'] as const)[level-1],
    slotX:{...COMMON,4:217}};
  if(tank===2)return {tank,level,eggPrice:[750,3000,5000,7500,10000][level-1],
    firstInvasion:3000,invader:(['strong-sylv','balrog','gus','destructor','mixed'] as const)[level-1],
    slotX:{...COMMON,5:217,6:290}};
  if(tank===3)return {tank,level,eggPrice:[1000,5000,7500,10000,15000][level-1],
    firstInvasion:3000,invader:(['balrog','gus','psychosquid','ulysees','psychosquid'] as const)[level-1],
    slotX:level===1?{0:18,2:87,3:144,7:217,11:436}:{...COMMON,7:217,8:290}};
  if(tank===5){if(level!==1)throw Error('Invalid final battle level');return {tank,level,eggPrice:0,firstInvasion:300,invader:'cyrax',slotX:{11:436}};}
  return {tank,level,eggPrice:[3000,25000,50000,75000,99999][level-1],
    firstInvasion:3000,invader:(['balrog','bilaterus','gus','bilaterus','bilaterus'] as const)[level-1],
    slotX:level===1?{1:18,2:87,3:144,4:217,11:436}:{1:18,2:87,3:144,4:217,9:290,10:363,11:436}};
}
