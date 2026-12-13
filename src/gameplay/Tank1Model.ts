import {classicBirthSound} from './ClassicExtras.js';
import {nativeGuppyInitialFields,tickNativeGuppy} from './NativeGuppy.js';
import {advanceNativeTargetMarker,nativeTargetMarkerTimer} from './NativeTargetMarker.js';
import {nativeDrawTail,sortNativeDrawTail,appendNativeDrawTail,type NativeDrawOrder} from './NativeDynamicDraw.js';
import {initialCorpse,tickNativeCorpse,attachNativeShadow,removeNativeShadow,transferNativeShadow,tickNativeShadow,type NativeCorpse,type NativeShadow,type ShadowOwner} from './NativeDeadFish.js';
import {spawnNativeShot,tickNativeShot,type NativeShot} from './NativeShot.js';
import {NativePointerCapture} from 'poplib-web/pointer-capture';
import {initialNativeInput,nativeBoardMouseDown,nativeFishMouseDown,nativeCoinOverlaps,nativeHeldInput,type NativeInputWorld,type NativeInputState,type NativeHeldInput,type InputTarget} from './NativeInput.js';
import {nativeBirthDelay,nativeCaptureDelay,tickNativeCaptureDelay} from './NativeProtection.js';
import {nativeOscarInitialFields,tickNativeOscar,spawnNativeOscarBurst,forNativeOscarBurst,type NativeOscarShot,type NativeOscarWorld} from './NativeOscar.js';
import {nativeUltraInitialFields,tickNativeUltra,type NativeUltraWorld} from './NativeUltra.js';
import {supportsNativeCoin,initialNativeCoin,nativeCoinHit,pickupNativeCoin,tickNativeCoin,type NativeCoinMotion} from './NativeCoin.js';
import {initialNativeVisibility,nativeInitialFishVisible,nativeSetVisibility,nativeRefreshVisibility,nativeAmpReady,nativeAmpDischarge,nativeReceiverAt,type NativeVisibilityState,type NativeReceiver} from './NativeVisibility.js';
import {initialNativeEconomy,refreshNativeMoneyLabel,nativeBoardBuy,nativeBoardReceipt,nativeBoardCapacityRefund,tickNativeMoneyFlash,settleNativeBoard,type NativeEconomy,type NativeBoardEnd} from './NativeSettlement.js';
import {initialNativeMessage,showNativeMessage,resetNativeMessage,nativeInvasionMessage,tickNativeMessage,unlockNativeMenuSlot,configureNativeMenuSlot,tickNativeMenuSlot,nativeMenuIds,type NativeMenuSlot,type NativeMenuId,type NativeMessage} from './NativeBoardUI.js';
import {initialNativeBoardClock,beginNativeBoardUpdate,advanceNativeLighting,nativePreviewDraw,type NativeBoardClock} from './NativeBoardClock.js';
import {initialNativeWarp,tickNativeWarp,type NativeWarp} from './NativeWarp.js';
import {nativeBilParts,restackNativeBilParts,tickNativeBilWidget,type NativeBilPart,initializeNativeBilaterus,tickNativeBilaterus,shootNativeBilaterus,syncNativeBilaterus,dieNativeBilHead,nativeBilDrawSideEffect,initialNativeBilFragment,tickNativeBilFragment,removeNativeBilFragment,bilFishBurst,type NativeBilFragment} from './NativeBilaterus.js';
import {tickNativeGround,shootNativeGround,initialNativeMissile,tickNativeMissile,shootNativeMissile,nativeMissileRemoval} from './NativeGround.js';
import {tickNativeSwimmer,shootNativeSwimmer,initialNativeSwimmer,initialDeadSwimmer,tickDeadSwimmer,type NativeDeadSwimmer} from './NativeSwimmer.js';
import {tickNativeGus,initialNativeGus,spawnGusShot,tickGusShot,gusDeathParticles,gusFoodExplosion,gusFishBurst,type NativeGusShot} from './NativeGus.js';
import {tickNativeInvasion,nativeInvasionDrawSideEffect,nativeInvasionSample,nativeAlienInitialDraws,nativeBilaterusInitialDraws,type NativeInvasionState,type SpawnKind} from './NativeInvasion.js';
import {initialPetMotion,tickNativePet,type NativePetFrame,type PetTarget} from './NativeFishTypePet.js';
import {boundedRandom,nativeStreams} from './NativeRandom.js';
import {NativeTank4WidgetSchedule,projectedSortMoves} from './NativeTank4WidgetSchedule.js';
import {createNativeRuntime,updateNativeBubbles,nativeAmbientBubbles,nativeSound,spawnNativeBubble,type NativeRuntimeState} from './NativeTank4Runtime.js';
import {nativeTank4Prelude,nativeTank4SupportsPet,nativePair,consumeNativeBubble} from './NativeTank4Start.js';
import {ordinaryPelletEligible} from './PelletRules.js';
import {classicCoinPickupSound} from './CoinAudio.js';
import {advanceClassicHungerPose,fadeClassicHungerAfterMeal,classicSwimmerSheet,advanceClassicGroundPose} from './ClassicFishPose.js';
import {advanceFoodRise,advanceSnotPickup,classicFoodPlacement,classicFishHit,advanceFoodLaunch,validFoodLaunch,validFoodLaunchMode,type FoodLaunch,type FoodLaunchMode} from './FoodMotion.js';
import {prepareSwimmingPosition,integrateSwimmingPosition,nextOrdinarySwim,fishDisplayPosition,ultraPreyDistance,ultraPursuitDelta,ultraFeedingContact,oscarPreyDistance,oscarPursuitDelta,oscarFeedingContact,advanceBreederBirth,pelletPursuitDelta,pelletFeedingContact,advanceOrdinarySwimState} from './FishMotion.js';
import {isShelterGuppy,shouldGuardGuppies,renewShelter} from './WadsworthRules.js';
import {advanceStanleyFlight,interceptionDuration,selectStanleyIntercept,type StanleyFlight} from './StanleyMotion.js';
import {invasionPreviews} from './CombatIndicators.js';
import {steerFeedingFish} from './FishSteering.js';
import {createBreederState,initialize as initializeBreeder,tick as tickBreeder,hunt as huntBreeder,type BreederState,type BreederContext,type BreederWorld} from './BreederKernel.js';
// SPDX-License-Identifier: AGPL-3.0-only
// Source references: Board.cpp 2167,2674,3223,3843,4881,5209;
// Fish.cpp 108,668,936,1109,1297,1355,1487,1658; Food.cpp; Coin.cpp.
// Classic Tank 1-1 through 5-1. No rendering or native save format.
import {spawnWarpEffect,spawnChompEffect,spawnAlienDeath} from './ClassicEffects.js';
import {Cyrax,MiniSylv} from './Cyrax.js';
import {Bilaterus} from './Bilaterus.js';
import {Destructor,HomingMissile,Ulysees,EnergyBall} from './Destructor.js';
import {Stinky,Sylv,Gus,Psychosquid} from './Level2Entities.js';
import {Niko} from './Niko.js';
import {Itchy,Prego,Zorf,Clyde,Vert,Rufus,Meryl,Wadsworth,Seymour,Shrapnel,Gumbo,Blip,Rhubarb,Nimbus,Amp,Gash,Angie,Presto,Brinkley,Nostradamus,Stanley,Walter,defaultPets,validatePetSelection,type Tank1PetId} from './Tank1Pets.js';
import {adventureConfig,type AdventureLevel,type AdventureConfig,type Invader,type TankId} from './AdventureConfig.js';
export type {AdventureLevel} from './AdventureConfig.js';
export const RULES=Object.freeze({
  startMoney:200,foodPrice:5,foodLimit:1,guppyPrice:100,eggPrice:150,
  eggPieces:3,silverValue:15,goldValue:35,diamondValue:200,
  frameTime:28,foodFall:1.5,foodBottom:410,coinFall:1.5,coinBottom:370,
  coinBottomTicks:150,beginnerDeath:-500,
});
export type Random=()=>number;
export type Size=0|1|2|3|4;
export type CoinKind='silver'|'gold'|'star'|'diamond'|'penta-diamond'|'pearl'|'larva'|'gekko-pearl'|'bomb'|'treasure'|'bonus-shell1'|'bonus-shell2'|'bonus-shell3'|'bonus-shell4';
export type TankEvent={kind:'sound';name:string}|{kind:'message';text:string}|
  {kind:'loan'}|{kind:'rescue'}|{kind:'won'}|{kind:'gameover'}|{kind:'times-up';score:number}|{kind:'warning';tip:0|1|2};
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
const approach=(x:number,target:number,d:number)=>x<target?Math.min(target,x+d):Math.max(target,x-d);
export class Fish {
  // Ordinary held-draw experiment. Absent is the native initial zero.
  nativeCrosshairTimer?:number;
  nativeCrownPending?:true;
  nativeShadowId?:number;
  size:Size=0;foodAte=0;hunger:number;foodNeeded:number;coinInterval:number;coinTicks=0;
  vx:number;vy=-0.5;prevVX:number;speedMod:number;state:number;direction=1;
  specialTimer=40;stateTimer=0;swim=0;frame=0;turn=0;eat=0;growth=0;hungerFade=0;
  walterStun=0;bought=0;dead=false;age=0;timesFed=0;speedyTimer=0;hungerWasVisible=false;
  nativeMouseVisible?:boolean;
  nativeGuppyRate?:number;
  nativeMissileProtection?:number; // compatibility with Ground/Bilaterus snapshots only
  nativeCanBeEatenDelay?:number;
  constructor(public x:number,public y:number,r:(n:number)=>number,breederInit=false){
    // Breeder has its own six RNG draws; do not consume the base Fish rolls.
    if(breederInit){
      this.vx=0;this.prevVX=1;this.speedMod=2;this.hunger=0;
      this.foodNeeded=4;this.state=0;this.coinInterval=150;
      return;
    }
    this.vx=r(2)?-0.1:0.1;this.prevVX=this.vx<0?-1:1;
    this.speedMod=[2,1.8,1.6][r(3)];
    this.hunger=r(200)+400;this.foodNeeded=r(3)+4;
    this.state=r(10);this.coinInterval=r(200)+150;
  }
  get halfSize(){return 40;}
  get hungryVisible(){return this.hunger<301&&this.hungerFade===0;}
  get mirror(){return this.turn>0||this.turn===0&&(this.vx>0||Math.trunc(this.vx)===0&&this.prevVX>0);}
  get row():number{return this.size===4?3:this.size===3?2:this.size;}
  get sheet(){return classicSwimmerSheet(this.turn,this.eat);}
}
/** Oscar uses the native fifth row in the shared fish atlas, never eats pellets. */
export class Oscar extends Fish{
  constructor(x:number,y:number,r:(n:number)=>number,nativeInit=false){
    super(x,y,r,nativeInit);if(!nativeInit)this.hunger=r(200)+600;
  }
  override get row(){return 4;}
  override get sheet(){return classicSwimmerSheet(this.turn,this.eat);}
}

// Penta.cpp:244-273,275-349,421-519. Ground starcatcher.
export class Penta extends Fish{
  constructor(x:number,r:(n:number)=>number){
    super(x,65,r);this.hunger=r(200)+900;this.speedMod=[2.7,2.5,2.6][r(3)];
    this.vx=0;this.vy=0;this.bought=45;
  }
}

// Grubber.cpp:243-271. Purchased from the third aquarium shop.
export class Grubber extends Fish{
  constructor(x:number,r:(n:number)=>number){
    super(x,65,r);this.hunger=r(200)+900;this.speedMod=[2.7,2.5,2.6][r(3)];
    this.vx=0;this.vy=0;this.bought=45;this.coinInterval=300+r(200);
  }
  override get row():number{return this.eat>0?(this.hungryVisible?4:1):(this.hungryVisible?2:0);}
}
// Gekko.cpp:401-409,449-455. Standard swimming integration with a larva diet.
export class Gekko extends Fish{
  constructor(x:number,y:number,r:(n:number)=>number){super(x,y,r);this.coinInterval=200+r(250);}
  override get row():number{return this.turn?(this.hungryVisible?4:1):this.eat>0?(this.hungryVisible?6:2):(this.hungryVisible?3:0);}
}

// Breeder.cpp:21–26,531–599,715–719,860–898.
export class Breeder extends Fish{
  birthTicks=0;birthInterval=1000;
  // Native mVXAbs is an independent animation rate, not abs(vx) each tick.
  // Legacy snapshots without this field reconstruct it only at first update.
  swimSpeed?:number=0;
  constructor(x:number,y:number,r:(n:number)=>number,revival?:{size:0|1|2;facingRight:boolean}){
    super(x,y,r,true);
    const state=createBreederState();
    const world=breederWorld(revival?Math.trunc(x):x,revival?Math.trunc(y):y);
    if(revival){world.initSize=revival.size;world.initRight=Number(revival.facingRight);}
    initializeBreeder(state,{world,food:[],seed:r,rand:r,
      emit:()=>{},shouldDie:()=>false,meal:()=>{},remove:()=>{}},revival!==undefined);
    applyBreederState(this,state);
  }
  override get row(){return this.size*3+(this.turn?1:this.eat>0?2:0);}
}
function breederWorld(x=0,y=0):BreederWorld {
  return {mode:0,board:1,pause:0,alien:0,bilaterus:0,gumbo:0,gumboX:0,gumboY:0,
    special:0,attractX:0,attractY:0,shouldDie:0,initSize:0,initRight:1,initX:x,initY:y};
}
function readBreederState(f:Breeder):BreederState {
  return {...createBreederState(),
    mXD:f.x,mYD:f.y,mX:Math.trunc(f.x),mY:Math.trunc(f.y),mWidth:80,mHeight:80,
    mVX:f.vx,mVY:f.vy,mPrevVX:f.prevVX,mSpeedMod:f.speedMod,mXDirection:f.direction,
    mXMin:10,mXMax:540,mYMin:95,mYMax:370,mSize:f.size,mHunger:f.hunger,
    m0x1a4:f.foodAte,m0x1a8:f.foodNeeded,m0x1b8:f.stateTimer,m0x1d0:f.birthTicks,
    m0x1d4:f.birthInterval,mMovementState:f.state,mSpecialMovementStateChangeTimer:f.specialTimer,
    mVXAbs:f.swimSpeed??Math.trunc(Math.abs(f.vx)),mSwimAnimationTimer:f.swim,
    mAnimationIndex:f.frame,mTurnAnimationTimer:f.turn,mEatingAnimationTimer:f.eat,
    mGrowthAnimationTimer:f.growth,mBoughtTimer:f.bought,mSpeedySpeedState:f.speedyTimer,
    mMouseVisible:1};
}
function applyBreederState(f:Breeder,s:BreederState):void {
  f.x=s.mXD;f.y=s.mYD;f.vx=s.mVX;f.vy=s.mVY;f.prevVX=s.mPrevVX;
  f.speedMod=s.mSpeedMod;f.direction=s.mXDirection;f.size=s.mSize as Size;f.hunger=s.mHunger;
  f.foodAte=s.m0x1a4;f.foodNeeded=s.m0x1a8;f.stateTimer=s.m0x1b8;f.birthTicks=s.m0x1d0;
  f.birthInterval=s.m0x1d4;f.state=s.mMovementState;f.specialTimer=s.mSpecialMovementStateChangeTimer;
  f.swimSpeed=s.mVXAbs;f.swim=s.mSwimAnimationTimer;f.frame=s.mAnimationIndex;
  f.turn=s.mTurnAnimationTimer;f.eat=s.mEatingAnimationTimer;f.growth=s.mGrowthAnimationTimer;
  f.bought=s.mBoughtTimer;f.speedyTimer=s.mSpeedySpeedState;
}

// Ultra.cpp:47–60,107–140,209–400,485–498.
export class Ultra extends Fish{
  constructor(x:number,y:number,r:(n:number)=>number,nativeInit=false){
    super(x,y,r,nativeInit);if(!nativeInit){this.hunger=600+r(200);this.coinInterval=200+r(250);}
  }
  override get halfSize(){return 80;}
  override get row(){return this.turn?2:this.eat>0?1:0;}
}
export class Food {
  age=0;fade=0;removed=false;vx=0;snot=false;pickedUp=false;bounced=false;private bounceRise=false;
  // Absent means the existing Web approximation. Explicit research
  // inputs may opt into a known reference launch state; no default
  // inference from the constructor direction.
  nativeLaunch?:FoodLaunch;
  configureReferenceLaunch(direction:0|1|2,mode:FoodLaunchMode){
    if(this.age!==0||this.removed||this.fade||this.nativeLaunch!==undefined||
       ![0,1,2].includes(direction)||!validFoodLaunchMode(mode))throw new Error('Invalid Food launch initialization');
    this.vx=direction===2?3:-3;this.nativeLaunch={mode,vy:-2};
  }
  bounce(y:number){this.y=y;this.bounced=true;this.bounceRise=true;this.fade=0;}
  constructor(public x:number,public y:number,public delay:number,public frameDelay:number,public type=0){}
  get frame(){return Math.floor(this.age/this.frameDelay)%10;}
  tick():'potion-explosion'|undefined{
    if(this.removed)return;
    if(this.nativeLaunch!==undefined&&!validFoodLaunch(this.nativeLaunch))throw new Error('Invalid Food launch state');
    if(this.delay>0)this.delay--;
    this.age++;
    if(this.fade){if(--this.fade===0)this.removed=true;return;}
    if(this.snot&&this.pickedUp&&(this.nativeLaunch===undefined||!this.bounceRise)){
      if(advanceSnotPickup(this)){this.removed=true;return;}
      if(this.nativeLaunch===undefined)return;
    }else if(this.bounceRise){const rise=advanceFoodRise(this.y);this.y=rise.y;this.bounceRise=rise.rising;}
    else this.y+=RULES.foodFall;
    if(this.nativeLaunch!==undefined){
      advanceFoodLaunch(this,this.nativeLaunch);
    }else{this.x+=this.vx;this.vx*=.93;}
    if(this.type===3&&this.y>400){this.removed=true;return 'potion-explosion';}
    if(this.y>RULES.foodBottom){if(this.snot)this.removed=true;else this.fade=15;}
  }
}
export class Coin {
  nativeMotion?:NativeCoinMotion;
  age=0;bottomTicks=0;fade=0;collected=false;removed=false;private rising=true;bounced=false;
  bounce(y:number){this.y=y;this.bounced=true;this.rising=true;this.bottomTicks=0;this.fade=0;}
  constructor(public x:number,public y:number,public readonly kind:CoinKind,public readonly bottomLimit=150){}
  get value(){return this.shellTier?[0,40,200,500,2000][this.shellTier]:this.kind==='silver'?15:this.kind==='gold'?35:this.kind==='star'?40:this.kind==='pearl'?250:this.kind==='gekko-pearl'?500:this.kind==='treasure'?2000:this.kind==='larva'||this.kind==='bomb'?150:200;}
  get row(){return this.kind==='silver'?0:this.kind==='gold'?1:this.kind==='star'?2:this.kind==='larva'?5:this.kind==='treasure'?4:3;}
  get shellTier(){return this.kind.startsWith('bonus-shell')?Number(this.kind.slice(-1)):0;}
  get displayX(){return this.nativeMotion?.ix??Math.trunc(this.x);}
  get displayY(){return this.nativeMotion?.iy??Math.trunc(this.y);}
  get frame(){return this.nativeMotion?.animationFrame??(this.kind==='larva'?this.age%10:Math.floor(this.age/2)%10);}
  hit(x:number,y:number){if(this.nativeMotion)return nativeCoinHit(this,x,y);return !this.removed&&!this.collected&&(this.kind!=='larva'||this.y<320)&&x>=this.x&&x<this.x+72&&y>=this.y&&y<this.y+72;}
  tick(seymour=false):number{
    if(this.nativeMotion)return tickNativeCoin(this,seymour);
    if(this.removed)return 0;
    this.age++;
    if(this.collected){
      // Native Coin.cpp:330-344: credit after reaching the upper money counter.
      const arrived=Math.trunc(this.y)<40;
      this.x+=(550-this.x)/7;this.y+=(30-this.y)/7;
      if(arrived){this.removed=true;return this.value;}
    }else if(this.kind==='larva'){
      this.y--;this.x=Math.min(this.x,530);if(this.y<64)this.removed=true;
    }else if((this.kind==='penta-diamond'||this.bounced)&&this.rising){
      if(this.y<120)this.rising=false;
      else this.y-=this.y>=150?8:this.y>=135?2.5:this.y>=130?1.5:this.y>=125?1:.5;
    }else if(this.kind==='pearl'){
      // Stationary inside Niko, 217 ticks to collect.
      if(this.age>=217)this.removed=true;
    }else if(this.fade){
      if(--this.fade===0)this.removed=true;
    }else{
      this.y+=seymour?.8:RULES.coinFall;
      if(this.y>RULES.coinBottom){
        this.y=RULES.coinBottom;
        if(++this.bottomTicks>=(seymour?200:this.bottomLimit)){if(this.kind==='bomb')this.removed=true;else this.fade=5;}
      }
    }
    return 0;
  }
}
export type FishSpecies='guppy'|'oscar'|'breeder'|'ultra'|'gekko'|'grubber'|'penta';
export interface DeadFish{ nativeShadowId?:number;nativeCorpse?:NativeCorpse; x:number;y:number;row:number;mirror:boolean;age:number;species?:FishSpecies;size?:Size;remaining?:number;reviveTicks?:number; }
// Stable target references let the existing homing missile logic attack pets.
const BOSS_PETS=['stinky','niko','itchy','prego','zorf','clyde','vert','rufus','meryl','wadsworth','seymour','shrapnel','gumbo','blip','rhubarb','nimbus','amp','gash'] as const;
export const PET_KEYS=[...BOSS_PETS,'angie','presto','brinkley','nostradamus','stanley','walter'] as const;
export const PET_ART=['STINKY','NIKO','ITCHY','PREGO','ZORF','CLYDE','VERT','RUFUS','MERYL','WADSWORTH','SEYMOUR','SHRAPNEL','GUMBO','BLIP','RHUBARB','NIMBUS','AMP','GASH','ANGIE','PRESTO','BRINKLEY','NOSTRADAMUS','STANLEY','WALTER'] as const;
type PetKey=typeof PET_KEYS[number];
export class BossPetTarget extends Fish{
  constructor(readonly petId:number,x:number,y:number){super(x,y,()=>0);}
}
export class Tank1Model{

  presto:Presto|null=null;brinkley:Brinkley|null=null;nostradamus:Nostradamus|null=null;stanley:Stanley|null=null;walter:Walter|null=null;
  readonly convertedNoses:Nostradamus[]=[];
  prestoId=19;prestoCooldown=0;prestoForm:NonNullable<Tank1Model[PetKey]>|null=null;
  private prestoWalterUses=0;private prestoWalterCooldown=0;
  readonly unlockedPets:readonly number[];

  challengePrices:number[]=[];
  challengePriceGrace=0;challengeWaves=0;
  get challenge(){return this.mode==='challenge';}
  get challengePriceInterval(){return [150,150,175,200][this.tank-1];}
  get challengeWaveInterval(){return [4,5,5,6][this.tank-1];}
  get elapsedSeconds(){return Math.floor(this.tickCount*28/1000);}
  private baseSlotPrice(id:number){
    return [100,200,200,300,1000,250,750,750,2000,10000,this.tank===4?5000:this.tank===3?2000:1000,this.challenge?[5000,5000,10000,25000][this.tank-1]:this.config.eggPrice][id];
  }
  slotPrice(id:number):number{
    if(id===11&&this.timeTrial)return Math.min(99999,this.trialEggPrice);
    return this.challenge?this.challengePrices[id]:this.baseSlotPrice(id);
  }
  slotUnlocked(id:number):boolean{
    return [this.guppyUnlocked,this.breederUnlocked,this.foodQualityUnlocked,this.foodQuantityUnlocked,this.oscarUnlocked,this.potionUnlocked,this.pentaUnlocked,this.grubberUnlocked,this.gekkoUnlocked,this.ultraUnlocked,this.weaponUnlocked,this.eggUnlocked][id]??false;
  }
  private updateChallengePrices(){
    if(!this.challenge)return;
    if(this.tickCount>10800){
      const slot=this.config.slotX;
      this.guppyUnlocked=0 in slot;this.breederUnlocked=1 in slot;this.foodQualityUnlocked=2 in slot;
      this.foodQuantityUnlocked=3 in slot;this.oscarUnlocked=4 in slot;this.potionUnlocked=5 in slot;
      this.pentaUnlocked=6 in slot;this.grubberUnlocked=7 in slot;this.gekkoUnlocked=8 in slot;
      this.ultraUnlocked=9 in slot;this.weaponUnlocked=10 in slot;this.eggUnlocked=11 in slot;
    }
    if((this.guppyUnlocked||this.breederUnlocked)&&!this.challengePriceGrace&&this.tickCount%this.challengePriceInterval===0)
      for(let id=0;id<12;id++)if(this.slotUnlocked(id))this.challengePrices[id]=Math.min(99999,this.challengePrices[id]+Math.floor(this.baseSlotPrice(id)/100));
    if(this.challengePriceGrace)this.challengePriceGrace--;
  }
  private resetChallengePrices(){
    this.challengePriceGrace=500;
    for(let id=0;id<11;id++)this.challengePrices[id]=this.baseSlotPrice(id);
    if(this.eggPieces<3){this.message='Prices have been reset!';this.messageTicks=185;}
  }
  private addChallengeWave(){
    // Native Board::SpawnAlien repeats the entire primary group for each extra wave.
    const extra=Math.max(0,Math.floor(this.challengeWaves/this.challengeWaveInterval)-(this.nextInvader==='balrog-bilaterus'?1:0));
    const group=[...this.aliens];
    for(let n=0;n<extra;n++)for(const a of group){
      const x=this.rand(450)+20,y=this.rand(195)+105,dir=this.rand(2)?1:-1;
      this.aliens.push(a instanceof Bilaterus?new Bilaterus(x,y,dir):
        a instanceof Ulysees?new Ulysees(x,dir):a instanceof Destructor?new Destructor(x,dir):
        a instanceof Gus?new Gus(x,y,dir):a instanceof Psychosquid?new Psychosquid(x,y,dir,r=>this.rand(r)):
        new Sylv(x,y,dir,a.strong,a.balrog));
    }
    this.challengeWaves++;
  }
  trialEggPrice=100;trialFinished=false;
  readonly trialPurchasedPets:number[]=[];
  get timeTrial(){return this.mode==='time-trial';}
  get trialDuration(){return this.tank===1?300:600;}
  get secondsRemaining(){return Math.max(0,this.trialDuration-Math.floor(this.tickCount*28/1000));}
  get availableTrialPets(){
    // Board::HandleBuyEgg enumerates pet IDs in numeric order, not
    // in the persisted profile's unlock order.
    return this.unlockedPets.filter(id=>id!==19&&id>=0&&id<24&&
      !this.petCopies(PET_KEYS[id]).length).sort((a,b)=>a-b);
  }
  private buyTrialPet():boolean{
    const available=this.availableTrialPets;
    if(!this.eggUnlocked||!available.length||!this.buy(this.slotPrice(11)))return false;
    const id=available[this.rand(available.length)],x=this.rand(520)+20,y=this.rand(265)+105;
    Object.assign(this,{[PET_KEYS[id]]:id===1?new Niko(this.tank):this.makePet(id,x,y)});
    this.trialPurchasedPets.push(id);
    // Board::UpdateSlotPrice caps every increase at 99999.
    this.trialEggPrice=Math.min(99999,this.trialEggPrice*2);
    this.sound('BUY');return true;
  }
  private finishTimeTrial(){
    if(this.trialFinished)return;
    // Board::Unk04 / Unk10: credit picked-up cash still flying to the counter.
    this.money=clamp(this.money+this.pendingMoney,0,9999999);
    for(const c of this.coins)if(c.collected)c.removed=true;
    this.trialFinished=true;this.won=true;this.paused=true;this.hold=null;
    this.emit({kind:'times-up',score:this.money});
  }
  readonly stanleyBalls:{x:number;y:number;target?:Sylv;age:number;variant:number;intercept?:HomingMissile;duration?:number;vx?:number;vy?:number;bounced?:true;spin?:number}[]=[];
  petCopies<K extends PetKey>(key:K):NonNullable<Tank1Model[K]>[]{
    const regular=this[key],morph=PET_KEYS[this.prestoId]===key?this.prestoForm:null;
    return [regular,morph,...(key==='nostradamus'?this.convertedNoses:[])].filter(Boolean) as NonNullable<Tank1Model[K]>[];
  }
  get prestoPet(){return this.prestoId===19?this.presto:this.prestoForm;}
  get hasBlip(){return this.petCopies('blip').length>0;}
  get blipInvasionPreviews(){
    if(!this.hasBlip||this.tank===5||this.alien||this.missiles.length||this.alienTimer<=0||this.alienTimer>225)return [];
    return invasionPreviews(this.nextInvader,this.alienSpawnX,this.alienSpawnY,this.alienSpawnX2,this.alienSpawnY2,this.tank===1&&this.level===5&&this.nextDouble);
  }
  get activeWadsworth(){return this.petCopies('wadsworth').filter(p=>p.protecting).at(-1);}
  get activeGumbo(){return this.petCopies('gumbo').find(p=>p.battle);}
  get hasAngie(){return this.petCopies('angie').length>0;}
  protected makePet(id:number,x:number,y:number):NonNullable<Tank1Model[PetKey]>{
    const make=[()=>new Stinky(x),()=>new Niko(this.tank,[x,y]),()=>new Itchy(x,y),()=>new Prego(x,y),()=>new Zorf(x,y),
      ()=>new Clyde(x,y),()=>new Vert(x,y),()=>new Rufus(x),()=>new Meryl(x,y),()=>new Wadsworth(x,y),()=>new Seymour(x,y),
      ()=>new Shrapnel(x,y,633+this.rand(20)),()=>new Gumbo(x,y),()=>new Blip(x,y),()=>new Rhubarb(x),()=>new Nimbus(x,Math.max(320,y)),
      ()=>new Amp(Math.min(460,x),y),()=>new Gash(x,y),()=>new Angie(x,y),()=>new Presto(x,y),()=>new Brinkley(x,y),
      ()=>new Nostradamus(x,y,300+this.rand(300)),()=>new Stanley(x,y),()=>new Walter(x,y)];
    return make[id]();
  }
  morphPresto(id:number):boolean{
    const pet=this.prestoPet;
    if(!pet||this.won||this.tank===5||this.prestoCooldown||!this.unlockedPets.includes(id)||id===this.prestoId||id<0||id>23||!Number.isInteger(id))return false;
    if(this.prestoForm instanceof Walter){this.prestoWalterUses=this.prestoForm.uses;this.prestoWalterCooldown=this.prestoForm.cooldown;}
    const next=this.makePet(id,pet.x,pet.y);
    this.prestoId=id;this.prestoCooldown=id===19?0:360;this.presto=id===19?next as Presto:null;this.prestoForm=id===19?null:next;
    if(next instanceof Walter){next.uses=this.prestoWalterUses;next.cooldown=this.prestoWalterCooldown;}
    this.sound('GROW');return true;
  }
  rightClick(x:number,y:number):boolean{
    if(this.paused||this.won)return false;
    if(this.nativeCaptureEnabled){this.pointerDown(x,y,-1);this.pointerUp(x,y,-1);return false;}
    if(this.nativeInput){
      x=Math.trunc(x);y=Math.trunc(y);
      if(this.nativeVisibility){const h=this.nativeTankReceiver(x,y);if(h&&(h.kind!=='board'||y>40))this.sound('TAPGLASS');return false;}
      const coins=[...this.coins].reverse(),c=coins.find(c=>c.kind==='pearl'&&c.hit(x,y))??coins.find(c=>c.kind!=='larva'&&c.kind!=='pearl'&&c.hit(x,y));
      if(c){this.nativeInputCoin(c,x,y,-1);return false;}
      if(y>40||(!this.aliens.length&&!this.missiles.length&&this.nativeFishReceiver(x,y)))this.sound('TAPGLASS');
      return false;
    }
    const p=this.prestoPet,w=this.prestoId===16?160:80,h=this.prestoId===16?60:80;
    if(p&&x>=p.x&&x<p.x+w&&y>=p.y&&y<p.y+h){
      if(this.prestoCooldown){this.sound('BUZZER');this.message='Recharging...';this.messageTicks=75;return false;}
      return true;
    }
    this.sound('TAPGLASS');return false;
  }
  private tickBrinkley(p:Brinkley){
    const streams=nativeStreams(this.random);
    // FishTypePet::Update returns before counters/feeding during pause.
    // Keep this true at the callback boundary as well as Board::tick.
    if(streams&&(this.paused||this.won))return;
    const foodCount=this.food.length;
    p.tick(this.food,!!this.alien,(n,site)=>streams?streams.seed.pick(n,site):this.rand(n),(tier,x,y)=>{
      const c=this.createBoardCoin(x,y,`bonus-shell${tier}` as CoinKind,20);
      // Native Coin constructor sets its rise latch false and takes no
      // RNG. Retain the legacy bounce field only on non-native coins.
      if(!c.nativeMotion)c.bounce(y);
      this.coins.push(c);
      this.markNativeVisibilityDirty();
    },s=>{if(streams&&s==='SLURP')this.runtimeSound('slurp',s);else this.sound(s);});
    // RemoveGameObjectFromLists marks the visibility refresh pending.
    // Brinkley splices directly, unlike the ordinary fish removal path.
    if(this.food.length!==foodCount)this.markNativeVisibilityDirty();
  }
  private tickZorf(p:Zorf){
    // Same feeding adapter in the fixed-order and projected schedulers;
    // the unresolved Food launch initialization remains unchanged.
    const streams=nativeStreams(this.random);
    // FishTypePet::Update returns before counters/feeding during pause.
    // Keep this true at the callback boundary as well as Board::tick.
    if(streams&&(this.paused||this.won))return;
    p.tick((n,site)=>streams?streams.seed.pick(n,site):this.rand(n),this.fish.some(f=>!f.dead&&f.hunger<300)||this.breeders.some(f=>!f.dead&&f.hunger<300),
      !!this.alien,(x,y,dir)=>{
      const food=new Food(x,y,0,(streams?streams.seed.pick(2,'Food::Food/frameDelay'):this.rand(2))+3,1);
      food.vx=dir*3;this.food.push(food);this.markNativeVisibilityDirty();
      // Zorf uses Board::DropFood, which performs the same full sort
      // as an accepted player food drop. This also publishes crowns.
      this.sortNativeDrawOrder();
    },{brinkley:this.petCopies('brinkley').length>0,morphed:p===this.prestoForm});
  }
  private tickBonusPets(){
    const rand=(n:number)=>this.rand(n),battle=!!this.alien;
    for(const p of this.petCopies('brinkley'))this.tickBrinkley(p);
    for(const p of this.petCopies('nostradamus'))p.tick(rand,battle,(x,y)=>{
      // Board::NostradamusDropFood uses the ordinary Food constructor:
      // integer origin, no rise flag, default delay, one frame-delay roll.
      const f=new Food(x,y,20,rand(2)+3);f.snot=true;this.food.push(f);
    });
    for(const p of this.petCopies('stanley'))p.tick(rand,battle,()=>{
      const targets=this.aliens.filter(a=>!(a instanceof Psychosquid&&a.healing)&&!this.stanleyBalls.some(b=>!b.bounced&&!b.intercept&&b.target===a));
      const d=(a:Sylv)=>(a.x+(a instanceof Bilaterus?40:80)-p.x-40)**2+(a.y+(a instanceof Bilaterus?40:80)-p.y-40)**2;
      if(!targets.length)return false;
      const a=targets.reduce((a,b)=>d(a)<=d(b)?a:b);
      // The ball is 50px wide, and the native spawn is at the pet's
      // left or right edge. Stored x/y remain top-left for old saves.
      const x=clamp(p.x+(p.vx<0?0:40),-20,580),y=clamp(p.y,45,380);
      this.stanleyBalls.push({x,y,target:a,age:0,variant:rand(4),vx:0,vy:0,spin:0});this.sound('GROW');return true;
    },()=>{
      const b=selectStanleyIntercept(this.missiles,b=>{
        if(b.removed||b.shield>=11||b.target.dead||this.stanleyBalls.some(a=>a.intercept===b))return undefined;
        const rank=b instanceof EnergyBall?(b.reflected?2:1):0;
        return {rank,distance:(b.x+40-b.target.x-b.target.halfSize)**2+(b.y+40-b.target.y-b.target.halfSize)**2};
      });
      if(!b)return false;
      const x=p.x+15,y=p.y-15;
      this.stanleyBalls.push({x,y,age:0,variant:rand(4),intercept:b,duration:interceptionDuration(x+25,y+25,b.x+40,b.y+40)});
      this.sound('GROW');return true;
    });
    this.tickStanleyBalls();
    for(const p of this.petCopies('walter'))p.tick(rand,(x,y,dir)=>{
      for(const f of [...this.fish,...this.oscars,...this.ultras,...this.gekkos]){
        if(f.dead||f.walterStun||Math.abs(f.x+f.halfSize-x)>=40||Math.abs(f.y+f.halfSize-y)>=40)continue;
        f.coinTicks=Math.max(f.coinTicks,f.coinInterval-5);f.vx=dir*10;f.walterStun=50;this.sound('PUNCH');
      }
      for(const key of ['vert','shrapnel','amp','nostradamus'] as const)for(const pet of this.petCopies(key)){
        if(Math.abs(pet.x+40-x)>=40||Math.abs(pet.y+40-y)>=40)continue;
        if(pet instanceof Vert)pet.coinTicks=211;
        else if(pet instanceof Shrapnel)pet.bombTicks=pet.interval-5;
        else if(pet instanceof Amp)pet.chargeTicks=pet.chargeInterval-5;
        else if(pet instanceof Nostradamus)pet.dropTicks=pet.interval-5;
      }
    });
  }
  private tickStanleyBalls(){
    // Iterate over a copy; a fatal ball may remove an alien and its
    // other homing balls. Never splice a stale array index.
    for(const b of [...this.stanleyBalls]){
      if(!this.stanleyBalls.includes(b))continue;
      const remove=()=>{const i=this.stanleyBalls.indexOf(b);if(i>=0)this.stanleyBalls.splice(i,1);};
      if(b.intercept){
        if(b.intercept.removed||!this.missiles.includes(b.intercept)){remove();continue;}
        // Old saves contain a linear flight's current position, not its
        // origin. Recalculate only the remaining intercept from that point.
        if(b.duration===undefined){
          b.duration=interceptionDuration(b.x+25,b.y+25,b.intercept.x+40,b.intercept.y+40);b.age=0;
        }
        if(++b.age>=b.duration){b.intercept.removed=true;this.sound('SFX');remove();}
        continue;
      }
      const a=b.target;
      const flight:StanleyFlight={x:b.x+25,y:b.y+25,vx:b.vx??0,vy:b.vy??0,age:b.age,variant:b.variant,...(b.bounced?{bounced:true as const}:{}),...(b.spin!==undefined?{spin:b.spin}:{})};
      const target=a&&this.aliens.includes(a)?{x:a.x,y:a.y,size:(a instanceof Bilaterus?80:160) as 80|160}:undefined;
      const result=advanceStanleyFlight(flight,target);
      Object.assign(b,flight,{x:flight.x-25,y:flight.y-25});
      if(result.hit){
        // Clear the pointer before damage. A fatal hit must not remove
        // the rebound or leave a detached alien in the save graph.
        delete b.target;this.sound('SFX');
        if(a&&!(a instanceof Psychosquid&&a.healing)){
          a.health-=15;if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
        }
      }
      if(!result.alive)remove();
    }
  }
  boss:Cyrax|null=null;miniAliens:MiniSylv[]=[];bossDefeated=false;
  readonly bossPets:BossPetTarget[]=[];
  get survivingPets(){return this.bossPets.filter(p=>!p.dead).map(p=>p.petId);}
  get lostPets(){return this.bossPets.filter(p=>p.dead).map(p=>p.petId);}
  private syncBossPets(){
    for(const p of this.bossPets){
      if(p.dead)continue;const pet=this[BOSS_PETS[p.petId]];
      if(pet){p.x=pet.x+(p.petId===16?40:0);p.y=pet.y;}
      else p.dead=true;
    }
  }
  private removeDeadBossPets(){
    for(const p of this.bossPets)if(p.dead&&this[BOSS_PETS[p.petId]]){
      this[BOSS_PETS[p.petId]]=null;this.sound('DIE');
    }
  }
  private bossTargets(){return [...this.bossPets.filter(p=>!p.dead),...this.alienTargets];}
  private killBoss(){
    if(!this.boss||this.bossDefeated)return;
    this.deathEffect(this.boss);this.boss=null;this.bossDefeated=true;this.aliens=[];this.miniAliens=[];
    this.missiles=[];this.hold=null;this.eggUnlocked=true;this.eggPieces=2;this.sound('EXPLOSION1');
  }
  private bossReinforcement(type:number){
    const before=this.aliens.length;
    const x=this.rand(450)+20,y=this.rand(195)+105,dir=()=>this.rand(2)?1:-1;
    if(type===4)this.aliens.push(new Gus(x,y,dir()));
    else if(type===5)this.aliens.push(new Destructor(x,dir()));
    else if(type===6)this.aliens.push(new Ulysees(x,dir()));
    else if(type===7)this.aliens.push(new Psychosquid(x,y,dir(),n=>this.rand(n)));
    else if(type===8)this.aliens.push(new Bilaterus(x,y,dir()));
    else if(type===9)this.aliens.push(new Sylv(x,y,dir()),new Sylv(this.rand(450)+20,this.rand(195)+105,dir(),false,true));
    for(const a of this.aliens.slice(before))this.warp(a);
    this.sound(type===4?'GUFFAW':type===5?'INTERFER':type===6?'ROAR2':type===7?'ROAR3':type===8?'RATTLE':'ROAR');
  }
  private bossShoot(x:number,y:number):boolean{
    if(this.paused||!this.boss||y<=40)return false;
    let hit=false;
    for(const a of [...this.miniAliens])if(a.shot(x,y,10)){this.deathEffect(a);this.miniAliens=this.miniAliens.filter(b=>b!==a);this.sound('EXPLOSION1');hit=true;break;}
    if(this.boss.shot(x,y,10)){this.sound('HIT');hit=true;if(this.boss.health<=0){this.killBoss();return true;}}
    for(const a of [...this.aliens]){
      const healing=a instanceof Psychosquid&&a.healing;
      const shot=a instanceof Gus||a instanceof Psychosquid?a.bossShot(x,y,10):a.shot(x,y,10);
      if(shot){hit=true;if(!healing)this.sound('HIT');if(a.health<=0){this.removeAlien(a);break;}}
    }
    for(const b of this.missiles)if(b.shot(x,y)){hit=true;if(b.removed)this.sound('EXPLODE');break;}
    this.clearMissiles();this.shots.push({x:x-40,y:y-40,age:0,hit});this.runtimeSound('zap','ZAP');return hit;
  }
  private tickFinalBattle(){
    this.tickCount++;if(this.messageTicks>0)this.messageTicks--;
    if(!this.boss&&!this.bossDefeated){
      if(--this.alienTimer===275){this.message='FINAL BOSS OF DOOM APPROACHING';this.messageTicks=274;this.sound('AWOOGA');}
      if(this.alienTimer<=0){
        this.boss=new Cyrax(this.rand(450)+20,this.rand(195)+105,this.rand(2)?1:-1,this.bossLosses);
        this.warp(this.boss);this.weaponLevel=10;this.sound('EVILLAFF');
      }
    }
    const r=(n:number)=>this.rand(n),battle=!!this.aliens.length;
    const damage=(a:Sylv,h:number)=>{if(a instanceof Psychosquid&&a.healing)return;a.health-=h;if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);};
    if(this.stinky){const c=this.stinky.tick(this.coins,battle,r);if(c){c.removed=true;this.money+=c.value;}}
    if(this.niko)this.niko.tick(r,()=>{const p=this.niko!;this.coins.push(this.createBoardCoin(p.x+1,p.y-2,'pearl'));},s=>this.sound(s));
    if(this.itchy)this.itchy.tick(this.aliens,r,a=>damage(a,a instanceof Ulysees?1:a instanceof Gus||a instanceof Destructor?.25:1));
    if(this.prego)this.prego.tick(r,()=>this.fish.length,(x,y)=>{this.fish.push(new Fish(x,y,r));this.sound(classicBirthSound(this,'prego'));},battle);
    if(this.zorf)this.zorf.tick(r,this.fish.some(f=>f.hunger<300),battle,(x,y,dir)=>{const p=new Food(x,y,20,3,1);p.vx=dir*3;this.food.push(p);});
    if(this.clyde){const c=this.clyde.tick(this.coins,r);if(c){c.removed=true;this.money+=c.value;}}
    if(this.vert)this.vert.tick(r,battle,(x,y)=>this.coins.push(this.createBoardCoin(x,y,'gold',20)));
    if(this.rufus)this.rufus.tick(this.aliens,r,a=>damage(a,a instanceof Ulysees?.5:a instanceof Destructor?.25:a instanceof Gus?.5:2));
    if(this.meryl)this.meryl.tick(r,battle,()=>this.sound('SING'));
    if(this.wadsworth)this.wadsworth.tick(r,battle||this.missiles.length>0,renewShelter(1,this.wadsworth.x,this.wadsworth.y,this.fish));
    if(this.seymour)this.seymour.tick(r);
    if(this.shrapnel)this.shrapnel.tick(r,battle,(x,y)=>this.coins.push(this.createBoardCoin(x,y,'bomb',20)));
    if(this.gumbo)this.gumbo.tick(r,this.aliens);
    if(this.blip)this.blip.tick(r,0,()=>{});
    if(this.rhubarb)this.rhubarb.tick(this.fish,battle,r);
    if(this.nimbus)this.nimbus.tick(this.coins,this.food,battle,false,r);
    if(this.amp)this.amp.tick(r,battle,()=>this.sound('EEL2'));
    if(this.gash)this.gash.tick(this.aliens,this.fish,r,a=>damage(a,a instanceof Ulysees?3:a instanceof Destructor||a instanceof Gus?.5:3),f=>{f.dead=true;this.chomp(f);this.sound('CHOMP');});
    for(const f of this.fish)if(!f.dead)this.updateFish(f);
    for(const f of this.food)if(!f.removed&&f.tick()==='potion-explosion')this.sound('EXPLODE');
    for(const c of this.coins)if(!c.removed)this.money+=c.tick(!!this.seymour);
    for(const d of this.deadFish){d.age++;d.y=Math.min(380,d.y+1);}
    this.syncBossPets();
    if(this.boss){
      this.boss.tickBoss(r,this.aliens.length===0,type=>this.bossReinforcement(type),()=>{
        const a=this.boss!;this.miniAliens.push(new MiniSylv(a.x+40,a.y+40,r(2)?1:-1,r));
      });
      for(const a of [...this.miniAliens,...this.aliens]){
        if(a instanceof Destructor){const n=this.missiles.length;a.tickWithMissiles(this.bossTargets(),this.missiles,r,m=>this.missiles.push(m));if(n!==this.missiles.length)this.sound(a instanceof Ulysees?'UNLEASH':'MISSLE');continue;}
        const victim=a instanceof Gus?a.tickWithFood(this.bossTargets(),this.food,s=>this.sound(s)):
          a instanceof Psychosquid?a.tick(this.bossTargets(),s=>{this.sound(s);this.messageTicks=0;}):a.tick(this.bossTargets());
        if(victim){victim.dead=true;this.chomp(victim);this.sound('CHOMP');}
        if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
      }
      for(const b of this.missiles){
        if(b.removed)continue;
        if(b instanceof EnergyBall&&b.reflected){
          const a=b.collideAlien([...this.aliens,this.boss]);
          if(a&&a.health<=0){if(a===this.boss){this.killBoss();break;}else this.removeAlien(a);}
          if(!b.removed){
            const p=this.bossPets.find(p=>!p.dead&&b.x+40>p.x+10&&b.x+40<p.x+70&&b.y+40>p.y+10&&b.y+40<p.y+70);
            if(p)p.dead=true;
          }
        }
        if(!b.removed)b.tick();
      }
    }
    this.removeDeadBossPets();this.clearMissiles();
    this.fish=this.fish.filter(f=>!f.dead);this.food=this.food.filter(f=>!f.removed);
    this.coins=this.coins.filter(c=>!c.removed);this.deadFish=this.deadFish.filter(d=>d.age<125);
    this.shots=this.shots.filter(s=>++s.age<10);
    if(!this.survivingPets.length&&!this.waiting){
      this.waiting='gameover';this.paused=true;this.emit({kind:'gameover'});
    }
  }
  money:number=RULES.startMoney;eggPieces=0;tickCount=0;
  guppyUnlocked=false;eggUnlocked=false;paused=false;won=false;
  foodQualityUnlocked=false;foodQuantityUnlocked=false;foodType=0;foodLimit=1;
  niko:Niko|null=null;oscars:Oscar[]=[];oscarUnlocked=false;weaponUnlocked=false;weaponLevel=2;
  stinky:Stinky|null=null;itchy:Itchy|null=null;prego:Prego|null=null;
  zorf:Zorf|null=null;clyde:Clyde|null=null;vert:Vert|null=null;
  rufus:Rufus|null=null;meryl:Meryl|null=null;
  wadsworth:Wadsworth|null=null;seymour:Seymour|null=null;shrapnel:Shrapnel|null=null;
  gumbo:Gumbo|null=null;blip:Blip|null=null;
  grubbers:Grubber[]=[];gekkos:Gekko[]=[];grubberUnlocked=false;gekkoUnlocked=false;
  rhubarb:Rhubarb|null=null;nimbus:Nimbus|null=null;
  amp:Amp|null=null;gash:Gash|null=null;angie:Angie|null=null;
  breeders:Breeder[]=[];ultras:Ultra[]=[];breederUnlocked=false;ultraUnlocked=false;
  get weaponPrice(){return this.slotPrice(10);}
  get livestock():Fish[]{return [...this.fish,...this.oscars,...this.pentas,...this.grubbers,...this.gekkos,...this.breeders,...this.ultras];}
  protectedGuppy(f:Fish){return !!this.activeWadsworth&&this.fish.includes(f)&&isShelterGuppy(f);}
  private captureDelay(f:Fish):number{
    return nativeStreams(this.random)?.protection?nativeCaptureDelay(f):f.nativeMissileProtection??0;
  }
  private setNativeBirthDelay(f:Fish,source:'breeder'|'prego'):void{
    const n=nativeStreams(this.random);
    if(n?.protection){f.nativeCanBeEatenDelay=nativeBirthDelay(false,source);}
    else if(n?.ground)f.nativeMissileProtection=source==='breeder'?150:40;
  }
  get alienTargets(){return this.livestock.filter(f=>!f.dead&&!this.protectedGuppy(f)&&(!nativeStreams(this.random)?.protection||this.captureDelay(f)<=0));}
  missiles:HomingMissile[]=[];nextInvader:Invader;
  pentas:Penta[]=[];potionUnlocked=false;pentaUnlocked=false;potionArmed=false;
  readonly config:AdventureConfig;
  readonly selectedPets:readonly Tank1PetId[];
  /** Sandbox boards are transient and must never enter the run codec. */
  get isSandbox():boolean{return false;}
  get beginner(){return !this.challenge&&!this.timeTrial&&!this.bonusAdventure&&this.tank===1&&this.level===1;}
  aliens:Sylv[]=[];alienTimer=1750;alienSpawnX=200;alienSpawnY=120;
  private alienSpawnX2=300;private alienSpawnY2=180;nextDouble=false;
  get alien():Sylv|null{return this.aliens[0]??null;}
  set alien(value:Sylv|null){this.aliens=value?[value]:[];}
  nativeVisibility?:NativeVisibilityState;
  nativeEconomy?:NativeEconomy;
  nativeEnd?:NativeBoardEnd;
  nativeBuyAt?:number;
  nativeMessage?:NativeMessage;
  nativeMenu?:NativeMenuSlot[];
  nativeDrawOrder?:NativeDrawOrder;
  nativeBoardClock?:NativeBoardClock;
  get nativeSoundTick(){return this.nativeBoardClock?.updateTick??this.tickCount;}
  get nativeBubbleOverlay(){return this.nativeBoardClock?this.nativeRuntime!.bubbles:undefined;}
  get nativeCrosshairDraw(){return this.nativeBoardClock?nativePreviewDraw(this.nativeInvasionWorld()):undefined;}
  nativeWarps?:NativeWarp[];
  nativeShadows?:NativeShadow[];
  nativeDeathCounts?:{guppy:number;oscar:number;ultra:number};
  nativeShotList?:NativeShot[];
  private nativeShotSchedule?:NativeTank4WidgetSchedule<object>;
  nativeAmpSoundAt?:{EEL1:number;EEL3:number};
  nativeOscarShots?:NativeOscarShot[];
  nativeGusShots?:NativeGusShot[];
  nativeDeadSwimmers?:NativeDeadSwimmer[];
  nativeSwimmerSoundAt?:{HIT:number;ROAR3:number};
  nativeGroundSoundAt?:{MISSLE:number;UNLEASH:number;EXPLOSION4:number;DIE:number};
  nativeBilFragments?:NativeBilFragment[];
  nativeGusSoundAt?:{EXPLODE:number;EXPLOSION1:number};
  nativeCoinEarned?:number;
  nativeInvasion?:NativeInvasionState;
  nativeCoinSoundAt?:{DIAMOND:number;PEARL:number;TREASURE:number;BUZZER:number};
  shots:{x:number;y:number;age:number;hit:boolean;nativeLaser?:boolean}[]=[];private warnings=0;
  private feedDelay=0;
  get eggPrice(){return this.slotPrice(11);}
  fish:Fish[]=[];food:Food[]=[];coins:Coin[]=[];deadFish:DeadFish[]=[];
  message='Welcome to the Insaniquarium!';messageTicks=185;
  private events:TankEvent[]=[];private shown=new Set<string>();
  private waiting:'loan'|'rescue'|'gameover'|'warning'|null=null;
  private hold:NativeHeldInput|null=null;
  private nativePointer?:NativePointerCapture<Tank1Model|Fish|Amp|Coin>;
  get nativeCaptureEnabled(){return !!nativeStreams(this.random)?.capture;}
  get nativeModalEnabled(){return !!nativeStreams(this.random)?.modal;}
  private nativeDrawHostAttached=false;
  get nativeHeldDrawEnabled(){return !!nativeStreams(this.random)?.heldDraw;}
  get nativeDynamicDrawEnabled(){return !!nativeStreams(this.random)?.dynamicDraw;}
  get nativeDrawTail(){return nativeDrawTail(this);}
  nativeSlotSettled(id:number):boolean{
    const s=this.nativeMenu?.find(s=>s.id===id);return !!s&&s.drawRank===undefined;
  }
  get nativeCrownOrderEnabled(){return !!nativeStreams(this.random)?.crownOrder;}
  nativeCrownInFront(f:Fish):boolean{
    return f.size===4&&(!this.nativeCrownOrderEnabled||!f.nativeCrownPending);
  }
  private nativeCrowned(f:Fish):void{
    if(this.nativeCrownOrderEnabled)f.nativeCrownPending=true;
    this.sound('CROWNED');
  }
  private sortNativeDrawOrder():void{
    sortNativeDrawTail(this);
    if(this.nativeCrownOrderEnabled){
      for(const f of this.fish)delete f.nativeCrownPending;
      // Native BringToFront(parent) synchronously invokes the Bilaterus
      // OrderInManagerChanged callback. This includes input-time sorts,
      // not just the next UpdateFrame's projected scheduler.
      this.restackBilWidgets();
    }
  }
  private nativeTargetAttached(f:Fish):boolean{
    // Reflected native energy balls retain their target pointer until
    // removal. Targetless Bilaterus fragments are a separate list.
    return !f.dead&&this.missiles.some(q=>!q.removed&&q.target===f);
  }
  nativeTargetPhase(f:Fish):number|undefined{return nativeTargetMarkerTimer(f,this.nativeTargetAttached(f));}
  private tickNativeTargetPhase(f:Fish):void{
    if(this.nativeHeldDrawEnabled&&!this.paused)advanceNativeTargetMarker(f,this.nativeTargetAttached(f));
  }
  get nativeHostDraw(){return this.nativeHeldDrawEnabled&&this.nativeDrawHostAttached===true;}
  bindNativeDrawHost(attached:boolean){this.nativeDrawHostAttached=attached&&this.nativeHeldDrawEnabled;}
  deliverNativeBoardDraw():void{
    if(this.nativeHostDraw)nativeInvasionDrawSideEffect(this.nativeInvasionWorld(),name=>this.sound(name));
  }
  deliverNativeBilHeadDraw(b:Bilaterus):void{
    if(this.nativeHostDraw&&b.nativeBilaterus)nativeBilDrawSideEffect(b);
  }
  get nativeHasCapturedReceiver(){return this.nativePointer?.captured!=null;}
  private nativePointerOrigin(ref:Tank1Model|Fish|Amp|Coin):[number,number]{
    return ref instanceof Coin?[ref.displayX,ref.displayY]:ref instanceof Fish||ref instanceof Amp?[Math.trunc(ref.x),Math.trunc(ref.y)]:[0,0];
  }
  private capturePointer(){
    return this.nativePointer??=new NativePointerCapture<Tank1Model|Fish|Amp|Coin>({
      hit:(x,y)=>this.nativeTankReceiver(x,y),
      local:(ref,x,y)=>{const [ox,oy]=this.nativePointerOrigin(ref);return [x-ox,y-oy];},
      enter:()=>{},leave:()=>{},move:()=>{},drag:()=>{},
      down:(ref,lx,ly,count)=>{
        const [ox,oy]=this.nativePointerOrigin(ref),x=ox+lx,y=oy+ly;
        if(count>=0)this.hold??={x:this.nativePointer!.x,y:this.nativePointer!.y,since:this.tickCount};
        if(ref instanceof Coin){this.nativeInputCoin(ref,x,y,count);return;}
        if(ref instanceof Amp){
          if(count<0){this.nativeInputWorld().right(x,y);return;}
          // A captured button-down bypasses geometry, as in HandleMouseDown.
          if(ref.ready&&this.nativeClickAmp(ref,Math.trunc(ref.x),Math.trunc(ref.y)))return;
          nativeBoardMouseDown(this.nativeInputWorld(),x,y,count);return;
        }
        if(ref instanceof Fish){nativeFishMouseDown(this.nativeInputWorld(),x,y,ref.x,ref.y,count);return;}
        nativeBoardMouseDown(this.nativeInputWorld(),x,y,count);
      },
      // FishTypePet inherits Fish::MouseUp. Coin inherits the inert base
      // release, so its forwarded Board latch is cleared by physical-left
      // testing on the next active Board update instead.
      up:ref=>{if(!(ref instanceof Coin))this.hold=null;}
    });
  }
  cancelPointer():void{this.nativePointer?.cancel();this.hold=null;}
  private refreshNativePointer(){this.nativePointer?.rehup();}
  syncPhysicalPointer(actual:number,x:number,y:number):void{
    if(!this.nativeCaptureEnabled||!this.nativePointer)return;
    this.nativePointer.actual=actual;this.nativePointer.x=Math.trunc(x);this.nativePointer.y=Math.trunc(y);
  }

  nativeInput?:NativeInputState;
  private nativeCoinForwarding=false;
  private nativeRuntime?:NativeRuntimeState;
  private nativePunchAt?:number;
  constructor(private readonly random:Random=Math.random,readonly level:AdventureLevel=1,pets?:readonly number[],readonly tank:TankId=1,readonly bossLosses=0,readonly bonusAdventure=false,unlockedPets?:readonly number[],limit=3,readonly mode:'adventure'|'time-trial'|'challenge'='adventure'){
    if((this.timeTrial||this.challenge)&&(tank===5||level!==5))throw Error('Time Trial requires tanks 1-4, level 5 rules');
    this.config=adventureConfig(tank,level);
    if(this.challenge)this.challengePrices=Array.from({length:12},(_,id)=>this.baseSlotPrice(id));
    this.nextInvader=this.config.invader;
    const unlocked=unlockedPets??Array.from({length:(tank-1)*5+level-1},(_,i)=>i);this.unlockedPets=[...unlocked];
    this.selectedPets=tank===5?Array.from({length:18},(_,i)=>i as Tank1PetId):validatePetSelection(unlocked,pets??defaultPets(level),limit);
    const native=nativeStreams(this.random);
    if(native){
      if(tank!==4||![3,4].includes(level)||mode!=='adventure'||bonusAdventure||
          this.selectedPets.some(id=>!nativeTank4SupportsPet(native,id)))throw Error('Native RNG experiment supports only ordinary Adventure 4-3/4-4 and its explicit pet subset');
      const start=nativeTank4Prelude(native,this.selectedPets);
       if(native.runtime)this.nativeRuntime=createNativeRuntime(start.bubbles);
       if(native.boardClock)this.nativeBoardClock=initialNativeBoardClock(start.lighting);
       if(native.boardUI){this.nativeMessage=initialNativeMessage();this.nativeMenu=[];this.nativeBuyAt=-1000;}
       if(native.dynamicDraw)this.nativeDrawOrder={drawRank:0};
       if(native.settlement)this.nativeEconomy=initialNativeEconomy(this.money);
       if(native.visibility)this.nativeVisibility=initialNativeVisibility();
       if(native.input)this.nativeInput=initialNativeInput();
       if(native.pets)this.nativePunchAt=-1000;
       if(native.warp)this.nativeWarps=[];
       if(native.deadfish){this.nativeShadows=[];this.nativeDeathCounts={guppy:0,oscar:0,ultra:0};}
       if(native.shotQueue){this.nativeShotList=[];this.nativeAmpSoundAt={EEL1:-1000,EEL3:-1000};}
       if(native.oscars&&!native.shotQueue)this.nativeOscarShots=[];
       if(native.bilaterus)this.nativeBilFragments=[];
       if(native.ground)this.nativeGroundSoundAt={MISSLE:-1000,UNLEASH:-1000,EXPLOSION4:-1000,DIE:-1000};
       if(native.swimmers){this.nativeDeadSwimmers=[];this.nativeSwimmerSoundAt={HIT:-1000,ROAR3:-1000};}
       if(native.gus){if(!native.shotQueue)this.nativeGusShots=[];this.nativeGusSoundAt={EXPLODE:-1000,EXPLOSION1:-1000};}
       if(native.invasion)this.nativeInvasion={waves:0,flash:0,jokeShown:false,awoogaAt:-1000,sonarAt:-1000,rattleAt:-1000};
       if(native.coins){this.nativeCoinEarned=0;this.nativeCoinSoundAt={DIAMOND:-1000,PEARL:-1000,TREASURE:-1000,BUZZER:-1000};}
      for(const p of start.pets){
        const pet=p.id===3?this.prego=new Prego(p.x,p.y):p.id===4?this.zorf=new Zorf(p.x,p.y):
          p.id===13?this.blip=new Blip(p.x,p.y):p.id===16?this.amp=new Amp(p.x,p.y):
          p.id===20?this.brinkley=new Brinkley(p.x,p.y):this.gash=new Gash(p.x,p.y);
        // Old modes map only the fields used by SwimmingPet. The explicit
        // pet experiment also restores native movement state and timers.
        pet.speedMod=p.speedMod;pet.prev=p.prev;pet.vx=p.vx;pet.vy=-.5;
        if(native.pets)pet.nativeMotion=initialPetMotion(p.x,p.y,p.state);
        if(this.nativeShadows)this.makeNativeShadow(pet,p.id===16?2:p.id===20?1:0,p.shadowY);
      }
      const f=new Breeder(start.x,start.y,n=>this.rand(n));f.foodAte=2;this.breeders.push(f);
       if(this.nativeVisibility){f.nativeMouseVisible=true;this.nativeVisibility.dirty=true;if(this.amp){this.amp.nativeMouseVisible=false;this.amp.nativeDoFinger=false;}}
      this.makeNativeShadow(f,0);
      this.alienTimer=this.config.firstInvasion;
      this.message='';this.messageTicks=this.nativeMessage?185:0;
      return;
    }
    if(this.selectedPets.includes(0))this.stinky=new Stinky(this.rand(520)+20);
    if(this.selectedPets.includes(1))this.niko=new Niko(tank);
    if(this.selectedPets.includes(2))this.itchy=new Itchy(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(3))this.prego=new Prego(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(4))this.zorf=new Zorf(this.rand(520)+20,this.rand(150)+105);
    if(this.selectedPets.includes(5))this.clyde=new Clyde(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(6))this.vert=new Vert(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(7))this.rufus=new Rufus(this.rand(520)+20);
    if(this.selectedPets.includes(8))this.meryl=new Meryl(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(9))this.wadsworth=new Wadsworth(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(10))this.seymour=new Seymour(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(11))this.shrapnel=new Shrapnel(this.rand(520)+20,this.rand(265)+105,633+this.rand(20));
    if(this.selectedPets.includes(12))this.gumbo=new Gumbo(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(13))this.blip=new Blip(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(14))this.rhubarb=new Rhubarb(this.rand(520)+20);
    if(this.selectedPets.includes(15))this.nimbus=new Nimbus(this.rand(520)+20,320);
    if(this.selectedPets.includes(16))this.amp=new Amp(this.rand(440)+20,this.rand(265)+105);
    if(this.selectedPets.includes(17))this.gash=new Gash(this.rand(520)+20,this.rand(265)+105);
    if(this.selectedPets.includes(18))this.angie=new Angie(this.rand(520)+20,this.rand(265)+105);
    for(let i=19;i<24;i++)if(this.selectedPets.includes(i as Tank1PetId)){
      const key=PET_KEYS[i];Object.assign(this,{[key]:this.makePet(i,this.rand(520)+20,this.rand(265)+105)});
    }
    if(tank===3&&level===5)this.nextInvader=this.rand(2)?'psychosquid':'ulysees';
    if(tank===2&&level===5||tank===3&&level===2)this.nextInvader=this.rand(2)?'gus':'destructor';
    this.alienTimer=this.config.firstInvasion;
    if(tank===5){for(let i=0;i<BOSS_PETS.length;i++){const p=this[BOSS_PETS[i]]!;this.bossPets.push(new BossPetTarget(i,p.x+(i===16?40:0),p.y));}}
    else if(tank===4){
      const f=new Breeder(this.rand(520)+20,this.rand(265)+105,n=>this.rand(n));f.foodAte=2;this.breeders.push(f);
    }else for(let i=0;i<2;i++){const f=this.spawn(false);f.foodAte=2;}
    if(this.bonusAdventure&&tank===1&&level===1)this.message='Welcome to the Bonus Adventure!';
    if(tank===1&&level===2)this.message='Welcome to the next level!';
    if(tank>=2||level>=3){this.message='';this.messageTicks=0;}
    if(this.timeTrial||this.challenge){this.message=this.challenge?'Welcome to Challenge mode!':'Welcome to Time Trial mode!';this.messageTicks=150;}

  }
  protected rand(n:number):number{return boundedRandom(this.random,n);}
  private globalRand(n:number):number{return nativeStreams(this.random)?.global.pick(n,'model.globalRand')??this.rand(n);}
  private createOrdinaryGuppy(x:number,y:number):Fish{
    const streams=nativeStreams(this.random);
    if(!streams?.guppies)return new Fish(x,y,n=>this.globalRand(n));
    // Native constructor receives integer coordinates. Fish::Init leaves
    // positive-branch mVX unassigned; use the existing zero-storage assumption.
    const f=new Fish(Math.trunc(x),Math.trunc(y),()=>0,true);
    Object.assign(f,nativeGuppyInitialFields((n,site)=>streams.global.pick(n,site)));
    if(this.nativeVisibility){f.nativeMouseVisible=nativeInitialFishVisible(false,!!this.aliens.length);this.markNativeVisibilityDirty();}
    return f;
  }
  private spawnOrdinaryGuppy(x:number,y:number):Fish{
    const f=this.createOrdinaryGuppy(x,y);
    if(nativeStreams(this.random))this.makeNativeShadow(f,0);
    this.sortNativeDrawOrder();return f;
  }
  private emit(e:TankEvent){this.events.push(e);}
  drainEvents():TankEvent[]{return this.events.splice(0);}
  sound(name:string){this.emit({kind:'sound',name});}
  private runtimeSound(kind:'slurp'|'chomp'|'points'|'splash'|'zap',fallback:string){
    if(!this.nativeRuntime){this.sound(fallback);return;}
    for(const name of nativeSound(this.nativeRuntime,nativeStreams(this.random)!,this.nativeSoundTick,kind))this.sound(name);
  }
  private createBoardCoin(x:number,y:number,kind:CoinKind,bottomLimit=150):Coin{
    this.markNativeVisibilityDirty();this.sortNativeDrawOrder();
    if(nativeStreams(this.random)?.coins&&supportsNativeCoin(kind)){
      const n=initialNativeCoin(x,y),c=new Coin(n.ix,n.iy,kind,20);
      c.nativeMotion=n;return c;
    }
    return new Coin(x,y,kind,bottomLimit);
  }
  private economySample(name:'DIAMOND'|'PEARL'|'TREASURE'|'BUZZER'){
    const at=this.nativeCoinSoundAt;
    if(at){if(this.nativeSoundTick-at[name]<3)return;at[name]=this.nativeSoundTick;}
    this.sound(name);
  }
  private runtimeCoinSound(kind:CoinKind){
    const name=kind==='bonus-shell4'&&nativeStreams(this.random)?.coins?'TREASURE':classicCoinPickupSound(kind);
    if(name==='POINTS')this.runtimeSound('points',name);
    else if(name==='DIAMOND'||name==='PEARL'||name==='TREASURE')this.economySample(name);
    else this.sound(name);
  }
  private nativeMessageWorld(){const self=this;return {nativeMessage:this.nativeMessage!,get message(){return self.message;},set message(v){self.message=v;},get messageTicks(){return self.messageTicks;},set messageTicks(v){self.messageTicks=v;}};}
  private showBoardMessage(text:string,blink:boolean,id=-1){
    if(showNativeMessage(this.nativeMessageWorld(),text,blink,id))this.emit({kind:'message',text});
  }
  private unlockBoardSlot(id:NativeMenuId){
    if(this.nativeMenu){
      const old=this.nativeMenu.find(s=>s.id===id),slot=unlockNativeMenuSlot(this.nativeMenu,id);
      if(!old&&slot)appendNativeDrawTail(this,slot,false);
    }
  }
  private boardBuySample(){
    if(this.nativeBuyAt===undefined){this.sound('BUY');return;}
    if(this.nativeSoundTick-this.nativeBuyAt>=3){this.nativeBuyAt=this.nativeSoundTick;this.sound('BUY');}
  }
  private refreshBoardSlot(id:NativeMenuId){
    if(this.nativeMenu)configureNativeMenuSlot(this.nativeMenu.find(s=>s.id===id));
  }
  say(text:string,onceKey?:string,force=false){
    if(onceKey&&this.shown.has(onceKey))return;
    if(onceKey)this.shown.add(onceKey);
    if(!force&&this.messageTicks>0)return;
    this.message=text;this.messageTicks=185;this.emit({kind:'message',text});
  }
  protected spawn(bought:boolean):Fish{
    const native=nativeStreams(this.random);
    const [x,y]=native?nativePair(native,520,20,265,105):[this.rand(520)+20,this.rand(265)+105];
    const f=this.createOrdinaryGuppy(x,y);
    if(bought){f.vy=this.rand(5)+18;f.y=30;f.bought=this.rand(10)+45;}
    if(native)this.makeNativeShadow(f,0);this.fish.push(f);this.sortNativeDrawOrder();return f;
  }
  get pendingMoney(){return this.coins.reduce((sum,c)=>sum+(c.collected&&!c.removed?c.value:0),0);}
  private nativeEconomyWorld(){
    const self=this;
    return {get money(){return self.money;},set money(v:number){self.money=v;},get pendingMoney(){return self.pendingMoney;},
      get earned(){return self.nativeCoinEarned!;},set earned(v:number){self.nativeCoinEarned=v;},
      economy:this.nativeEconomy!,buzzer:()=>this.economySample('BUZZER')};
  }
  private markNativeMeal(){if(this.nativeEconomy)this.nativeEconomy.saveEligible=true;}
  private finishNativeSettlement(reason:NativeBoardEnd['reason']){
    if(!this.nativeEnd)this.nativeEnd=settleNativeBoard(this.nativeEconomyWorld(),reason,this.tickCount);
  }
  protected buy(price:number):boolean{
    if(this.nativeEconomy)return nativeBoardBuy(this.nativeEconomyWorld(),price,true);
    if(this.money+this.pendingMoney<price){
      this.economySample('BUZZER');
      if(this.beginner&&this.money===0&&!this.waiting){
        this.waiting='loan';this.paused=true;this.hold=null;this.emit({kind:'loan'});
      }
      return false;
    }
    this.money-=price;return true;
  }
  buyBreeder():boolean{
    if(this.paused||this.won||!this.breederUnlocked||!this.buy(this.slotPrice(1)))return false;
    const native=nativeStreams(this.random);
    const [x,y]=native?nativePair(native,520,20,265,105):[this.rand(520)+20,this.rand(265)+105];
    const f=new Breeder(x,y,n=>this.rand(n));
    if(this.nativeVisibility){f.nativeMouseVisible=nativeInitialFishVisible(true,!!this.aliens.length);this.markNativeVisibilityDirty();}
    f.y=30;f.vy=this.rand(5)+18;f.bought=45+this.rand(10);if(native)this.makeNativeShadow(f,0);this.breeders.push(f);this.sortNativeDrawOrder();
    if(!this.nativeRuntime){this.sound('GROW');this.sound('SPLASH');}return true;
  }
  private createNativeUltra(x:number,y:number):Ultra{
    const streams=nativeStreams(this.random)!;
    const f=new Ultra(Math.trunc(x),Math.trunc(y),()=>0,true);
    Object.assign(f,nativeUltraInitialFields((n,site)=>streams.global.pick(n,site),(n,site)=>streams.seed.pick(n,site)));
    this.markNativeVisibilityDirty();return f;
  }
  buyUltra():boolean{
    if(this.paused||this.won||!this.ultraUnlocked||!this.buy(this.slotPrice(9)))return false;
    const streams=nativeStreams(this.random);
    const f=streams?.ultras?this.createNativeUltra(...nativePair(streams,520,20,265,105)):new Ultra(this.rand(460)+20,this.rand(235)+75,n=>this.rand(n));
    f.y=40;f.vy=25+this.rand(5);f.bought=45+this.rand(10);this.ultras.push(f);
    if(streams?.ultras)this.makeNativeShadow(f,2); // SPLASHBIG has no RNG selection.
    this.sortNativeDrawOrder();
    this.weaponUnlocked=true;this.eggUnlocked=true;this.unlockBoardSlot(10);this.unlockBoardSlot(11);this.sound('GROW');this.sound('SPLASHBIG');return true;
  }
  buyGuppy():boolean{
    if(this.paused||this.won||!this.guppyUnlocked)return false;
    if(!this.buy(this.slotPrice(0))){this.say("You can't afford new fish yet! Collect more money!",'poor-fish');return false;}
    this.spawn(true);this.sound('GROW');this.runtimeSound('splash','SPLASH');return true;
  }
  buyEgg():boolean{
    if(this.timeTrial)return !this.paused&&!this.won&&this.buyTrialPet();
    if(this.paused||this.won||!this.eggUnlocked||this.tank===5&&!this.bossDefeated||!this.buy(this.eggPrice))return false;
    this.eggPieces++;this.refreshBoardSlot(11);this.boardBuySample();
    if(this.challenge)this.resetChallengePrices();
    if(!this.nativeMessage&&this.eggPieces===1)this.say('Collect 2 more egg pieces to finish level!','first-egg',true);
    if(this.eggPieces===RULES.eggPieces){if(this.nativeEconomy)this.finishNativeSettlement('won');else if(nativeStreams(this.random)?.coins)this.money=clamp(this.money+this.pendingMoney,0,9999999);if(this.challenge){this.money=clamp(this.money+this.pendingMoney,0,9999999);for(const c of this.coins)if(c.collected)c.removed=true;}this.won=true;this.paused=true;this.hold=null;this.emit({kind:'won'});}
    return true;
  }
  buyFoodQuality():boolean{
    if(this.paused||this.won||!this.foodQualityUnlocked||this.foodType>=2||!this.buy(this.slotPrice(2)))return false;
    this.foodType++;this.refreshBoardSlot(2);if(this.tank===1&&this.level===2){this.foodQuantityUnlocked=true;this.eggUnlocked=true;}this.boardBuySample();return true;
  }
  buyFoodQuantity():boolean{
    if(this.paused||this.won||!this.foodQuantityUnlocked||this.foodLimit>=9||!this.buy(this.slotPrice(3)))return false;
    this.foodLimit++;this.refreshBoardSlot(3);this.boardBuySample();return true;
  }
  private createNativeOscar(x:number,y:number):Oscar{
    const streams=nativeStreams(this.random)!;
    const f=new Oscar(Math.trunc(x),Math.trunc(y),()=>0,true);
    Object.assign(f,nativeOscarInitialFields((n,site)=>streams.global.pick(n,site),(n,site)=>streams.seed.pick(n,site)));
    this.markNativeVisibilityDirty();return f;
  }
  buyOscar():boolean{
    if(this.paused||this.won||!this.oscarUnlocked||!this.buy(this.slotPrice(4)))return false;
    const streams=nativeStreams(this.random);
    const f=streams?.oscars?this.createNativeOscar(...nativePair(streams,520,20,265,105)):new Oscar(this.rand(520)+20,this.rand(265)+105,n=>this.rand(n));
    f.vy=this.rand(5)+23;f.y=40;f.bought=this.rand(10)+45;this.oscars.push(f);
    if(streams?.oscars)this.makeNativeShadow(f,0);
    this.sortNativeDrawOrder();
    if(this.tank!==4||this.level>1)this.weaponUnlocked=true;
    if(this.tank===4&&this.level>1){this.ultraUnlocked=true;this.unlockBoardSlot(9);this.unlockBoardSlot(10);}
    this.eggUnlocked=true;this.unlockBoardSlot(11);this.sound('GROW');this.runtimeSound('splash','SPLASH');return true;
  }

  buyPotion():boolean{
    if(this.paused||this.won||!this.potionUnlocked||this.potionArmed||!this.buy(this.slotPrice(5)))return false;
    this.potionArmed=true;this.sound('BUY');
    this.say('Click on tank to drop star potion!','potion',true);return true;
  }
  buyPenta():boolean{
    if(this.paused||this.won||!this.pentaUnlocked||!this.buy(this.slotPrice(6)))return false;
    this.pentas.push(new Penta(this.rand(520)+20,n=>this.rand(n)));
    this.weaponUnlocked=true;this.eggUnlocked=true;this.sound('GROW');this.sound('SPLASH');return true;
  }

  buyGrubber():boolean{
    if(this.paused||this.won||!this.grubberUnlocked||!this.buy(this.slotPrice(7)))return false;
    this.grubbers.push(new Grubber(this.rand(520)+20,n=>this.rand(n)));
    if(this.level===1)this.eggUnlocked=true;else this.gekkoUnlocked=true;
    this.sound('GROW');this.sound('SPLASH');return true;
  }
  buyGekko():boolean{
    if(this.paused||this.won||!this.gekkoUnlocked||!this.buy(this.slotPrice(8)))return false;
    const f=new Gekko(this.rand(520)+20,this.rand(265)+105,n=>this.rand(n));
    f.y=40;f.vy=this.rand(5)+23;f.bought=45+this.rand(10);this.gekkos.push(f);
    this.weaponUnlocked=true;this.eggUnlocked=true;this.sound('GROW');this.sound('SPLASH');return true;
  }
  buyWeapon():boolean{
    if(this.paused||this.won||!this.weaponUnlocked||this.weaponLevel>=12||!this.buy(this.weaponPrice))return false;
    this.weaponLevel++;this.refreshBoardSlot(10);if(this.nativeMessage&&this.weaponLevel===12)this.showBoardMessage('Hold down mouse button for Rapid Fire!',false);this.boardBuySample();return true;
  }
  acceptWarning():void{if(this.waiting==='warning'){this.waiting=null;this.paused=false;}}
  private clearCombatInput():void{if(this.nativeInput&&this.hold){this.hold.feed=false;this.hold.laser=false;}else this.hold=null;}
  private nativeInputWorld(tick=this.tickCount):NativeInputWorld{
    const ordinary=():InputTarget[]=>this.aliens.filter(a=>!(a instanceof Bilaterus)).map(a=>({
      ix:a.worldX??Math.trunc(a.x),iy:a.worldY??Math.trunc(a.y),width:160,height:160,gus:a instanceof Gus,
      shot:(x,y)=>{
        if(a instanceof Destructor&&a.nativeGround){const r=this.shootNativeBoardGround(a,x,y);return {accepted:r.accepted,stop:r.killed};}
        // Gus can be hit by a held laser or a later ordinary-Alien slot.
        // It shares the ordinary non-psycho Alien::Shot damage branch.
        if(a.nativeSwimmer||a instanceof Gus&&a.nativeGus){const r=this.shootNativeBoardSwimmer(a,x,y);return {accepted:r.accepted,stop:r.killed};}
        const accepted=a.shot(x,y,this.weaponLevel),stop=accepted&&a.health<=0;
        if(stop)this.removeAlien(a);return {accepted,stop};
      }
    }));
    const bilaterus=():InputTarget[]=>this.aliens.filter((a):a is Bilaterus=>a instanceof Bilaterus).map(a=>({
      ix:a.active.native?.ix??Math.trunc(a.active.x),iy:a.active.native?.iy??Math.trunc(a.active.y),width:80,height:80,
      shot:(x,y)=>{const accepted=this.shootNativeBoardBilaterus(a,x,y);return {accepted,stop:accepted};}
    }));
    const missiles=():InputTarget[]=>this.missiles.filter(m=>!m.removed).map(m=>({
      ix:m.nativeMissile?.ix??Math.trunc(m.x),iy:m.nativeMissile?.iy??Math.trunc(m.y),width:80,height:80,
      shot:(x,y)=>{const accepted=shootNativeMissile(m,x,y,(x,y,t)=>this.nativeGusShot(x,y,t),()=>this.removeNativeMissile(m));return {accepted,stop:accepted};}
    }));
    return {state:this.nativeInput!,tick,foodLimit:this.foodLimit,weapon:this.weaponLevel,
      getDelay:()=>this.feedDelay,setDelay:n=>{this.feedDelay=n;},ordinary,bilaterus,missiles,
      buyFood:buzzer=>{if(this.nativeEconomy)return nativeBoardBuy(this.nativeEconomyWorld(),RULES.foodPrice,buzzer);if(this.money+this.pendingMoney<RULES.foodPrice){if(buzzer)this.economySample('BUZZER');return false;}this.money-=RULES.foodPrice;return true;},
      potion:()=>this.potionArmed,drop:(x,y,d)=>this.nativeInputDrop(x,y,d),
      laser:(x,y,hit)=>{if(this.nativeShotList)this.spawnUnifiedShot(x,y,0,true);else this.shots.push({x,y,age:0,hit,nativeLaser:true});},zap:()=>this.runtimeSound('zap','ZAP'),
      arm:kind=>{if(this.hold)this.hold[kind]=true;},right:()=>this.sound('TAPGLASS')
    };
  }
  private nativeInputDrop(x:number,y:number,delay:number,tick=this.nativeSoundTick):boolean{
    const live=this.food.filter(f=>!f.removed&&!f.snot);
    if(live.length>=this.foodLimit){
      if(this.nativeEconomy)nativeBoardCapacityRefund(this.nativeEconomyWorld(),this.potionArmed,!!this.aliens.length,RULES.foodPrice);
      else if(!this.potionArmed&&!this.aliens.length)this.money=Math.min(9999999,this.money+RULES.foodPrice);
      return false;
    }
    const potion=this.potionArmed;
    const f=new Food(x,y,delay,this.rand(2)+3,potion?3:this.foodType);
    if(potion)this.potionArmed=false;
    else if(tick-this.nativeInput!.dropSoundAt>=3){this.nativeInput!.dropSoundAt=tick;this.sound('DROPFOOD');}
    this.food.push(f);this.markNativeVisibilityDirty();this.sortNativeDrawOrder();
    return true;
  }
  private markNativeVisibilityDirty(){if(this.nativeVisibility)this.nativeVisibility.dirty=true;}
  private setNativeVisibility(enabled:boolean){
    if(this.nativeVisibility)nativeSetVisibility(this.nativeVisibility,enabled,this.fish,this.breeders,this.amp);
  }
  private refreshNativeVisibility(){
    if(this.nativeVisibility)nativeRefreshVisibility(this.nativeVisibility,this.fish,this.breeders,this.amp);
  }
  // UI projection only: reuse the exact ordinary receiver lookup.
  nativeHasForegroundReceiver(x:number,y:number):boolean{
    if(!this.nativeModalEnabled)return false;
    const hit=this.nativeTankReceiver(Math.trunc(x),Math.trunc(y));
    return !!hit&&hit.ref!==this;
  }
  private nativeTankReceiver(x:number,y:number){
    // Filter the source sorted sibling projection to the ordinary Tank4
    // widgets that can receive mouse input. Alien/missile/effect widgets
    // are invisible to the mouse, not absent from combat hit testing.
    const q:NativeReceiver<Tank1Model|Fish|Amp|Coin>[]=[{ref:this,kind:'board',x:0,y:0,width:640,height:480,mouseVisible:true}];
    const fish=(f:Fish,kind:'fish'|'breeder')=>q.push({ref:f,kind,x:f.x,y:f.y,width:80,height:80,mouseVisible:!f.dead&&f.nativeMouseVisible===true});
    for(const f of this.fish)fish(f,'fish');
    for(const f of this.breeders)fish(f,'breeder');
    for(const f of this.fish)if(this.nativeCrownInFront(f))fish(f,'fish');
    if(this.amp){const a=this.amp;q.push({ref:a,kind:'amp',x:a.x,y:a.y,width:160,height:55,mouseVisible:a.nativeMouseVisible===true});}
    for(const c of this.coins)q.push({ref:c,kind:'coin',x:c.displayX,y:c.displayY,width:72,height:72,mouseVisible:!c.removed&&!c.collected});
    return nativeReceiverAt(q,x,y);
  }
  private nativeFishReceiver(x:number,y:number):Fish|undefined{
    return [...this.fish.filter(f=>this.nativeCrownInFront(f)).reverse(),...this.breeders.slice().reverse(),...this.fish.slice().reverse()].find(f=>!f.dead&&(!this.nativeVisibility||f.nativeMouseVisible===true)&&classicFishHit(x,y,f));
  }
  private nativeInputFood(x:number,y:number,auto=false):boolean{
    if(this.paused||this.won)return false;
    x=Math.trunc(x);y=Math.trunc(y);
    const w=this.nativeInputWorld();
    if(auto){
      // Explicit public auto-feed helper, not a synthetic pointer latch.
      if(w.ordinary().length||w.bilaterus().length||w.missiles().length||x<31||x>586||y<61||y>399||!w.buyFood(false))return false;
      return w.drop(x-10,y-10,20);
    }
    const first=w.ordinary()[0];
    if(w.bilaterus().length||w.missiles().length||first){
      if(!first?.gus)return false;
      return nativeBoardMouseDown(w,x,y).dropped;
    }
    const f=this.nativeFishReceiver(x,y);
    return f?nativeFishMouseDown(w,x,y,f.x,f.y):nativeBoardMouseDown(w,x,y).dropped;
  }
  private nativeInputCoin(coin:Coin,x:number,y:number,count=1):void{
    // Coin::MouseDown checks negative clicks before pickup/guard checks.
    if(count<0){this.nativeInputWorld().right(x,y);return;}
    if(coin.removed||coin.collected)return;
    const ix=coin.nativeMotion?.ix??Math.trunc(coin.x),iy=coin.nativeMotion?.iy??Math.trunc(coin.y);
    if(!this.nativeCoinForwarding&&nativeCoinOverlaps(this.nativeInputWorld(),x,y)){
      this.nativeCoinForwarding=true;
      try{nativeBoardMouseDown(this.nativeInputWorld(),x-ix,y-iy);}finally{this.nativeCoinForwarding=false;}
    }
    this.collectPointerCoin(coin);
  }
  private nativeInputPointerDown(x:number,y:number):void{
    x=Math.trunc(x);y=Math.trunc(y);
    this.hold={x,y,since:this.tickCount};
    if(this.nativeVisibility){
      const h=this.nativeTankReceiver(x,y);
      if(!h)return;
      if(h.kind==='coin'){this.nativeInputCoin(h.ref as Coin,x,y);return;}
      if(h.kind==='amp'){if(this.nativeClickAmp(h.ref as Amp,x,y))return;nativeBoardMouseDown(this.nativeInputWorld(),x,y);return;}
      if(h.kind==='fish'||h.kind==='breeder'){const f=h.ref as Fish;nativeFishMouseDown(this.nativeInputWorld(),x,y,f.x,f.y);return;}
      nativeBoardMouseDown(this.nativeInputWorld(),x,y);return;
    }
    const coins=[...this.coins].reverse();
    const front=coins.find(c=>c.kind==='pearl'&&c.hit(x,y))??coins.find(c=>c.kind!=='larva'&&c.kind!=='pearl'&&c.hit(x,y));
    if(front){this.nativeInputCoin(front,x,y);return;}
    const battle=this.aliens.length>0||this.missiles.some(m=>!m.removed);
    if(!battle)for(const p of this.petCopies('amp'))if(this.nativeShotList?this.nativeClickAmp(p,x,y):p.click(x,y,name=>this.sound(name),()=>this.dischargeAmp(p)))return;
    const f=this.food.find(f=>f.snot&&!f.pickedUp&&!f.removed&&x>=Math.trunc(f.x)&&x<Math.trunc(f.x)+40&&y>=Math.trunc(f.y)&&y<Math.trunc(f.y)+40);
    if(f){f.pickedUp=true;this.runtimeSound('points','POINTS');return;}
    const larva=coins.find(c=>c.kind==='larva'&&c.hit(x,y));
    if(larva){this.collectPointerCoin(larva);return;}
    if(!battle){
      const fish=this.nativeFishReceiver(x,y);
      if(fish){nativeFishMouseDown(this.nativeInputWorld(),x,y,fish.x,fish.y);return;}
    }
    nativeBoardMouseDown(this.nativeInputWorld(),x,y);
  }
  dropFood(x:number,y:number,auto=false):boolean{
    if(this.nativeInput)return this.nativeInputFood(x,y,auto);
    if(this.tank===5)return false;
    const gus=this.alien instanceof Gus;
    x=Math.trunc(x);y=Math.trunc(y);
    if(this.paused||this.won||(this.alien&&!gus)||(!gus&&(this.missiles.length>0||this.feedDelay>0)))return false;
    // A click is dispatched to the frontmost visible ordinary swimmer.
    // Board::SortGameObjects moves crowned guppies ahead of breeders.
    const hit=auto||gus?undefined:[...this.fish.filter(f=>f.size===4).reverse(),...this.breeders.slice().reverse(),...this.fish.slice().reverse()].find(f=>!f.dead&&classicFishHit(x,y,f));
    const placement=classicFoodPlacement(x,y,hit);
    if(!placement.allowed||(gus&&y>=380))return false;
    const potion=this.potionArmed&&!auto;
    const free=gus||this.potionArmed;
    if(!free&&!this.buy(RULES.foodPrice))return false;
    if(this.food.filter(f=>!f.removed&&!f.snot).length>=this.foodLimit){
      if(!free)this.money+=RULES.foodPrice;
      this.say(this.beginner?'You can only drop 1 food pellet at a time for now':'Upgrade Food Quantity to drop more food at once!','food-limit');return false;
    }
    const delay=gus&&x>this.alien!.x&&x<this.alien!.x+160&&y>this.alien!.y&&y<this.alien!.y+160?20:
      auto?20:placement.delay;
    this.food.push(new Food(placement.x,placement.y,delay,this.rand(2)+3,potion?3:this.foodType));
    if(potion)this.potionArmed=false;else this.sound('DROPFOOD');return true;
  }
  pointerDown(x:number,y:number,count=1,hostLocal?:readonly [number,number]):void{
    if(this.paused||this.won)return;
    if(this.nativeCaptureEnabled){const p=this.capturePointer();p.down(x,y,count,hostLocal);if(this.hold){this.hold.x=p.x;this.hold.y=p.y;}return;}
    if(this.nativeInput){this.nativeInputPointerDown(x,y);return;}
    if(this.tank===5&&this.boss){this.bossShoot(x,y);return;}
    // Board::SortGameObjects puts real coins above fish-type pets.
    // Larvae are represented by Coin here but belong to the lower larva layer.
    const coins=[...this.coins].reverse();
    const front=coins.find(c=>c.kind==='pearl'&&c.hit(x,y))??coins.find(c=>c.kind!=='larva'&&c.kind!=='pearl'&&c.hit(x,y));
    if(front){this.collectPointerCoin(front);return;}
    if(this.tank!==5){
      for(const p of this.petCopies('amp'))if(p.click(x,y,name=>this.sound(name),()=>this.dischargeAmp(p)))return;
      for(const p of this.petCopies('walter'))if(p.click(x,y)){this.sound('SFX');return;}
      const f=this.food.find(f=>f.snot&&!f.pickedUp&&!f.removed&&x>=f.x&&x<f.x+40&&y>=f.y&&y<f.y+40);if(f){f.pickedUp=true;this.runtimeSound('points','POINTS');return;}
    }
    const larva=coins.find(c=>c.kind==='larva'&&c.hit(x,y));
    if(larva){this.collectPointerCoin(larva);return;}
    if((this.alien||this.missiles.length)&&!(this.alien instanceof Gus)){this.shoot(x,y);if(this.weaponLevel>=12&&(this.alien||this.missiles.length))this.hold={x,y,since:this.tickCount};return;}
    this.dropFood(x,y);
    if(!this.paused&&x>30&&x<587&&y>60&&y<400)this.hold={x,y,since:this.tickCount};
  }
  private collectPointerCoin(coin:Coin):void{
    if(coin.nativeMotion){if(!pickupNativeCoin(coin))return;}
    else{coin.collected=true;coin.fade=0;}
    if(coin.kind==='pearl'){const p=this.petCopies('niko').find(p=>Math.abs(p.x+1-coin.x)<2&&Math.abs(p.y-2-coin.y)<2);if(p)p.pearlTaken=true;}
    this.runtimeCoinSound(coin.kind);
  }
  shoot(x:number,y:number):boolean{
    if(this.nativeInput){if(this.paused||this.won||!this.aliens.length&&!this.missiles.length)return false;return nativeBoardMouseDown(this.nativeInputWorld(),x,y).hit;}
    if(this.tank===5)return this.bossShoot(x,y);
    const bils=this.aliens.filter((a):a is Bilaterus=>a instanceof Bilaterus&&a.nativeBilaterus!==undefined);
    const nativeShot=bils.length>0||this.aliens.some(a=>a.nativeSwimmer!==undefined||a instanceof Destructor&&a.nativeGround!==undefined)||this.missiles.some(m=>m.nativeMissile!==undefined);
    if(nativeShot){x=Math.trunc(x);y=Math.trunc(y);}
    if(this.paused||(!this.alien&&!this.missiles.length)||this.alien instanceof Gus||y<=40)return false;
    let hit=false;
    if(bils.length){
      const ordinary=this.aliens.some(a=>!(a instanceof Bilaterus));
      for(const b of bils)if(this.shootNativeBoardBilaterus(b,x,y)){hit=true;break;}
      if(ordinary)this.shots.push({x:x-40,y:y-40,age:0,hit,nativeLaser:true});
      else{this.clearMissiles();this.shots.push({x:x-40,y:y-40,age:0,hit,nativeLaser:true});this.runtimeSound('zap','ZAP');return hit;}
    }
    for(const a of [...this.aliens]){
      if(a instanceof Bilaterus&&a.nativeBilaterus)continue;
      if(a instanceof Destructor&&a.nativeGround){const result=this.shootNativeBoardGround(a,x,y);hit=hit||result.accepted;if(result.killed)break;continue;}
      if(a.nativeSwimmer){
        const result=this.shootNativeBoardSwimmer(a,x,y);
        hit=hit||result.accepted;if(result.killed)break;continue;
      }
      const healing=a instanceof Psychosquid&&a.healing;
      if(!a.shot(x,y,this.weaponLevel))continue;
      hit=true;if(!healing)this.sound('HIT');
      if(healing)this.say('Stop shooting! Alien regains health!','psycho-heal',true);
      if(a.health<=0){this.removeAlien(a);break;}
    }
    for(const missile of this.missiles){
      if(missile.nativeMissile){
        if(shootNativeMissile(missile,x,y,(x,y,t)=>this.nativeGusShot(x,y,t),()=>this.removeNativeMissile(missile))){hit=true;break;}
      }else if(missile.shot(x,y)){hit=true;if(missile.removed)this.sound('EXPLODE');break;}
    }
    this.clearMissiles();
    this.shots.push({x:x-40,y:y-40,age:0,hit,...(nativeShot?{nativeLaser:true}:{})});this.runtimeSound('zap','ZAP');return hit;
  }
  private spawnNativeInvader(kind:SpawnKind,x:number,y:number):void{
    const r=nativeStreams(this.random)!;
    const firstThen=(first:number,next:(n:number)=>number)=>{let initial=true;return(n:number)=>{if(initial){initial=false;return first;}return next(n);};};
    let a:Sylv;
    if(kind==='bilaterus'){
      const b=new Bilaterus(x,y,1);
      if(r.bilaterus)initializeNativeBilaterus(b,x,y,r,()=>this.nativeBilRattle());
      else{
        const initial=nativeBilaterusInitialDraws(r);
        b.active.vx=initial.heads[0].vx;b.active.vy=-.5;
        b.passive!.vx=initial.heads[1].vx;b.passive!.vy=-.5;
        if(initial.swap){b.changeHead();b.active.vx=b.passive!.vx=1.5;}
        b.vx=b.active.vx;b.vy=b.active.vy;
      }
      a=b;
    }else{
      const init=nativeAlienInitialDraws(r),dir=init.dir;
      a=kind==='gus'?new Gus(x,y,dir):kind==='destructor'?new Destructor(x,dir):kind==='ulysees'?new Ulysees(x,dir):
        kind==='psychosquid'?new Psychosquid(x,y,dir,firstThen(init.state,n=>this.rand(n))):
        new Sylv(x,y,dir,kind==='strong-sylv',kind==='balrog');
      // Most current alien motion implementations do not yet use native
      // movement state. Consume it; Psychosquid uses it in idleMotion.
      a.frame=1;
      if(a instanceof Gus&&r.gus){a.nativeGus=initialNativeGus(init.state);a.worldX=Math.trunc(a.x);a.worldY=Math.trunc(a.y);}
      if(r.ground&&a instanceof Destructor){a.nativeGround=initialNativeSwimmer(init.state);a.worldX=Math.trunc(a.x);a.worldY=Math.trunc(a.y);}
      if(r.swimmers&&(a instanceof Psychosquid||a.constructor===Sylv&&a.balrog)){a.nativeSwimmer=initialNativeSwimmer(init.state);a.worldX=Math.trunc(a.x);a.worldY=Math.trunc(a.y);}
      // Like the previous fish-shadow projection, assume a free shadow slot.
      // The native 40-shadow list/cap is not yet represented in this model.
      if(!r.warp){if(this.nativeShadows)this.makeNativeShadow(a,2,undefined,'Shadow::Shadow/alien');else r.seed.pick(5,'Shadow::Shadow/alien');}
    }
    if(r.warp){this.warp(a);this.aliens.push(a);if(!(a instanceof Bilaterus))this.makeNativeShadow(a,2,undefined,'Shadow::Shadow/alien');this.sortNativeDrawOrder();this.nativeShotSchedule?.reconcile();}
    else{this.aliens.push(a);this.warp(a);}
    this.markNativeVisibilityDirty();this.setNativeVisibility(false);
    if(kind==='bilaterus'){if(!r.bilaterus)this.nativeBilRattle();}
    else this.sound(kind==='gus'?'GUFFAW':kind==='destructor'?'INTERFER':kind==='ulysees'?'ROAR2':kind==='psychosquid'?'ROAR3':'ROAR');
  }
  private nativeInvasionWorld(){
    const self=this;
    return {
      level:this.level,paused:this.paused,hasBlip:this.hasBlip,tickCount:this.tickCount,soundTick:this.nativeSoundTick,
      get nextInvader(){return self.nextInvader;},set nextInvader(v){self.nextInvader=v;},
      get alienTimer(){return self.alienTimer;},set alienTimer(v){self.alienTimer=v;},
      get alienSpawnX(){return self.alienSpawnX;},set alienSpawnX(v){self.alienSpawnX=v;},
      get alienSpawnY(){return self.alienSpawnY;},set alienSpawnY(v){self.alienSpawnY=v;},
      get alienSpawnX2(){return self.alienSpawnX2;},set alienSpawnX2(v){self.alienSpawnX2=v;},
      get alienSpawnY2(){return self.alienSpawnY2;},set alienSpawnY2(v){self.alienSpawnY2=v;},
      nativeInvasion:this.nativeInvasion!,
      ...(this.nativeMessage?{warnMessage:(text:string)=>nativeInvasionMessage(this.nativeMessageWorld(),text),jokeMessage:()=>{this.message='JUST KIDDING. ONLY TWO!';if(!this.nativeMessage!.seen.includes(46))this.nativeMessage!.seen.push(46);}}:{}),
      get message(){return self.message;},set message(v){self.message=v;},
      get messageTicks(){return self.messageTicks;},set messageTicks(v){self.messageTicks=v;}
    };
  }
  private tickNativeInvasionBoard():void{
    const r=nativeStreams(this.random)!,previousWave=this.nativeInvasion!.waves;
    tickNativeInvasion(this.nativeInvasionWorld(),!!this.alien||this.missiles.length>0,r,(kind,x,y)=>this.spawnNativeInvader(kind,x,y),name=>this.sound(name),!this.nativeBoardClock);
    if(this.nativeInvasion!.waves!==previousWave)this.clearCombatInput();
  }
  protected warp(a:Sylv){
    if(this.nativeWarps){
      if(a instanceof MiniSylv)return;
      const x=a instanceof Bilaterus?a.active.native?.ix??Math.trunc(a.active.x):a.worldX??Math.trunc(a.x);
      const y=a instanceof Bilaterus?a.active.native?.iy??Math.trunc(a.active.y):a.worldY??Math.trunc(a.y);
      this.nativeWarps.push(initialNativeWarp(x,y,a instanceof Bilaterus));this.sortNativeDrawOrder();return;
    }
    const p=a instanceof Bilaterus?a.active:a;spawnWarpEffect(this,this.tickCount,p.x,p.y,a instanceof Bilaterus);
  }
  private tickBoardWarp(w:NativeWarp):void{
    if(!this.nativeWarps?.includes(w))return;
    tickNativeWarp(w,this.paused,()=>{
      this.nativeWarps!.splice(this.nativeWarps!.indexOf(w),1);
      this.nativeShotSchedule?.reconcile();
    });
  }
  private restackBilWidgets():void{
    if(this.nativeWarps)for(const a of this.aliens)if(a instanceof Bilaterus&&a.nativeBilOrder)restackNativeBilParts(a);
  }
  private chomp(f:Fish){spawnChompEffect(this,this.tickCount,f.x,f.y,f.halfSize*2);}
  private deathEffect(a:Sylv){
    const art=a instanceof Cyrax?'BOSS':a instanceof MiniSylv?'MINISYLV':a instanceof Bilaterus?'BILATERUS':a instanceof Gus?'GUS':a instanceof Ulysees?'ULYSSES':a instanceof Destructor?'DESTRUCTOR':a instanceof Psychosquid?'PSYCHOSQUID':a.balrog?'BALROG':'SYLV';
    spawnAlienDeath(this,this.tickCount,art,a.x,a.y,a.frame,a.mirror,a instanceof MiniSylv||a instanceof Bilaterus?80:160);
  }
  private nativeBilRattle(){
    nativeInvasionSample(this.nativeInvasion!,this.nativeSoundTick,'RATTLE',name=>this.sound(name));
  }
  private spawnNativeBilFragment(x:number,y:number,kind:3|4|5){
    const f=initialNativeBilFragment(x,y,kind,nativeStreams(this.random)!);
    this.nativeBilFragments!.push(f);appendNativeDrawTail(this,f.nativeMissile,true);return f;
  }
  private tickBoardBilFragment(f:NativeBilFragment){
    tickNativeBilFragment(f,this.paused,()=>{
      removeNativeBilFragment(f,nativeStreams(this.random)!,(x,y,t)=>this.nativeGusShot(x,y,t),()=>this.nativeGusSample('EXPLODE'));
      const i=this.nativeBilFragments!.indexOf(f);if(i>=0)this.nativeBilFragments!.splice(i,1);
    });
  }
  private dieNativeBoardBilHead(b:Bilaterus){
    if(!this.aliens.includes(b))return;
    dieNativeBilHead(b,{
      r:nativeStreams(this.random)!,fragment:(x,y,t)=>this.spawnNativeBilFragment(x,y,t),
      rattle:()=>this.nativeBilRattle(),
      explode:()=>{this.nativeGusSample('EXPLODE');this.nativeGusSample('EXPLOSION1');},
      coin:(x,y)=>this.coins.push(this.createBoardCoin(x,y,'diamond',20)),
      finish:()=>{
        this.aliens=this.aliens.filter(a=>a!==b);this.markNativeVisibilityDirty();
        if(!this.alien&&!this.missiles.some(m=>!m.removed)){this.feedDelay=36;this.clearCombatInput();this.setNativeVisibility(true);}
      },
      bubble:(x,y)=>spawnNativeBubble(this.nativeRuntime!,nativeStreams(this.random)!,x,y),
      shot:(x,y,t)=>this.nativeGusShot(x,y,t)
    });
  }
  private shootNativeBoardBilaterus(b:Bilaterus,x:number,y:number){
    return shootNativeBilaterus(b,x,y,this.weaponLevel,()=>this.nativeSwimmerSample('HIT'),()=>this.dieNativeBoardBilHead(b),(x,y)=>this.nativeGusShot(x,y,2));
  }
  private makeNativeShadow(owner:ShadowOwner,size:number,precomputedY?:number,site?:string):void{
    if(this.nativeShadows)attachNativeShadow(this.nativeShadows,owner,size,()=>precomputedY??((site?nativeStreams(this.random)!.seed.pick(5,site):this.rand(5))+410));
    else this.rand(5);
  }
  private removeOwnedShadow(owner:ShadowOwner):void{
    if(this.nativeShadows)removeNativeShadow(this.nativeShadows,owner);
  }
  nativeShadowOwner(s:NativeShadow):ShadowOwner|undefined{
    const owners:(ShadowOwner|null)[]=[...this.livestock,...this.deadFish,...this.aliens,this.prego,this.zorf,this.blip,this.amp,this.gash,this.brinkley];
    return owners.find(o=>o?.nativeShadowId===s.id)??undefined;
  }
  private removeNativeCorpse(d:DeadFish):void{
    const i=this.deadFish.indexOf(d);if(i<0)return;
    this.deadFish.splice(i,1);this.markNativeVisibilityDirty();this.removeOwnedShadow(d);
    this.nativeShotSchedule?.reconcile();
  }
  private nativeRemoveFish(f:Fish,death=false,playDieSound=false,ownMissile?:HomingMissile):void{
    if(f.dead)return;
    if(death&&playDieSound)this.nativeGroundSample('DIE');
    for(const m of [...this.missiles])if(m!==ownMissile&&m.nativeMissile&&m.target===f&&!m.removed)this.removeNativeMissile(m);
    this.nativePointer?.disable(f);f.dead=true;this.markNativeVisibilityDirty();
    for(const xs of [this.fish,this.oscars,this.pentas,this.grubbers,this.gekkos,this.breeders,this.ultras]){const i=xs.indexOf(f as never);if(i>=0)xs.splice(i,1);}
    if(death){
      const species:FishSpecies=f instanceof Ultra?'ultra':f instanceof Breeder?'breeder':f instanceof Oscar?'oscar':f instanceof Gekko?'gekko':f instanceof Grubber?'grubber':f instanceof Penta?'penta':'guppy';
      const d:DeadFish={x:Math.trunc(f.x)||0,y:Math.trunc(f.y)||0,row:f.row,mirror:f.vx>=0,age:0,species,size:f.size,remaining:125};
      if(this.nativeShadows){
        const type=f instanceof Breeder?10+f.size:f instanceof Ultra?6:f instanceof Oscar?5:f instanceof Gekko?7:f instanceof Penta?8:f instanceof Grubber?9:f.size;
        d.nativeCorpse=initialCorpse(d.x,d.y,f.vx,f.vy,f.speedMod,type);
        transferNativeShadow(f,d);
      }
      this.deadFish.push(d);this.sortNativeDrawOrder();
    }else this.removeOwnedShadow(f);
    if(this.nativeDeathCounts){if(f.constructor===Fish)this.nativeDeathCounts.guppy++;else if(f instanceof Oscar)this.nativeDeathCounts.oscar++;else if(f instanceof Ultra)this.nativeDeathCounts.ultra++;}
    if(this.nativeShadows)this.nativeShotSchedule?.reconcile();
  }
  private nativeStarvation(f:Fish,x:number,y:number):void{
    if(nativeStreams(this.random)?.protection){this.nativeRemoveFish(f,true,true);const d=this.deadFish.at(-1);if(d){d.x=x;d.y=y;}return;}
    this.sound('DIE');this.die(f);const corpse=this.deadFish.at(-1);if(corpse){corpse.x=x;corpse.y=y;corpse.mirror=f.vx>=0;}
  }
  private nativeBilEat(f:Fish,x:number,y:number,large:boolean){
    this.runtimeSound('chomp','CHOMP');
    bilFishBurst(nativeStreams(this.random)!,x,y,large,(x,y,t)=>this.nativeGusShot(x,y,t));
    // Fish::Remove, not Die: no dead-fish corpse or die sound.
    if(nativeStreams(this.random)?.protection){this.nativeRemoveFish(f);return;}
    for(const m of this.missiles)if(m.nativeMissile&&m.target===f&&!m.removed)this.removeNativeMissile(m);
    f.dead=true;
    for(const xs of [this.fish,this.oscars,this.pentas,this.grubbers,this.gekkos,this.breeders,this.ultras]){const i=xs.indexOf(f as never);if(i>=0)xs.splice(i,1);}
  }
  private nativeGroundSample(name:'MISSLE'|'UNLEASH'|'EXPLOSION4'|'DIE'){
    const at=this.nativeGroundSoundAt!;if(this.nativeSoundTick-at[name]<3)return;
    at[name]=this.nativeSoundTick;this.sound(name);
  }
  private shootNativeBoardGround(a:Destructor,x:number,y:number){
    return shootNativeGround(a,x,y,this.weaponLevel,(x,y)=>this.nativeGusShot(x,y,2),()=>this.nativeSwimmerSample('HIT'),()=>this.removeAlien(a));
  }
  private spawnNativeMissile(x:number,y:number,f:Fish,energy:boolean){
    const m=energy?new EnergyBall(x,y,f):new HomingMissile(x,y,f);
    m.nativeMissile=initialNativeMissile(x,y,nativeStreams(this.random)!);
    this.missiles.push(m);appendNativeDrawTail(this,m.nativeMissile,true);return m;
  }
  private removeNativeMissile(m:HomingMissile){
    if(m.removed)return;
    m.removed=true;
    if(nativeStreams(this.random)?.protection){const i=this.missiles.indexOf(m);if(i>=0)this.missiles.splice(i,1);}
    if(!this.aliens.length&&!this.missiles.some(v=>!v.removed)){this.feedDelay=36;this.clearCombatInput();this.setNativeVisibility(true);}
    nativeMissileRemoval(m,nativeStreams(this.random)!,(x,y,t)=>this.nativeGusShot(x,y,t),name=>{
      if(name==='EXPLODE')this.nativeGusSample(name);else this.nativeGroundSample(name);
    });
  }
  private nativeMissileKill(f:Fish){
    if(f.dead)return;
    if(nativeStreams(this.random)?.protection){this.nativeRemoveFish(f,true,true);return;}
    // Source Die first clears the victim's attached missile (if any);
    // the missile consuming its own target is detached by its caller.
    this.nativeGroundSample('DIE');
    for(const m of this.missiles)if(m.nativeMissile&&m.target===f&&!m.removed)this.removeNativeMissile(m);
    this.die(f);
    const d=this.deadFish.at(-1);if(d){d.x=Math.trunc(f.x);d.y=Math.trunc(f.y);d.mirror=f.vx>=0;}
    for(const xs of [this.fish,this.oscars,this.pentas,this.grubbers,this.gekkos,this.breeders,this.ultras]){const i=xs.indexOf(f as never);if(i>=0)xs.splice(i,1);}
  }
  private nativeReflectedContact(m:EnergyBall){
    const cx=m.x+40,cy=m.y+40;
    for(const a of [...this.aliens]){
      if(a instanceof Bilaterus||a instanceof Psychosquid&&a.healing)continue;
      const x=a.worldX??Math.trunc(a.x),y=a.worldY??Math.trunc(a.y);
      if(cx<x+140&&cx>x+30&&cy<y+150&&cy>y+10){
        a.health-=30;a.hitFlash=10;if(a.health<=0)this.removeAlien(a);
        this.removeNativeMissile(m);return true;
      }
    }
    // Bilaterus is still a projected head state; source uses ball center+25.
    for(const a of this.aliens)if(a instanceof Bilaterus){
      const h=a.active,x=h.native?.ix??Math.trunc(h.x),y=h.native?.iy??Math.trunc(h.y);
      if(m.x+25<x+70&&m.x+25>x+10&&m.y+25<y+70&&m.y+25>y+10){
        if(a.nativeBilaterus){h.health-=30;h.hitFlash=10;syncNativeBilaterus(a);if(h.health<=0)this.dieNativeBoardBilHead(a);}
        else{a.health=h.health-30;a.hitFlash=h.hitFlash=10;if(a.settleDamage())this.removeAlien(a);}
        this.removeNativeMissile(m);return true;
      }
    }
    // Source scans every species list, at most one victim per species.
    for(const xs of [this.fish,this.oscars,this.pentas,this.ultras,this.grubbers,this.gekkos,this.breeders]){
      const f=xs.find(f=>!f.dead&&!this.protectedGuppy(f)&&cx<Math.trunc(f.x)+f.halfSize*2-10&&cx>Math.trunc(f.x)+10&&cy<Math.trunc(f.y)+f.halfSize*2-10&&cy>Math.trunc(f.y)+10);
      if(f)this.nativeMissileKill(f);
    }
    // Native CheckCollision returns false after its species scans, even
    // when Die removed this ball. Finish this already-entered Update on
    // the detached JS record, without scheduling another future update.
    return nativeStreams(this.random)?.protection?false:m.removed;
  }
  private nativeSwimmerSample(name:'HIT'|'ROAR3'){
    const at=this.nativeSwimmerSoundAt!;if(this.nativeSoundTick-at[name]<3)return;
    at[name]=this.nativeSoundTick;this.sound(name);
  }
  private shootNativeBoardSwimmer(a:Sylv,x:number,y:number){
    const r=nativeStreams(this.random)!;
    return shootNativeSwimmer(a,x,y,{
      weapon:this.weaponLevel,seed:(n,site)=>r.seed.pick(n,site),
      impact:(x,y)=>this.nativeGusShot(x,y,2),hitSound:()=>this.nativeSwimmerSample('HIT'),
      healMessage:()=>{if(this.nativeMessage)this.showBoardMessage('Stop shooting! Alien regains health!',true);else{this.message='Stop shooting! Alien regains health!';this.messageTicks=500;this.emit({kind:'message',text:this.message});}},
      die:()=>this.removeAlien(a)
    });
  }
  private tickNativeDeadSwimmer(d:NativeDeadSwimmer){
    const r=nativeStreams(this.random)!;
    if(tickDeadSwimmer(d,this.nativeDeadSwimmers!,r,
      (x,y)=>spawnNativeBubble(this.nativeRuntime!,r,x,y),(x,y,t)=>this.nativeGusShot(x,y,t),()=>this.nativeGusSample('EXPLODE')))
      {this.nativeDeadSwimmers!.splice(this.nativeDeadSwimmers!.indexOf(d),1);this.markNativeVisibilityDirty();}
  }
  private nativeGusSample(name:'EXPLODE'|'EXPLOSION1'){
    const at=this.nativeGusSoundAt!;if(this.nativeSoundTick-at[name]<3)return;
    at[name]=this.nativeSoundTick;this.sound(name);
  }
  private spawnUnifiedShot(x:number,y:number,type:number,laser=false):NativeShot|undefined{
    const r=nativeStreams(this.random)!;
    const s=spawnNativeShot(this.nativeShotList!,x,y,type,(n,site)=>r.seed.pick(n,site),laser);
    // SpawnShot / SpawnLaserShot sort immediately. Reconcile at each
    // accepted creation, not merely at the end of the producer callback.
    if(s){this.sortNativeDrawOrder();this.nativeShotSchedule?.reconcile();if(laser&&this.nativeInput){this.nativeInput.lastLaserX=s.x+40;this.nativeInput.lastLaserY=s.y+40;}}
    return s;
  }
  private removeUnifiedShot(s:NativeShot):void{
    const i=this.nativeShotList!.indexOf(s);if(i<0)return;
    this.nativeShotList!.splice(i,1);this.nativeShotSchedule?.reconcile();
  }
  private tickUnifiedShot(s:NativeShot):void{
    if(!this.nativeShotList?.includes(s))return;
    tickNativeShot(s,this.paused,()=>this.removeUnifiedShot(s));
  }
  private nativeGusShot(x:number,y:number,type:number){
    if(this.nativeShotList){this.spawnUnifiedShot(x,y,type);return;}
    spawnGusShot(this.nativeGusShots!,this.shots.length+(this.nativeOscarShots?.length??0),nativeStreams(this.random)!,x,y,type);
  }
  private removeAlien(a:Sylv):void{
    if(!this.aliens.includes(a))return;
    if((a instanceof Gus&&a.nativeGus||a.nativeSwimmer||a instanceof Destructor&&a.nativeGround)&&(this.nativeGusShots||this.nativeShotList)){
      const x=a.worldX??Math.trunc(a.x),y=a.worldY??Math.trunc(a.y),r=nativeStreams(this.random)!;
      this.coins.push(this.createBoardCoin(x+25,y+25,'diamond',20));
      this.aliens=this.aliens.filter(v=>v!==a);this.markNativeVisibilityDirty();this.removeOwnedShadow(a);
      if(!this.alien&&!this.missiles.length){this.feedDelay=36;this.clearCombatInput();this.setNativeVisibility(true);}
      gusDeathParticles(r,x,y,(x,y)=>spawnNativeBubble(this.nativeRuntime!,r,x,y),(x,y,t)=>this.nativeGusShot(x,y,t),!!(a.nativeSwimmer||a instanceof Destructor&&a.nativeGround));
      this.nativeGusSample('EXPLODE');this.nativeGusSample('EXPLOSION1');
      if(a.nativeSwimmer||a instanceof Destructor&&a.nativeGround){this.nativeDeadSwimmers!.push(initialDeadSwimmer(a,a instanceof Ulysees?'ulysees':a instanceof Destructor?'destructor':undefined));this.sortNativeDrawOrder();}
      return;
    }
    this.deathEffect(a);
    if(this.tank!==5)this.coins.push(this.createBoardCoin(a.x+25,a.y+25,'diamond',20));
    this.aliens=this.aliens.filter(x=>x!==a);
    for(let i=this.stanleyBalls.length-1;i>=0;i--){
      const b=this.stanleyBalls[i];if(b.target!==a)continue;
      if(b.intercept||b.bounced)delete b.target;else this.stanleyBalls.splice(i,1);
    }
    this.sound('EXPLOSION1');
    if(!this.aliens.length){if(!this.nativeInvasion)this.alienTimer=3000;if(!this.missiles.length){this.feedDelay=36;this.clearCombatInput();this.setNativeVisibility(true);}}
  }
  private clearMissiles():void{
    const had=this.missiles.length>0;
    for(const m of [...this.missiles])if(m.nativeMissile&&!m.removed&&(m.target.dead||!this.livestock.includes(m.target)))this.removeNativeMissile(m);
    this.missiles=this.missiles.filter(m=>!m.removed);
    for(let i=this.stanleyBalls.length-1;i>=0;i--)if(this.stanleyBalls[i].intercept?.removed)this.stanleyBalls.splice(i,1);
    if(!nativeStreams(this.random)?.protection&&had&&!this.missiles.length&&!this.alien){this.feedDelay=36;this.clearCombatInput();this.setNativeVisibility(true);}
  }
  pointerMove(x:number,y:number):void{if(this.nativeCaptureEnabled)this.capturePointer().move(x,y);if(this.hold){this.hold.x=x;this.hold.y=y;}}
  pointerUp(x?:number,y?:number,count=1):void{
    if(this.nativeCaptureEnabled){const p=this.capturePointer();p.up(x??p.x,y??p.y,count);if(this.hold){this.hold.x=p.x;this.hold.y=p.y;}return;}
    this.hold=null;
  }
  setPaused(value:boolean):void{
    if(this.nativeModalEnabled){
      // Board::PauseGame only clears the two held flags on transition
      // back to active. WidgetManager owns synthetic capture release.
      if(this.waiting||this.won||this.paused===value)return;
      if(!value){this.hold=null;if(this.nativeEconomy)refreshNativeMoneyLabel(this.nativeEconomyWorld());}
      this.paused=value;return;
    }
    if(!this.waiting&&!this.won){if(this.nativeEconomy&&this.paused&&!value)refreshNativeMoneyLabel(this.nativeEconomyWorld());this.paused=value;}if(this.nativeCaptureEnabled)this.cancelPointer();else this.hold=null;}
  acceptLoan():void{if(this.waiting!=='loan')return;this.money+=100;this.waiting=null;this.paused=false;}
  acceptRescue():void{if(this.waiting!=='rescue')return;this.spawn(true);this.waiting=null;this.paused=false;}

  private die(f:Fish):void{
    if(f.dead)return;
    if(nativeStreams(this.random)?.protection){this.nativeRemoveFish(f,true,false);return;}
    for(const m of this.missiles)if(m.nativeMissile&&m.target===f&&!m.removed)this.removeNativeMissile(m);
    f.dead=true;
    const species:FishSpecies=f instanceof Ultra?'ultra':f instanceof Breeder?'breeder':f instanceof Oscar?'oscar':f instanceof Gekko?'gekko':f instanceof Grubber?'grubber':f instanceof Penta?'penta':'guppy';
    // Breeder::Die supplies integer world origins and the velocity-facing
    // direction, not the current turn-animation mirror, to SpawnDeadFish.
    const breeder=f instanceof Breeder;
    this.deadFish.push({x:breeder?Math.trunc(f.x):f.x,y:breeder?Math.trunc(f.y):f.y,
      row:f.row,mirror:breeder?f.vx>=0:f.mirror,age:0,species,size:f.size,remaining:125});
  }
  private resurrect(d:DeadFish){
    const r=(n:number)=>this.rand(n);
    let f:Fish;
    switch(d.species){
      case 'breeder':{
        // The sized constructor chooses its birth interval exactly once.
        // The previous small-then-large path consumed an extra seed draw.
        const size=d.size===1?1:d.size===2?2:0;
        f=new Breeder(d.x,d.y,r,{size,facingRight:d.mirror});
        this.breeders.push(f as Breeder);break;
      }
      case 'ultra':f=new Ultra(d.x,d.y,r);this.ultras.push(f as Ultra);break;
      case 'oscar':f=new Oscar(d.x,d.y,r);this.oscars.push(f as Oscar);break;
      case 'gekko':f=new Gekko(d.x,d.y,r);this.gekkos.push(f as Gekko);break;
      case 'grubber':f=new Grubber(d.x,r);this.grubbers.push(f as Grubber);break;
      case 'penta':f=new Penta(d.x,r);this.pentas.push(f as Penta);break;
      default:f=new Fish(d.x,d.y,r);f.size=d.size??0;this.fish.push(f);
    }
    f.prevVX=d.mirror?1:-1;f.vx=f.prevVX;f.bought=0;
    this.sound('HEAL');
  }
  private nativeClickAmp(amp:Amp,x:number,y:number):boolean{
    let count=0;
    return amp.click(x,y,name=>{
      if(name==='EEL1'||name==='EEL3'){
        const at=this.nativeAmpSoundAt!;
        if(this.nativeSoundTick-at[name]>=3){at[name]=this.nativeSoundTick;this.sound(name);}
      }else this.sound(name);
      if(name==='EEL1'&&count)this.nativeGroundSample('DIE');
    },()=>{if(this.nativeVisibility)nativeAmpDischarge(amp);count=this.nativeDischargeAmp(amp);});
  }
  private nativeDischargeAmp(amp:Amp):number{
    const r=nativeStreams(this.random)!;
    const victims=this.fish.filter(f=>!f.dead),cap=Math.max(20,Math.trunc((victims.length-5)/2)+20);
    victims.forEach((f,i)=>{
      const x=Math.trunc(f.x),y=Math.trunc(f.y);
      this.nativeRemoveFish(f,true,false);
      if(i<cap)this.coins.push(this.createBoardCoin(x+15,y+10,'penta-diamond',20));
      this.nativeGusShot(x,y,r.seed.pick(3,'FishTypePet::HandleMouseDown/ampShotType')+3);
    });
    // Converted Nostradamus is outside ordinary Tank4 pet selection.
    const noses=this.convertedNoses.splice(0),x=Math.trunc(amp.x),y=Math.trunc(amp.y);
    for(const nose of noses){
      this.coins.push(this.createBoardCoin(x+15,y+10,'penta-diamond',20));
      this.nativeGusShot(x,y,r.seed.pick(3,'FishTypePet::HandleMouseDown/ampShotType')+3);
    }
    if(!this.livestock.some(f=>!f.dead))this.spawn(true);
    return victims.length+noses.length;
  }
  private dischargeAmp(amp:Amp){
    const victims=this.fish.filter(f=>!f.dead),cap=Math.max(20,Math.trunc((victims.length-5)/2)+20);
    victims.forEach((f,i)=>{
      this.die(f);
      if(i<cap)this.coins.push(this.createBoardCoin(f.x+15,f.y+10,'penta-diamond',20));
      this.shots.push({x:f.x,y:f.y,age:0,hit:true});
    });
    // FishTypePet::HandleMouseDown: converted Nostradamus (m0x240>0)
    // are removed directly, not turned into revivable fish corpses.
    // These rewards are outside the ordinary guppy diamond cap and
    // originate at the discharging Amp, not at the converted pet.
    const noses=this.convertedNoses.splice(0);
    const x=Math.trunc(amp.x),y=Math.trunc(amp.y);
    for(const nose of noses){
      this.coins.push(this.createBoardCoin(x+15,y+10,'penta-diamond',20));
      this.shots.push({x,y,age:0,hit:true});
    }
    if(!this.livestock.some(f=>!f.dead))this.spawn(true);
    if(victims.length||noses.length)this.sound('DIE');
  }
  private ate(f:Fish,food:Food):void{
    const wasHungry=(f.constructor===Fish||f instanceof Breeder)&&f.hungryVisible;
    this.markNativeMeal();
    food.removed=true;this.markNativeVisibilityDirty();f.timesFed++;
    if(f instanceof Breeder||f.constructor===Fish)this.runtimeSound('slurp','SLURP');else this.sound('SLURP');
    if(food.snot){
      if(this.fish.includes(f)&&f.size<3){
        f.dead=true;this.convertedNoses.push(new Nostradamus(f.x,f.y,300+this.rand(300)));
        if(!this.livestock.some(g=>!g.dead))this.spawn(true);
        this.sound('GROW');
      }
      return;
    }
    // Fish::OnFoodAte invokes Unk02(false) for non-exotic food before
    // the tier/potion branch. Keep other species and snot conversion scoped.
    if(f.constructor===Fish){f.hunger=Math.max(300,f.hunger);f.speedyTimer=0;}
    if(food.type===3){
      if(f.size<2){this.die(f);this.sound('EXPLODE');return;}
      f.hunger=Math.min(1400,f.hunger+1100);
      fadeClassicHungerAfterMeal(f,wasHungry);
      if(f.size===2){f.size=3;this.sound('GROW');}
      return;
    }
    // Breeder::OnFoodAte calls GameObject::Unk02(false) first. Ordinary
    // Adventure/Trial/Challenge have a nonnegative hunger animation timer.
    // The ordinary Guppy path has its own pre-meal correction above.
    if(f instanceof Breeder)f.hunger=Math.max(300,f.hunger);
    f.hunger=Math.min([800,1000,1400][food.type],f.hunger+[f instanceof Breeder?500:this.beginner?700:500,700,1100][food.type]);
    fadeClassicHungerAfterMeal(f,wasHungry);
    f.foodAte+=food.type+1;f.eat=f.eat||8;f.speedyTimer=0;
    if(f.foodAte>=f.foodNeeded&&f.size<2){
      f.size=(f.size+1) as Size;f.foodAte=0;f.growth=10;this.sound('GROW');
      if(f instanceof Breeder){
        if(f.size===1){f.birthTicks=900;f.foodNeeded=5+this.rand(5);this.breederUnlocked=true;this.unlockBoardSlot(1);}
        else{
          f.birthInterval=500+this.rand(200);
          // Breeder::OnFoodAte unlocks the random-pet slot on large
          // growth in Time Trial, independently of Oscar purchases.
          if(this.timeTrial){this.eggUnlocked=true;this.unlockBoardSlot(11);}
        }
        return;
      }
      if(f.size===1&&this.tank!==4&&!this.guppyUnlocked){this.guppyUnlocked=true;this.say('Your fish has grown! Good work!','first-grow',true);}
      if(f.size===2){
        if(this.tank===1&&this.level===1&&!this.eggUnlocked){this.eggUnlocked=true;this.say('Buy 3 egg pieces to complete level!','egg-unlock',true);}
        if(this.tank===4){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.oscarUnlocked=true;for(const id of [2,3,4] as const)this.unlockBoardSlot(id);}
        else if(this.tank===3){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.grubberUnlocked=true;}
        else if(this.tank===2){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.potionUnlocked=true;
          if(this.level===1)this.eggUnlocked=true;else this.pentaUnlocked=true;
        }else if(this.level>=3){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.oscarUnlocked=true;}
        if(this.tank===1&&this.level===2&&!this.foodQualityUnlocked){this.foodQualityUnlocked=true;this.say('Upgrade Food Quality to make food more nourishing!','quality-unlock',true);}
      }
    }else if(!(f instanceof Breeder)&&(f.size===2||f.size===3)&&f.foodAte>=f.foodNeeded*15){f.size=4;this.nativeCrowned(f);}
  }
  private breederContext(f:Breeder,s:BreederState,starving=false):BreederContext {
    const w=breederWorld();
    const alien=this.aliens.find(a=>!(a instanceof Bilaterus));
    w.alien=alien?(alien instanceof Gus?1:2):0;
    w.bilaterus=this.aliens.some(a=>a instanceof Bilaterus)?1:0;
    const gumbo=this.activeGumbo;
    if(gumbo){w.gumbo=1;w.gumboX=Math.trunc(gumbo.x);w.gumboY=Math.trunc(gumbo.y);}
    const active=this.food.filter(p=>!p.removed&&!p.pickedUp);
    const foods=active.map((p,id)=>({id,x:Math.trunc(p.x),y:Math.trunc(p.y),
      exoticType:p.snot?2:0,cantEatTimer:p.delay}));
    const r=(n:number)=>this.rand(n);
    return {world:w,food:foods,seed:r,rand:n=>this.globalRand(n),
      // Board has advanced counters; HungryLogic owns the starvation
      // decision so its native deferred Update tail can still execute.
      shouldDie:()=>starving,
      emit:(name,...args)=>{
        if(name==='die'){
          if(nativeStreams(this.random)?.protection)this.nativeRemoveFish(f,true,true);
          else{this.die(f);this.sound('DIE');}
        }
        if(name==='dropCoin'){
          applyBreederState(f,s);
          if(advanceBreederBirth(f,false)){
            const baby=this.spawnOrdinaryGuppy(s.mX+5,s.mY+10);this.setNativeBirthDelay(baby,'breeder');this.fish.push(baby);this.sound(classicBirthSound(this,'breeder'));
          }
          s.m0x1d0=f.birthTicks;
        }
        if(name==='bubble'){
          const native=nativeStreams(this.random);
          if(native){if(this.nativeRuntime)spawnNativeBubble(this.nativeRuntime,native,args[0],args[1]);else consumeNativeBubble(native);}
        }
        // Ordinary Adventure has no special-fish visibility or Voracious
        // state. The runtime experiment also tracks Board's bubble list;
        // rendering remains separate.
      },
      meal:(p)=>{
        applyBreederState(f,s);
        this.ate(f,active[p.id]);
        // Preserve the actual meal's hunger, growth, birth and animation
        // side effects before continuing the kernel's active-list traversal.
        s.mHunger=f.hunger;s.m0x1a4=f.foodAte;s.m0x1a8=f.foodNeeded;s.mSize=f.size;
        s.m0x1d0=f.birthTicks;s.m0x1d4=f.birthInterval;s.mGrowthAnimationTimer=f.growth;
        s.mEatingAnimationTimer=f.eat;s.mSpeedySpeedState=f.speedyTimer;
      },
      remove:(p)=>{
        const i=foods.indexOf(p);if(i<0)throw new Error('Breeder food already removed');
        foods.splice(i,1);
        // Food::Remove changes the active list immediately. Keep the Web
        // removed flag as well, for any outstanding references in this tick.
        const j=this.food.indexOf(active[p.id]);if(j>=0)this.food.splice(j,1);
        if(f.dead)foods.length=0; // Preserve Web potion/death safety.
      }};
  }
  private chaseBreeder(f:Breeder):boolean{
    if(f.hunger>=500)return false;
    const s=readBreederState(f),c=this.breederContext(f,s);
    const found=huntBreeder(s,c);applyBreederState(f,s);return found;
  }
  private updateBreeder(f:Breeder,starving=false):void{
    const s=readBreederState(f),c=this.breederContext(f,s,starving);
    tickBreeder(s,c);applyBreederState(f,s);if(!f.dead)this.tickNativeTargetPhase(f);
  }
  private chase(f:Fish):boolean{
    if(f instanceof Breeder)return this.chaseBreeder(f);
    // Fish::Hungry permits feeding during an ordinary non-Gus invasion.
    // The native Board keeps Bilaterus separate from its ordinary alien
    // list; Gus-first or Bilaterus-only must not attract hungry guppies.
    if(f.constructor===Fish&&this.mode==='adventure'&&!this.bonusAdventure&&this.aliens.length){
      const first=this.aliens.find(a=>!(a instanceof Bilaterus));
      if(!first||first instanceof Gus)return false;
    }
    if(f.hunger>=500)return false;
    const available=this.food.filter(p=>ordinaryPelletEligible(p,p.snot&&this.fish.includes(f)&&f.size<3&&f.hunger<108));
    // Food::Update publishes integer widget coordinates after integrating
    // continuous position. Use that projection consistently for search,
    // steering and collision, rather than mixing it with the raw doubles.
    let nearest:Food|undefined,best=100000000;
    for(const food of available){
      const {dx,dy}=pelletPursuitDelta(f,food),d=dx*dx+dy*dy;
      if(d<best){best=d;nearest=food;}
    }
    if(!nearest)return false;
    if(best<10000)f.speedyTimer=100;
    if(f.specialTimer>2){
      f.specialTimer=0;
      const {dx,dy}=pelletPursuitDelta(f,nearest);
      steerFeedingFish(f,'guppy',dx,dy);
    }
    // Scan in active-list order, take at most one meal. The C++ caller
    // removes the consumed Food immediately, even though disposal is deferred.
    for(const food of available){
      const {dx,dy}=pelletPursuitDelta(f,food);
      const contact=pelletFeedingContact(dx,dy);
      if(contact===1){
        this.ate(f,food);
        const i=this.food.indexOf(food);if(i>=0)this.food.splice(i,1);
        if(f.eat===0)f.eat=8;
        break;
      }
      if(f.eat===0&&contact===2)f.eat=20;
    }
    return true;
  }

  private chaseOscar(f:Oscar):boolean{
    if(f.hunger>=500)return false;
    const prey=this.fish.filter(g=>!g.dead&&g.size===0);
    if(!prey.length)return false;
    const g=prey.reduce((a,b)=>oscarPreyDistance(f,a)<=oscarPreyDistance(f,b)?a:b);
    if(oscarPreyDistance(f,g)<10000)f.speedyTimer=100;
    if(f.specialTimer>2){
      f.specialTimer=0;
      const {dx,dy}=oscarPursuitDelta(f,g);
      steerFeedingFish(f,'oscar',dx,dy);
    }
    for(const preyFish of prey){
      const p=fishDisplayPosition(preyFish);
      const contact=oscarFeedingContact(p.x-f.x,p.y-f.y);
      if(contact===1){
        const wasHungry=f.hungryVisible;
        preyFish.dead=true;this.chomp(preyFish);f.timesFed++;f.hunger=Math.min(1300,f.hunger+900);f.eat=f.eat||8;
        fadeClassicHungerAfterMeal(f,wasHungry);
        this.sound('CHOMP');break;
      }else if(contact===2&&!f.eat)f.eat=20;
    }
    return true;
  }


  private chaseUltra(f:Ultra):boolean{
    if(f.hunger>=500)return false;
    const prey=this.oscars.filter(g=>!g.dead);
    if(!prey.length)return false;
    const g=prey.reduce((a,b)=>ultraPreyDistance(f,a)<=ultraPreyDistance(f,b)?a:b);
    if(f.specialTimer>2){
      f.specialTimer=0;
      const {dx,dy}=ultraPursuitDelta(f,g);
      steerFeedingFish(f,'ultra',dx,dy);
    }
    for(const g of prey){
      const p=fishDisplayPosition(g),contact=ultraFeedingContact(p.x+40-f.x-80,p.y+40-f.y-80);
      if(contact===1){
        const wasHungry=f.hungryVisible;
        g.dead=true;this.chomp(g);f.timesFed++;f.hunger=Math.min(1300,f.hunger+900);
        fadeClassicHungerAfterMeal(f,wasHungry);
        f.eat=f.eat||8;this.sound('CHOMP');break;
      }else if(contact===2&&!f.eat)f.eat=20;
    }
    return true;
  }
  private chaseGekko(f:Gekko):boolean{
    if(f.hunger>=500)return false;
    const food=this.coins.filter(c=>c.kind==='larva'&&!c.collected&&!c.removed);
    if(!food.length)return false;
    const dist=(c:Coin)=>(f.x+40-c.x-36)**2+(f.y+40-c.y-36)**2;
    const target=food.reduce((a,b)=>dist(a)<=dist(b)?a:b);
    if(f.specialTimer>2){
      f.specialTimer=0;const dx=target.x+36-f.x-40,dy=target.y+36-f.y-45,very=f.hunger<=300;
      if(dx&&Math.sign(dx)*f.vx<(very?4:3))f.vx+=Math.sign(dx)*(Math.abs(dx)>4?(very?1.3:1):.1);
      if(dy&&Math.sign(dy)*f.vy<(very?4:3))f.vy+=Math.sign(dy)*(very?1.3:1);
    }
    for(const c of food){
      if(f.x+40>c.x+18&&f.x+40<c.x+54&&f.y+40>c.y+18&&f.y+40<c.y+54){
        const wasHungry=f.hungryVisible;
        c.removed=true;f.timesFed++;f.hunger=Math.min(1000,f.hunger+700);
        fadeClassicHungerAfterMeal(f,wasHungry);
        f.eat=f.eat||8;this.sound('CHOMP');break;
      }else if(!f.eat&&f.x+40>c.x-4&&f.x+40<c.x+76&&f.y+40>c.y-6&&f.y+40<c.y+66)f.eat=20;
    }
    return true;
  }
  private updateGrubber(f:Grubber):void{
    advanceClassicHungerPose(f,!this.alien);
    f.age++;if(!this.alien)f.hunger--;
    if(f.hunger<=0){this.die(f);this.sound('DIE');return;}
    const prey=this.fish.filter(g=>!g.dead&&g.size===0);
    if(f.hunger<900&&prey.length){
      const d=(g:Fish)=>(f.x-g.x)**2+(f.y-g.y)**2;
      const g=prey.reduce((a,b)=>d(a)<=d(b)?a:b);
      if(++f.specialTimer>=5){
        f.specialTimer=0;const dx=g.x+36-f.x-40,very=f.hunger<=300;
        if(dx&&Math.sign(dx)*f.vx<(Math.abs(dx)>12?(very?4:2.5):(very?2.5:1.5)))f.vx+=Math.sign(dx)*(Math.abs(dx)>12?(very?1.5:.8):(very?.8:.6));
      }
      if(f.x+40>g.x&&f.x+40<g.x+80&&f.y+40>g.y-20&&f.y+40<g.y+160&&f.y>=355)f.vy=-14;
      for(const g of prey){
        if(f.x+40>g.x&&f.x+40<g.x+80&&f.y+40>g.y+10&&f.y+40<g.y+70){
          g.dead=true;this.chomp(g);f.timesFed++;f.hunger=Math.min(1400,f.hunger+1000);f.eat=f.eat||12;this.sound('CHOMP');break;
        }else if(!f.eat&&f.x+40>g.x&&f.x+40<g.x+80&&f.y+40>g.y-20&&f.y+40<g.y+160)f.eat=20;
      }
    }else{
      if(f.age%21===0&&this.rand(10)===0)f.state=this.rand(8);
      f.vx=approach(f.vx,[-.5,.5,-1,1,0,0,-2.5,2.5][f.state%8],.1);
    }
    if(!this.alien&&++f.coinTicks>=f.coinInterval){
      f.coinTicks=0;this.coins.push(this.createBoardCoin(f.x+4,f.y-10,'larva',20));
    }
    if(f.bought)f.bought--;
    f.x=clamp(f.x+f.vx/f.speedMod,10,560);
    f.vy+=.4;f.y+=f.vy/f.speedMod;
    if(f.y>=355){f.y=355;f.vy=0;}
    if(!f.bought&&f.y<95)f.y=95;
    advanceClassicGroundPose(f,true);
  }
  private wander(f:Fish):void{
    // Share the normal Guppy movement rules with the validated native
    // kernel; preserve Classic's RNG adapter and existing snapshot schema.
    // Other species and the other game modes remain outside this change.
    if(f.constructor===Fish&&this.mode==='adventure'&&!this.bonusAdventure){
      advanceOrdinarySwimState(f,n=>this.globalRand(n));return;
    }
    // Normal movement-state subset of Fish::Update. Original RNG stream and
    // special named-fish/pet states are not emulated in this milestone.
    if(f.state===0||f.state===1||f.state===2){
      if(!f.bought)f.vy=f.state===0?.5:-.5;
      if(f.specialTimer>39){
        f.specialTimer=0;f.vx=approach(f.vx,f.state===0?0:f.state===1?1:-1,f.state===0?.5:1);
      }
      f.y-=(f.state===0?.25:.5)/f.speedMod;
    }else if(f.state===3||f.state===4){
      if(f.specialTimer>39){f.specialTimer=0;f.vx=approach(f.vx,f.state===3?-1:1,1);f.vy=approach(f.vy,3,1);}
      if(f.y>240)f.state=0;
    }else{
      if(!f.bought)f.vy=f.y>=115?-.5:-.1;
      if(f.specialTimer>39){
        f.specialTimer=0;
        if(f.direction===1){
          f.vx+=f.vx<0?2:1;if(f.x>250){f.direction=-1;f.vx-=2;}
        }else{
          f.vx-=f.vx>0?2:1;if(f.x<175){f.direction=1;f.vx+=2;}
        }
      }
    }
  }
  private updateNativeGuppy(f:Fish):void{
    const streams=nativeStreams(this.random)!;
    const alien=this.aliens.find(a=>!(a instanceof Bilaterus));
    tickNativeGuppy<Food>(f,{
      paused:this.paused,invasion:this.aliens.length>0,firstAlien:alien?(alien instanceof Gus?'gus':'other'):'none',
      order:streams.argumentOrder,global:(n,site)=>streams.global.pick(n,site),
      foods:()=>this.food.map(ref=>({ref,x:ref.x,y:ref.y,type:ref.type,delay:ref.delay,removed:ref.removed,pickedUp:ref.pickedUp,snot:ref.snot})),
      slurp:()=>{this.runtimeSound('slurp','SLURP');this.markNativeMeal();},
      removeFood:p=>{p.removed=true;this.markNativeVisibilityDirty();f.timesFed++;const i=this.food.indexOf(p);if(i>=0)this.food.splice(i,1);},
      grow:()=>{if(f.size===2){this.foodQualityUnlocked=true;this.foodQuantityUnlocked=true;this.oscarUnlocked=true;for(const id of [2,3,4] as const)this.unlockBoardSlot(id);}this.sound('GROW');},
      crowned:()=>this.nativeCrowned(f),
      coin:(x,y,size)=>this.coins.push(this.createBoardCoin(x,y,size===1?'silver':size===2?'gold':size===3?'star':'diamond',20)),
      bubble:(x,y)=>spawnNativeBubble(this.nativeRuntime!,streams,x,y),
      die:(x,y)=>this.nativeStarvation(f,x,y)
    });
    this.tickNativeTargetPhase(f);
  }
  private nativeOscarContext(f:Oscar):NativeOscarWorld<Fish>{
    const streams=nativeStreams(this.random)!;
    const alien=this.aliens.find(a=>!(a instanceof Bilaterus));
    return {
      paused:this.paused,invasion:this.aliens.length>0,firstAlien:alien?(alien instanceof Gus?'gus':'other'):'none',
      order:streams.argumentOrder,global:(n,site)=>streams.global.pick(n,site),
      prey:()=>this.fish.map(ref=>({ref,x:ref.x,y:ref.y,size:ref.size,dead:ref.dead,...(streams.protection?{delay:this.captureDelay(ref)}:{})})),
      chomp:()=>{this.runtimeSound('chomp','CHOMP');this.markNativeMeal();},
      burst:(x,y)=>{if(this.nativeShotList)forNativeOscarBurst(x,y,(n,site)=>streams.seed.pick(n,site),streams.argumentOrder,'Oscar',(sx,sy)=>this.nativeGusShot(sx,sy,1));
       else spawnNativeOscarBurst(this.nativeOscarShots!,this.shots.length+(this.nativeGusShots?.length??0),x,y,(n,site)=>streams.seed.pick(n,site),streams.argumentOrder);},
      removePrey:p=>{if(streams.protection){this.nativeRemoveFish(p);f.timesFed++;return;}p.dead=true;f.timesFed++;const i=this.fish.indexOf(p);if(i>=0)this.fish.splice(i,1);},
      diamond:(x,y)=>this.coins.push(this.createBoardCoin(x,y,'diamond',20)),
      bubble:(x,y)=>spawnNativeBubble(this.nativeRuntime!,streams,x,y),
      die:(x,y)=>this.nativeStarvation(f,x,y)
    };
  }
  private updateNativeOscar(f:Oscar):void{tickNativeOscar(f,this.nativeOscarContext(f));this.tickNativeTargetPhase(f);}
  private nativeUltraContext(f:Ultra):NativeUltraWorld<Oscar>{
    const streams=nativeStreams(this.random)!;
    const alien=this.aliens.find(a=>!(a instanceof Bilaterus));
    return {
      paused:this.paused,invasion:this.aliens.length>0,firstAlien:alien?(alien instanceof Gus?'gus':'other'):'none',
      order:streams.argumentOrder,global:(n,site)=>streams.global.pick(n,site),
      prey:()=>this.oscars.map(ref=>({ref,x:ref.x,y:ref.y,size:ref.size,dead:ref.dead,...(streams.protection?{delay:this.captureDelay(ref)}:{})})),
      chomp:()=>{this.markNativeMeal();this.runtimeSound('chomp','CHOMP');},
      burst:(x,y)=>{if(this.nativeShotList)forNativeOscarBurst(x,y,(n,site)=>streams.seed.pick(n,site),streams.argumentOrder,'Ultra',(sx,sy)=>this.nativeGusShot(sx,sy,1));
       else spawnNativeOscarBurst(this.nativeOscarShots!,this.shots.length+(this.nativeGusShots?.length??0),x,y,(n,site)=>streams.seed.pick(n,site),streams.argumentOrder, 'Ultra');},
      removePrey:p=>{if(streams.protection){this.nativeRemoveFish(p);f.timesFed++;return;}p.dead=true;f.timesFed++;const i=this.oscars.indexOf(p);if(i>=0)this.oscars.splice(i,1);},
      treasure:(x,y)=>this.coins.push(this.createBoardCoin(x,y,'treasure',20)),
      bubble:(x,y)=>spawnNativeBubble(this.nativeRuntime!,streams,x,y),
      die:(x,y)=>this.nativeStarvation(f,x,y)
    };
  }
  private updateNativeUltra(f:Ultra):void{tickNativeUltra(f,this.nativeUltraContext(f));this.tickNativeTargetPhase(f);}
  private updateFish(f:Fish):void{
    if(nativeStreams(this.random)?.protection){if(this.paused||f.dead)return;tickNativeCaptureDelay(f);}
    else if(f.nativeMissileProtection&&f.nativeMissileProtection>0)f.nativeMissileProtection--;
    if(f instanceof Ultra&&nativeStreams(this.random)?.ultras){
      f.nativeGuppyRate??=Math.trunc(Math.abs(f.vx));this.updateNativeUltra(f);return;
    }
    if(f instanceof Oscar&&nativeStreams(this.random)?.oscars){
      f.nativeGuppyRate??=Math.trunc(Math.abs(f.vx));this.updateNativeOscar(f);return;
    }
    if(f.constructor===Fish&&nativeStreams(this.random)?.guppies){
      // Test fixtures or externally inserted guppies must supply a valid rate;
      // actual births and purchases initialize it in createOrdinaryGuppy.
      f.nativeGuppyRate??=Math.trunc(Math.abs(f.vx));this.updateNativeGuppy(f);return;
    }
    const classicHunger=f.constructor===Fish||f instanceof Oscar||f instanceof Breeder||f instanceof Ultra||f instanceof Gekko;
    if(classicHunger)advanceClassicHungerPose(f,!this.alien);
    f.age++;if(!this.alien)f.hunger--;if(f.speedyTimer>0)f.speedyTimer--;
    if(f.hunger===-1)this.say('Fish are hungry! Click to drop food!','hungry',true);
    if(f.hunger===-200){this.say('Fish are REALLY hungry! Click to feed!','really-hungry',true);this.sound('AWOOGA');}
    if(f.hunger===-400)this.say('Fish are about to die of hunger! Click on aquarium!','near-death',true);
    if(f.hunger<=(this.beginner?RULES.beginnerDeath:0)){
      // Breeder::HungryLogic calls Die(true), then Update still performs
      // motion, state RNG, DropCoin and animation for this deferred object.
      // Keep other modes' existing early-return contract in this candidate.
      if(f instanceof Breeder&&this.mode==='adventure'&&!this.bonusAdventure){
        this.updateBreeder(f,true);return;
      }
      if(nativeStreams(this.random)?.protection)this.nativeRemoveFish(f,true,true);else{this.die(f);this.sound('DIE');}return;
    }
    if(f instanceof Breeder){this.updateBreeder(f);return;}
    if(this.protectedGuppy(f)){
      const p=this.activeWadsworth!;f.vx=f.vx<0?-.5:.5;f.vy=0;
      // The classic fish adapter still uses its existing continuous
      // integration and snap-to-target correction. A dead-zone-only port
      // changes campaign-wide deterministic feeding/RNG trajectories.
      f.x=approach(f.x,p.x,Math.abs(f.x-p.x)>50?5:3);
      f.y=approach(f.y,p.y,Math.abs(f.y-p.y)>50?4:3);
    }else if(!(f instanceof Oscar?this.chaseOscar(f):f instanceof Ultra?this.chaseUltra(f):f instanceof Gekko?this.chaseGekko(f):this.chase(f))){
      if(this.activeGumbo&&this.fish.includes(f)){
        const p=this.activeGumbo!,dx=p.x-f.x,dy=p.y-f.y-20;
        if(dx&&Math.sign(dx)*f.vx<4)f.vx+=Math.sign(dx)*(Math.abs(dx)>10?1.3:Math.abs(dx)>5?.2:.05);
        if(dy>5&&f.vy<4)f.vy+=1.3;else if(dy< -5&&f.vy>-3)f.vy-=1;
        if(dy>0&&f.vy<4)f.vy+=.7;else if(dy<0&&f.vy>-3)f.vy-=.5;
      }else this.wander(f);
    }
    f.specialTimer++;if(++f.stateTimer>20){f.stateTimer=0;if(this.rand(10)===0)f.state=this.rand(9)+1;}
    if(!this.alien&&(f instanceof Ultra||f instanceof Oscar||f instanceof Gekko||f.size>=1)&&++f.coinTicks>=(this.petCopies('meryl').some(p=>p.singing)&&!(f instanceof Oscar)&&!(f instanceof Gekko)&&!(f instanceof Ultra)?35:f.coinInterval)){
      f.coinTicks=0;this.coins.push(this.createBoardCoin(Math.trunc(f.x)+(f instanceof Ultra?40:5),Math.trunc(f.y)+(f instanceof Ultra?90:10),f instanceof Ultra?'treasure':f instanceof Gekko?'gekko-pearl':f instanceof Oscar?'diamond':f.size===1?'silver':f.size===2?'gold':f.size===3?'star':'diamond',this.beginner?150:20));
      this.say('Click on coins for extra money!','first-coin',true);
    }
    prepareSwimmingPosition(f,{left:f instanceof Ultra?0:10,right:f instanceof Ultra?480:540,
      top:f instanceof Ultra?75:95,bottom:f instanceof Ultra?310:f instanceof Oscar?360:370});
    if(f.prevVX<0&&f.vx>0)f.turn=-20;
    else if(f.prevVX>0&&f.vx<0)f.turn=20;
    if(f.turn>0)f.turn--;else if(f.turn<0)f.turn++;
    if(f.eat>0)f.eat--;
    if(f.turn){if(f instanceof Ultra)f.eat=0;f.frame=9-Math.trunc(Math.abs(f.turn)/2);}
    else if(f.eat>0)f.frame=9-Math.trunc(f.eat/2);
    else{f.swim=nextOrdinarySwim(f.swim,Math.abs(f.vx)>=2);f.frame=Math.floor(f.swim/2);}
    if(f.growth>0)f.growth--;
    if(f.vx!==0)f.prevVX=f.vx;
    if(!classicHunger&&f.hungerFade>0)f.hungerFade--;
    integrateSwimmingPosition(f);
  }

  private updatePenta(f:Penta):void{
    advanceClassicHungerPose(f,!this.alien);
    f.age++;if(!this.alien)f.hunger--;
    if(f.hunger<=0){this.die(f);this.sound('DIE');return;}
    const stars=this.coins.filter(c=>c.kind==='star'&&!c.collected&&!c.removed);
    if(f.hunger<900&&stars.length){
      const d=(c:Coin)=>(f.x+40-c.x-36)**2+(f.y+40-c.y-36)**2;
      const c=stars.reduce((a,b)=>d(a)<=d(b)?a:b);
      if(++f.specialTimer>=5){
        f.specialTimer=0;const dx=c.x+36-f.x-40,very=f.hunger<=300;
        if(dx&&Math.sign(dx)*f.vx<(Math.abs(dx)>10?(very?6:4.5):(very?2.5:1.5)))f.vx+=Math.sign(dx)*(Math.abs(dx)>10?(very?2.5:1.8):(very?1.2:1));
      }
      for(const c of stars){
        if(f.x+40>c.x+16&&f.x+40<c.x+56&&f.y+40>c.y+16&&f.y+40<c.y+66){
          const wasHungry=f.hungryVisible;
          c.removed=true;f.timesFed++;f.hunger=Math.min(1300,f.hunger+900);
          fadeClassicHungerAfterMeal(f,wasHungry);
          this.coins.push(this.createBoardCoin(f.x+5,f.y-12,'penta-diamond',20));this.sound('BUY');break;
        }
      }
    }else{
      if(f.age%21===0&&this.rand(10)===0)f.state=this.rand(9);
      f.vx=approach(f.vx,[0,-.5,.5,-1,1,0,0,-2.5,2.5][f.state%9],.1);
    }
    if(f.bought)f.bought--;
    f.x=clamp(f.x+f.vx/f.speedMod,10,550);
    if(f.y<359){f.vy+=.4;f.y=Math.min(359,f.y+f.vy/f.speedMod);}else f.vy=0;
    advanceClassicGroundPose(f,false);
  }

  private revealBlip():void{
    const slot=this.config.slotX;
    const keys=['guppyUnlocked','breederUnlocked','foodQualityUnlocked','foodQuantityUnlocked','oscarUnlocked','potionUnlocked','pentaUnlocked','grubberUnlocked','gekkoUnlocked','ultraUnlocked','weaponUnlocked','eggUnlocked'] as const;
    let changed=false;
    if(this.nativeMenu&&keys.some((key,id)=>id in slot&&!this[key]))nativeInvasionSample(this.nativeInvasion!,this.nativeSoundTick,'SONAR',name=>this.sound(name));
    for(const [id,key] of keys.entries())if(id in slot&&!this[key]){this[key]=true;if(this.nativeMenu&&nativeMenuIds.includes(id as NativeMenuId))this.unlockBoardSlot(id as NativeMenuId);changed=true;}
    if(changed&&!this.nativeMenu)this.sound('SONAR');
  }
  private tickBlip(p:Blip):void{
    if(p.nativeMotion){this.tickNativeFishTypePet(p);return;}
    p.tick(n=>this.rand(n),p===this.prestoForm&&p.age<=720?0:this.tickCount,()=>this.revealBlip());
  }
  private tickBoardCoin(coin:Coin):void{
    if(!coin.removed){
      const credit=coin.tick(this.petCopies('seymour').length>0);
      if(this.nativeEconomy){
        // Coin::Remove precedes ReceiveMoney. The actual ordinary list
        // loses the coin before the money label is refreshed.
        if(coin.removed){this.nativePointer?.disable(coin);const i=this.coins.indexOf(coin);if(i>=0)this.coins.splice(i,1);this.markNativeVisibilityDirty();}
        if(credit>0)nativeBoardReceipt(this.nativeEconomyWorld(),credit);
      }else{
        this.money=Math.min(9999999,this.money+credit);
        if(coin.nativeMotion&&this.nativeCoinEarned!==undefined)this.nativeCoinEarned+=credit;
      }
      if(coin.kind==='bomb'&&!coin.collected&&!coin.removed&&coin.age>30){
        const victim=this.livestock.find(f=>!f.dead&&coin.x+36>f.x+10&&coin.x+36<f.x+70&&coin.y+36>f.y+10&&coin.y+36<f.y+70);
        if(victim){victim.dead=true;coin.removed=true;this.sound('EXPLODE');}
      }
    }
  }
  private tickPrego(p:Prego):void{
    if(p.nativeMotion){this.tickNativeFishTypePet(p);return;}
    p.tick(n=>this.rand(n),()=>this.fish.filter(f=>!f.dead).length,(x,y)=>{
      this.fish.push(this.spawnOrdinaryGuppy(x,y));this.sound(classicBirthSound(this,'prego'));
    },!!this.alien);
  }
  private tickGash(p:Gash):void{
    if(p.nativeMotion){this.tickNativeFishTypePet(p);return;}
    p.tick(this.aliens,this.fish,n=>this.rand(n),a=>{
      a.health-=a instanceof Ulysees?3:a instanceof Destructor||a instanceof Gus?.5:3;
      if(this.tickCount%9===0)this.sound('PUNCH');
      if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
    },f=>{f.dead=true;this.chomp(f);this.sound('CHOMP');});
  }
  private tickNativeFishTypePet(p:Prego|Blip|Amp|Gash):void{
    const streams=nativeStreams(this.random)!;
    const f:NativePetFrame={
      id:p instanceof Prego?3:p instanceof Blip?13:p instanceof Amp?16:17,
      x:p.x,y:p.y,vx:p.vx,vy:p.vy,prev:p.prev,turn:p.turn,frame:p.frame,age:p.age,speedMod:p.speedMod,
      motion:p.nativeMotion!,coinTimer:p instanceof Prego?p.birthTicks:p instanceof Amp?p.chargeTicks:p instanceof Gash?p.hungerTicks:0,
      coinInterval:p instanceof Prego?p.birthInterval:p instanceof Amp?p.chargeInterval:p instanceof Gash?1570:0,
      eating:p instanceof Gash?p.eatTicks:0,pulse:p instanceof Amp?p.pulse:0
    };
    type Target=Fish|Sylv;
    tickNativePet<Target>(f,{
      gameTick:this.tickCount,paused:this.paused,rand:(n,site)=>streams.seed.pick(n,site),
      battle:()=>this.aliens.length!==0,
      fish:()=>this.fish.filter(f=>!f.dead).map(ref=>({ref,kind:'fish',x:Math.trunc(ref.x),y:Math.trunc(ref.y)})),
      aliens:()=>this.aliens.map(ref=>({ref,kind:ref instanceof Bilaterus?'bilaterus':'alien',x:ref instanceof Bilaterus&&ref.nativeBilaterus?ref.nativeBilaterus.ix:Math.trunc(ref.x),y:ref instanceof Bilaterus&&ref.nativeBilaterus?ref.nativeBilaterus.iy:Math.trunc(ref.y),
        healing:ref instanceof Psychosquid&&ref.healing})),
      reveal:()=>{if(p instanceof Blip){p.revealed=true;this.revealBlip();}},
      birth:(x,y)=>{const baby=this.spawnOrdinaryGuppy(x,y);this.setNativeBirthDelay(baby,'prego');this.fish.push(baby);this.sound(classicBirthSound(this,'prego'));},
      ready:()=>this.sound('EEL2'),
      damage:t=>{
        const a=t.ref as Sylv;
        a.health-=a instanceof Ulysees?3:a instanceof Destructor||a instanceof Gus?.5:3;
        if(this.nativeSoundTick-(this.nativePunchAt??-1000)>=9){this.nativePunchAt=this.nativeSoundTick;this.sound('PUNCH');}
        const headDied=a.health<=0;
        if(a instanceof Bilaterus&&a.nativeBilaterus){a.active.health=a.health;if(headDied)this.dieNativeBoardBilHead(a);}
        else if(headDied&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
        return headDied;
      },
      eat:t=>{const f=t.ref as Fish;if(streams.protection){this.nativeRemoveFish(f);this.runtimeSound('chomp','CHOMP');}else{f.dead=true;this.chomp(f);this.runtimeSound('chomp','CHOMP');}}
    });
    Object.assign(p,{x:f.x,y:f.y,vx:f.vx,vy:f.vy,prev:f.prev,turn:f.turn,frame:f.frame,age:f.age});
    if(p instanceof Prego){p.birthTicks=f.coinTimer;p.birthInterval=f.coinInterval;}
    else if(p instanceof Amp){p.chargeTicks=f.coinTimer;p.pulse=f.pulse;if(this.nativeVisibility&&!this.paused&&!this.aliens.length&&p.ready)nativeAmpReady(p);}
    else if(p instanceof Gash){p.hungerTicks=f.coinTimer;p.eatTicks=f.eating;}
  }
  private tickAmp(p:Amp):void{
    if(p.nativeMotion){this.tickNativeFishTypePet(p);return;}
    p.tick(n=>this.rand(n),!!this.alien,()=>this.sound('EEL2'));
  }
  private tickBoardAlien(a:Sylv):void{
      if(a instanceof Bilaterus&&a.nativeBilaterus){
        const r=nativeStreams(this.random)!;
        tickNativeBilaterus(a,{
          paused:this.paused,seed:(n,site)=>r.seed.pick(n,site),
          targets:()=>this.livestock.map(ref=>({ref,x:ref.x,y:ref.y,halfSize:ref.halfSize,delay:this.captureDelay(ref),attached:false,eligible:!ref.dead&&!this.protectedGuppy(ref)})),
          eat:(f,x,y,big)=>this.nativeBilEat(f,x,y,big),rattle:()=>this.nativeBilRattle(),die:()=>this.dieNativeBoardBilHead(a)
        });return;
      }
      if(a instanceof Destructor&&a.nativeGround){
        const r=nativeStreams(this.random)!;
        tickNativeGround(a,a instanceof Ulysees,{
          paused:this.paused,seed:(n,site)=>r.seed.pick(n,site),
          hasFish:()=>this.livestock.some(f=>!f.dead),
          targets:()=>this.livestock.map(ref=>({ref,x:ref.x,y:ref.y,halfSize:ref.halfSize,delay:this.captureDelay(ref),attached:this.missiles.some(m=>!m.removed&&m.target===ref),eligible:!ref.dead&&!this.protectedGuppy(ref)})),
          launch:(x,y,f,energy)=>this.spawnNativeMissile(x,y,f,energy),
          sample:name=>this.nativeGroundSample(name),die:()=>this.removeAlien(a)
        });return;
      }
      if(a.nativeSwimmer&&(this.nativeGusShots||this.nativeShotList)){
        const r=nativeStreams(this.random)!;
        tickNativeSwimmer(a,{
          paused:this.paused,seed:(n,site)=>r.seed.pick(n,site),
          fish:()=>this.alienTargets.map(ref=>({ref,x:ref.x,y:ref.y,halfSize:ref.halfSize})),
          eat:f=>{if(r.protection){this.nativeRemoveFish(f);return;}f.dead=true;for(const xs of [this.fish,this.oscars,this.pentas,this.grubbers,this.gekkos,this.breeders,this.ultras]){const i=xs.indexOf(f as never);if(i>=0)xs.splice(i,1);}},
          chomp:()=>this.runtimeSound('chomp','CHOMP'),
          burst:(x,y,large)=>gusFishBurst(r,x,y,large,(x,y,t)=>this.nativeGusShot(x,y,t)),
          roar:()=>this.nativeSwimmerSample('ROAR3'),
          resetMessage:()=>{if(this.nativeMessage)resetNativeMessage(this.nativeMessageWorld(),-1);else if(this.message==='Stop shooting! Alien regains health!')this.messageTicks=0;},
          die:()=>this.removeAlien(a)
        });return;
      }
      if(a instanceof Gus&&a.nativeGus&&(this.nativeGusShots||this.nativeShotList)){
        const r=nativeStreams(this.random)!;
        tickNativeGus(a,{
          paused:this.paused,seed:(n,site)=>r.seed.pick(n,site),
          foods:()=>this.food.filter(p=>!p.removed).map(ref=>({ref,x:ref.x,y:ref.y,delay:ref.delay,type:ref.type,snot:ref.snot})),
          fish:()=>this.alienTargets.map(ref=>({ref,x:ref.x,y:ref.y,halfSize:ref.halfSize})),
          eatFood:p=>{p.removed=true;this.markNativeVisibilityDirty();const i=this.food.indexOf(p);if(i>=0)this.food.splice(i,1);},
          eatFish:f=>{if(r.protection){this.nativeRemoveFish(f);return;}f.dead=true;for(const xs of [this.fish,this.oscars,this.pentas,this.grubbers,this.gekkos,this.breeders,this.ultras]){const i=xs.indexOf(f as never);if(i>=0)xs.splice(i,1);}},
          explode:()=>{this.nativeGusSample('EXPLODE');gusFoodExplosion(r,a.worldX!,a.worldY!,(x,y,t)=>this.nativeGusShot(x,y,t));},
          slurp:()=>this.runtimeSound('slurp','SLURP'),chomp:()=>this.runtimeSound('chomp','CHOMP'),
          burst:(x,y,large)=>gusFishBurst(r,x,y,large,(x,y,t)=>this.nativeGusShot(x,y,t)),
          die:()=>this.removeAlien(a)
        });return;
      }
      const fish=this.alienTargets;
      if(a instanceof Destructor){
        const before=this.missiles.length;
        a.tickWithMissiles(fish,this.missiles,n=>this.rand(n),m=>this.missiles.push(m));
        if(this.missiles.length>before)this.sound(a instanceof Ulysees?'UNLEASH':'MISSLE');
        return;
      }
      const victim=a instanceof Gus?a.tickWithFood(fish,this.food,name=>this.sound(name)):
        a instanceof Psychosquid?a.tick(fish,s=>{this.sound(s);this.messageTicks=0;}):a.tick(fish);
      if(victim){victim.dead=true;this.chomp(victim);this.sound('CHOMP');}
      if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
  }
  private tickBoardMissile(missile:HomingMissile|EnergyBall):void{

      if(missile.removed)return;
      if(missile.nativeMissile){
        tickNativeMissile(missile,{
          paused:this.paused,r:nativeStreams(this.random)!,
          target:()=>({x:missile.target.x,y:missile.target.y,halfSize:missile.target.halfSize,valid:!missile.target.dead&&this.livestock.includes(missile.target)}),
          contactTarget:()=>{
            // The source clears the own target link before calling Die;
            // temporarily exclude this missile from target-death cleanup.
            if(nativeStreams(this.random)?.protection){this.nativeRemoveFish(missile.target,true,true,missile);this.removeNativeMissile(missile);}
            else{missile.removed=true;this.nativeMissileKill(missile.target);missile.removed=false;this.removeNativeMissile(missile);}
          },
          contactReflected:()=>this.nativeReflectedContact(missile as EnergyBall),
          shot:(x,y,t)=>this.nativeGusShot(x,y,t),remove:()=>this.removeNativeMissile(missile)
        });return;
      }
      if(missile instanceof EnergyBall&&missile.reflected){
        const a=missile.collideAlien(this.aliens);if(a&&a.health<=0)this.removeAlien(a);
        if(!missile.removed)missile.tick();
      }else if(this.protectedGuppy(missile.target))missile.removed=true;else missile.tick();
      if(missile.removed)this.sound('EXPLODE');
  }
  private tickBoardDead(d:DeadFish):void{
      if(d.nativeCorpse){
        tickNativeCorpse(d,this.paused,opacity=>{
          const s=this.nativeShadows?.find(s=>s.id===d.nativeShadowId);if(s)s.opacity=opacity;
        },()=>this.removeNativeCorpse(d),()=>this.resurrect(d));
        return;
      }

      d.age++;
      const floor=d.species==='ultra'?310:d.species==='grubber'||d.species==='penta'?370:380;
      d.y=Math.min(floor,d.y+1);
      if(this.hasAngie){
        d.remaining??=125;
        if(d.remaining>105||d.y>=floor-10)d.remaining--;
        if(d.reviveTicks!==undefined&&--d.reviveTicks<=0){this.resurrect(d);d.remaining=0;}
      }
  }
  private tickBoardFood(food:Food):void{
    if(!food.removed){if(food.tick()==='potion-explosion')this.sound('EXPLODE');if(food.snot&&food.pickedUp&&food.removed)this.money=Math.min(9999999,this.money+1);if(food.removed)this.markNativeVisibilityDirty();}
  }

  // Only for the explicit Tank 4 widget experiment. The actual model
  // callbacks are unchanged; this is the mapped Board ordering projection,
  // not a replacement for native FishTypePet/alien state machines.
  private tickProjectedWidgets(visit?:(obj:object,updated:boolean)=>void):readonly object[]{
    const overlay1={},overlay2={};
    if(!this.nativeCrownOrderEnabled)this.restackBilWidgets();
    const activeFish=(xs:Fish[])=>xs.filter(f=>!f.dead);
    const collect=():object[]=>projectedSortMoves<object>({
      overlay1,overlay2,message:this.nativeMessage,shadows:this.nativeShadows,warps:this.nativeWarps,dead:[...this.deadFish.filter(d=>d.nativeCorpse||(d.remaining??125-d.age)>0&&d.age<125),...(this.nativeDeadSwimmers??[])],
      pentas:activeFish(this.pentas),grubbers:activeFish(this.grubbers),food:this.food.filter(f=>!f.removed),
      fish:activeFish(this.fish),oscars:activeFish(this.oscars),gekkos:activeFish(this.gekkos),
      ultras:activeFish(this.ultras),breeders:activeFish(this.breeders),
      crowns:activeFish(this.fish).filter(f=>this.nativeCrownInFront(f)),
      aliens:this.aliens.filter(a=>!(a instanceof Bilaterus)),bilaterus:this.aliens.filter((a):a is Bilaterus=>a instanceof Bilaterus).flatMap(a=>[a,...nativeBilParts(a)]),
      pets:[this.prego,this.zorf,this.blip,this.amp,this.gash,this.brinkley].filter((p):p is NonNullable<typeof p>=>p!==null),
      missiles:nativeStreams(this.random)?.bilaterus?this.missiles.filter(m=>!m.removed):this.missiles.filter(m=>!m.removed&&!(m instanceof EnergyBall)),
      energyBalls:this.nativeBilFragments??this.missiles.filter(m=>!m.removed&&m instanceof EnergyBall),
      shots:this.nativeShotList??[...this.shots.filter(s=>s.age<(s.nativeLaser?15:10)),...(this.nativeOscarShots??[]).filter(s=>s.age<=10),...(this.nativeGusShots??[])],coins:this.coins.filter(c=>!c.removed)
    });
    for(const f of this.livestock)if(f.walterStun)f.walterStun--;
    // Compare identities without allocating all sorted group arrays on each
    // ordinary update. Rebuild the full projection only after a change.
    const matches=(members:ReadonlySet<object>):boolean=>{
      let count=2; // overlays
       if(this.nativeMessage){if(!members.has(this.nativeMessage))return false;count++;}
       for(const s of this.nativeMenu??[]){if(!members.has(s))return false;count++;}
      for(const list of [this.pentas,this.grubbers,this.fish,this.oscars,this.gekkos,this.ultras,this.breeders])
        for(const f of list)if(!f.dead){if(!members.has(f))return false;count++;}
      for(const list of [this.food,this.coins,this.missiles])
        for(const o of list)if(!o.removed){if(!members.has(o))return false;count++;}
      for(const a of this.aliens){if(!members.has(a))return false;count++;if(a instanceof Bilaterus)for(const part of nativeBilParts(a)){if(!members.has(part))return false;count++;}}
       for(const w of this.nativeWarps??[]){if(!members.has(w))return false;count++;}
      for(const p of [this.prego,this.zorf,this.blip,this.amp,this.gash,this.brinkley])if(p!==null){if(!members.has(p))return false;count++;}
      for(const s of this.nativeShadows??[]){if(!members.has(s))return false;count++;}
      for(const d of this.deadFish)if(d.nativeCorpse||(d.remaining??125-d.age)>0&&d.age<125){if(!members.has(d))return false;count++;}
      for(const s of this.nativeShotList??[]){if(!members.has(s))return false;count++;}
      for(const s of this.shots)if(s.age<(s.nativeLaser?15:10)){if(!members.has(s))return false;count++;}
      for(const s of this.nativeOscarShots??[])if(s.age<=10){if(!members.has(s))return false;count++;}
      for(const s of this.nativeGusShots??[]){if(!members.has(s))return false;count++;}
      for(const d of this.nativeDeadSwimmers??[]){if(!members.has(d))return false;count++;}
      for(const f of this.nativeBilFragments??[]){if(!members.has(f))return false;count++;}
      return count===members.size;
    };
    const schedule=new NativeTank4WidgetSchedule(collect,x=>x instanceof HomingMissile||x instanceof EnergyBall||!!this.nativeBilFragments?.includes(x as NativeBilFragment),overlay2,matches,this.nativeWarps&&!this.nativeCrownOrderEnabled?()=>this.restackBilWidgets():undefined,()=>this.nativeMenu??[]);
    if(this.nativeShotList)this.nativeShotSchedule=schedule;
    try{schedule.run(obj=>{
      if(obj===overlay1||obj===overlay2)return;
       if(obj===this.nativeMessage){tickNativeMessage(this.nativeMessageWorld(),this.paused);return;}
       if(this.nativeMenu?.includes(obj as NativeMenuSlot)){tickNativeMenuSlot(obj as NativeMenuSlot,this.paused);return;}
      if(obj instanceof Penta)this.updatePenta(obj);
      else if(obj instanceof Grubber)this.updateGrubber(obj);
      else if(obj instanceof Fish)this.updateFish(obj);
      else if(obj instanceof Food)this.tickBoardFood(obj);
      else if(obj instanceof Coin)this.tickBoardCoin(obj);
      else if(obj instanceof Sylv)this.tickBoardAlien(obj);
      else if(obj instanceof Prego)this.tickPrego(obj);
      else if(obj instanceof Blip)this.tickBlip(obj);
      else if(obj instanceof Amp)this.tickAmp(obj);
      else if(obj instanceof Gash)this.tickGash(obj);
      else if(obj instanceof Zorf)this.tickZorf(obj);
      else if(obj instanceof Brinkley)this.tickBrinkley(obj);
      else if(obj instanceof HomingMissile||obj instanceof EnergyBall)this.tickBoardMissile(obj);
      else if(this.nativeBilFragments?.includes(obj as NativeBilFragment))this.tickBoardBilFragment(obj as NativeBilFragment);
       else if(this.nativeWarps?.includes(obj as NativeWarp))this.tickBoardWarp(obj as NativeWarp);
       else if(this.nativeWarps&&(obj as NativeBilPart).widgetTicks!==undefined)tickNativeBilWidget(obj as NativeBilPart);
      else if(this.nativeShadows?.includes(obj as NativeShadow)){const s=obj as NativeShadow;tickNativeShadow(s,this.nativeShadowOwner(s),this.paused);}
      else if(this.deadFish.includes(obj as DeadFish))this.tickBoardDead(obj as DeadFish);
      else if(this.nativeDeadSwimmers?.includes(obj as NativeDeadSwimmer))this.tickNativeDeadSwimmer(obj as NativeDeadSwimmer);
      else if(this.nativeShotList?.includes(obj as NativeShot))this.tickUnifiedShot(obj as NativeShot);
      else if(this.shots.includes(obj as typeof this.shots[number]))(obj as typeof this.shots[number]).age++;
      else if(this.nativeOscarShots?.includes(obj as NativeOscarShot)){const shot=obj as NativeOscarShot;if(++shot.age>10)this.nativeOscarShots.splice(this.nativeOscarShots.indexOf(shot),1);}
       else if(this.nativeGusShots?.includes(obj as NativeGusShot)){const shot=obj as NativeGusShot;if(tickGusShot(shot))this.nativeGusShots.splice(this.nativeGusShots.indexOf(shot),1);}
    },visit);}finally{this.nativeShotSchedule=undefined;}
    this.clearMissiles();
    this.shots=this.shots.filter(s=>s.age<(s.nativeLaser?15:10));
    if(!this.nativeHostDraw)for(const b of this.aliens)if(b instanceof Bilaterus&&b.nativeBilaterus)nativeBilDrawSideEffect(b);
    return schedule.order;
  }
  private updateHeldInput():boolean{
    if(this.nativeInput){
      if(this.nativeCaptureEnabled&&this.hold){
        if(!(this.nativePointer?.actual&&this.nativePointer.actual&1))this.hold=null;
        else if(this.nativePointer){this.hold.x=this.nativePointer.x;this.hold.y=this.nativePointer.y;}
      }
      if(this.hold)nativeHeldInput(this.nativeInputWorld(this.tickCount-1),this.hold);return false;
    }
    if(this.hold&&(this.alien||this.missiles.length)&&!(this.alien instanceof Gus)&&this.weaponLevel>=12&&this.tickCount-this.hold.since>=5&&this.tickCount%5===0)
      this.shoot(this.hold.x,this.hold.y);
    else if(this.hold&&this.tickCount-this.hold.since>=8&&this.tickCount%(16-this.foodLimit)===0){
      this.dropFood(this.hold.x,this.hold.y,true);if(this.paused)return true;
    }
    return false;
  }
  // Board::Update checks HasAnyFish before the sibling GameObjects update.
  // In normal Adventure Tank 4, PauseGame(true) and Unk04 settle the
  // terminal frame before Food/Fish/Pets/Coin updates. Other modes keep
  // their previous behavior; this remains a scoped experiment.
  private checkNativeBoardGameOver():boolean{
    if(this.waiting||this.livestock.some(f=>!f.dead))return false;
    this.paused=true;
    if(this.nativeEconomy)this.finishNativeSettlement('gameover');else this.money=Math.max(0,Math.min(9999999,this.money+this.pendingMoney));
    this.hold=null;this.waiting='gameover';this.emit({kind:'gameover'});
    return true;
  }
  tick():void{
    if(this.nativeBoardClock&&!this.won){
      this.feedDelay=beginNativeBoardUpdate(this.nativeBoardClock,this.feedDelay);
      if(this.paused){
        // Only the independent Bilaterus siblings' base updates are
        // represented here; don't run active motion callbacks on pause.
        for(const a of this.aliens)if(a instanceof Bilaterus)for(const p of nativeBilParts(a))tickNativeBilWidget(p);
        for(const s of this.nativeMenu??[])tickNativeMenuSlot(s,true);
        if(!this.nativeHostDraw)nativeInvasionDrawSideEffect(this.nativeInvasionWorld(),name=>this.sound(name));
      }
    }
    if(this.paused||this.won)return;
    if(this.tank===5){this.tickFinalBattle();return;}
    this.tickCount++;
    this.refreshNativeVisibility();this.refreshNativePointer();
    if(this.nativeRuntime)updateNativeBubbles(this.nativeRuntime,nativeStreams(this.random)!);
    // Native source compares the integer elapsed seconds using a strict >.
    if(this.timeTrial&&Math.floor(this.tickCount*28/1000)>this.trialDuration){this.finishTimeTrial();return;}
    this.updateChallengePrices();
    if(this.challenge&&this.tickCount===150){this.message='Can you fend off the increasingly hungry aliens?';this.messageTicks=197;}
    if(this.timeTrial&&this.tickCount===150){this.message='How much money can you earn before time runs out?';this.messageTicks=197;}
    if(this.prestoCooldown)this.prestoCooldown--;if(this.prestoWalterCooldown)this.prestoWalterCooldown--;
    this.presto?.tick(n=>this.rand(n));if(!this.nativeMessage&&this.messageTicks>0)this.messageTicks--;if(!this.nativeBoardClock&&this.feedDelay>0)this.feedDelay--;
    if(this.nativeRuntime){
      if(this.updateHeldInput())return;
      if(this.nativeEconomy)tickNativeMoneyFlash(this.nativeEconomy);
      if(this.nativeBoardClock)advanceNativeLighting(this.nativeBoardClock);
      for(const name of nativeAmbientBubbles(this.nativeRuntime,nativeStreams(this.random)!,this.nativeSoundTick))this.sound(name);
    }
    this.sortNativeDrawOrder();
    if(this.nativeInvasion)this.tickNativeInvasionBoard();
    else if(this.nextInvader!=='none'&&!this.alien&&!this.missiles.length){
      if(!this.bonusAdventure&&this.tank===1&&this.level===2&&this.alienTimer===277&&this.warnings<2){
        this.waiting='warning';this.paused=true;this.hold=null;this.emit({kind:'warning',tip:this.warnings++ as 0|1});return;
      }
      if(!this.bonusAdventure&&this.tank===2&&this.level===3&&this.alienTimer===277&&this.warnings===0){
        this.warnings=1;this.waiting='warning';this.paused=true;this.hold=null;this.emit({kind:'warning',tip:2});return;
      }
      this.alienTimer--;
      if(this.alienTimer===225&&this.hasBlip)this.sound('SONAR');
      if(this.alienTimer===275){
        this.alienSpawnX=this.rand(450)+20;this.alienSpawnY=this.rand(195)+105;
        if((this.tank===1||this.tank===2)&&this.level===5||this.tank===4&&(this.nextInvader==='psycho-balrog'||this.nextInvader==='destructor-ulysees'||this.nextInvader==='balrog-bilaterus')){this.alienSpawnX2=this.rand(450)+20;this.alienSpawnY2=this.rand(195)+105;}
        this.message=this.nextInvader==='gus'?'ALIEN SIGNATURE TYPE-G DETECTED':this.nextInvader==='destructor'?'ALIEN SIGNATURE TYPE-D DETECTED':this.nextInvader==='psychosquid'?'ALIEN SIGNATURE TYPE-P DETECTED':this.nextInvader==='ulysees'?'ALIEN SIGNATURE TYPE-U DETECTED':this.nextInvader==='bilaterus'?'ALIEN SIGNATURE TYPE-B DETECTED':this.nextInvader==='mixed'||this.nextInvader==='psycho-balrog'||this.nextInvader==='destructor-ulysees'||this.tank===1&&this.level===5&&this.nextDouble?'MULTIPLE ALIEN SIGNATURES DETECTED':'ENEMY APPROACHING';this.messageTicks=274;this.sound('AWOOGA');
      }
      if(this.alienTimer<=0){
        const dir=()=>this.rand(2)?1:-1;
        if(this.nextInvader==='mixed'||this.tank===1&&this.level===5&&this.nextDouble)this.aliens=[new Sylv(this.alienSpawnX,this.alienSpawnY,dir()),new Sylv(this.alienSpawnX2,this.alienSpawnY2,dir(),false,true)];
        else if(this.nextInvader==='psycho-balrog')this.aliens=[new Psychosquid(this.alienSpawnX,this.alienSpawnY,dir(),n=>this.rand(n)),new Sylv(this.alienSpawnX2,this.alienSpawnY2,dir(),false,true)];
        else if(this.nextInvader==='destructor-ulysees')this.aliens=[new Destructor(this.alienSpawnX,dir()),new Ulysees(this.alienSpawnX2,dir())];
        else if(this.nextInvader==='balrog-bilaterus')this.aliens=[new Sylv(this.alienSpawnX,this.alienSpawnY,dir(),false,true),new Bilaterus(this.alienSpawnX2,this.alienSpawnY2,dir())];
        else if(this.nextInvader==='gus')this.aliens=[new Gus(this.alienSpawnX,this.alienSpawnY,dir())];
        else if(this.nextInvader==='destructor')this.aliens=[new Destructor(this.alienSpawnX,dir())];
        else if(this.nextInvader==='bilaterus')this.aliens=[new Bilaterus(this.alienSpawnX,this.alienSpawnY,dir())];
        else if(this.nextInvader==='ulysees')this.aliens=[new Ulysees(this.alienSpawnX,dir())];
        else if(this.nextInvader==='psychosquid')this.aliens=[new Psychosquid(this.alienSpawnX,this.alienSpawnY,dir(),n=>this.rand(n))];
        else this.aliens=[new Sylv(this.alienSpawnX,this.alienSpawnY,dir(),this.nextInvader==='strong-sylv',this.nextInvader==='balrog')];
        if(this.challenge)this.addChallengeWave();
        for(const a of this.aliens)this.warp(a);
        if(this.tank===1&&this.level===5)this.nextDouble=this.rand(2)===0;
        this.hold=null;this.sound(this.nextInvader==='gus'?'GUFFAW':this.nextInvader==='destructor'?'INTERFER':this.nextInvader==='psychosquid'?'ROAR3':this.nextInvader==='ulysees'?'INTERFER':this.nextInvader==='bilaterus'?'RATTLE':'ROAR');
        if(this.tank===2&&this.level===5){
          if(this.nextInvader==='mixed')this.nextInvader=this.rand(2)?'gus':'destructor';
          if(this.rand(10)===0)this.nextInvader=this.nextInvader==='destructor'?'gus':'destructor';
          else if(this.rand(20)===0)this.nextInvader='mixed';
        }
        if(this.tank===3&&this.level===5)this.nextInvader=this.rand(2)?'psychosquid':'ulysees';
        if(this.tank===3&&this.level===2&&this.rand(10)===0)this.nextInvader=this.nextInvader==='destructor'?'gus':'destructor';
        if(this.tank===4){
          if(this.level===3)this.nextInvader=this.rand(2)?'gus':'psycho-balrog';
          else if(this.level===4)this.nextInvader=this.rand(2)?'bilaterus':'destructor-ulysees';
          else if(this.level===5){const n=this.rand(5);this.nextInvader=n<2?'psycho-balrog':n>3?(this.challenge&&this.challengeWaves>5?'balrog-bilaterus':'bilaterus'):'destructor-ulysees';}
        }
      }
    }
    if(!this.bonusAdventure&&this.tank===1&&this.level<=2&&this.tickCount===150)this.say(this.level===1?'Here are your first fish! Take good care of them!':'On this level you will meet your 1st alien opponent!','first-fish',true);
    if(!this.alien&&!this.missiles.length&&this.alienTimer===30&&this.petCopies('nostradamus').length&&this.rand(100)<50){this.alienTimer=635;this.message='Attack Postponed by Sneeze of Power!';this.messageTicks=185;this.sound('SNEEZE');}
    if(!this.nativeRuntime&&this.updateHeldInput())return;
    // Actual native Board is brought to the back of WidgetManager, and
    // therefore executes before its sorted GameObject siblings. Native
    // paused siblings skip their updates; no synthetic pet birth can
    // occur on this terminal Board frame.
    const nativeBoardBoundary=nativeStreams(this.random)?.guppies===true;
    if(nativeBoardBoundary&&this.checkNativeBoardGameOver()){
      if(this.nativeBoardClock&&!this.nativeHostDraw)nativeInvasionDrawSideEffect(this.nativeInvasionWorld(),name=>this.sound(name));return;
    }
    if(nativeStreams(this.random)?.widgets){this.tickProjectedWidgets();if(this.nativeBoardClock&&!this.nativeHostDraw)nativeInvasionDrawSideEffect(this.nativeInvasionWorld(),name=>this.sound(name));}
    else{
    // Stable iteration order. Exact native mixed-widget priority ordering
    // remains a separate fidelity task.
    const whales=this.petCopies('wadsworth');
    const guard=shouldGuardGuppies(!!this.alien||this.missiles.some(m=>!m.removed),this.challenge,this.challengeWaves,this.fish,
      this.livestock.filter(f=>!f.dead&&!this.fish.includes(f)).length);
    for(const p of whales)p.tick(n=>this.rand(n),guard,renewShelter(whales.length,p.x,p.y,this.fish));
    for(const p of this.petCopies('gumbo'))p.tick(n=>this.rand(n),this.aliens);
    for(const p of this.petCopies('blip'))this.tickBlip(p);
    for(const f of this.livestock)if(f.walterStun)f.walterStun--;
    // Board::SortGameObjects: ground fish, food, guppy, Oscar, larva,
    // Gekko, Ultra, Breeder. This is the fixed-order subset, not a full
    // native live WidgetManager cursor (mid-frame sorts remain separate).
    for(const f of this.pentas)if(!f.dead)this.updatePenta(f);
    for(const f of this.grubbers)if(!f.dead)this.updateGrubber(f);
    for(const food of this.food)this.tickBoardFood(food);
    for(const f of this.fish)if(!f.dead)this.updateFish(f);
    for(const f of this.oscars)if(!f.dead)this.updateFish(f);
    for(const f of this.gekkos)if(!f.dead)this.updateFish(f);
    for(const f of this.ultras)if(!f.dead)this.updateFish(f);
    for(const f of this.breeders)if(!f.dead)this.updateFish(f);
    for(const coin of this.coins)this.tickBoardCoin(coin);
    for(const p of this.petCopies('niko'))p.tick(n=>this.rand(n),()=>{
      this.coins.push(this.createBoardCoin(p.x+1,p.y-2,'pearl'));
    },name=>this.sound(name));
    for(const p of this.petCopies('stinky')){
      const coin=p.tick(this.coins.filter(c=>c.kind!=='larva'&&c.kind!=='bomb'&&(!this.pentas.length||c.kind!=='star')),!!this.alien,n=>this.rand(n));
      if(coin){coin.removed=true;this.money=Math.min(9999999,this.money+coin.value);this.runtimeCoinSound(coin.kind);}
    }
    for(const p of this.petCopies('itchy'))p.tick(this.aliens,n=>this.rand(n),a=>{
      if(a instanceof Psychosquid&&a.healing)return;
      a.health-=a instanceof Ulysees?1:a instanceof Gus||a instanceof Destructor?.25:1;if(this.tickCount%11===0)this.sound('PUNCH');if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
    });
    for(const p of this.petCopies('prego'))this.tickPrego(p);
    // FishTypePet::DropCoin checks both pellet-eating livestock lists.
    // Board::DropFood(direction != 0) is free tier-1 food with an explicit
    // zero cant-eat timer, without the ordinary player drop sound.
    for(const p of this.petCopies('zorf'))this.tickZorf(p);
    for(const p of this.petCopies('clyde')){
      const c=p.tick(this.coins.filter(c=>c.kind!=='larva'&&c.kind!=='bomb'&&(!this.pentas.length||c.kind!=='star')),n=>this.rand(n));
      if(c){c.removed=true;this.money=Math.min(9999999,this.money+c.value);this.runtimeCoinSound(c.kind);}
    }
    for(const p of this.petCopies('vert'))p.tick(n=>this.rand(n),!!this.alien,(x,y)=>this.coins.push(this.createBoardCoin(x,y,'gold',20)));
    for(const p of this.petCopies('rufus'))p.tick(this.aliens,n=>this.rand(n),a=>{
      if(a instanceof Psychosquid&&a.healing)return;
      a.health-=a instanceof Ulysees?.5:a instanceof Destructor?.25:a instanceof Gus?.5:2;
      if(this.tickCount%10===0)this.sound('PUNCH');if(a.health<=0&&(!(a instanceof Bilaterus)||a.settleDamage()))this.removeAlien(a);
    });
    for(const p of this.petCopies('meryl'))p.tick(n=>this.rand(n),!!this.alien,()=>this.sound('SING'));
    for(const p of this.petCopies('amp'))p.tick(n=>this.rand(n),!!this.alien,()=>this.sound('EEL2'));
    for(const p of this.petCopies('gash'))this.tickGash(p);
    for(const p of this.petCopies('angie'))p.tick(this.deadFish,n=>this.rand(n));
    for(const p of this.petCopies('rhubarb'))p.tick([...this.fish,...this.oscars,...this.gekkos],!!this.alien,n=>this.rand(n));
    for(const p of this.petCopies('nimbus'))p.tick(this.coins,this.food,!!this.alien,!!this.pentas.length,n=>this.rand(n));
    for(const p of this.petCopies('seymour'))p.tick(n=>this.rand(n));
    for(const p of this.petCopies('shrapnel'))p.tick(n=>this.rand(n),!!this.alien,(x,y)=>{this.coins.push(this.createBoardCoin(x,y,'bomb',20));this.sound('UNLEASH');});
    this.tickBonusPets();
    for(const a of [...this.aliens])this.tickBoardAlien(a);
    for(const missile of this.missiles)this.tickBoardMissile(missile);
    this.clearMissiles();
    this.shots=this.shots.filter(s=>++s.age<10);
    for(const d of this.deadFish)this.tickBoardDead(d);
    }
    this.fish=this.fish.filter(f=>!f.dead);this.oscars=this.oscars.filter(f=>!f.dead);this.pentas=this.pentas.filter(f=>!f.dead);this.grubbers=this.grubbers.filter(f=>!f.dead);this.gekkos=this.gekkos.filter(f=>!f.dead);this.breeders=this.breeders.filter(f=>!f.dead);this.ultras=this.ultras.filter(f=>!f.dead);this.food=this.food.filter(p=>!p.removed);
    this.coins=this.coins.filter(c=>!c.removed);this.deadFish=this.deadFish.filter(d=>d.nativeCorpse?true:this.hasAngie?(d.remaining??125-d.age)>0:d.age<125);
    if(!this.isSandbox&&!nativeBoardBoundary&&this.livestock.length===0&&!this.waiting){
      this.waiting=this.beginner?'rescue':'gameover';this.paused=true;this.hold=null;this.emit({kind:this.waiting});
    }
  }
}

// Public general name; retain Tank1Model for older callers and tests.
export {Tank1Model as AdventureModel};
