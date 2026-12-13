import {classicBirthSound} from './ClassicExtras.js';
import {ampPointerHit} from './PetPointer.js';
import {renewShelter} from './WadsworthRules.js';
import {interceptionDuration} from './StanleyMotion.js';
import {spawnVirtualDeath,spawnEscapeFlash,spawnProjectileBurst,spawnProjectileTrail} from './VirtualCombatEffects.js';
import {validateSwimState,advanceSwimState,feedingBounds,steerVirtualFeeding,wanderVirtualFish,integrateBottomFish,beginFishLift,finishFishLift,ownedFishBounds,type SwimState} from './VirtualFishMotion.js';
import {contactPetDamage,moveCombatPet,chaseShelter,chooseStanleyIntercept,gashPreyContact} from './VirtualPetCombat.js';
import {fishAnimation,validateFishAnimation,revealInvisible,prepareFishMeal,finishFishMeal,updateOwnedHungerAnimation,advanceOwnedFishAnimation,type VirtualFishAnimation} from './VirtualFishAnimation.js';
import {hungryThreshold,initialVirtualHunger,hungerAfterMeal,ownedHungryVisible} from './VirtualCare.js';
import {generateVirtualStock} from './VirtualStoreStock.js';
import {legacyStoreSeed} from './StoreRandom.js';
import {steerFeedingFish,type FeedingSpecies} from './FishSteering.js';
import {cleanDisplayName,validDisplayName} from './Names.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source-guided persistent virtual aquarium. This mode must not reuse Adventure
// death, dollar economy, temporary fish ownership or three-egg victory rules.
import {spawnWarpEffect,spawnChompEffect} from './ClassicEffects.js';
import {hasVirtualThreat,VT_ALIENS,VT_ALIEN_ART,newVirtualCombat,validateVirtualCombat,tickVirtualCombat,virtualShot,vtAlienSize,whaleProtects,isTemporaryPrey,isLivePrey,preyReady,virtualPetAttack,type VirtualCombatData,type VirtualProjectile} from './VirtualCombat.js';
import {NAMED_FISH,NAMED_DEFINITIONS,VT_TRAITS,namedFishOffer,specialPrice,traitAllowed,exoticDietAllowed,fishVisibility,type FishSpecial} from './VirtualSpecialFish.js';
import {type FishPalette} from './VirtualColors.js';
import {makeFishBiographySeed,validateFishBiographySeed,type FishBiographySeed} from './VirtualBiography.js';
import {newVirtualPetRuntime,validateVirtualPetRuntime,validateVirtualPreyCorpses,virtualPetPosition,type VirtualPetRuntime,type VirtualPreyCorpse} from './VirtualPetState.js';
import {FishSongLibrary,toneEvents,type ToneEvent} from './FishSongs.js';
import type {ClassicProfile} from './Profile.js';

export const VIRTUAL_SPECIES=['guppy','oscar','penta','grubber','gekko','breeder','ultra','bi','ball','sylvester'] as const;
export type VirtualSpecies=typeof VIRTUAL_SPECIES[number];
export type VirtualDiet='pellet'|'guppy'|'star'|'larva'|'oscar'|'ultra'|'chicken'|'pizza'|'ice-cream';
export const VT_SPECIAL_FOODS=['guppy','star','larva','oscar','ultra','chicken','pizza','ice-cream'] as const;
export type VirtualSpecialFood=typeof VT_SPECIAL_FOODS[number];
export interface VirtualFoodNeed{diet:VirtualSpecialFood;required:number;present:number;}
export const VIRTUAL_NAMES:Record<VirtualSpecies,string>={guppy:'Guppy',oscar:'Carnivore',penta:'Starcatcher',grubber:'Guppycruncher',gekko:'Beetlemuncher',breeder:'Breeder',ultra:'Ultravore',bi:'Bilaterus Fish',ball:'Ball Fish',sylvester:'Sylvester Fish'};
const DIETS:Record<VirtualSpecies,VirtualDiet>={guppy:'pellet',oscar:'guppy',penta:'star',grubber:'guppy',gekko:'larva',breeder:'pellet',ultra:'oscar',bi:'guppy',ball:'ice-cream',sylvester:'oscar'};
const PRICES:Record<VirtualSpecies,number>={guppy:25,oscar:100,penta:2500,grubber:2500,gekko:3500,breeder:5000,ultra:10000,bi:10000,ball:20000,sylvester:15000};
export type VirtualColor='normal'|'colored'|'rainbow';
export type ShellValue=1|2|3|5|10|20;
const SHELL_VALUES=[1,2,3,5,10,20] as const;
const COLORS=['normal','colored','rainbow'] as const;
const DIET_LIST=['pellet','guppy','star','larva','oscar','ultra','chicken','pizza','ice-cream'] as const;
export interface FishOffer extends FishSpecial{kind:'fish';species:VirtualSpecies;color:VirtualColor;tint:number;price:number;name?:string;diet?:VirtualDiet;}
export type VirtualOffer=FishOffer|{kind:'bubbulator'|'attractor'|'food-upgrade';price:number}|{kind:'background';price:number;background:number};
export interface VirtualFish extends FishSpecial{
 id:number;species:VirtualSpecies;name:string;price:number;color:VirtualColor;tint:number;diet:VirtualDiet;
 boughtAt:number;boughtDay:number;size:0|1|2|3;growth:number;growthNeeded:number;
 mood:number;fedToday:number;lastFedDay:number;hunger:number;coinTicks:number;coinInterval:number;
 x:number;y:number;vx:number;vy:number;frame:number;animation?:VirtualFishAnimation;motion?:SwimState;
 refundExpired?:true;pentaMeals?:number;born?:boolean;births?:number;birthTicks?:number;birthInterval?:number;
 hidden?:boolean;parentId?:number;bio?:FishBiographySeed;punchTicks?:number;
 visibleTicks?:number;speedTicks?:number;songTicks?:number;songFile?:string;songElapsed?:number;songCount?:number;meals?:number;screamTicks?:number;
}
export interface VirtualPreyMotion{vx:number;vy:number;hunger:number;delay:number;entry:number;motion?:SwimState;turn?:number;eat?:number;lastRight?:boolean;}
export interface VirtualFood{x:number;y:number;diet:VirtualDiet|'snot';age:number;preyId?:number;sheltered?:boolean;prey?:VirtualPreyMotion;fade?:number;naturalLarva?:true;pickedUp?:true;bottom?:number;spitVX?:number;}
function newPreyMotion(x:number,bought=false,diet:VirtualFood['diet']='guppy'):VirtualPreyMotion{
 // Representative values within native constructor ranges; no claim of
 // identical random draw order. Keep the pre-existing bounded entry model.
 return {vx:x<320?1:-1,vy:bought?(diet==='guppy'?9:diet==='oscar'?11.5:12.5):.3,
  hunger:diet==='guppy'?550:700,delay:bought?40:0,entry:bought?45:0};
}
export interface VirtualShell{x:number;y:number;value:ShellValue;age:number;bottom:number;bomb?:boolean;bounced?:boolean;nikoSlot?:number;pickedUp?:true;fade?:number;rising?:true;}
export interface VirtualTankData{
 version:1;day:number;storeSeed?:number;randomState?:number;tick:number;fish:VirtualFish[];pets:number[];background:number;backgrounds:number[];
 bubbulator:boolean;bubbulatorShown?:boolean;allowShellDrops?:boolean;attractor:boolean;attractorOn:boolean;foodUpgrade:boolean;showNames:boolean;alwaysShowHungry?:boolean;
 bought:boolean[];offers:VirtualOffer[];food:VirtualFood[];shells:VirtualShell[];petTimers:number[];combat:VirtualCombatData;prestoForm:number;petRuntime?:VirtualPetRuntime[];corpses?:VirtualPreyCorpse[];
}
const DAY=86400000;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const virtualDay=(ms:number)=>{const d=new Date(ms);return Math.floor((ms-d.getTimezoneOffset()*60000)/DAY);};
export function virtualFishPrice(species:VirtualSpecies,color:VirtualColor){
 return species==='guppy'?color==='rainbow'?2500:color==='colored'?500:25:
 species==='oscar'?color==='rainbow'?5000:color==='colored'?1000:100:PRICES[species];
}
export const virtualCapacity=(d:VirtualTankData)=>d.bubbulator?20:10;
export const virtualPetCap=(p:ClassicProfile)=>Math.min((p.bonusItemId??0)>=6?7:(p.bonusItemId??0)>=5?4:3,p.unlockedPets.length);
export const virtualSellPrice=(f:VirtualFish,now:number)=>f.born?Math.floor(f.price/2)*[1,2,3,5][f.size]:!f.refundExpired&&now>=f.boughtAt&&now-f.boughtAt<DAY?f.price:Math.floor(f.price/2)*(f.species==='ball'?Math.min(3,f.size+1):f.species==='sylvester'&&f.size>=2?3:1);
export const virtualName=cleanDisplayName;
export function newVirtualTank(p:ClassicProfile,now:number):VirtualTankData{
 const d:VirtualTankData={version:1,day:virtualDay(now),storeSeed:legacyStoreSeed(p.name),tick:0,fish:[],pets:[],background:1,backgrounds:[1],bubbulator:false,attractor:false,attractorOn:false,foodUpgrade:false,showNames:true,bought:Array(8).fill(false),offers:[],food:[],shells:[],petTimers:Array(24).fill(0),combat:newVirtualCombat(),prestoForm:19};
 d.offers=generateVirtualStock(d,d.day,d.storeSeed!);return d;
}
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const brinkleyFood=(f:VirtualFood)=>!f.pickedUp&&!isLivePrey(f)&&f.diet!=='star'&&f.diet!=='larva';
const number=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const uniqueInts=(v:unknown,min:number,max:number,cap:number):v is number[]=>Array.isArray(v)&&v.length<=cap&&new Set(v).size===v.length&&v.every(i=>integer(i,min,max));
const validName=(v:unknown):v is string=>validDisplayName(v)&&virtualName(v)===v;

function validTraits(o:any,species:VirtualSpecies){
 return (o.biVariant===undefined||species==='bi'&&(o.biVariant===0||o.biVariant===1))&&
 (o.palette===undefined||Array.isArray(o.palette)&&[2,3].includes(o.palette.length)&&o.palette.every((c:any)=>integer(c,0,0xffffff)&&c!==undefined)&&['guppy','oscar'].includes(species))&&
 (o.traits===undefined||Array.isArray(o.traits)&&o.traits.length<=5&&new Set(o.traits).size===o.traits.length&&o.traits.every((t:any)=>VT_TRAITS.includes(t)&&traitAllowed(species,t)))&&
 (o.exoticDiet===undefined||o.exoticDiet===true&&exoticDietAllowed(species,o.diet));
}
function validOffer(o:any):o is VirtualOffer{
 if(!o||!integer(o.price,0,50000))return false;
 if(o.kind==='background')return integer(o.background,1,6)&&o.price===15000;
 if(o.kind==='bubbulator'||o.kind==='food-upgrade')return o.price===20000;
 if(o.kind==='attractor')return o.price===50000;
 if(o.kind!=='fish'||!VIRTUAL_SPECIES.includes(o.species)||!COLORS.includes(o.color)||!integer(o.tint,0,0xffffff))return false;

 if(o.specialId!==undefined){
  if(o.biVariant!==undefined||!NAMED_FISH.includes(o.specialId)||o.specialId==='santa')return false;
  const canonical=namedFishOffer(o.specialId);
  return Object.keys(canonical).every(k=>JSON.stringify(o[k])===JSON.stringify((canonical as any)[k]))&&o.exoticDiet===canonical.exoticDiet&&JSON.stringify(o.palette)===JSON.stringify(canonical.palette);
 }
 if(o.name!==undefined)return o.name==='Cookie'&&o.species==='gekko'&&o.diet==='chicken'&&o.price===50000;
 return validTraits(o,o.species)&&o.price===specialPrice(virtualFishPrice(o.species,o.color),o,o.diet)&&(!o.exoticDiet?o.diet===undefined:DIET_LIST.includes(o.diet));

}
export function validateVirtualTank(value:unknown,p:ClassicProfile):VirtualTankData{
 const v=value as VirtualTankData;
 const fail=()=>{throw Error('Invalid Virtual Tank checkpoint');};
 if(!v||v.version!==1||v.bubbulatorShown!==undefined&&typeof v.bubbulatorShown!=='boolean'||v.bubbulatorShown&&!v.bubbulator||v.allowShellDrops!==undefined&&typeof v.allowShellDrops!=='boolean'||v.alwaysShowHungry!==undefined&&typeof v.alwaysShowHungry!=='boolean'||v.storeSeed!==undefined&&!integer(v.storeSeed,0,0xffffffff)||v.randomState!==undefined&&!integer(v.randomState,0,0xffffffff)||!integer(v.day,-100000,1000000)||!integer(v.tick,0,Number.MAX_SAFE_INTEGER)||
   !['bubbulator','attractor','attractorOn','foodUpgrade','showNames'].every(k=>typeof (v as any)[k]==='boolean')||
   v.attractorOn&&!v.attractor||!uniqueInts(v.backgrounds,1,6,6)||!v.backgrounds.includes(v.background)||
   !uniqueInts(v.pets,0,23,virtualPetCap(p))||!v.pets.every(i=>p.unlockedPets.includes(i))||
   !Array.isArray(v.petTimers)||v.petTimers.length!==24||v.petTimers.some(n=>!integer(n,0,1000000))||
   !Array.isArray(v.bought)||v.bought.length!==8||v.bought.some(b=>typeof b!=='boolean')||
   !Array.isArray(v.offers)||v.offers.length!==8||!v.offers.every(validOffer)||
   !Array.isArray(v.fish)||v.fish.length>virtualCapacity(v)||!uniqueInts(v.fish.map(f=>f?.id),0,virtualCapacity(v)-1,virtualCapacity(v)))fail();
 for(const f of v.fish)if(!VIRTUAL_SPECIES.includes(f.species)||!validName(f.name)||!integer(f.price,0,50000)||
   !COLORS.includes(f.color)||!integer(f.tint,0,0xffffff)||!DIET_LIST.includes(f.diet)||
   !integer(f.boughtAt,0,8640000000000000)||!integer(f.boughtDay,-100000,1000000)||
   !integer(f.size,0,3)||!integer(f.growth,0,160)||!integer(f.growthNeeded,f.specialId==='santa'?1:12,20)||
   !integer(f.mood,0,6)||!integer(f.fedToday,0,3)||!integer(f.lastFedDay,-100000,1000000)||
   !integer(f.hunger,-1000,1400)||!integer(f.coinTicks,0,100000)||!integer(f.coinInterval,4320,4519)||
   !number(f.x,0,600)||!number(f.y,60,440)||!number(f.vx,-6,6)||!number(f.vy,-6,6)||!integer(f.frame,0,9))fail();
 for(const f of v.fish)if(f.born!==undefined&&(typeof f.born!=='boolean'||f.born&&f.species!=='guppy')||f.births!==undefined&&(!integer(f.births,0,1)||f.species!=='breeder')||f.birthTicks!==undefined&&(!integer(f.birthTicks,0,2160)||f.species!=='breeder')||f.birthInterval!==undefined&&(!integer(f.birthInterval,500,2160)||f.species!=='breeder'))fail();


 const linkedParents=new Set<number>();
 for(const f of v.fish){
  if(f.animation!==undefined)validateFishAnimation(f.animation,f.species);
  if(f.motion!==undefined)validateSwimState(f.motion);
  if(f.hidden!==undefined&&typeof f.hidden!=='boolean'||f.refundExpired!==undefined&&f.refundExpired!==true||f.pentaMeals!==undefined&&(f.species!=='penta'||!integer(f.pentaMeals,0,2)))fail();
  if(f.bio!==undefined)validateFishBiographySeed(f.bio);
  if(f.parentId!==undefined){
   const mother=v.fish.find(g=>g.id===f.parentId);
   if(!integer(f.parentId,0,virtualCapacity(v)-1)||!f.born||!mother||mother.species!=='breeder'||mother.births!==1||linkedParents.has(f.parentId))fail();
   linkedParents.add(f.parentId);
  }
 }
 const firstLegacyCookie=v.fish.some(f=>f.specialId==='cookie')?undefined:v.fish.find(f=>!f.specialId&&f.species==='gekko'&&f.price===50000&&f.diet==='chicken');
 const namedIds=v.fish.filter(f=>f.specialId!==undefined).map(f=>f.specialId);
 if(new Set(namedIds).size!==namedIds.length)fail();
 for(const f of v.fish){
  if(!validTraits(f,f.species))fail();
  if(f.specialId!==undefined){
   if(!NAMED_FISH.includes(f.specialId))fail();
   const d=NAMED_DEFINITIONS[f.specialId];
   if(f.species!==d.species||f.diet!==d.diet||f.color!==d.color||f.tint!==d.tint||f.exoticDiet!==d.exoticDiet||
      JSON.stringify(f.palette)!==JSON.stringify(d.palette)||JSON.stringify(f.traits)!==JSON.stringify(d.traits)||f.specialId!=='santa'&&f.price!==50000||f.specialId==='santa'&&(f.price!==25||f.growthNeeded!==1))fail();
  }
  if(f.songFile!==undefined&&(!/^[a-z0-9_-]{1,80}\.txt$/.test(f.songFile)||!f.traits?.includes('singing')||!f.songTicks||!integer(f.songElapsed,0,21600)))fail();
  if(f.songElapsed!==undefined&&!f.songFile)fail();
  for(const [key,max] of [['visibleTicks',80],['speedTicks',100],['songTicks',21600],['songElapsed',21600],['songCount',1000000],['meals',1000000],['screamTicks',150],['punchTicks',50]] as const)
   if(f[key]!==undefined&&!integer(f[key],0,max))fail();
 }
 const combat=v.combat===undefined?newVirtualCombat():validateVirtualCombat(v.combat),prestoForm=v.prestoForm??19;
 if(!integer(prestoForm,0,23)||prestoForm!==19&&(!v.pets.includes(19)||!p.unlockedPets.includes(prestoForm))||!v.attractor&&(combat.alien!==null||combat.projectiles.length>0))fail();
 if(!Array.isArray(v.food)||v.food.length>32||v.food.some(f=>!f||!(f.diet==='snot'||DIET_LIST.includes(f.diet))||f.sheltered!==undefined&&(typeof f.sheltered!=='boolean'||f.diet!=='guppy')||!number(f.x,0,640)||!number(f.y,0,480)||!integer(f.age,0,10000)))fail();
 const preyIds=new Set<number>();
 for(const f of v.food){
  if(f.preyId!==undefined){
   if(!isLivePrey(f)||!integer(f.preyId,1,64)||preyIds.has(f.preyId))fail();
   preyIds.add(f.preyId);
  }
  if(f.prey!==undefined&&(!isLivePrey(f)||!f.prey||!number(f.prey.vx,-8,8)||!number(f.prey.vy,-16,16)||!integer(f.prey.hunger,0,1400)||!integer(f.prey.delay,0,f.diet==='guppy'?150:40)||!integer(f.prey.entry,0,45)))fail();
  if(f.prey?.motion!==undefined)validateSwimState(f.prey.motion);
  if(f.prey&&(f.prey.turn!==undefined&&!integer(f.prey.turn,-20,20)||f.prey.eat!==undefined&&!integer(f.prey.eat,0,20)||f.prey.lastRight!==undefined&&typeof f.prey.lastRight!=='boolean'))fail();
  if(f.fade!==undefined&&(isLivePrey(f)||!integer(f.fade,0,f.diet==='star'?5:15)))fail();
  if(f.naturalLarva!==undefined&&(f.naturalLarva!==true||f.diet!=='larva'))fail();
  if(f.pickedUp!==undefined&&(f.pickedUp!==true||!(f.diet==='snot'||f.diet==='larva'&&f.naturalLarva)||f.fade!==undefined))fail();
  if(f.bottom!==undefined&&(f.diet!=='star'||!integer(f.bottom,0,200)))fail();
  if(f.spitVX!==undefined&&(f.diet!=='pellet'||!number(f.spitVX,-3,3)||f.pickedUp||f.fade!==undefined))fail();
 }
 if(!Array.isArray(v.shells)||v.shells.length>100||v.shells.some(c=>!c||!SHELL_VALUES.includes(c.value)||!number(c.x,0,640)||!number(c.y,0,480)||!integer(c.age,0,100000)||!integer(c.bottom,0,200)||c.bomb!==undefined&&(typeof c.bomb!=='boolean'||c.bomb&&c.value!==5)||c.bounced!==undefined&&typeof c.bounced!=='boolean'||c.nikoSlot!==undefined&&(!integer(c.nikoSlot,0,23)||c.value!==10||c.bomb)||
 c.pickedUp!==undefined&&c.pickedUp!==true||c.fade!==undefined&&(!integer(c.fade,1,5)||c.pickedUp||c.bomb||c.nikoSlot!==undefined)||
 c.rising!==undefined&&(c.rising!==true||c.bomb||c.nikoSlot!==undefined||c.pickedUp||c.fade!==undefined)))fail();
 // Reconstruct known fields only; never preserve unexpected imported object keys.
 const {version,day,tick,pets,background,backgrounds,bubbulator,attractor,attractorOn,foodUpgrade,showNames,bought}=v;
 return {version,day,...(v.storeSeed!==undefined?{storeSeed:v.storeSeed}:{}),...(v.randomState!==undefined?{randomState:v.randomState}:{}),tick,pets:[...pets],background,backgrounds:[...backgrounds],bubbulator,...(v.bubbulatorShown!==undefined?{bubbulatorShown:v.bubbulatorShown}:{}),...(v.allowShellDrops!==undefined?{allowShellDrops:v.allowShellDrops}:{}),attractor,attractorOn,foodUpgrade,showNames,...(v.alwaysShowHungry!==undefined?{alwaysShowHungry:v.alwaysShowHungry}:{}),bought:[...bought],petTimers:[...v.petTimers],combat,prestoForm,...(v.petRuntime!==undefined?{petRuntime:validateVirtualPetRuntime(v.petRuntime)}:{}),...(v.corpses!==undefined?{corpses:validateVirtualPreyCorpses(v.corpses)}:{}),
   offers:v.offers.map(o=>o.kind==='fish'?o.name==='Cookie'&&!o.specialId?namedFishOffer('cookie'):{kind:o.kind,species:o.species,color:o.color,tint:o.tint,price:o.price,...(o.name?{name:o.name}:{}),...(o.diet?{diet:o.diet}:{}),...(o.specialId?{specialId:o.specialId}:{}),...(o.traits?{traits:[...o.traits]}:{}),...(o.palette?{palette:[...o.palette] as FishPalette}:{}),...(o.exoticDiet?{exoticDiet:true}:{}),...(o.biVariant!==undefined?{biVariant:o.biVariant}:{})}:o.kind==='background'?{kind:o.kind,background:o.background,price:o.price}:{kind:o.kind,price:o.price}),
   fish:v.fish.map(f=>({id:f.id,species:f.species,name:f.name,price:f.price,color:f.color,tint:f.tint,diet:f===firstLegacyCookie?'pellet':f.diet,boughtAt:f.boughtAt,boughtDay:f.boughtDay,size:f.size,growth:f.growth,growthNeeded:f.growthNeeded,mood:f.mood,fedToday:f.fedToday,lastFedDay:f.lastFedDay,hunger:f.hunger,coinTicks:f.coinTicks,coinInterval:f.coinInterval,x:f.x,y:f.y,vx:f.vx,vy:f.vy,frame:f.frame,...(f.motion!==undefined?{motion:validateSwimState(f.motion)}:{}),...(f.animation!==undefined?{animation:validateFishAnimation(f.animation,f.species)}:{}),...(f.refundExpired?{refundExpired:true as const}:{}),...(f.pentaMeals!==undefined?{pentaMeals:f.pentaMeals}:{}),...(f.born!==undefined?{born:f.born}:{}),...(f.births!==undefined?{births:f.births}:{}),...(f.birthTicks!==undefined?{birthTicks:f.birthTicks}:{}),...(f.birthInterval!==undefined?{birthInterval:f.birthInterval}:{}),
   ...(f===firstLegacyCookie?{specialId:'cookie' as const,traits:[]}:f.specialId?{specialId:f.specialId}:{}),
   ...(f.traits?{traits:[...f.traits]}:{}),...(f.palette?{palette:[...f.palette] as FishPalette}:{}),...(f.exoticDiet?{exoticDiet:true}:{}),...(f.biVariant!==undefined?{biVariant:f.biVariant}:{}),
   ...(f.visibleTicks!==undefined?{visibleTicks:f.visibleTicks}:{}),...(f.speedTicks!==undefined?{speedTicks:f.speedTicks}:{}),
   ...(f.songTicks!==undefined?{songTicks:f.songTicks}:{}),...(f.songFile?{songFile:f.songFile,songElapsed:f.songElapsed}:{}),...(f.songCount!==undefined?{songCount:f.songCount}:{}),...(f.meals!==undefined?{meals:f.meals}:{}),...(f.screamTicks!==undefined?{screamTicks:f.screamTicks}:{}),...(f.hidden!==undefined?{hidden:f.hidden}:{}),...(f.parentId!==undefined?{parentId:f.parentId}:{}),...(f.bio!==undefined?{bio:validateFishBiographySeed(f.bio)}:{}),...(f.punchTicks!==undefined?{punchTicks:f.punchTicks}:{})})),
   food:v.food.map(f=>({x:f.x,y:f.y,diet:f.diet,age:f.age,...(f.preyId!==undefined?{preyId:f.preyId}:{}),...(f.sheltered!==undefined?{sheltered:f.sheltered}:{}),...(f.prey?{prey:{vx:f.prey.vx,vy:f.prey.vy,hunger:f.prey.hunger,delay:f.prey.delay,entry:f.prey.entry,...(f.prey.motion!==undefined?{motion:validateSwimState(f.prey.motion)}:{}),...(f.prey.turn!==undefined?{turn:f.prey.turn}:{}),...(f.prey.eat!==undefined?{eat:f.prey.eat}:{}),...(f.prey.lastRight!==undefined?{lastRight:f.prey.lastRight}:{})}}:{}),...(f.fade!==undefined?{fade:f.fade}:{}),...(f.naturalLarva?{naturalLarva:true as const}:{}),...(f.pickedUp?{pickedUp:true as const}:{}),...(f.bottom!==undefined?{bottom:f.bottom}:{}),...(f.spitVX!==undefined?{spitVX:f.spitVX}:{})})),shells:v.shells.map(c=>({x:c.x,y:c.y,value:c.value,age:c.age,bottom:c.bottom,...(c.bomb!==undefined?{bomb:c.bomb}:{}),...(c.bounced!==undefined?{bounced:c.bounced}:{}),...(c.nikoSlot!==undefined?{nikoSlot:c.nikoSlot}:{}),...(c.pickedUp?{pickedUp:true as const}:{}),...(c.fade!==undefined?{fade:c.fade}:{}),...(c.rising?{rising:true as const}:{})}))};
}
export interface VirtualSongAudio{library:FishSongLibrary;note:(id:number,n:ToneEvent)=>void;stop:(id:number)=>void;}
export class VirtualTankModel{
 readonly data:VirtualTankData;
 private readonly random:()=>number;
 private updating=false;
 private checkpointPending=false;
 private readonly save=()=>{
  if(this.updating){this.checkpointPending=true;return;}
  this.persist();
 };
 constructor(readonly profile:ClassicProfile,private readonly persist:()=>void=()=>{},random?:()=>number,private readonly clock:()=>number=Date.now,private readonly sound:(s:string)=>void=()=>{},private readonly songAudio?:VirtualSongAudio){
  const d=this.data=profile.virtualTank??newVirtualTank(profile,clock());
  d.combat??=newVirtualCombat();d.prestoForm??=19;d.storeSeed??=legacyStoreSeed(profile.name);
  // The ordinary client owns one stream, independent of Adventure and
  // calendar stock. Legacy saves have no recoverable random position:
  // initialize it once from stable saved fields, not the wall clock.
  // Explicit injected streams are still supported for legacy fixtures;
  // a persisted stream takes precedence on restoration.
  if(d.randomState===undefined&&!random)d.randomState=(Math.imul(d.storeSeed^d.day,0x9e3779b1)^Math.imul(d.tick,0x85ebca6b)^0xa5a5a5a5)>>>0;
  this.random=d.randomState===undefined?random!:()=>{
   d.randomState=(Math.imul(d.randomState!,1664525)+1013904223)>>>0;
   return d.randomState/4294967296;
  };
  profile.virtualTank=d;this.retireUnownedPearls();this.refreshDay();
 }
 get capacity(){return virtualCapacity(this.data);}
 get petLimit(){return virtualPetCap(this.profile);}
 get activeFish(){return this.data.fish.filter(f=>!f.hidden);}
 get foodLimit(){return clamp(this.activeFish.filter(f=>f.species==='guppy'||f.species==='breeder').length+this.data.food.filter(f=>f.diet==='guppy').length,5,9);}
 private rand(n:number){return Math.floor(this.random()*n);}
 refreshDay(){
   const d=this.data,now=this.clock(),day=virtualDay(now);let expired=false;
   for(const f of d.fish)if(!f.refundExpired&&(now<f.boughtAt||now-f.boughtAt>=DAY)){
    f.refundExpired=true;expired=true;
   }
   if(day<=d.day){if(expired)this.save();return false;}
   for(const f of d.fish){f.mood=Math.max(0,f.mood-Math.max(0,day-f.lastFedDay-1));f.fedToday=0;f.lastFedDay=day-1;}
   d.day=day;d.bought=Array(8).fill(false);d.offers=generateVirtualStock(d,day,d.storeSeed!);this.save();return true;
 }
 offerName(o:VirtualOffer){return o.kind==='fish'?o.name??(o.color==='normal'?'':o.color==='rainbow'?'Rainbow ':'Colorful ')+VIRTUAL_NAMES[o.species]:o.kind==='bubbulator'?'Bubbulator':o.kind==='attractor'?'Alien Attractor':o.kind==='food-upgrade'?'Food Upgrade':`Backdrop ${o.kind==='background'?o.background:1}`;}
 purchaseProblem(slot:number,expected?:VirtualOffer):string|null{
   this.refreshDay();const o=this.data.offers[slot];
   if(!o||this.data.bought[slot]||expected&&JSON.stringify(o)!==JSON.stringify(expected))return 'Sold out. Check back tomorrow!';
   if(o.kind==='fish'&&o.specialId&&this.data.fish.some(f=>f.specialId===o.specialId))return 'This special fish is already in your tank.';
   if(this.profile.shells<o.price)return 'Not enough shells.';
   if(o.kind==='fish'&&this.data.fish.length>=this.capacity)return 'Your fishtank is full.';
   if(o.kind==='background'&&this.data.backgrounds.includes(o.background)||o.kind==='bubbulator'&&this.data.bubbulator||o.kind==='attractor'&&this.data.attractor||o.kind==='food-upgrade'&&this.data.foodUpgrade)return 'Already purchased.';
   return null;
 }
 purchase(slot:number,name?:string,expected?:VirtualOffer):boolean{
  const d=this.data;if(this.purchaseProblem(slot,expected))return false;const o=d.offers[slot];
  if(o.kind==='fish'){
   const fishName=virtualName(name??o.name??VIRTUAL_NAMES[o.species]);if(!fishName)return false;
   const id=Array.from({length:this.capacity},(_,i)=>i).find(i=>!d.fish.some(f=>f.id===i))!;
   d.fish.push({id,species:o.species,name:fishName,price:o.price,color:o.color,tint:o.tint,diet:o.diet??DIETS[o.species],boughtAt:this.clock(),boughtDay:d.day,size:o.species==='sylvester'?1:0,growth:0,growthNeeded:12+this.rand(9),mood:3,fedToday:0,lastFedDay:d.day-1,hunger:initialVirtualHunger(o.species),coinTicks:0,coinInterval:4320+this.rand(200),x:20+this.rand(440),y:100+this.rand(240),vx:0.6,vy:0.25,frame:0,...(o.specialId?{specialId:o.specialId}:{}),...(o.traits?{traits:[...o.traits]}:{}),...(o.palette?{palette:[...o.palette] as FishPalette}:{}),...(o.exoticDiet?{exoticDiet:true}:{}),...(o.biVariant!==undefined?{biVariant:o.biVariant}:{})});
   const f=d.fish.at(-1)!;f.bio=makeFishBiographySeed(f);
   if(!f.specialId&&f.species==='guppy'&&f.name.toLowerCase()==='santa'&&f.color==='normal'&&f.price===25&&!d.fish.some(g=>g.specialId==='santa')){
    const spec=NAMED_DEFINITIONS.santa;f.specialId='santa';f.color=spec.color;f.tint=spec.tint;f.traits=[...spec.traits];f.palette=[...spec.palette!] as FishPalette;f.growthNeeded=1;
   }else if(!f.specialId&&f.name.toLowerCase()==='1singingfish')f.traits=[...new Set([...(f.traits??[]),'singing' as const])];
  }else if(o.kind==='bubbulator'){d.bubbulator=true;d.bubbulatorShown=true;}
  else if(o.kind==='attractor'){d.attractor=true;d.attractorOn=true;d.combat.next=VT_ALIENS[this.rand(VT_ALIENS.length)];}
  else if(o.kind==='food-upgrade')d.foodUpgrade=true;
  else if(o.kind==='background'){d.backgrounds.push(o.background);d.backgrounds.sort((a,b)=>a-b);d.background=o.background;}
  this.profile.shells-=o.price;d.bought[slot]=true;this.sound('BUY');this.save();return true;
 }
 rename(id:number,name:string){const f=this.data.fish.find(f=>f.id===id),n=virtualName(name);if(!f||!n)return false;f.name=n;this.save();return true;}

 setFishShown(id:number,shown:boolean){
  const f=this.data.fish.find(g=>g.id===id);if(!f)return false;
  const linked=f.species==='breeder'?this.data.fish.filter(g=>g.parentId===f.id):[];
  for(const fish of [f,...linked]){
   if(shown)delete fish.hidden;
   else{fish.hidden=true;if(fish.songTicks)this.stopSong(fish);}
  }
  this.save();return true;
 }
 setAllFishShown(shown:boolean){
  for(const f of this.data.fish){if(shown)delete f.hidden;else{f.hidden=true;if(f.songTicks)this.stopSong(f);}}
  this.save();
 }
 sellPrice(id:number){this.refreshDay();const f=this.data.fish.find(f=>f.id===id);return f?virtualSellPrice(f,this.clock()):0;}
 sell(id:number){
  const d=this.data,f=d.fish.find(f=>f.id===id);if(!f)return false;
  this.stopSong(f);this.profile.shells=Math.min(9999999,this.profile.shells+this.sellPrice(id));d.fish=d.fish.filter(other=>other!==f);for(const other of d.fish)if(other.parentId===id)delete other.parentId;
  this.sound('BUY');this.save();return true;
 }
 setPets(ids:readonly number[]){
  if(!uniqueInts(ids,0,23,this.petLimit)||!ids.every(i=>this.profile.unlockedPets.includes(i)))return false;
  for(const id of ids)if(!this.data.pets.includes(id)){this.data.petTimers[id]=id===16?300:0;if(this.data.petRuntime)this.data.petRuntime[id]=newVirtualPetRuntime();}
  this.data.pets=[...ids];if(!ids.includes(19))this.data.prestoForm=19;
  this.retireUnownedPearls();if(!this.petForms.includes(9))for(const food of this.data.food)delete food.sheltered;this.save();return true;
 }

 get singing(){return this.data.pets.some(slot=>(slot===19?this.data.prestoForm:slot)===8&&this.data.petTimers[slot]>=1300);}
 get petForms(){return this.data.pets.map(id=>id===19?this.data.prestoForm:id);}
 /** A pearl belongs to a particular Niko slot, not a reusable pet ID.
  * Management screens can remove/re-add a slot without any aquarium tick.
  * Keep already collected rewards in flight, but retire unclaimed pearls
  * before publishing the changed pet selection or form. */
 private retireUnownedPearls(){
  const d=this.data;
  d.shells=d.shells.filter(c=>c.pickedUp||c.nikoSlot===undefined||d.pets.includes(c.nikoSlot)&&(c.nikoSlot===19?d.prestoForm:c.nikoSlot)===1);
 }
 morphPresto(id:number){
  if(!this.data.pets.includes(19)||!this.profile.unlockedPets.includes(id))return false;
  if(id===this.data.prestoForm)return false;
  const [x,y,right]=this.petPosition(19);
  this.data.prestoForm=id;this.data.petTimers[19]=id===16?300:id===17?1520:0;this.retireUnownedPearls();
  if(!this.petForms.includes(9))for(const f of this.data.food)delete f.sheltered;
  this.data.petRuntime??=Array.from({length:24},newVirtualPetRuntime);
  this.data.petRuntime[19]={...newVirtualPetRuntime(),morph:{ticks:20,x,y,right}};
  this.sound('GROW');this.save();return true;
 }

 petOutputInterval(slot:number){
  const id=slot===19?this.data.prestoForm:slot;
  if(![6,11,21].includes(id))return 1080;
  return this.petState(slot).outputInterval??=1080+this.rand(200);
 }
 private petState(slot:number){
  this.data.petRuntime??=Array.from({length:24},newVirtualPetRuntime);
  return this.data.petRuntime[slot];
 }
 petRuntime(slot:number){return this.data.petRuntime?.[slot];}
 petPosition(slot:number){return virtualPetPosition(this.data,slot);}
 private killPrey(food:VirtualFood){
  if(!['guppy','oscar','ultra'].includes(food.diet)||!this.data.food.includes(food))return false;
  this.data.food=this.data.food.filter(f=>f!==food);
  const corpses=this.data.corpses??=[];
  if(corpses.length<32)corpses.push({x:clamp(food.x,20,620),y:clamp(food.y,65,435),diet:food.diet as VirtualPreyCorpse['diet'],remaining:125,revive:0});
  return true;
 }
 clickPet(x:number,y:number){
  const d=this.data;
  for(const slot of [...d.pets].reverse()){
   const id=slot===19?d.prestoForm:slot;
   if(id!==16&&id!==23)continue;
   const [px,py,mirror]=this.petPosition(slot);
   if(id===16?!ampPointerHit(px,py,x,y):x<px||x>=px+80||y<py||y>=py+80)continue;
   const state=this.petState(slot);
   if(id===16){
    if(d.petTimers[slot]<3000||state.ampCool)return false;
    if(++state.ampClicks<3){this.sound('EEL3');this.save();return true;}
    state.ampClicks=0;state.ampCool=20;d.petTimers[slot]=0;
    // Amp only electrocutes temporary guppies; permanent inventory is never removed.
    const prey=d.food.filter(f=>f.diet==='guppy');
    const cap=Math.max(20,Math.trunc((prey.length-5)/2)+20);
    for(const [i,f] of prey.entries()){if(this.killPrey(f)&&i<cap)this.spawnShell(f.x+11,f.y+6,5,false,true);}
    this.sound('EEL1');this.save();return true;
   }
   if(state.walterTicks)return true;
   state.walterTicks=40;
   // Reduced punch hit area in front of Walter, not a global coin cheat.
   const direction=mirror?1:-1,hitX=px+40+direction*65,hitY=py+40;
   let hits=0;
   for(const f of this.activeFish){
    if(f.species==='breeder'||f.species==='penta'||f.species==='grubber'||f.punchTicks)continue;
    const half=f.species==='ultra'||f.species==='sylvester'&&f.size>=2?80:40;
    if(Math.abs(f.x+half-hitX)>=40||Math.abs(f.y+half-hitY)>=40)continue;
    f.coinTicks=Math.max(0,f.coinInterval-5);f.punchTicks=50;f.vx=direction*5;this.stopSong(f);
    revealInvisible(f);hits++;
   }
   for(const other of d.pets){
    if(other===slot)continue;
    const form=other===19?d.prestoForm:other,[ox,oy]=this.petPosition(other);
    if([6,11,16,21].includes(form)&&Math.abs(ox+40-hitX)<40&&Math.abs(oy+40-hitY)<40){
     d.petTimers[other]=form===16?2995:this.petOutputInterval(other)-5;hits++;
    }
   }
   if(hits)this.sound('PUNCH');this.save();return true;
  }
  return false;
 }
 private combatHooks(){return {random:this.random,sound:this.sound,warp:(x:number,y:number,b:boolean)=>spawnWarpEffect(this,this.data.tick,x,y,b),chomp:(f:VirtualFood)=>this.chomp(f),death:(a:NonNullable<VirtualCombatData['alien']>)=>spawnVirtualDeath(this,this.data.tick,a),escape:(a:NonNullable<VirtualCombatData['alien']>)=>spawnEscapeFlash(this,this.data.tick,a),trail:(p:VirtualProjectile)=>spawnProjectileTrail(this,this.data.tick,p),projectileRemoved:(p:VirtualProjectile)=>spawnProjectileBurst(this,this.data.tick,p),reward:(x:number,y:number)=>{if(this.shellDropsAllowed)this.spawnShell(x,y,5);},changed:this.save};}
 shoot(x:number,y:number){return virtualShot(this.data,x,y,this.combatHooks());}
 private breed(f:VirtualFish){
  const d=this.data;if(f.species!=='breeder'||f.size<1)return;
  f.birthTicks=Math.min(2160,(f.birthTicks??0)+1);
  const interval=f.birthInterval??(f.size>=2?600:1200);
  if(f.birthTicks<interval||f.hunger<0)return;
  f.birthTicks=0;
  if(f.size===2&&!f.births&&d.fish.length<this.capacity){
   const id=Array.from({length:this.capacity},(_,i)=>i).find(i=>!d.fish.some(g=>g.id===i))!;
   d.fish.push({id,species:'guppy',name:f.name.slice(0,11)+' JR.',price:f.price,color:'normal',tint:0xffffff,diet:f.diet,
    boughtAt:this.clock(),boughtDay:d.day,size:0,growth:0,growthNeeded:12+this.rand(9),mood:3,fedToday:0,lastFedDay:d.day-1,hunger:500,
    coinTicks:0,coinInterval:4320+this.rand(200),x:clamp(f.x+5,10,550),y:clamp(f.y+10,90,370),vx:.6,vy:.25,frame:0,born:true,parentId:f.id,bio:{...(f.bio??makeFishBiographySeed(f)),likes:[...(f.bio??makeFishBiographySeed(f)).likes]},...(f.traits?{traits:[...f.traits]}:{}),...(f.exoticDiet?{exoticDiet:true}:{})});
   f.births=1;this.sound('SPLASH');this.save();return;
  }
  f.birthInterval=2160;
  // Breeder::DropCoin: when GiveBirth cannot create an owned child,
  // a large breeder can produce one surplus temporary guppy. The
  // reference protects pellet-fed offspring for 150 ticks, exotic-fed
  // offspring for 40. This is separate from the purchase-entry timer.
  const need=this.foodNeeds.find(n=>n.diet==='guppy')!;
  if(f.size===2&&d.food.length<32&&need.present<=need.required){
   const x=clamp(f.x+45,50,590),y=clamp(f.y+50,130,410);
   d.food.push({x,y,diet:'guppy',age:0,prey:{...newPreyMotion(x),delay:f.exoticDiet?40:150}});
   this.sound(classicBirthSound(this,'breeder'));this.save();
  }
 }
 setBackground(id:number){if(!this.data.backgrounds.includes(id))return false;this.data.background=id;this.save();return true;}
 sellBackground(){
  const d=this.data;if(d.backgrounds.length<=1)return false;
  const old=d.background;d.backgrounds=d.backgrounds.filter(i=>i!==old);d.background=d.backgrounds.find(i=>i>old)??d.backgrounds[0];
  this.profile.shells=Math.min(9999999,this.profile.shells+10000);this.save();return true;
 }
 get bubbulatorVisible(){return this.data.bubbulator&&(this.data.bubbulatorShown??true);}
 get shellDropsAllowed(){return this.data.allowShellDrops!==false;}
 setBubbulatorShown(v:boolean){if(v&&!this.data.bubbulator)return false;this.data.bubbulatorShown=v;this.save();return true;}
 setAllowShellDrops(v:boolean){this.data.allowShellDrops=v;this.save();}
 setShowNames(v:boolean){this.data.showNames=v;this.save();}
 setAlwaysShowHungry(v:boolean){this.data.alwaysShowHungry=v;this.save();}
 setAttractor(v:boolean){if(!this.data.attractor)return false;this.data.attractorOn=v;if(!v)this.data.combat.timer=3000;this.save();return true;}
 private chomp(f:VirtualFood){
  if(!isLivePrey(f)&&f.diet!=='larva')return;
  const cell=f.diet==='ultra'?160:80;spawnChompEffect(this,this.data.tick,f.x-cell/2,f.y-cell/2,cell);
 }
 dropFood(x:number,y:number,diet:VirtualDiet='pellet',bought=false){
  if(x<20||x>620||y<65||y>405||!DIET_LIST.includes(diet)||this.data.food.length>=32)return false;
  if(diet==='pellet'&&this.data.food.filter(f=>f.diet==='pellet').length>=this.foodLimit)return false;
  if(diet!=='pellet'&&!this.requiredFoods.includes(diet as VirtualSpecialFood))return false;
  const f:VirtualFood={x,y,diet,age:0};
  if(isLivePrey(f)){
   const half=diet==='ultra'?80:40;
   f.x=clamp(x,half+10,630-half);f.y=bought?(diet==='guppy'?30:40)+half:clamp(y,90+half,450-half);
   f.prey=newPreyMotion(f.x,bought,diet);
  }
  this.data.food.push(f);this.sound(bought?'GROW':'DROPFOOD');
  if(bought&&isLivePrey(f))this.sound(diet==='ultra'?'SPLASHBIG':'SPLASH');
  return true;
 }
 /** Zorf's automatic food does not consume the player's manual drop quota.
  * Keep the global safety cap and current Web meal strength. The bounded
  * lateral launch uses the same direction/initial speed as ordinary Zorf. */
 private spitFood(x:number,y:number,right:boolean){
  if(this.data.food.length>=32)return false;
  this.data.food.push({x:clamp(x,20,620),y:clamp(y,65,405),diet:'pellet',age:0,spitVX:right?3:-3});
  this.sound('DROPFOOD');return true;
 }
 /**
  * Board::GetExoticFoodsRequiredInTank / GetExoticFoodsInTank.
  * Only visible permanent fish, live temporary predators, relevant pets,
  * and the currently active alien contribute to demand.
  */
 get foodNeeds():VirtualFoodNeed[]{
  const needs=VT_SPECIAL_FOODS.map(diet=>({diet,required:0,present:0}));
  const add=(diet:VirtualDiet,count=1)=>{const n=needs.find(n=>n.diet===diet);if(n)n.required+=count;};
  for(const f of this.activeFish)add(f.diet);
  for(const f of this.data.food){
   const n=needs.find(n=>n.diet===f.diet);if(n)n.present++;
   if(f.diet==='oscar')add('guppy');
   if(f.diet==='ultra')add('oscar');
  }
  for(const id of this.petForms)if(id===16||id===17)add('guppy');
  const alien=this.data.combat.alien;
  if(alien?.kind==='gus'){add('chicken',3);add('pizza',3);add('ice-cream',3);}
  else if(alien){add('guppy');add('oscar');add('ultra');}
  return needs;
 }
 get requiredFoods(){return this.foodNeeds.filter(n=>n.required>0).map(n=>n.diet);}
 get missingFoods(){return this.foodNeeds.filter(n=>n.present<n.required);}
 /** A player click or Cookie produces exactly one needed item. */
 feedOneSpecial(diet:VirtualSpecialFood):boolean{
  if(!this.missingFoods.some(n=>n.diet===diet))return false;
  // Original spawn coordinates refer to sprite top-left; this model uses
  // centers. Retain the existing bounded live-prey motion approximation.
  const x=diet==='chicken'||diet==='pizza'||diet==='ice-cream'?70+this.rand(450):
   diet==='larva'?Math.min(566,56+this.rand(520)):diet==='star'?56+this.rand(520):80+this.rand(470);
  const y=diet==='larva'?396-this.rand(50):diet==='star'?141+this.rand(50):diet==='chicken'||diet==='pizza'||diet==='ice-cream'?135:80+this.rand(80);
  return this.dropFood(x,y,diet,true);
 }
 /** Batch helper retained only for automated observation and legacy test callers. */
 feedSpecial(){
  let count=0;
  for(const need of this.missingFoods)for(let i=0;i<need.required-need.present;i++)
   if(this.feedOneSpecial(need.diet))count++;
  return count;
 }

 private stopSong(f:VirtualFish){this.songAudio?.stop(f.id);f.songTicks=0;delete f.songFile;delete f.songElapsed;}
 /** Clicking a visible performing fish ends only its current song. Hidden
  * inventory has no click target, and a tap never changes feeding progress. */
 tapSingingFish(x:number,y:number){
  const f=[...this.activeFish].reverse().find(f=>{
   if(!f.songTicks||fishVisibility(f)===0)return false;
   const w=f.species==='ultra'||f.species==='sylvester'&&f.size>=2?160:80;
   return x>=f.x&&x<f.x+w&&y>=f.y&&y<f.y+w;
  });
  if(!f)return false;this.stopSong(f);this.save();return true;
 }
 private beginSong(f:VirtualFish){
  if(this.activeFish.some(g=>g.songTicks&&g!==f))return;
  if(this.songAudio?.library.size){
   const count=(f.songCount??0)+1,song=this.songAudio.library.choose(f.specialId,count,f.bio?.happiest??f.id);
   if(song){f.songCount=count%1000000;f.songFile=song.file;f.songElapsed=0;f.songTicks=Math.max(1,Math.ceil((song.duration+1+(this.songApplause(f,song)?500:0))/28));return;}
  }
  f.songTicks=150;this.sound('TONE');
 }
 private songApplause(f:VirtualFish,song:import('./FishSongs.js').FishSongData){return f.specialId!=='kilgore'&&f.specialId!=='santa'&&Object.prototype.hasOwnProperty.call(song.properties,'long');}
 songTitle(f:VirtualFish){return f.songFile?this.songAudio?.library.songs.get(f.songFile)?.properties.title:undefined;}
 private advanceSong(f:VirtualFish){
  if(f.songFile){
   const song=this.songAudio?.library.songs.get(f.songFile),from=(f.songElapsed??0)*28;
   if(!song||from>=song.duration+1+(this.songApplause(f,song)?500:0)){this.stopSong(f);this.save();return;}
   if(song){for(const note of toneEvents(song,from,from+28))this.songAudio?.note(f.id,note);
    const applause=song.duration+400;if(this.songApplause(f,song)&&applause>=from&&applause<from+28)this.songAudio?.note(f.id,{sample:'APPLAUSE',semitones:0,volume:1,delayMs:applause-from});}
   f.songElapsed=(f.songElapsed??0)+1;
   if(--f.songTicks!<=0){delete f.songFile;delete f.songElapsed;f.songTicks=0;}
  }else{f.songTicks!--;if(f.songTicks!%30===0)this.sound(f.songTicks!%60?'TONEHI':'TONE');}
 }
 feedFish(f:VirtualFish){
  if(f.hidden||!this.data.fish.includes(f))return;
  this.refreshDay();const wasHungry=ownedHungryVisible(f,this.data.alwaysShowHungry);f.hunger=hungerAfterMeal(f.hunger,f.species,f.diet);finishFishMeal(f,wasHungry);
  if(f.species==='penta'){
   f.pentaMeals=(f.pentaMeals??0)+1;
   if(f.pentaMeals>=3){f.pentaMeals=0;if(this.shellDropsAllowed){this.spawnShell(f.x+41,f.y+24,5,false,true);this.sound('BUY');}}
   // This progress counts meals, including meals after the care quota,
   // and is not an elapsed-time coin timer.
   f.coinTicks=0;
  }
  revealInvisible(f);
  if(f.traits?.includes('speedy'))f.speedTicks=0;
  if(f.traits?.includes('singing')){f.meals=Math.min(1000000,(f.meals??0)+1);if(f.specialId==='kilgore')this.stopSong(f);else if((f.meals-1)%5===0&&!f.songTicks)this.beginSong(f);}
  if(f.fedToday>=3){this.save();return;}
  f.fedToday++;if(f.fedToday===3){f.mood=Math.min(6,f.mood+1);f.lastFedDay=this.data.day;}
  if(f.species==='guppy'||f.species==='breeder'||f.species==='ball'||f.species==='sylvester'){
   if(f.specialId==='rocky'){this.save();return;}
   f.growth+=(f.species==='guppy'||f.species==='breeder')&&f.diet==='pellet'&&this.data.foodUpgrade?2:1;
   if(f.size<2&&f.growth>=f.growthNeeded){fishAnimation(f).grow=10;f.growth=0;f.size=(f.size+1) as 1|2;if(f.species==='sylvester'&&f.size===2){const bounds=ownedFishBounds(f);f.x=clamp(f.x-40,bounds.left,bounds.right);f.y=clamp(f.y-40,bounds.top,bounds.bottom);}if(f.species==='breeder'){f.birthTicks=f.size===1?900:0;f.birthInterval=f.size===1?1000+this.rand(400):500+this.rand(200);}if(!f.exoticDiet){if(f.species==='ball')f.diet=f.size===1?'chicken':'pizza';if(f.species==='sylvester')f.diet='ultra';}this.sound('GROW');}
   else if(f.species==='guppy'&&f.color==='normal'&&f.size===2&&f.growth>=f.growthNeeded*8){f.size=3;f.growth=0;this.sound('CROWNED');}
   f.growth=Math.min(f.growth,160);
  }
  this.save();
 }
 private spawnShell(x:number,y:number,value:ShellValue,bomb=false,rising=false){
  if(this.data.shells.length<100)this.data.shells.push({x:clamp(x,20,600),y:clamp(y,65,405),value,age:0,bottom:0,...(bomb?{bomb:true}:{}),...(rising?{rising:true as const}:{})});
 }
 /** Grubber::DropCoin -> Board::SpawnLarva, distinct from SpawnLarvaAsFood. */
 private spawnNaturalLarva(f:VirtualFish){
  if(this.data.food.length<32)this.data.food.push({diet:'larva',x:clamp(f.x+40,20,566),y:clamp(f.y+26,100,435),age:0,naturalLarva:true});
 }
 private pay(value:number){this.profile.shells=Math.min(9999999,this.profile.shells+value);this.save();}
 private shellSound(c:VirtualShell){
  this.sound(c.nikoSlot!==undefined||c.value===10?'PEARL':c.value===5&&!c.bomb?'DIAMOND':c.value===20?'BONUSCOLLECT':'POINTS');
 }
 collect(x:number,y:number){
  const c=[...this.data.shells].reverse().find(c=>!c.pickedUp&&x>=c.x-36&&x<c.x+36&&y>=c.y-36&&y<c.y+36);
  if(c){
   c.pickedUp=true;delete c.fade;delete c.rising;
   if(hasVirtualThreat(this.data.combat))this.shoot(x,y);
   if(c.nikoSlot!==undefined)this.petState(c.nikoSlot).nikoCollected=true;
   this.shellSound(c);this.save();return true;
  }
  const food=[...this.data.food].reverse().find(f=>!f.pickedUp&&
   (f.diet==='snot'&&Math.abs(f.x-x)<20&&Math.abs(f.y-y)<20||
    f.diet==='larva'&&f.naturalLarva&&f.y<356&&Math.abs(f.x-x)<36&&Math.abs(f.y-y)<36));
  if(!food)return false;
  food.pickedUp=true;delete food.fade;this.sound('POINTS');this.save();return true;
 }
 private collectShell(c:VirtualShell){
  if(c.pickedUp||!this.data.shells.includes(c))return;
  this.data.shells=this.data.shells.filter(v=>v!==c);this.shellSound(c);this.pay(c.value);
 }
 private value(f:VirtualFish):ShellValue|0{
  if(f.specialId==='rocky')return 20;
  if(f.specialId==='santa')return f.size>=2?20:0;
  if(f.species==='guppy')return (f.born?[2,5,10,20]:[0,1,2,5])[f.size] as ShellValue|0;
  if(f.species==='oscar'||f.species==='penta')return 5;
  if(f.species==='gekko')return 10;
  if(f.species==='ultra')return 20;
  if(f.species==='ball')return [1,2,5,5][f.size] as ShellValue;
  if(f.species==='sylvester')return f.size<2?10:20;
  return 2;
 }
 /** Publish the completed simulation step, never an intermediate payout,
  * alien death, or partly advanced projectile list. This is a checkpoint
  * boundary, not an in-memory rollback of a failed simulation. */
 tick(){
  if(this.updating)throw Error('Virtual Tank update is already active');
  this.updating=true;this.checkpointPending=false;
  let completed=false;
  try{this.tickFrame();completed=true;}
  finally{
   const pending=this.checkpointPending;
   this.updating=false;this.checkpointPending=false;
   if(completed&&pending)this.persist();
  }
 }
 private tickFrame(){
  const d=this.data;d.tick++;
  if(d.tick%150===0)this.refreshDay();
  for(const f of [...this.activeFish]){
   fishAnimation(f);const hungerBefore=f.hunger;
   if(f.songTicks){this.advanceSong(f);if(f.traits?.includes('invisible')&&!f.visibleTicks)f.visibleTicks=1;}
   else if(!d.combat.alien)f.hunger=Math.max(-1000,f.hunger-1);
   if(f.specialId==='kilgore'&&hungerBefore===291&&f.hunger===290&&!f.songTicks&&(f.meals??0)%5===0){this.beginSong(f);}
   updateOwnedHungerAnimation(f,hungerBefore,d.alwaysShowHungry);
   if(f.visibleTicks)f.visibleTicks=f.visibleTicks>=80?0:f.visibleTicks+1;
   if(f.speedTicks)f.speedTicks--;
   if(f.screamTicks)f.screamTicks--;
   if(f.punchTicks)f.punchTicks--;
   const whale=(d.combat.alien||d.combat.projectiles.length)&&f.species==='guppy'&&f.size<2?[...d.pets].reverse().find(slot=>(slot===19?d.prestoForm:slot)===9):undefined;
   if(whale!==undefined){
    const [x,y]=this.petPosition(whale),next=chaseShelter(f.x,f.y,x,y);
    f.x=next.x;f.y=next.y;f.vy=0;advanceOwnedFishAnimation(f);continue;
   }
   const size=f.species==='ultra'||f.species==='sylvester'&&f.size>=2?160:80,half=size/2;
   // Penta::IsCoinValid accepts both ordinary and shell stars, but not a
   // collected coin. Merge eligible star shells into the existing target query.
   const starTargets=f.diet==='star'?d.shells.filter(c=>c.value===3&&!c.pickedUp).map(c=>({x:c.x,y:c.y,diet:'star' as const,age:c.age,shell:c})):[];
   const candidates: (VirtualFood&{shell?:VirtualShell})[]=[...d.food,...starTargets];
   const target=f.hunger<(f.specialId==='kilgore'?291:hungryThreshold(f.species))&&!(f.specialId==='kilgore'&&f.songTicks)&&!(d.combat.alien?.kind==='gus'&&f.species==='guppy'&&!f.exoticDiet)?candidates.filter(p=>!p.sheltered&&preyReady(p)&&(p.diet===f.diet||p.diet==='snot'&&p.age>=20&&f.diet==='pellet'&&f.species==='guppy')).sort((a,b)=>Math.hypot(a.x-f.x-half,a.y-f.y-half+(f.species==='sylvester'&&f.size>=2?30:0))-Math.hypot(b.x-f.x-half,b.y-f.y-half+(f.species==='sylvester'&&f.size>=2?30:0)))[0]:undefined;
   const previousYVelocity=f.vy,bottom=f.species==='penta'||f.species==='grubber';
   advanceSwimState(f,this.random,bottom,f.species==='grubber');
   if(target){
    const dx=target.x-f.x-half,dy=target.y-f.y-half,dist=Math.hypot(dx,dy);
    if(dist<100){
     if(f.traits?.includes('speedy'))f.speedTicks=100;
     if(f.traits?.includes('voracious')&&!f.screamTicks&&(f.specialId!=='kilgore'||f.songTicks)){f.screamTicks=150;this.sound('PRIMALSCREAM');}
    }
    // Maintain existing bottom-food accommodation for the Web's floor
    // and pellet centers, without extending live-prey hit rectangles.
    const contactY=target.y>=410&&!isLivePrey(target)&&!bottom&&dy>0?Math.max(0,dy-(half-8)):dy;
    const hit=feedingBounds(f.species,target,dx,contactY,!!f.exoticDiet,f.size);
    if(hit===1){
     this.chomp(target);if(target.shell)d.shells=d.shells.filter(c=>c!==target.shell);else d.food=d.food.filter(p=>p!==target);
     if(target.diet==='snot'){prepareFishMeal(f,true);f.hunger=Math.min(f.hunger,30);this.sound('SLURP');}
     else{this.feedFish(f);this.sound(isLivePrey(target)||target.diet==='larva'?'CHOMP':'SLURP');}
    }else{
     if(hit===2)prepareFishMeal(f,false);
     steerVirtualFeeding(f,f.species,dx,dy,target,f.size);
     if(f.species==='grubber'&&f.y>=355&&Math.abs(dx)<40&&dy>-120&&dy<60){f.vy=-6;revealInvisible(f);}
    }
   }else if(d.combat.alien&&f.species==='guppy'&&this.petForms.includes(12)){
    const slot=d.pets.find(slot=>(slot===19?d.prestoForm:slot)===12)!,[x,y]=this.petPosition(slot);
    if(d.tick%3===0){const v={vx:f.vx*2,vy:f.vy*2,hunger:f.hunger};
     steerFeedingFish(v,'guppy',x-f.x,y-20-f.y);f.vx=v.vx/2;f.vy=v.vy/2;}
   }else wanderVirtualFish(f,f.species,f.x,f.y);
   finishFishLift(f,previousYVelocity);
   const speed=f.traits?.includes('speedy')?(f.speedTicks?1.25:3.33):1;
   if(f.species==='penta'||f.species==='grubber')integrateBottomFish(f,f.species,speed);
   else{
    const bounds=ownedFishBounds(f),motionFactor=f.species==='sylvester'?advanceOwnedFishAnimation(f):1;
    f.x+=f.vx*speed*motionFactor;f.y+=f.vy*speed*motionFactor;
    if(f.x<bounds.left||f.x>bounds.right){f.x=clamp(f.x,bounds.left,bounds.right);f.vx=-f.vx||.5;}
    if(f.y<bounds.top||f.y>bounds.bottom){f.y=clamp(f.y,bounds.top,bounds.bottom);f.vy=-f.vy||.4;}
   }
   if(f.species!=='sylvester')advanceOwnedFishAnimation(f);
   if(d.combat.alien)continue;
   this.breed(f);
   if(f.specialId==='cookie'){
    f.coinTicks++;
    if(f.coinTicks===504||f.coinTicks>540){
     const pool=this.missingFoods.map(n=>n.diet).filter(diet=>diet!=='guppy'||!this.petForms.includes(3));
     if(pool.length){
      if(f.coinTicks===504)fishAnimation(f).grow=72;
      else if(this.feedOneSpecial(pool[this.rand(pool.length)])&&!fishAnimation(f).grow)fishAnimation(f).grow=36;
     }
     if(f.coinTicks>540)f.coinTicks=0;
    }
    continue;
   }
   if(f.species==='penta'){f.coinTicks=0;continue;}
   const interval=f.species==='guppy'&&this.singing?35:Math.max(360,f.coinInterval-f.mood*540);
   f.coinTicks=Math.min(interval,f.coinTicks+1);
   if(this.shellDropsAllowed&&f.hunger>=0&&f.coinTicks>=interval){
    f.coinTicks=0;revealInvisible(f);
    if(f.species==='grubber'){this.spawnNaturalLarva(f);}
    else if(f.species==='breeder'){/* breeding uses its own native timer */}
    else {const value=this.value(f);if(value)this.spawnShell(f.x+(f.species==='ultra'?76:f.species==='ball'?56:41),f.y+(f.species==='ultra'?126:f.species==='ball'?61:46),value);}
   }
  }

  const battle=d.combat.alien;
  // Live food is a temporary fish, never an owned/inventory fish.
  // Food.cpp's bottom fade applies to pellets/exotic snacks, not to live fish.
  for(const f of [...d.food]){
   if(!d.food.includes(f))continue;
   f.age=Math.min(10000,f.age+1);
   if(f.pickedUp){
    const half=f.diet==='larva'?36:20;
    if(Math.trunc(f.y-half)<40){d.food=d.food.filter(v=>v!==f);this.pay(f.diet==='larva'?7:1);continue;}
    f.x+=(550+half-f.x)/7;f.y+=(30+half-f.y)/7;continue;
   }
   if(isLivePrey(f)){
    const p=f.prey??=newPreyMotion(f.x,false,f.diet),half=f.diet==='ultra'?80:40;
    if(p.delay)p.delay--;
    if(whaleProtects(d,f)){
     const slot=[...d.pets].reverse().find(slot=>(slot===19?d.prestoForm:slot)===9)!;
     const [x,y]=this.petPosition(slot),next=chaseShelter(f.x,f.y,x+40,y+40);
     f.x=next.x;f.y=next.y;f.sheltered=next.arrived;p.vx=0;p.vy=0;continue;
    }
    delete f.sheltered;
    if(p.entry){
     p.entry--;if(p.entry>30){f.y=Math.min(90+half,f.y+p.vy);p.vy=Math.max(.4,p.vy*.88);continue;}
     f.y=Math.max(90+half,f.y);
    }
    if(!battle)p.hunger=Math.max(0,p.hunger-1);
    if(!p.hunger){this.killPrey(f);continue;}
    const diet=f.diet==='guppy'?'pellet':f.diet==='oscar'?'guppy':'oscar';
    const prey=p.hunger<500&&!(battle?.kind==='gus'&&f.diet==='guppy')?d.food.filter(q=>q!==f&&!q.sheltered&&preyReady(q)&&(q.diet===diet||f.diet==='guppy'&&q.diet==='snot')).sort((a,b)=>Math.hypot(a.x-f.x,a.y-f.y)-Math.hypot(b.x-f.x,b.y-f.y))[0]:undefined;
    const previousYVelocity=p.vy;
    advanceSwimState(p,this.random);
    if(!prey&&f.diet==='guppy'&&battle&&this.petForms.includes(12)){
     const slot=d.pets.find(slot=>(slot===19?d.prestoForm:slot)===12)!,[gx,gy]=this.petPosition(slot);
     if(f.age%3===0){const v={vx:p.vx*2,vy:p.vy*2,hunger:p.hunger};
      steerFeedingFish(v,'guppy',gx+40-f.x,gy+20-f.y);p.vx=v.vx/2;p.vy=v.vy/2;}

    }else if(prey){
     const dx=prey.x-f.x,dy=prey.y-f.y;
     const contact=feedingBounds(f.diet as FeedingSpecies,prey,dx,dy);
     if(contact===1){
      this.chomp(prey);d.food=d.food.filter(q=>q!==prey);
      p.hunger=prey.diet==='snot'?Math.min(30,p.hunger):hungerAfterMeal(p.hunger,f.diet as FeedingSpecies,diet);
      p.eat=8;this.sound(diet==='pellet'?'SLURP':'CHOMP');
     }else{
      steerVirtualFeeding(p,f.diet as FeedingSpecies,dx,dy);
      if(!p.eat&&contact===2)p.eat=20;
     }
    }else wanderVirtualFish(p,f.diet as FeedingSpecies,f.x-half,f.y-half);
    finishFishLift(p,previousYVelocity);
    f.x+=p.vx;f.y+=p.vy;
    if(f.x<half+10||f.x>630-half){f.x=clamp(f.x,half+10,630-half);p.vx=-p.vx;}
    if(f.y<90+half||f.y>450-half){f.y=clamp(f.y,90+half,450-half);p.vy=-p.vy||.4;}
    const right=p.vx>0;
    if(p.lastRight!==undefined&&p.lastRight!==right)p.turn=p.lastRight?20:-20;
    if(p.turn)p.turn-=Math.sign(p.turn);
    if(p.eat)p.eat--;
    p.lastRight=right;
   }else if(f.diet==='larva'||f.diet==='star'){
    if(f.diet==='larva'){f.y-=1;f.x=Math.min(566,f.x);}
    else if(f.fade!==undefined)f.fade--;
    else {const slow=this.petForms.includes(10),limit=slow?200:20;
     f.y=Math.min(406,f.y+(slow?.8:1.5));
     if(f.y>=406){f.bottom=Math.min(200,(f.bottom??0)+1);if(f.bottom>=limit)f.fade=5;}
    }
   }else if(f.fade!==undefined){f.fade--;}
   else{
    if(f.spitVX!==undefined){
     f.x=clamp(f.x+f.spitVX,20,620);f.spitVX*=.93;
     if(f.x===20||f.x===620||Math.abs(f.spitVX)<.05)delete f.spitVX;
    }
    f.y=Math.min(430,f.y+1.5);
    if(f.y>=430&&f.diet!=='snot'){delete f.spitVX;f.fade=15;}
   }
  }
  d.food=d.food.filter(f=>f.pickedUp||isLivePrey(f)||((f.fade===undefined||f.fade>0)&&(f.diet==='star'||f.age<600)&&(f.diet==='larva'?f.y>=100:f.y>65)&&(f.diet!=='snot'||f.y<430)));
  const slow=this.petForms.includes(10),bottomLimit=slow?200:20;
  for(const c of [...d.shells]){
   c.age=Math.min(100000,c.age+1);
   if(c.pickedUp){
    if(Math.trunc(c.y-36)<40){d.shells=d.shells.filter(v=>v!==c);this.pay(c.value);continue;}
    c.x+=(586-c.x)/7;c.y+=(66-c.y)/7;continue;
   }
   if(c.nikoSlot!==undefined){const slot=c.nikoSlot;if(!d.pets.includes(slot)||(slot===19?d.prestoForm:slot)!==1)c.age=217;else{const [x,y]=this.petPosition(slot);c.x=x+37;c.y=y+34;}continue;}
   if(c.fade!==undefined){if(--c.fade<=0)d.shells=d.shells.filter(v=>v!==c);continue;}
   if(c.rising){const top=c.y-36;if(top<120)delete c.rising;else c.y-=top>=150?8:top>=135?2.5:top>=130?1.5:top>=125?1:.5;continue;}
   c.y=Math.min(406,c.y+(slow?.8:1.5));
   if(c.y>=406){c.bottom=Math.min(200,c.bottom+1);if(c.bottom>=bottomLimit){
    if(c.bomb){d.shells=d.shells.filter(v=>v!==c);continue;}
    c.fade=5;
   }}
  }
  for(const c of [...d.shells])if(c.bomb&&!c.pickedUp&&c.age>30){
   const prey=d.food.find(f=>isTemporaryPrey(f)&&Math.abs(f.x-c.x)<30&&Math.abs(f.y-c.y)<30);
   if(prey&&this.killPrey(prey)){d.shells=d.shells.filter(s=>s!==c);this.sound('EXPLODE');}
  }
  d.shells=d.shells.filter(c=>c.pickedUp||c.nikoSlot===undefined||c.age<217);
  if(d.corpses){
   for(const corpse of [...d.corpses]){
    const angel=d.pets.find(slot=>(slot===19?d.prestoForm:slot)===18);
    if(corpse.revive>0){if(--corpse.revive===0){
      if(d.food.length<32)d.food.push({x:corpse.x,y:corpse.y,diet:corpse.diet,age:0});
      d.corpses=d.corpses.filter(c=>c!==corpse);this.sound('HEAL');
     }}else if(angel!==undefined&&corpse.remaining>95){
     const [x,y]=this.petPosition(angel);
     const reach=corpse.diet==='ultra'?60:30;
     if(Math.abs(x+40-corpse.x)<reach&&Math.abs(y+40-corpse.y)<reach)corpse.revive=10;
    }
    corpse.remaining--;corpse.y=Math.min(435,corpse.y+.8);
   }
   d.corpses=d.corpses.filter(c=>c.remaining>0);
  }
  // Native pet actions are tracked independently of the ambient swim loop.
  const eligibleShells=()=>d.shells.filter(c=>!c.pickedUp&&!c.bomb&&c.nikoSlot===undefined&&
   !(c.value===3&&this.activeFish.some(f=>f.species==='penta')));
  for(const slot of d.pets){
   const id=slot===19?d.prestoForm:slot,st=this.petState(slot);
   const stopProduction=!!battle&&[3,4,6,8,11,16,17,21].includes(id);
   const timer=Math.min(1000000,d.petTimers[slot]+(stopProduction?0:1));
   d.petTimers[slot]=timer;
   if(st.morph){if(--st.morph.ticks===0)delete st.morph;}
   const [x,y]=this.petPosition(slot);
   if(id===8&&!stopProduction&&timer===1300){st.noteX=x+15;st.noteY=y-5;this.sound('SING');}
   if(id===8&&!stopProduction&&timer>=1400){d.petTimers[slot]=0;delete st.noteX;delete st.noteY;}
   if(id===3&&!stopProduction){
    const interval=st.birthInterval??930;
    if(timer===interval-210){const guppy=this.foodNeeds[0];if(guppy.present>guppy.required)d.petTimers[slot]-=300;}
    if(d.petTimers[slot]>=interval&&d.food.length<32){
     const px=clamp(x+47,50,590),py=clamp(y+65,130,410);
     d.food.push({x:px,y:py,diet:'guppy',age:0,prey:{...newPreyMotion(px),delay:40}});
     this.sound(classicBirthSound(this,'prego'));d.petTimers[slot]=0;
     const count=this.activeFish.filter(f=>f.species==='guppy').length+d.food.filter(f=>f.diet==='guppy').length;
     st.birthInterval=count>10?2000:count>5?1230:930;
    }
   }
   if(id===0)st.hide=clamp((st.hide??0)+(battle?1:-1),0,9);
   if(id===9){
    const threat=!!(d.combat.alien||d.combat.projectiles.length);
    if(st.guardTicks)st.guardTicks--;
    if(threat&&!st.guarding){st.guarding=true;st.guardTicks=120;}
    else if(!threat&&st.guarding){st.guarding=false;st.guardTicks=30;}
    else if(threat&&!st.guardTicks){
     const guppies=[...this.activeFish.filter(f=>f.species==='guppy'),...d.food.filter(f=>f.diet==='guppy').map(f=>({x:f.x-40,y:f.y-40,size:0}))];
     if(renewShelter(this.petForms.filter(id=>id===9).length,x,y,guppies))st.guardTicks=100;
    }
   }
   if(id===6&&!stopProduction&&timer>=this.petOutputInterval(slot)){d.petTimers[slot]=0;if(this.shellDropsAllowed)this.spawnShell(x+51,y+46,2);}
   if(id===1){
    if(timer===1224)this.sound('NIKOOPEN');
    if(timer===1233&&d.shells.length<100){st.nikoCollected=false;d.shells.push({x:x+37,y:y+34,value:10,age:0,bottom:0,nikoSlot:slot});}
    if(timer===1440)this.sound('NIKOCLOSE');
    if(timer>=1450){d.petTimers[slot]=0;delete st.nikoCollected;}
   }
   if(id===11&&!stopProduction&&timer>=this.petOutputInterval(slot)){d.petTimers[slot]=0;this.spawnShell(x+51,y+46,5,true);this.sound('UNLEASH');}
   if(id===4){
    if(st.spit){st.spit--;d.petTimers[slot]=0;}
    else if(!stopProduction&&timer>=65){
     const hungry=this.activeFish.some(f=>(f.species==='guppy'||f.species==='breeder')&&f.diet==='pellet'&&f.hunger<300)||
      d.food.some(f=>f.diet==='guppy'&&(f.prey?.hunger??550)<300);
     const brink=this.petForms.includes(20);let extra=false;
     if(brink){st.zorfDrops=(st.zorfDrops+1)%1000000;extra=st.zorfDrops%4===0;}
     if(hungry||brink){
      d.petTimers[slot]=0;
      if((hungry||extra)&&this.spitFood(x+35,y+30,this.petPosition(slot)[2]))st.spit=10;
     }
    }
   }
   if(id===0||id===5||id===15){
    const [ax,ay]=virtualPetPosition(d,slot,true),ground=id===0;
    const target=(ground&&(st.hide??0)>0?[]:eligibleShells().filter(c=>id!==15||!c.rising))
     .sort((a,b)=>Math.hypot(a.x-x-40,a.y-y-40)-Math.hypot(b.x-x-40,b.y-y-40))[0];
    const dx=(target?target.x-40:ax)-x,dy=ground?360-y:(target?target.y-40:ay)-y,dist=Math.hypot(dx,dy)||1;
    const speed=ground?(st.hide?0:1.5):id===5?2:1.2;
    st.x=clamp(x+dx/dist*Math.min(speed,dist),10,550);st.y=ground?360:clamp(y+dy/dist*Math.min(speed,dist),id===15?320:65,370);
    st.right=Math.abs(dx)>.5?dx>0:this.petPosition(slot)[2];
    if(target&&Math.abs(st.x+40-target.x)<(id===15?30:20)&&Math.abs(st.y+40-target.y)<(id===15?30:20)){
     if(id===15){target.y=clamp(st.y+11,65,405);target.bottom=0;target.rising=true;target.bounced=true;delete target.fade;}
     else this.collectShell(target);
    }
   }
  }


  for(const slot of d.pets){
   const id=slot===19?d.prestoForm:slot;
   const state=this.petState(slot),enemy=d.combat.alien;
   if(state.skillCooldown)state.skillCooldown--;
   if(state.skillPose)state.skillPose--;
   if([2,7,12,17].includes(id)&&enemy&&!enemy.healing){
    const [x,y,right]=this.petPosition(slot),w=vtAlienSize(enemy),cx=enemy.x+w/2,cy=enemy.y+w/2;
    const [nx,ny]=moveCombatPet(state,id,x,y,right,cx,cy,id===12);
    if(id===17&&Math.abs(nx+40-cx)<30&&Math.abs(ny+40-cy)<30&&!state.gashBite)state.gashBite=10;
    const power=contactPetDamage(id,enemy,nx,ny);
    if(power&&virtualPetAttack(d,power,this.combatHooks())){
     if(id===7)state.vx=0;
     if(d.tick%(id===2?11:id===7?10:9)===0)this.sound('PUNCH');
    }
   }else if([2,7,12,17].includes(id)&&(!enemy||enemy.healing)){
    // Return to ambient movement after combat, except Gash's feeding chase.
    if(id!==17||enemy||d.petTimers[slot]<=1570){delete state.x;delete state.y;delete state.right;delete state.vx;delete state.vy;delete state.chaseTicks;}
   }
   if(id===14){
    const [x,y,right]=this.petPosition(slot),limit=d.combat.alien?260:270;
    const eligible=[
     ...this.activeFish.filter(f=>['guppy','oscar','gekko','breeder','ultra'].includes(f.species)).map(f=>({x:f.x,y:f.y,w:f.species==='ultra'?160:80,fish:f})),
     ...d.food.filter(f=>isLivePrey(f)&&!f.sheltered).map(f=>({x:f.x-(f.diet==='ultra'?80:40),y:f.y-(f.diet==='ultra'?80:40),w:f.diet==='ultra'?160:80,food:f}))
    ].filter(f=>f.y>limit-(f.w===160?40:0));
    const target=eligible.sort((a,b)=>Math.abs(a.x+a.w/2-x-40)-Math.abs(b.x+b.w/2-x-40))[0];
    if(target)moveCombatPet(state,14,x,y,right,target.x+target.w/2,395);
    const px=this.petPosition(slot)[0]+40;
    if(!state.skillPose&&eligible.some(f=>px>f.x-10&&px<f.x+f.w+10))state.skillPose=20;
    if(state.skillPose===10)this.sound('BUTTONCLICK');
    if(state.skillPose===5)for(const f of eligible)if(px>f.x&&px<f.x+f.w){
     const lift=this.random()<.5?-5:-6;
     if('fish' in f)beginFishLift(f.fish,lift);
     else beginFishLift(f.food.prey??=newPreyMotion(f.food.x,false,f.food.diet),lift);
    }
   }
   if([17,18,20].includes(id)&&!(id===17&&enemy)){
    const runtime=this.petState(slot),[px,py,mirror]=this.petPosition(slot),[ax,ay]=virtualPetPosition(d,slot,true);
    const candidates=id===18?(d.corpses??[]).filter(c=>c.remaining>95&&!c.revive):
     id===20&&!d.combat.alien&&!runtime.brinkRest?d.food.filter(brinkleyFood):
     id===17&&!d.combat.alien&&d.petTimers[slot]>1570?d.food.filter(f=>f.diet==='guppy'&&!f.sheltered):[];
    const target=[...candidates].sort((a,b)=>Math.hypot(a.x-px-40,a.y-py-40)-Math.hypot(b.x-px-40,b.y-py-40))[0];
    const dx=(target?target.x-40:ax)-px,dy=(target?target.y-40:ay)-py,dist=Math.hypot(dx,dy)||1,speed=target?Math.min(dist,id===18?4:3):Math.min(dist,1.2);
    runtime.x=clamp(px+dx/dist*speed,10,550);runtime.y=clamp(py+dy/dist*speed,65,370);runtime.right=Math.abs(dx)>.5?dx>0:mirror;
   }
   const [x,y,right]=this.petPosition(slot),pose=this.petState(slot);
   if(pose.turn)pose.turn-=Math.sign(pose.turn);
   if(pose.lastRight!==undefined&&pose.lastRight!==right&&id!==1&&id!==5&&id!==7&&id!==14&&
      !(id===3&&(pose.birthInterval??930)-d.petTimers[slot]<220))pose.turn=pose.lastRight?20:-20;
   pose.lastRight=right;
   if(pose.gashBite)pose.gashBite--;
   if(id===16){const st=this.petState(slot);if(st.ampCool){st.ampCool--;d.petTimers[slot]=0;}else if(!d.combat.alien&&d.petTimers[slot]>=3000){if(d.petTimers[slot]===3000)this.sound('EEL2');d.petTimers[slot]=3001;}}
   if(id===23){const st=this.petState(slot);if(st.walterTicks)st.walterTicks--;}
   if(id===20){
    const st=this.petState(slot);if(st.brinkRest)st.brinkRest--;
    if(!d.combat.alien&&!st.brinkRest){
     const food=d.food.find(f=>brinkleyFood(f)&&Math.hypot(f.x-x-40,f.y-y-40)<24);
     if(food){d.food=d.food.filter(f=>f!==food);st.brinkMeals=Math.min(9999999,st.brinkMeals+1)%1000000;st.brinkRest=108;this.sound('SLURP');
      const n=st.brinkMeals;if(n%3===0&&this.shellDropsAllowed)this.spawnShell(x+41,y+26,n%135===0?20:n%45===0?10:n%15===0?5:3,false,true);
     }
    }
   }
   if(id===21&&!d.combat.alien&&d.petTimers[slot]>=this.petOutputInterval(slot)){
    d.petTimers[slot]=0;if(d.food.length<32){d.food.push({x:clamp(x+40,20,620),y:clamp(y+40,65,405),diet:'snot',age:0});this.sound('SNEEZE');}
   }
   if(id===17&&!d.combat.alien&&d.petTimers[slot]>1570){
    const contact=gashPreyContact(d.food.filter(f=>f.diet==='guppy'&&!f.sheltered),x+40,y+40,!!pose.gashBite);
    if(contact?.kind==='prepare')pose.gashBite=10;
    else if(contact){
     d.food=d.food.filter(f=>f!==contact.target);d.petTimers[slot]=0;
     // Keep the immediate-hit visual feedback without restarting an active pose.
     pose.gashBite ||= 10;this.sound('CHOMP');
    }
   }
   if(id===22){
    // Native Stanley opens/closes the battle pose in ten ticks. Interception
    // marks an individual missile, not an instant global removal.
    const a=d.combat.alien;
    pose.guardTicks=clamp((pose.guardTicks??0)+(a?1:-1),0,10);
    if(hasVirtualThreat(d.combat)&&!pose.skillCooldown){
     const p=chooseStanleyIntercept(d.combat,d.food);
     if(p){
      const roll=this.rand(100);pose.skillCooldown=roll<10?30:roll>59?90:60;
      p.intercept={x:x+40,y:y+10,age:0,duration:interceptionDuration(x+40,y+10,p.x,p.y),variant:this.rand(4)};
      pose.skillPose=10;d.petTimers[slot]=0;this.sound('GROW');
     }
    }
    if(d.petTimers[slot]>100){
     d.petTimers[slot]=0;
     if(a&&!a.healing&&!d.combat.stanleyBall){
      if(!pose.skillCooldown)pose.skillCooldown=50;
      d.combat.stanleyBall={x:clamp(x+(right?65:25),20,620),y:y+25,vx:0,vy:0,age:0,variant:this.rand(4)};
      pose.skillPose=10;this.sound('GROW');
     }
    }
   }
  }
  tickVirtualCombat(d,this.combatHooks(),this.petForms);
  if(d.tick%180===0)this.save();
 }
}
