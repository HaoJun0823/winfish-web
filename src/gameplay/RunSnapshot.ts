import {validFoodLaunch,validFoodLaunchMode} from './FoodMotion.js';
import {nativeTank4SupportsPet} from './NativeTank4Start.js';
import {validNativeDrawTail} from './NativeDynamicDraw.js';
import {validNativeShot} from './NativeShot.js';
import {validNativeRuntime} from './NativeTank4Runtime.js';
import {supportsNativeCoin} from './NativeCoin.js';
import {makeNativeRunRandom,validNativeRunState,boundedRandom,nativeStreams,type NativeRunState} from './NativeRandom.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Versioned Web save graph. Class tags and allowed fields are explicit.
// Source analogue: Board::SaveGame/LoadGame and DataSync pointer resolution.
import {Tank1Model,Fish,Oscar,Penta,Grubber,Gekko,Breeder,Ultra,BossPetTarget,Food,Coin,type Random} from './Tank1Model.js';
import {Stinky,Sylv,Gus,Psychosquid} from './Level2Entities.js';
import {HomingMissile,EnergyBall,Destructor,Ulysees} from './Destructor.js';
import {Bilaterus} from './Bilaterus.js';
import {Cyrax,MiniSylv} from './Cyrax.js';
import {Niko} from './Niko.js';
import {Itchy,Prego,Zorf,Clyde,Vert,Rufus,Meryl,Wadsworth,Seymour,Shrapnel,Gumbo,Blip,Rhubarb,Nimbus,Amp,Gash,Angie,Presto,Brinkley,Nostradamus,Stanley,Walter} from './Tank1Pets.js';
import {BonusRound,BonusShell,type BonusSound} from './BonusRound.js';
import {adventureConfig,type AdventureLevel,type TankId} from './AdventureConfig.js';
export type RunMode='adventure'|'time-trial'|'challenge';
export type RunRandom=Random & {snapshotState?:()=>number};
export function makeRunRandom(seed=Math.floor(Math.random()*4294967296)):RunRandom{
 let state=seed>>>0;const random:RunRandom=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 random.snapshotState=()=>state;return random;
}
type Data=Record<string,any>;
type Schema= 'num'|'bool'|'str'|'foodLaunchMode'|{kind:'choice';values:readonly string[]}|{kind:'list';item:Schema;max:number}|{kind:'ref';tags:readonly string[]}|{kind:'nullable'|'optional';item:Schema}|{kind:'record';fields:Fields}|{kind:'petId'};
type Fields=Record<string,Schema>;
const num='num' as const,bool='bool' as const,str='str' as const;
const petId:Schema={kind:'petId'};
const choice=(...values:string[]):Schema=>({kind:'choice',values});
const list=(item:Schema,max=2048):Schema=>({kind:'list',item,max});
const ref=(tags:readonly string[]):Schema=>({kind:'ref',tags});
const nullable=(item:Schema):Schema=>({kind:'nullable',item});
const optional=(item:Schema):Schema=>({kind:'optional',item});
const record=(fields:Fields):Schema=>({kind:'record',fields});
const nativePetMotion=record({xd:num,yd:num,state:num,direction:num,specialTimer:num,stateTimer:num,vxAbs:num,swim:num});
const point=record({x:num,y:num}),head=record({widgetTicks:optional(num),x:num,y:num,health:num,kind:num,vx:num,vy:num,hitFlash:num,frame:num,native:optional(record({ix:num,iy:num,prev:num,targetVX:num,targetVY:num,state:num,change:num,steer:num,swim:num,turn:num,delay:num,followX:num,followY:num,followVX:num,followVY:num,sample:num,left:bool,suppressTurn:bool}))});
const bilBone=record({widgetId:optional(num),widgetTicks:optional(num),x:num,y:num,native:optional(record({ix:num,iy:num,vx:num,vy:num,prev:num,followX:num,followY:num,followVX:num,followVY:num,sample:num,delay:num,flash:num,turn:num}))});
const fishTags=["Fish", "Oscar", "Penta", "Grubber", "Gekko", "Breeder", "Ultra", "BossPetTarget"],alienTags=["Sylv", "Gus", "Psychosquid", "Destructor", "Ulysees", "Bilaterus", "Cyrax", "MiniSylv"],petTags=["Stinky", "Niko", "Itchy", "Prego", "Zorf", "Clyde", "Vert", "Rufus", "Meryl", "Wadsworth", "Seymour", "Shrapnel", "Gumbo", "Blip", "Rhubarb", "Nimbus", "Amp", "Gash", "Angie", "Presto", "Brinkley", "Nostradamus", "Stanley", "Walter"];
const ball=record({x:num,y:num,target:optional(ref(alienTags)),age:num,variant:num,intercept:optional(ref(['HomingMissile','EnergyBall'])),duration:optional(num),vx:optional(num),vy:optional(num),bounced:optional(bool),spin:optional(num)});
const shot=record({x:num,y:num,age:num,hit:bool,nativeLaser:optional(bool)});
const dead=record({nativeShadowId:optional(num),nativeCorpse:optional(record({type:num,vx:num,vy:num,speedMod:num,frame:num,heal:num,floating:bool,opacity:num})),x:num,y:num,row:num,mirror:bool,age:num,species:optional(choice('guppy','oscar','breeder','ultra','gekko','grubber','penta')),size:optional(num),remaining:optional(num),reviveTicks:optional(num)});
const classes={Fish,Oscar,Penta,Grubber,Gekko,Breeder,Ultra,BossPetTarget,Food,Coin,Sylv,Gus,Psychosquid,Destructor,Ulysees,Bilaterus,Cyrax,MiniSylv,HomingMissile,EnergyBall,Stinky,Niko,BonusShell,Itchy,Prego,Zorf,Clyde,Vert,Meryl,Wadsworth,Seymour,Gumbo,Blip,Nimbus,Amp,Gash,Angie,Presto,Brinkley,Stanley,Walter,Rufus,Rhubarb,Shrapnel,Nostradamus};
const specs:Record<string,Fields>={
 Fish:{nativeCrownPending:optional(bool),nativeCrosshairTimer:optional(num),nativeMouseVisible:optional(bool),nativeShadowId:optional(num),nativeCanBeEatenDelay:optional(num),nativeMissileProtection:optional(num),nativeGuppyRate:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 Oscar:{nativeCrosshairTimer:optional(num),nativeShadowId:optional(num),nativeCanBeEatenDelay:optional(num),nativeGuppyRate:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 Penta:{nativeShadowId:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 Grubber:{nativeShadowId:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 Gekko:{nativeShadowId:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 Breeder:{nativeCrosshairTimer:optional(num),nativeMouseVisible:optional(bool),nativeShadowId:optional(num),nativeCanBeEatenDelay:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool,birthTicks:num,birthInterval:num,swimSpeed:optional(num)},
 Ultra:{nativeCrosshairTimer:optional(num),nativeShadowId:optional(num),nativeCanBeEatenDelay:optional(num),nativeGuppyRate:optional(num),x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool},
 BossPetTarget:{x:num,y:num,size:num,foodAte:num,hunger:num,foodNeeded:num,coinInterval:num,coinTicks:num,vx:num,vy:num,prevVX:num,speedMod:num,state:num,direction:num,specialTimer:num,stateTimer:num,swim:num,frame:num,turn:num,eat:num,growth:num,hungerFade:num,walterStun:num,bought:num,dead:bool,age:num,timesFed:num,speedyTimer:num,hungerWasVisible:bool,petId:num},
 Food:{nativeLaunch:optional(record({mode:'foodLaunchMode',vy:num})),x:num,y:num,delay:num,frameDelay:num,type:num,age:num,fade:num,removed:bool,vx:num,snot:bool,pickedUp:bool,bounced:bool,bounceRise:bool},
 Coin:{nativeMotion:optional(record({ix:num,iy:num,animationTimer:num,animationFrame:num,riseFinished:bool,pickupPhase:num,pickupX:num,pickupY:num})),x:num,y:num,kind:choice('silver','gold','star','diamond','penta-diamond','pearl','larva','gekko-pearl','bomb','treasure','bonus-shell1','bonus-shell2','bonus-shell3','bonus-shell4'),bottomLimit:num,age:num,bottomTicks:num,fade:num,collected:bool,removed:bool,rising:bool,bounced:bool},
 Sylv:{nativeShadowId:optional(num),nativeSwimmer:optional(record({chaseDelay:num,movementState:num,movementChange:num,steerCounter:num,targetVX:num,targetVY:num,special:num,foundFood:bool})),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,swim:optional(num),worldX:optional(num),worldY:optional(num)},
 Gus:{nativeShadowId:optional(num),nativeGus:optional(record({chaseDelay:num,movementState:num,movementChange:num,steerCounter:num,targetVX:num,targetVY:num,special:num,foundFood:bool})),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,swim:optional(num),worldX:optional(num),worldY:optional(num)},
 Psychosquid:{nativeShadowId:optional(num),nativeSwimmer:optional(record({chaseDelay:num,movementState:num,movementChange:num,steerCounter:num,targetVX:num,targetVY:num,special:num,foundFood:bool})),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,healing:bool,hasHealed:bool,switchTicks:num,transition:num,swim:optional(num),worldX:optional(num),worldY:optional(num),idleMotion:optional(record({state:num,change:num,targetVX:num,targetVY:num}))},
 Destructor:{nativeShadowId:optional(num),nativeGround:optional(record({chaseDelay:num,movementState:num,movementChange:num,steerCounter:num,targetVX:num,targetVY:num,special:num,foundFood:bool})),worldX:optional(num),worldY:optional(num),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,launchTimer:num,reload:num,launchFlash:num,swim:optional(num)},
 Ulysees:{nativeShadowId:optional(num),nativeGround:optional(record({chaseDelay:num,movementState:num,movementChange:num,steerCounter:num,targetVX:num,targetVY:num,special:num,foundFood:bool})),worldX:optional(num),worldY:optional(num),swim:optional(num),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,launchTimer:num,reload:num,launchFlash:num},
 Bilaterus:{nativeBilOrder:optional(list(num,8)),nativeBilaterus:optional(record({ix:num,iy:num})),x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,active:head,passive:nullable(head),bones:list(bilBone,6),switchTicks:num,firstHeadDefeated:bool},
 Cyrax:{x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num,maxHealth:num,reinforcementTicks:num,miniTicks:num,movementTicks:num,movementState:num,targetVX:num,targetVY:num},
 MiniSylv:{x:num,y:num,strong:bool,balrog:bool,health:num,speedMod:num,vx:num,vy:num,age:num,hitFlash:num,spawn:num,turn:num,prev:num,frame:num},
 HomingMissile:{nativeMissile:optional(record({ix:num,iy:num,variant:num,drawRank:optional(num)})),x:num,y:num,target:ref(fishTags),vx:num,vy:num,age:num,shield:num,removed:bool,frame:num},
 EnergyBall:{nativeMissile:optional(record({ix:num,iy:num,variant:num,drawRank:optional(num)})),x:num,y:num,target:ref(fishTags),vx:num,vy:num,age:num,shield:num,removed:bool,frame:num,reflected:bool},
 Stinky:{x:num,y:num,vx:num,prev:num,turn:num,shell:num,frame:num,age:num,chase:num},
 Niko:{x:num,y:num,timer:num,age:num,pearlTaken:bool},
 BonusShell:{x:num,y:num,kind:num,speed:num,age:num,fade:num,removed:bool,collected:bool,combo:num,flight:num,duration:num,fromX:num,fromY:num},
 Itchy:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,battle:bool},
 Prego:{nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,birthTicks:num,birthInterval:num},
 Zorf:{nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,foodTicks:num,brinkleyParity:optional(num)},
 Clyde:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num},
 Vert:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,coinTicks:num},
 Meryl:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,songTicks:num,singing:bool},
 Wadsworth:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,protecting:bool,mouthTimer:num},
 Seymour:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num},
 Gumbo:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,battle:bool,light:num},
 Blip:{nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,revealed:bool},
 Nimbus:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num},
 Amp:{nativeMouseVisible:optional(bool),nativeDoFinger:optional(bool),nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,chargeTicks:num,chargeInterval:num,clicks:num,pulse:num},
 Gash:{nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,hungerTicks:num,eatTicks:num},
 Angie:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,pulse:num},
 Presto:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num},
 Brinkley:{nativeShadowId:optional(num),nativeMotion:optional(nativePetMotion),x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,fed:num,chew:num},
 Stanley:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,launchTicks:num,interceptCooldown:num,attackTicks:num,battle:bool},
 Walter:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,cooldown:num,uses:num,punchTicks:num},
 Rufus:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,attacking:bool},
 Rhubarb:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,snap:num},
 Shrapnel:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,interval:num,bombTicks:num},
 Nostradamus:{x:num,y:num,vx:num,vy:num,prev:num,turn:num,frame:num,age:num,speedMod:num,steer:num,interval:num,dropTicks:num}
};
const boardFields:Fields={nativeDrawOrder:optional(record({drawRank:num})),nativeVisibility:optional(record({enabled:bool,dirty:bool})),nativeEconomy:optional(record({label:str,flash:num,saveEligible:bool})),nativeBuyAt:optional(num),nativeMessage:optional(record({id:num,blinking:bool,foreground:num,background:num,seen:list(num,54)})),nativeMenu:optional(list(record({id:num,hatch:num,activeUpdates:num,widgetUpdates:num,drawRank:optional(num)}),7)),nativeBoardClock:optional(record({updateTick:num,lighting:list(num,3)})),nativeWarps:optional(list(record({x:num,y:num,remaining:num}),2048)),nativeDeathCounts:optional(record({guppy:num,oscar:num,ultra:num})),nativeShadows:optional(list(record({id:num,x:num,y:num,size:num,shade:num,opacity:num}),40)),nativeShotList:optional(list(record({x:num,y:num,type:num,age:num,frame:num,delay:num,alpha:num}),2048)),nativeAmpSoundAt:optional(record({EEL1:num,EEL3:num})),nativeInput:optional(record({lastLaserX:num,lastLaserY:num,foodAt:num,laserAt:num,dropSoundAt:num})),nativeBilFragments:optional(list(record({kind:num,x:num,y:num,vx:num,vy:num,age:num,shield:num,frame:num,cycle:num,nativeMissile:record({ix:num,iy:num,variant:num,drawRank:optional(num)}),removed:bool}),512)),nativeGroundSoundAt:optional(record({MISSLE:num,UNLEASH:num,EXPLOSION4:num,DIE:num})),nativeDeadSwimmers:optional(list(record({kind:choice('balrog','psychosquid','destructor','ulysees'),x:num,y:num,ix:num,iy:num,vx:num,vy:num,timer:num,opacity:num,frame:num,right:bool}),512)),nativeSwimmerSoundAt:optional(record({HIT:num,ROAR3:num})),nativeGusShots:optional(list(record({x:num,y:num,age:num,alpha:num,type:num}),20)),nativeGusSoundAt:optional(record({EXPLODE:num,EXPLOSION1:num})),nativeInvasion:optional(record({waves:num,flash:num,jokeShown:bool,awoogaAt:num,sonarAt:num,rattleAt:num})),nativeCoinEarned:optional(num),nativeCoinSoundAt:optional(record({DIAMOND:num,PEARL:num,TREASURE:num,BUZZER:num})),nativeOscarShots:optional(list(record({x:num,y:num,age:num,alpha:num}),20)),nativePunchAt:optional(num),nativeRuntime:optional(record({bubbles:list(record({type:num,x:num,y:num,vy:num,shake:num}),50),slurpAt:num,chompAt:num,pointsAt:num,zapAt:num,zzamAt:num,ricochetAt:num,bubblesAt:num})),level:num,tank:num,bossLosses:num,bonusAdventure:bool,mode:choice('adventure','time-trial','challenge'),presto:nullable(ref(['Presto'])),brinkley:nullable(ref(['Brinkley'])),nostradamus:nullable(ref(['Nostradamus'])),stanley:nullable(ref(['Stanley'])),walter:nullable(ref(['Walter'])),convertedNoses:list(ref(['Nostradamus'])),prestoId:num,prestoCooldown:num,prestoForm:nullable(ref(petTags)),prestoWalterUses:num,prestoWalterCooldown:num,unlockedPets:list(petId,24),challengePrices:list(num,12),challengePriceGrace:num,challengeWaves:num,trialEggPrice:num,trialPurchasedPets:list(petId,24),stanleyBalls:list(ball),boss:nullable(ref(['Cyrax'])),miniAliens:list(ref(['MiniSylv'])),bossDefeated:bool,bossPets:list(ref(['BossPetTarget']),18),money:num,eggPieces:num,tickCount:num,guppyUnlocked:bool,eggUnlocked:bool,foodQualityUnlocked:bool,foodQuantityUnlocked:bool,foodType:num,foodLimit:num,niko:nullable(ref(['Niko'])),oscars:list(ref(['Oscar'])),oscarUnlocked:bool,weaponUnlocked:bool,weaponLevel:num,stinky:nullable(ref(['Stinky'])),itchy:nullable(ref(['Itchy'])),prego:nullable(ref(['Prego'])),zorf:nullable(ref(['Zorf'])),clyde:nullable(ref(['Clyde'])),vert:nullable(ref(['Vert'])),rufus:nullable(ref(['Rufus'])),meryl:nullable(ref(['Meryl'])),wadsworth:nullable(ref(['Wadsworth'])),seymour:nullable(ref(['Seymour'])),shrapnel:nullable(ref(['Shrapnel'])),gumbo:nullable(ref(['Gumbo'])),blip:nullable(ref(['Blip'])),grubbers:list(ref(['Grubber'])),gekkos:list(ref(['Gekko'])),grubberUnlocked:bool,gekkoUnlocked:bool,rhubarb:nullable(ref(['Rhubarb'])),nimbus:nullable(ref(['Nimbus'])),amp:nullable(ref(['Amp'])),gash:nullable(ref(['Gash'])),angie:nullable(ref(['Angie'])),breeders:list(ref(['Breeder'])),ultras:list(ref(['Ultra'])),breederUnlocked:bool,ultraUnlocked:bool,missiles:list(ref(['HomingMissile','EnergyBall'])),nextInvader:choice('none','weak-sylv','strong-sylv','balrog','gus','destructor','mixed','psychosquid','ulysees','bilaterus','psycho-balrog','destructor-ulysees','balrog-bilaterus','cyrax'),pentas:list(ref(['Penta'])),potionUnlocked:bool,pentaUnlocked:bool,potionArmed:bool,selectedPets:list(petId,18),aliens:list(ref(alienTags)),alienTimer:num,alienSpawnX:num,alienSpawnY:num,alienSpawnX2:num,alienSpawnY2:num,nextDouble:bool,shots:list(shot),warnings:num,feedDelay:num,fish:list(ref(['Fish'])),food:list(ref(['Food'])),coins:list(ref(['Coin'])),deadFish:list(dead),message:str,messageTicks:num,shown:list(str,256),waiting:nullable(choice('loan','rescue','warning'))};
const bonusFields:Fields={notes:optional(list(record({x:num,y:num,kind:num,age:num,multiplier:num}),512)),tank:num,level:num,seconds:num,tickCount:num,startedAt:nullable(num),shells:list(ref(['BonusShell'])),reward:num,lastKind:num,chain:num,emptyTicks:num};
export interface RunSnapshot{
 version:1;kind:'board'|'bonus';rng?:number|NativeRunState;state:Data;entities:{tag:string;state:Data}[];
}
export type LiveRuns=Partial<Record<RunMode,RunSnapshot>>;
const own=(o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k);
const fail=(where:string):never=>{throw Error('Invalid live run: '+where);};
const plain=(v:unknown):v is Data=>!!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function scalar(v:unknown,key:string):number{
 if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e9)return fail(key);
 // Divisors must remain positive, even if a backup is edited.
 if(['speedMod','frameDelay','coinInterval','birthInterval','chargeInterval','duration','reload','interval','speed'].includes(key)&&v<=0)return fail(key);
 if(['money','reward','tickCount','age','eggPieces','foodLimit','foodType','weaponLevel','level','tank','size','petId','prestoId','bossLosses','trialEggPrice','chain','combo','seconds'].includes(key)&&!Number.isSafeInteger(v))return fail(key);
 const bounds:Record<string,[number,number]>={money:[-9999999,9999999],reward:[0,9999999],tickCount:[0,100000000],age:[0,100000000],eggPieces:[0,2],foodLimit:[1,9],foodType:[0,2],weaponLevel:[2,12],level:[1,6],tank:[1,5],size:[0,4],petId:[0,17],prestoId:[0,23],bossLosses:[0,1000000],trialEggPrice:[1,999999999],chain:[0,9],combo:[1,25],seconds:[10,30]};
 const range=bounds[key];if(range&&(v<range[0]||v>range[1]))return fail(key);
 // JSON has a single canonical zero. Do not emit JS negative zero.
 return v===0?0:v;
}
type RefCodec=(v:any,tags:readonly string[])=>any;
function convert(v:any,s:Schema,key:string,reference:RefCodec,decode:boolean):any{
 if(s==='num')return scalar(v,key);
 if(s==='foodLaunchMode'){if(!validFoodLaunchMode(v))return fail('food launch mode');return v===0?0:v;}
 if(s==='bool'){if(typeof v!=='boolean')return fail(key);return v;}
 if(s==='str'){if(typeof v!=='string'||v.length>2048)return fail(key);return v;}
 switch(s.kind){
  case 'petId':if(!integer(v,0,23))return fail(key);return v===0?0:v;
  case 'choice':if(!s.values.includes(v))return fail(key);return v;
  case 'ref':return reference(v,s.tags);
  case 'list':if(!Array.isArray(v)||v.length>s.max)return fail(key);return v.map(e=>convert(e,s.item,key,reference,decode));
  case 'nullable':return v===null?null:convert(v,s.item,key,reference,decode);
  case 'optional':return v===undefined?undefined:convert(v,s.item,key,reference,decode);
  case 'record':return fields(v,s.fields,reference,decode);
 }
}
function fields(v:any,s:Fields,reference:RefCodec,decode:boolean):Data{
 if(!v||typeof v!=='object'||Array.isArray(v)||decode&&!plain(v))return fail('record');
 if(decode&&Object.keys(v).some(k=>!own(s,k)))return fail('unknown field');
 const out:Data={};
 for(const [key,rule] of Object.entries(s)){
  const value=convert(v[key],rule,key,reference,decode);
  if(value!==undefined)out[key]=value;
 }
 return out;
}
function unique(a:any[],key:string){if(new Set(a).size!==a.length)fail(key);}
export function captureRun(model:Tank1Model|BonusRound):RunSnapshot{
 const isBoard=model instanceof Tank1Model;
 if(isBoard&&model.isSandbox)throw Error('Sandbox runs cannot be saved');
 if(isBoard&&(model.won||model.trialFinished||(model as any).waiting==='gameover')||!isBoard&&model.finished)throw Error('Terminal runs cannot be saved');
 const entities:RunSnapshot['entities']=[],ids=new Map<object,number>();
 const encodeRef:RefCodec=(value,tags)=>{
  if(!value||typeof value!=='object')return fail('entity reference');
  const tag=Object.keys(classes).find(k=>Object.getPrototypeOf(value)===classes[k as keyof typeof classes].prototype);
  if(!tag||!tags.includes(tag))return fail('entity type');
  const old=ids.get(value);if(old!==undefined)return old;
  const id=entities.length;if(id>=4096)return fail('too many entities');
  ids.set(value,id);const node={tag,state:{}};entities.push(node);
  node.state=fields(value,specs[tag],encodeRef,false);
   if(tag==='Ulysees'&&!value.nativeGround)delete (node.state as Data).swim;
   return id;
 };
 const data=isBoard?{...model,shown:[...(model as any).shown]}:model;
 const rng=(model as any).random?.snapshotState?.();
 const snapshot:RunSnapshot={version:1,kind:isBoard?'board':'bonus',...(rng!==undefined?{rng}:{}),state:fields(data,isBoard?boardFields:bonusFields,encodeRef,false),entities};
 if(JSON.stringify(snapshot).length>768*1024)fail('run exceeds 768 KiB');
 // Round-trip validation before persisting, including cross-field invariants.
 restoreRun(snapshot);
 return snapshot;
}
export function restoreRun(value:unknown,fallback:Random=Math.random,sound:BonusSound=()=>{}):Tank1Model|BonusRound{
 if(!plain(value)||Object.keys(value).some(k=>!['version','kind','rng','state','entities'].includes(k))||value.version!==1||!['board','bonus'].includes(value.kind)||!Array.isArray(value.entities)||value.entities.length>4096||!plain(value.state)||value.rng!==undefined&&!integer(value.rng,0,4294967295)&&!validNativeRunState(value.rng))return fail('header');
 if(JSON.stringify(value).length>768*1024)return fail('run exceeds 768 KiB');
 const nodes=value.entities as {tag:string;state:Data}[],used=new Set<number>();
 const random=value.rng===undefined?fallback:validNativeRunState(value.rng)?makeNativeRunRandom(value.rng):makeRunRandom(value.rng);
 const streams=validNativeRunState(value.rng)?nativeStreams(random):undefined;
 if(streams&&(value.kind!=='board'||value.state.tank!==4||![3,4].includes(value.state.level)||value.state.mode!=='adventure'||value.state.bonusAdventure!==false||
     !Array.isArray(value.state.selectedPets)||value.state.selectedPets.some((id:unknown)=>typeof id!=='number'||!nativeTank4SupportsPet(streams,id))))return fail('native RNG scope');
 // Allocate approved prototypes only; no constructor invocation or input code.
 const objects=nodes.map(node=>{
  if(!plain(node)||Object.keys(node).some(k=>k!=='tag'&&k!=='state')||typeof node.tag!=='string'||!own(classes,node.tag))return fail('entity tag');
  return Object.create(classes[node.tag as keyof typeof classes].prototype);
 });
 const decodeRef:RefCodec=(id,tags)=>{
  if(!integer(id,0,nodes.length-1)||!tags.includes(nodes[id].tag))return fail('entity reference');
  used.add(id);return objects[id];
 };
 for(const [i,node] of nodes.entries()){
  
  const state=fields(node.state,specs[node.tag],decodeRef,true);
  if(state.nativeCrownPending!==undefined&&(node.tag!=='Fish'||state.nativeCrownPending!==true||state.size!==4||!validNativeRunState(value.rng)||value.rng.algorithm!=='native-mt-tank4-crown-order-experiment'))return fail('native pending crown order');
  if(state.nativeCrosshairTimer!==undefined&&(!validNativeRunState(value.rng)||(value.rng.algorithm!=='native-mt-tank4-held-draw-experiment'&&(value.rng.algorithm!=='native-mt-tank4-dynamic-draw-experiment'&&value.rng.algorithm!=='native-mt-tank4-crown-order-experiment'))||!integer(state.nativeCrosshairTimer,0,19)))return fail('native crosshair timer');
  if(node.tag==='Fish'||node.tag==='Oscar'||node.tag==='Ultra'){
   const mode=validNativeRunState(value.rng)&&((value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))))))||value.rng.algorithm==='native-mt-tank4-coin-experiment'||value.rng.algorithm==='native-mt-tank4-ultra-experiment'||node.tag!=='Ultra'&&value.rng.algorithm==='native-mt-tank4-oscar-experiment'||node.tag==='Fish'&&value.rng.algorithm==='native-mt-tank4-guppy-experiment');
   if(mode!==(state.nativeGuppyRate!==undefined)||mode&&!integer(state.nativeGuppyRate,0,1000))return fail('native guppy rate');
  }
  if(streams&&['Zorf','Brinkley'].includes(node.tag)&&
     (!nativeTank4SupportsPet(streams,node.tag==='Zorf'?4:20)||state.nativeMotion===undefined))return fail('native feeding pet scope');
  if(node.tag==='Zorf'&&streams&&
     (!integer(state.foodTicks,-10,Number.MAX_SAFE_INTEGER)||
      state.brinkleyParity!==undefined&&!integer(state.brinkleyParity,0,1)))return fail('native Zorf feeding state');
  if(node.tag==='Zorf'&&state.nativeMotion!==undefined){
   const m=state.nativeMotion;
   if(!integer(m.state,-1,9)||![-1,1].includes(m.direction)||!integer(m.specialTimer,0,1000000)||
      !integer(m.stateTimer,0,20)||!integer(m.vxAbs,0,1000)||!integer(m.swim,0,19)||
      !integer(state.turn,-19,19)||!integer(state.frame,0,9)||
      Math.trunc(m.xd)!==state.x||Math.trunc(m.yd)!==state.y||state.speedMod!==3)
     return fail('Zorf motion');
  }
  if(node.tag==='Brinkley'){
   const m=state.nativeMotion;
   if(!integer(state.chew,0,45)||!integer(state.fed,0,Number.MAX_SAFE_INTEGER)||!(streams?[1.6,1.8,2].includes(state.speedMod):state.speedMod===1.8)||
      m!==undefined&&(!integer(m.state,-1,9)||![-1,1].includes(m.direction)||!integer(m.specialTimer,0,1000000)||
      !integer(m.stateTimer,0,20)||!integer(m.vxAbs,0,1000)||!integer(m.swim,0,39)||
      !integer(state.turn,-19,19)||!integer(state.frame,0,9)||
      Math.trunc(m.xd)!==state.x||Math.trunc(m.yd)!==state.y))
     return fail('Brinkley motion');
  }
  if(['Prego','Blip','Amp','Gash'].includes(node.tag)){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-pet-experiment'||value.rng.algorithm==='native-mt-tank4-guppy-experiment'||value.rng.algorithm==='native-mt-tank4-oscar-experiment'||value.rng.algorithm==='native-mt-tank4-ultra-experiment'||value.rng.algorithm==='native-mt-tank4-coin-experiment'||(value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))))))));
   const m=state.nativeMotion;
   if(mode!==(m!==undefined)||m!==undefined&&(
     !integer(m.state,-1,9)||![-1,1].includes(m.direction)||!integer(m.specialTimer,0,1000000)||
     !integer(m.stateTimer,0,20)||!integer(m.vxAbs,0,1000)||!integer(m.swim,0,19)||
     !integer(state.turn,-19,19)||!integer(state.frame,0,9)||!Number.isInteger(state.x)||!Number.isInteger(state.y)||
     Math.trunc(m.xd)!==state.x||Math.trunc(m.yd)!==state.y||![.5,1.6,1.8,2].includes(state.speedMod)))
     return fail('native pet motion');
  }
  if(state.nativeCanBeEatenDelay!==undefined&&(!validNativeRunState(value.rng)||(value.rng.algorithm!=='native-mt-tank4-protection-experiment'&&(value.rng.algorithm!=='native-mt-tank4-input-experiment'&&value.rng.algorithm!=='native-mt-tank4-shot-experiment'&&(value.rng.algorithm!=='native-mt-tank4-deadfish-experiment'&&(value.rng.algorithm!=='native-mt-tank4-warp-experiment'&&(value.rng.algorithm!=='native-mt-tank4-board-clock-experiment'&&(value.rng.algorithm!=='native-mt-tank4-board-ui-experiment'&&(value.rng.algorithm!=='native-mt-tank4-settlement-experiment'&&(value.rng.algorithm!=='native-mt-tank4-visibility-experiment'&&(value.rng.algorithm!=='native-mt-tank4-capture-experiment'&&(value.rng.algorithm!=='native-mt-tank4-modal-experiment'&&(value.rng.algorithm!=='native-mt-tank4-held-draw-experiment'&&(value.rng.algorithm!=='native-mt-tank4-dynamic-draw-experiment'&&value.rng.algorithm!=='native-mt-tank4-crown-order-experiment'))))))))))))||!integer(state.nativeCanBeEatenDelay,0,255)))return fail('capture delay');
  if(node.tag==='Fish'&&state.nativeMissileProtection!==undefined&&(!validNativeRunState(value.rng)||(value.rng.algorithm!=='native-mt-tank4-ground-experiment'&&value.rng.algorithm!=='native-mt-tank4-bilaterus-experiment')||!integer(state.nativeMissileProtection,0,150)))return fail('missile protection');
  if(node.tag==='Destructor'||node.tag==='Ulysees'){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))),n=state.nativeGround;
   if(mode!==(n!==undefined)||mode&&(!integer(n.chaseDelay,0,100)||!integer(n.movementState,0,9)||!integer(n.movementChange,0,20)||!integer(n.steerCounter,0,100000000)||!integer(n.special,0,node.tag==='Ulysees'?40:10)||n.special!==state.launchFlash||!Number.isInteger(state.worldX)||!Number.isInteger(state.worldY)||!integer(state.swim,0,node.tag==='Ulysees'?79:19)||!integer(state.turn,node.tag==='Ulysees'?-20:-10,node.tag==='Ulysees'?20:10)))return fail('native ground motion');
  }
  if(node.tag==='HomingMissile'||node.tag==='EnergyBall'){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))),n=state.nativeMissile;
   if(mode!==(n!==undefined)||mode&&(n.ix!==Math.trunc(state.x)||n.iy!==Math.trunc(state.y)||!integer(n.variant,0,3)||state.removed))return fail('native missile state');
  }
  if(node.tag==='Sylv'||node.tag==='Psychosquid'){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))))&&(node.tag==='Psychosquid'||state.balrog),n=state.nativeSwimmer;
   if(mode!==(n!==undefined)||mode&&(!integer(n.chaseDelay,0,100)||!integer(n.movementState,0,9)||!integer(n.movementChange,0,20)||!integer(n.steerCounter,0,100000000)||!integer(n.special,0,10)||!Number.isInteger(state.worldX)||!Number.isInteger(state.worldY)||node.tag==='Psychosquid'&&(!integer(state.switchTicks,0,399)||state.transition!==n.special)))return fail('native swimmer motion');
  }
  if(node.tag==='Gus'){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))))),n=state.nativeGus;
   if(mode!==(n!==undefined)||mode&&(!integer(n.chaseDelay,0,100)||!integer(n.movementState,0,9)||!integer(n.movementChange,0,20)||!integer(n.steerCounter,0,100000000)||!integer(n.special,0,10)||!Number.isInteger(state.worldX)||!Number.isInteger(state.worldY)))return fail('native Gus motion');
  }
  if(node.tag==='Coin'){
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-coin-experiment'||(value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))))))))&&supportsNativeCoin(state.kind);
   const n=state.nativeMotion;
   if(mode&&state.kind.startsWith('bonus-shell')&&(state.bounced||state.bottomLimit!==20))return fail('native reward constructor');
   if(mode!==(n!==undefined)||mode&&(
     state.removed||!integer(state.age,0,100000000)||!integer(state.bottomTicks,0,200)||!integer(state.fade,0,5)||
     n.ix!==Math.trunc(state.x)||n.iy!==Math.trunc(state.y)||!integer(n.animationTimer,0,79)||!integer(n.animationFrame,0,9)||
     n.animationTimer!==state.age%80||n.animationFrame!==Math.trunc(n.animationTimer/2)%10||
     n.pickupPhase!==(state.collected?1:0)||!Number.isInteger(n.pickupX)||!Number.isInteger(n.pickupY)||
     !state.collected&&(n.pickupX!==0||n.pickupY!==0)))return fail('native coin motion');
  }
  if(node.tag==='BonusShell'&&(!integer(state.kind,0,4)||!integer(state.combo,1,25)||!integer(state.fade,0,5)||!integer(state.flight,0,15)||!integer(state.duration,5,15)))return fail('bonus shell');
  if(['Sylv','Gus','Psychosquid'].includes(node.tag)&&((state.worldX===undefined)!==(state.worldY===undefined)||
     state.worldX!==undefined&&(Math.abs(state.worldX-state.x)>16||Math.abs(state.worldY-state.y)>16||
       state.worldX< -30||state.worldX>510||state.worldY<65||state.worldY>310)))return fail('alien world position');
  if(node.tag==='Psychosquid'){
   const m=state.idleMotion;
   if(![.5,2].includes(state.speedMod)||!integer(state.switchTicks,0,399)||!integer(state.transition,0,10)||
      state.healing&&!state.hasHealed||!state.healing&&state.speedMod!==.5||
      m!==undefined&&(!integer(m.state,0,9)||!integer(m.change,0,20)||
       Math.abs(m.targetVX)>1.5||Math.abs(m.targetVY)>1.5)||
      !state.nativeSwimmer&&state.worldX!==undefined&&(!Number.isInteger(state.x)||!Number.isInteger(state.y)))return fail('Psychosquid form');
  }
  if(['Sylv','Gus','Psychosquid','Destructor'].includes(node.tag)&&state.swim!==undefined&&
     (!integer(state.swim,0,node.tag==='Sylv'||node.tag==='Gus'?50:19)||!integer(state.turn,-10,10)))return fail('alien pose');
  if(node.tag==='Food'&&(!integer(state.type,0,3)||!integer(state.frameDelay,1,100)))return fail('food');
  if(node.tag==='Food'&&state.nativeLaunch!==undefined){
   const n=state.nativeLaunch;
   if(!validFoodLaunch(n)||Math.abs(state.vx)>3)return fail('food launch');
  }
  if(node.tag==='Bilaterus'){
   if(state.bones.length!==6||!integer(state.active.kind,0,1)||state.passive&&!integer(state.passive.kind,0,1))return fail('Bilaterus');
   const mode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))),m=state.nativeBilaterus;
   const warpMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))));
   const parts=[state.active,...(state.passive?[state.passive]:[]),...state.bones];
   if(warpMode!==(state.nativeBilOrder!==undefined)||parts.some(p=>warpMode!==(p.widgetTicks!==undefined))||state.bones.some((p:any)=>warpMode!==(p.widgetId!==undefined)))return fail('native Bilaterus widget mode');
   if(warpMode){
    const ids=parts.map(p=>p.kind??p.widgetId);
    unique(ids,'native Bilaterus part ids');unique(state.nativeBilOrder,'native Bilaterus order');
    if(state.nativeBilOrder.length!==ids.length||state.nativeBilOrder.some((id:number)=>!ids.includes(id))||state.bones.some((p:any)=>!integer(p.widgetId,2,7))||parts.some(p=>!integer(p.widgetTicks,0,100000000)))return fail('native Bilaterus widget order');
   }
   const heads=[state.active,...(state.passive?[state.passive]:[])];
   if(mode!==(m!==undefined)||heads.some(h=>mode!==(h.native!==undefined))||state.bones.some((b:any)=>mode!==(b.native!==undefined)))return fail('native Bilaterus state');
   if(mode){
    if(!Number.isInteger(m.ix)||!Number.isInteger(m.iy)||!integer(state.spawn,0,15)||!integer(state.switchTicks,0,100000000)||state.firstHeadDefeated!==(state.passive===null)||state.passive&&state.active.kind===state.passive.kind||['x','y','vx','vy','health','frame','hitFlash'].some(k=>state[k]!==state.active[k]))return fail('native Bilaterus parent');
    for(const h of heads){const n=h.native;
     if(n.ix!==Math.trunc(h.x)||n.iy!==Math.trunc(h.y)||!integer(n.state,0,9)||!integer(n.change,0,20)||!integer(n.steer,0,100000000)||!integer(n.swim,0,19)||!integer(n.turn,-20,20)||!integer(n.delay,0,100)||!integer(n.sample,0,12)||!integer(h.hitFlash,0,10)||!integer(h.frame,0,9)||h.health<=0||h.health>100)return fail('native Bilaterus head');
    }
    for(const b of state.bones){const n=b.native;if(n.ix!==Math.trunc(b.x)||n.iy!==Math.trunc(b.y)||!integer(n.sample,0,12)||!integer(n.delay,0,100)||!integer(n.flash,0,10)||!integer(n.turn,-20,20))return fail('native Bilaterus bone');}
   }
  }
  if(node.tag==='HomingMissile'||node.tag==='EnergyBall'){if(!integer(state.frame,0,15)||!integer(state.shield,0,15))return fail('missile');}
  Object.assign(objects[i],state);
  if(node.tag==='Psychosquid')objects[i].random=(n:number)=>boundedRandom(random,n);
 }
 const board=value.kind==='board',state=fields(value.state,board?boardFields:bonusFields,decodeRef,true);
 if(used.size!==nodes.length)return fail('unreferenced entity');
 if(board){
  const clockMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))));
  const clock=state.nativeBoardClock;
  if(clockMode!==(clock!==undefined)||clockMode&&(!integer(clock.updateTick,state.tickCount,100000000)||clock.lighting.length!==3||clock.lighting.some((x:number)=>x<0||x>640||Math.fround(x)!==x)))return fail('native Board clock');
  const soundTick=clock?.updateTick??state.tickCount;
   const visibilityMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))));
   if(visibilityMode!==(state.nativeVisibility!==undefined))return fail('native visibility mode');
   for(const f of [...state.fish,...state.breeders])if(visibilityMode!==(f.nativeMouseVisible!==undefined))return fail('native fish visibility');
   if(state.amp&&(visibilityMode!==(state.amp.nativeMouseVisible!==undefined)||visibilityMode!==(state.amp.nativeDoFinger!==undefined)))return fail('native Amp visibility');
   const settlementMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))));
   const economy=state.nativeEconomy;
   if(settlementMode!==(economy!==undefined)||settlementMode&&(!integer(economy.flash,0,70)||economy.label!==String(state.money)))return fail('native settlement economy');
   const uiMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))));
   if(uiMode!==(state.nativeMessage!==undefined)||uiMode!==(state.nativeMenu!==undefined)||uiMode!==(state.nativeBuyAt!==undefined))return fail('native Board UI mode');
   if(uiMode){
    const m=state.nativeMessage,slots=state.nativeMenu,ids=slots.map((s:any)=>s.id),allowed=[1,2,3,4,9,10,11];
    unique(m.seen,'native message shown');unique(ids,'native menu ids');
    if(!integer(m.id,-1,53)||m.seen.some((id:number)=>!integer(id,0,53))||m.id>=0&&!m.seen.includes(m.id)||!integer(state.messageTicks,0,500)||
      ![0xb4fa5a,0xff3232].includes(m.foreground)||![[0xb4fa5a,0x004b00],[0xff3232,0x641414]].some(([a,b])=>m.foreground===a&&m.background===b)||
      !integer(state.nativeBuyAt,-1000,soundTick))return fail('native message state');
    const flags=[state.guppyUnlocked,state.breederUnlocked,state.foodQualityUnlocked,state.foodQuantityUnlocked,state.oscarUnlocked,state.potionUnlocked,state.pentaUnlocked,state.grubberUnlocked,state.gekkoUnlocked,state.ultraUnlocked,state.weaponUnlocked,state.eggUnlocked];
    if(slots.some((s:any)=>!allowed.includes(s.id)||!flags[s.id]||!integer(s.hatch,0,8)||!integer(s.widgetUpdates,0,soundTick)||!integer(s.activeUpdates,0,Math.min(state.tickCount,s.widgetUpdates)))||
      flags.some((on:boolean,id:number)=>on&&!ids.includes(id)))return fail('native menu state');
   }

  const warpMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))));
  if(warpMode!==(state.nativeWarps!==undefined)||warpMode&&state.nativeWarps.some((w:any)=>!integer(w.x,-1000000,1000000)||!integer(w.y,-1000000,1000000)||!integer(w.remaining,0,36)))return fail('native warp queue');
  const deadMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))));
  const owners=[...state.fish,...state.oscars,...state.pentas,...state.grubbers,...state.gekkos,...state.breeders,...state.ultras,...state.aliens,state.prego,state.zorf,state.blip,state.amp,state.gash,state.brinkley,...state.deadFish].filter(Boolean);
  const ownerIds=owners.filter(o=>o.nativeShadowId!==undefined).map(o=>o.nativeShadowId);
  if(deadMode!==(state.nativeShadows!==undefined)||!deadMode&&(ownerIds.length||objects.some(o=>o.nativeShadowId!==undefined)))return fail('native shadows mode');
  if(state.deadFish.some((d:any)=>deadMode!==(d.nativeCorpse!==undefined)))return fail('native corpse mode');
  if(deadMode!==(state.nativeDeathCounts!==undefined)||deadMode&&!Object.values(state.nativeDeathCounts).every(v=>integer(v,0,100000000)))return fail('native death counters');
  if(deadMode){
   unique(ownerIds,'native shadow owners');unique(state.nativeShadows.map((s:any)=>s.id),'native shadow ids');
   for(const [pet,size] of [[state.zorf,0],[state.brinkley,1]] as const)if(pet&&
     (pet.nativeShadowId===undefined||!state.nativeShadows.some((s:any)=>s.id===pet.nativeShadowId&&s.size===size)))
    return fail('native feeding pet shadow');
   if(ownerIds.length!==state.nativeShadows.length||state.nativeShadows.some((s:any)=>!integer(s.id,1,40)||!ownerIds.includes(s.id)||!integer(s.x,-1000000,1000000)||!integer(s.y,-1000000,1000000)||!integer(s.size,0,2)||!integer(s.shade,-1000000,1000000)||s.opacity<0||s.opacity>1))return fail('native shadow state');
   if(objects.some(o=>o.nativeShadowId!==undefined&&!owners.includes(o)))return fail('native detached shadow owner');
   for(const d of state.deadFish){const n=d.nativeCorpse;
    const expected=d.species==='breeder'?10+(d.size??0):d.species==='ultra'?6:d.species==='oscar'?5:d.species==='gekko'?7:d.species==='penta'?8:d.species==='grubber'?9:d.size??0;
    if(!integer(n.type,0,12)||n.type!==expected||!integer(d.remaining,0,125)||!integer(n.frame,0,9)||n.heal!==100||n.floating!==false||n.opacity<0||n.opacity>1||d.reviveTicks!==undefined)return fail('native corpse state');
   }
  }
  const shotMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))));
  if(shotMode!==(state.nativeShotList!==undefined)||shotMode!==(state.nativeAmpSoundAt!==undefined)||shotMode&&(state.shots.length!==0||state.nativeOscarShots!==undefined||state.nativeGusShots!==undefined||!state.nativeShotList.every(validNativeShot)||!Object.values(state.nativeAmpSoundAt).every(n=>integer(n,-1000,soundTick))))return fail('native unified shot list');
  const inputMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))));
  if(inputMode!==(state.nativeInput!==undefined)||inputMode&&(!integer(state.nativeInput.lastLaserX,-1000000,1000000)||!integer(state.nativeInput.lastLaserY,-1000000,1000000)||!integer(state.nativeInput.foodAt,0,state.tickCount)||!integer(state.nativeInput.laserAt,0,state.tickCount)||!integer(state.nativeInput.dropSoundAt,-1000,soundTick)))return fail('native input state');
  const bilMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))));
  if(bilMode!==(state.nativeBilFragments!==undefined)||bilMode&&state.nativeBilFragments.some((f:any)=>!integer(f.kind,3,5)||f.removed||f.nativeMissile.ix!==Math.trunc(f.x)||f.nativeMissile.iy!==Math.trunc(f.y)||!integer(f.nativeMissile.variant,0,3)||!integer(f.shield,0,15)||!integer(f.frame,0,9)||!integer(f.cycle,1,10000000)||f.frame!==(f.age+1)%10||f.cycle!==1+Math.floor((f.age+1)/10)||f.shield!==Math.max(0,15-f.age)))return fail('native Bilaterus fragments');
  const groundMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))));
  if(groundMode!==(state.nativeGroundSoundAt!==undefined)||groundMode&&!Object.values(state.nativeGroundSoundAt).every(n=>integer(n,-1000,soundTick)))return fail('native ground sounds');
  const swimmerMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))));
  if(swimmerMode!==(state.nativeDeadSwimmers!==undefined)||swimmerMode!==(state.nativeSwimmerSoundAt!==undefined)||swimmerMode&&(
    state.nativeDeadSwimmers.some((d:any)=>!groundMode&&['destructor','ulysees'].includes(d.kind)||!integer(d.timer,0,125)||d.opacity<0||d.opacity>1||d.ix!==Math.trunc(d.x)||d.iy!==Math.trunc(d.y)||!integer(d.frame,0,10))||
    !Object.values(state.nativeSwimmerSoundAt).every(n=>integer(n,-1000,soundTick))))return fail('native dead swimmers');
  if(state.shots.some((s:any)=>s.nativeLaser!==undefined&&(!swimmerMode||s.nativeLaser!==true||!integer(s.age,0,14))))return fail('native laser');
  const gusMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))))));
  if((gusMode&&!shotMode)!==(state.nativeGusShots!==undefined)||gusMode!==(state.nativeGusSoundAt!==undefined)||gusMode&&!shotMode&&(
   state.nativeGusShots.length+(state.nativeOscarShots?.length??0)>20||state.nativeGusShots.some((s:any)=>!(groundMode?[1,2,3,4,5,6,7,8]:swimmerMode?[1,2,3,4,5,6,7]:[1,3,4,5,6,7]).includes(s.type)||!Number.isInteger(s.x)||!Number.isInteger(s.y)||!integer(s.alpha,50,249)||!integer(s.age,0,s.type===1?10:s.type===2?29:s.type===6||s.type===7?39:19))||
   !Object.values(state.nativeGusSoundAt).every(n=>integer(n,-1000,soundTick))))return fail('native Gus particles');
  const invasionMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment'))))))))))))))))));
  if(invasionMode!==(state.nativeInvasion!==undefined)||invasionMode&&(!integer(state.nativeInvasion.waves,0,100000000)||!integer(state.nativeInvasion.flash,0,35)||![state.nativeInvasion.awoogaAt,state.nativeInvasion.sonarAt,state.nativeInvasion.rattleAt].every(n=>integer(n,-1000,soundTick))))return fail('native invasion state');
  const coinMode=validNativeRunState(value.rng)&&(invasionMode||value.rng.algorithm==='native-mt-tank4-coin-experiment');
  if(coinMode!==(state.nativeCoinEarned!==undefined)||coinMode&&!integer(state.nativeCoinEarned,0,2147483647))return fail('native coin earnings');
  if(coinMode!==(state.nativeCoinSoundAt!==undefined)||coinMode&&!Object.values(state.nativeCoinSoundAt).every(n=>integer(n,-1000,soundTick)))return fail('native coin sound timers');
  const runtime=validNativeRunState(value.rng)&&value.rng.algorithm!=='native-mt-tank4-experiment';
  const petMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-pet-experiment'||value.rng.algorithm==='native-mt-tank4-guppy-experiment'||value.rng.algorithm==='native-mt-tank4-oscar-experiment'||value.rng.algorithm==='native-mt-tank4-ultra-experiment'||value.rng.algorithm==='native-mt-tank4-coin-experiment'||(value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))))))));
  if(petMode!==(state.nativePunchAt!==undefined)||petMode&&!integer(state.nativePunchAt,-1000,soundTick))return fail('native pet punch timer');
  const oscarMode=validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-oscar-experiment'||value.rng.algorithm==='native-mt-tank4-ultra-experiment'||value.rng.algorithm==='native-mt-tank4-coin-experiment'||(value.rng.algorithm==='native-mt-tank4-invasion-experiment'||(value.rng.algorithm==='native-mt-tank4-gus-experiment'||(value.rng.algorithm==='native-mt-tank4-swimmer-experiment'||(value.rng.algorithm==='native-mt-tank4-ground-experiment'||(value.rng.algorithm==='native-mt-tank4-bilaterus-experiment'||(value.rng.algorithm==='native-mt-tank4-protection-experiment'||(value.rng.algorithm==='native-mt-tank4-input-experiment'||(value.rng.algorithm==='native-mt-tank4-shot-experiment'||(value.rng.algorithm==='native-mt-tank4-deadfish-experiment'||(value.rng.algorithm==='native-mt-tank4-warp-experiment'||(value.rng.algorithm==='native-mt-tank4-board-clock-experiment'||(value.rng.algorithm==='native-mt-tank4-board-ui-experiment'||(value.rng.algorithm==='native-mt-tank4-settlement-experiment'||(value.rng.algorithm==='native-mt-tank4-visibility-experiment'||(value.rng.algorithm==='native-mt-tank4-capture-experiment'||(value.rng.algorithm==='native-mt-tank4-modal-experiment'||(value.rng.algorithm==='native-mt-tank4-held-draw-experiment'||(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))))))))))))))))));
   if((oscarMode&&!shotMode)!==(state.nativeOscarShots!==undefined)||oscarMode&&!shotMode&&state.nativeOscarShots.some((s:any)=>!Number.isInteger(s.x)||!Number.isInteger(s.y)||!integer(s.age,0,10)||!integer(s.alpha,50,249)))return fail('native Oscar shots');
   if(runtime!==(state.nativeRuntime!==undefined)||runtime&&!validNativeRuntime(state.nativeRuntime,soundTick))return fail('native runtime state');
  if(!integer(state.level,1,5)||state.tank===5&&state.level!==1||state.mode!=='adventure'&&(state.tank===5||state.level!==5)||state.challengePrices.length!==(state.mode==='challenge'?12:0)||state.challengePrices.some((n:number)=>!integer(n,0,99999)))return fail('board config');
  for(const k of ['selectedPets','unlockedPets','trialPurchasedPets','shown'])unique(state[k],k);
  if(state.tank!==5&&state.selectedPets.length>4||state.selectedPets.some((id:number)=>!state.unlockedPets.includes(id))||state.trialPurchasedPets.some((id:number)=>!state.unlockedPets.includes(id)))return fail('pet selection');
  if(state.tank===5?state.bossPets.length!==18:state.bossPets.length!==0||state.boss!==null||state.bossDefeated)return fail('boss state');
  if(state.prestoForm&&Object.getPrototypeOf(state.prestoForm)!==classes[petTags[state.prestoId] as keyof typeof classes].prototype)return fail('Presto form');
  if(state.presto&&state.prestoForm||state.prestoId===19&&state.prestoForm)return fail('Presto state');
  if(state.mode!=='time-trial'&&state.trialPurchasedPets.length||state.trialPurchasedPets.some((id:number)=>state.selectedPets.includes(id)))return fail('trial pets');
  if(state.mode==='time-trial'&&Math.floor(state.tickCount*28/1000)>(state.tank===1?300:600))return fail('expired trial');
  if(state.bossPets.some((p:BossPetTarget,i:number)=>p.petId!==i))return fail('boss target order');
  const allowed=new Set([...state.selectedPets,...state.trialPurchasedPets]);
  if(streams&&(state.selectedPets.includes(4)!==!!state.zorf||state.selectedPets.includes(20)!==!!state.brinkley))
   return fail('native feeding pet ownership');
  for(const [i,tag] of petTags.entries())if(state[tag.toLowerCase()]&&!allowed.has(i))return fail('unselected pet');
  if(state.prestoForm&&(!allowed.has(19)||!state.unlockedPets.includes(state.prestoId)))return fail('locked Presto form');
  if(state.stanleyBalls.some((b:any)=>
    !integer(b.variant,0,3)||!integer(b.age,0,600)||
    b.bounced!==undefined&&b.bounced!==true||
    b.bounced&&(b.target||b.intercept)||!b.intercept&&!b.target&&!b.bounced||
    b.duration!==undefined&&(!b.intercept||!integer(b.duration,1,60)||b.age>=b.duration)||
    (b.vx===undefined)!==(b.vy===undefined)||b.vx!==undefined&&(Math.abs(b.vx)>8||Math.abs(b.vy)>20)||
    b.spin!==undefined&&!integer(b.spin,0,19)||
    b.bounced&&(b.vx===undefined||b.spin===undefined)
  ))return fail('Stanley target or flight');
  const lists=['fish','oscars','pentas','grubbers','gekkos','breeders','ultras','bossPets','food','coins','aliens','miniAliens','missiles','convertedNoses'];
  for(const k of lists)unique(state[k],k);
  if(groundMode){const live=new Set([...state.fish,...state.oscars,...state.pentas,...state.grubbers,...state.gekkos,...state.breeders,...state.ultras]);const targets=state.missiles.map((m:any)=>m.target);unique(targets,'native missile targets');if(targets.some((f:any)=>!live.has(f)||f.dead))return fail('native missile target ownership');}
  const model=Object.create(Tank1Model.prototype) as Tank1Model;
  Object.assign(model,state,{random,config:adventureConfig(state.tank as TankId,state.level as AdventureLevel),shown:new Set(state.shown),events:[],hold:null,won:false,trialFinished:false,paused:state.waiting!==null});
  if(!validNativeDrawTail(model,validNativeRunState(value.rng)&&(value.rng.algorithm==='native-mt-tank4-dynamic-draw-experiment'||value.rng.algorithm==='native-mt-tank4-crown-order-experiment')))return fail('native dynamic draw order');
  if(model.money+model.pendingMoney<0)return fail('uncovered pending-money debit');
  return model;
 }
 if(!integer(state.tank,1,4)||!integer(state.chain,0,9)||!integer(state.lastKind,-1,4)||state.seconds!==5+5*state.tank+state.level-1||state.startedAt!==null&&!integer(state.startedAt,0,state.tickCount)||state.lastKind< -1||state.lastKind>4)return fail('bonus state');
 unique(state.shells,'bonus shells');
 if(state.notes?.some((n:Data)=>!integer(n.kind,0,4)||!integer(n.age,0,50)||!(integer(n.multiplier,1,9)||n.multiplier===25)||n.x<0||n.x>640||n.y< -50||n.y>480))return fail('bonus note');

 const model=Object.create(BonusRound.prototype) as BonusRound;
 Object.assign(model,state,{random,sound,finished:false});return model;
}
export function validateLiveRuns(value:unknown,profile:{tank:number;level:number;finishedGame:boolean;pendingBonus?:boolean;unlockedPets:number[];challengeCleared?:boolean[];bonusItemId?:number;bossLosses?:number}):LiveRuns{
 if(!plain(value)||Object.keys(value).some(k=>!['adventure','time-trial','challenge'].includes(k)))return fail('run slots');
 if(JSON.stringify(value).length>850*1024)return fail('all runs exceed 850 KiB');
 const result:LiveRuns={};
 for(const mode of ['adventure','time-trial','challenge'] as const){
  if(!own(value,mode))continue;
  const snapshot=value[mode],m=restoreRun(snapshot,()=>0);
  if(m instanceof BonusRound){
   if(mode!=='adventure'||m.tank!==profile.tank||m.level!==profile.level||!(profile.pendingBonus||!profile.finishedGame&&profile.level===6))return fail('bonus progression');
  }else{
   if(m.mode!==mode||m.unlockedPets.some(id=>!profile.unlockedPets.includes(id)))return fail('profile/mode mismatch');
   if(mode==='adventure'&&(m.tank!==profile.tank||m.level!==profile.level||m.bonusAdventure!==profile.finishedGame||profile.pendingBonus))return fail('adventure progression');
   if(mode==='time-trial'&&!(profile.finishedGame||profile.tank>m.tank))return fail('locked trial');
   if(mode==='challenge'&&(!profile.finishedGame||m.tank>1&&!profile.challengeCleared?.[m.tank-2]))return fail('locked challenge');
   if(m.tank!==5&&m.selectedPets.length>((profile.bonusItemId??0)>=5?4:3))return fail('pet capacity');
  }
  result[mode]=snapshot;
 }
 return result;
}
export function pendingRunEvent(model:Tank1Model):import('./Tank1Model.js').TankEvent|null{
 const m=model as any;
 if(m.waiting==='warning')return {kind:'warning',tip:model.tank===2?2:Math.max(0,Math.min(1,m.warnings-1)) as 0|1};
 return m.waiting==='loan'||m.waiting==='rescue'?{kind:m.waiting}:null;
}
