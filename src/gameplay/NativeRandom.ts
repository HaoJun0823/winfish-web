// MT19937, based on SexyAppFramework/MTRand.cpp.
// Copyright (C) 1997 - 2002, Makoto Matsumoto and Takuji Nishimura.
// BSD-3-Clause: full notice in LICENSES/MT19937.txt.
// Windows MTRand uses 32-bit words and masks the tempered output to 31 bits.
export interface MTState {index:number; words:number[]}
const uint32=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=0xffffffff;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
export function validMTState(v:unknown):v is MTState {
 return object(v)&&Object.keys(v).length===2&&uint32(v.index)&&v.index<=624&&
  Array.isArray(v.words)&&v.words.length===624&&Array.from(v.words).every(uint32)&&v.words.some(x=>x!==0);
}
export interface NativeDraw {site:string;before:number;after:number;raw:number}
export class NativeMTRand {
 // Observer is diagnostic only, never serialized. Install after construction
 // to trace the first active tick without consuming any random values.
 trace?: (draw:NativeDraw)=>void;
 private readonly mt=new Uint32Array(624);private index=624;
 constructor(seed:number|MTState=4357){
  if(typeof seed==='number'){
   if(!uint32(seed))throw Error('Invalid MT seed');
   this.mt[0]=seed||4357;
   for(let i=1;i<624;i++){const v=this.mt[i-1];this.mt[i]=(Math.imul(1812433253,v^(v>>>30))+i)>>>0;}
  }else{
   if(!validMTState(seed))throw Error('Invalid MT state');
   this.mt.set(seed.words);this.index=seed.index;
  }
 }
 next(site='unmapped'):number{
  const before=this.index;
  if(this.index>=624){
   for(let i=0;i<624;i++){
    const y=(this.mt[i]&0x80000000)|(this.mt[(i+1)%624]&0x7fffffff);
    this.mt[i]=this.mt[(i+397)%624]^(y>>>1)^((y&1)?0x9908b0df:0);
   }
   this.index=0;
  }
  let y=this.mt[this.index++];y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>>18;
  const raw=y&0x7fffffff;this.trace?.({site,before,after:this.index,raw});return raw;
 }
 pick(n:number,site?:string):number{
  if(!uint32(n)||n===0)throw Error('Invalid MT integer range');
  return this.next(site)%n;
 }
 // Native takes and returns float, but calculates the fraction as double.
 nextFloat(n:number):number{
  const f=Math.fround(n);if(!Number.isFinite(f))throw Error('Invalid MT float range');
  return Math.fround(this.next()/0x7fffffff*f);
 }
 snapshot():MTState{return {index:this.index,words:Array.from(this.mt)};}
 // Original Serialize does NOT store the cursor. Do not use it as a Web save.
 nativeBytes():Uint8Array{
  const bytes=new Uint8Array(624*4),view=new DataView(bytes.buffer);
  for(let i=0;i<624;i++)view.setUint32(i*4,this.mt[i],true);
  return bytes;
 }
}
export type NativeArgumentOrder='rtl'|'ltr';
export interface NativeRunState {
 algorithm:'native-mt-tank4-experiment'|'native-mt-tank4-runtime-experiment'|'native-mt-tank4-widget-experiment'|'native-mt-tank4-pet-experiment'|'native-mt-tank4-guppy-experiment'|'native-mt-tank4-oscar-experiment'|'native-mt-tank4-ultra-experiment'|'native-mt-tank4-coin-experiment'|'native-mt-tank4-invasion-experiment'|'native-mt-tank4-gus-experiment'|'native-mt-tank4-swimmer-experiment'|'native-mt-tank4-ground-experiment'|'native-mt-tank4-bilaterus-experiment'|'native-mt-tank4-protection-experiment'|'native-mt-tank4-input-experiment'|'native-mt-tank4-shot-experiment'|'native-mt-tank4-deadfish-experiment'|'native-mt-tank4-warp-experiment'|'native-mt-tank4-board-clock-experiment'|'native-mt-tank4-board-ui-experiment'|'native-mt-tank4-settlement-experiment'|'native-mt-tank4-visibility-experiment'|'native-mt-tank4-capture-experiment'|'native-mt-tank4-modal-experiment'|'native-mt-tank4-held-draw-experiment'|'native-mt-tank4-dynamic-draw-experiment'|'native-mt-tank4-crown-order-experiment';
 argumentOrder:NativeArgumentOrder;
 seed:MTState;
 global:MTState;
}
export function validNativeRunState(v:unknown):v is NativeRunState{
 return object(v)&&Object.keys(v).length===4&&(v.algorithm==='native-mt-tank4-experiment'||v.algorithm==='native-mt-tank4-runtime-experiment'||v.algorithm==='native-mt-tank4-widget-experiment'||v.algorithm==='native-mt-tank4-pet-experiment'||v.algorithm==='native-mt-tank4-guppy-experiment'||v.algorithm==='native-mt-tank4-oscar-experiment'||v.algorithm==='native-mt-tank4-ultra-experiment'||v.algorithm==='native-mt-tank4-coin-experiment'||v.algorithm==='native-mt-tank4-invasion-experiment'||v.algorithm==='native-mt-tank4-gus-experiment'||v.algorithm==='native-mt-tank4-swimmer-experiment'||v.algorithm==='native-mt-tank4-ground-experiment'||v.algorithm==='native-mt-tank4-bilaterus-experiment'||v.algorithm==='native-mt-tank4-protection-experiment'||v.algorithm==='native-mt-tank4-input-experiment'||v.algorithm==='native-mt-tank4-shot-experiment'||v.algorithm==='native-mt-tank4-deadfish-experiment'||v.algorithm==='native-mt-tank4-warp-experiment'||v.algorithm==='native-mt-tank4-board-clock-experiment'||v.algorithm==='native-mt-tank4-board-ui-experiment'||v.algorithm==='native-mt-tank4-settlement-experiment'||v.algorithm==='native-mt-tank4-visibility-experiment'||v.algorithm==='native-mt-tank4-capture-experiment'||v.algorithm==='native-mt-tank4-modal-experiment'||v.algorithm==='native-mt-tank4-held-draw-experiment'||v.algorithm==='native-mt-tank4-dynamic-draw-experiment'||v.algorithm==='native-mt-tank4-crown-order-experiment')&&
  (v.argumentOrder==='rtl'||v.argumentOrder==='ltr')&&validMTState(v.seed)&&validMTState(v.global);
}
export type NativeRunRandom=(()=>number)&{
 native:{seed:NativeMTRand;global:NativeMTRand;argumentOrder:NativeArgumentOrder;runtime:boolean;widgets:boolean;pets:boolean;guppies:boolean;oscars:boolean;ultras:boolean;coins:boolean;invasion:boolean;gus:boolean;swimmers:boolean;ground:boolean;bilaterus:boolean;protection:boolean;input:boolean;shotQueue:boolean;deadfish:boolean;warp:boolean;boardClock:boolean;boardUI:boolean;settlement:boolean;visibility:boolean;capture:boolean;modal:boolean;heldDraw:boolean;dynamicDraw:boolean;crownOrder:boolean};
 bounded:(n:number)=>number;
 snapshotState:()=>NativeRunState;
};
// Inputs are independent states/seeds at Board construction, NOT an assertion
// that identical numeric seeds reproduce a fresh native app session.
export function makeNativeRunRandom(seed:number|NativeRunState,globalSeed?:number,argumentOrder:NativeArgumentOrder='rtl',runtime=false,widgets=false,pets=false,guppies=false,oscars=false,ultras=false,coins=false,invasion=false,gus=false,swimmers=false,ground=false,bilaterus=false,protection=false,input=false,shotQueue=false,deadfish=false,warp=false,boardClock=false,boardUI=false,settlement=false,visibility=false,capture=false,modal=false,heldDraw=false,dynamicDraw=false,crownOrder=false):NativeRunRandom{
 if(typeof seed!=='number'){
  if(!validNativeRunState(seed))throw Error('Invalid native run state');
  argumentOrder=seed.argumentOrder;crownOrder=seed.algorithm==='native-mt-tank4-crown-order-experiment';dynamicDraw=crownOrder||seed.algorithm==='native-mt-tank4-dynamic-draw-experiment';heldDraw=dynamicDraw||seed.algorithm==='native-mt-tank4-held-draw-experiment';modal=heldDraw||seed.algorithm==='native-mt-tank4-modal-experiment';capture=modal||seed.algorithm==='native-mt-tank4-capture-experiment';visibility=capture||seed.algorithm==='native-mt-tank4-visibility-experiment';settlement=visibility||seed.algorithm==='native-mt-tank4-settlement-experiment';boardUI=settlement||seed.algorithm==='native-mt-tank4-board-ui-experiment';boardClock=boardUI||seed.algorithm==='native-mt-tank4-board-clock-experiment';warp=boardClock||seed.algorithm==='native-mt-tank4-warp-experiment';deadfish=warp||seed.algorithm==='native-mt-tank4-deadfish-experiment';shotQueue=deadfish||seed.algorithm==='native-mt-tank4-shot-experiment';input=shotQueue||seed.algorithm==='native-mt-tank4-input-experiment';protection=input||seed.algorithm==='native-mt-tank4-protection-experiment';bilaterus=protection||seed.algorithm==='native-mt-tank4-bilaterus-experiment';ground=bilaterus||seed.algorithm==='native-mt-tank4-ground-experiment';swimmers=ground||seed.algorithm==='native-mt-tank4-swimmer-experiment';gus=swimmers||seed.algorithm==='native-mt-tank4-gus-experiment';invasion=gus||seed.algorithm==='native-mt-tank4-invasion-experiment';coins=invasion||seed.algorithm==='native-mt-tank4-coin-experiment';ultras=coins||seed.algorithm==='native-mt-tank4-ultra-experiment';oscars=ultras||seed.algorithm==='native-mt-tank4-oscar-experiment';guppies=oscars||seed.algorithm==='native-mt-tank4-guppy-experiment';pets=guppies||seed.algorithm==='native-mt-tank4-pet-experiment';widgets=pets||seed.algorithm==='native-mt-tank4-widget-experiment';runtime=widgets||seed.algorithm==='native-mt-tank4-runtime-experiment';
 }else if(globalSeed===undefined)throw Error('Explicit global seed required');
 if(argumentOrder!=='rtl'&&argumentOrder!=='ltr')throw Error('Invalid argument order');
 const board=new NativeMTRand(typeof seed==='number'?seed:seed.seed);
 const global=new NativeMTRand(typeof seed==='number'?globalSeed:seed.global);
 // Callable compatibility: exact [0,1) fraction, but bounded draws must use modulo.
 const random=(()=>board.next()/0x80000000) as NativeRunRandom;
 dynamicDraw=dynamicDraw||crownOrder;heldDraw=heldDraw||dynamicDraw;modal=modal||heldDraw;capture=capture||modal;visibility=visibility||capture;settlement=settlement||visibility;boardUI=boardUI||settlement;boardClock=boardClock||boardUI;warp=warp||boardClock;deadfish=deadfish||warp;shotQueue=shotQueue||deadfish;input=input||shotQueue;protection=protection||input;bilaterus=bilaterus||protection;ground=ground||bilaterus;swimmers=swimmers||ground;gus=gus||swimmers;invasion=invasion||gus;coins=coins||invasion;ultras=ultras||coins;oscars=oscars||ultras;guppies=guppies||oscars;pets=pets||guppies;widgets=widgets||pets;runtime=runtime||widgets;
 random.native={seed:board,global,argumentOrder,runtime,widgets,pets,guppies,oscars,ultras,coins,invasion,gus,swimmers,ground,bilaterus,protection,input,shotQueue,deadfish,warp,boardClock,boardUI,settlement,visibility,capture,modal,heldDraw,dynamicDraw,crownOrder};
 random.bounded=n=>board.pick(n,'model.rand');
 random.snapshotState=()=>({algorithm:crownOrder?'native-mt-tank4-crown-order-experiment':dynamicDraw?'native-mt-tank4-dynamic-draw-experiment':heldDraw?'native-mt-tank4-held-draw-experiment':modal?'native-mt-tank4-modal-experiment':capture?'native-mt-tank4-capture-experiment':visibility?'native-mt-tank4-visibility-experiment':settlement?'native-mt-tank4-settlement-experiment':boardUI?'native-mt-tank4-board-ui-experiment':boardClock?'native-mt-tank4-board-clock-experiment':warp?'native-mt-tank4-warp-experiment':deadfish?'native-mt-tank4-deadfish-experiment':shotQueue?'native-mt-tank4-shot-experiment':input?'native-mt-tank4-input-experiment':protection?'native-mt-tank4-protection-experiment':bilaterus?'native-mt-tank4-bilaterus-experiment':ground?'native-mt-tank4-ground-experiment':swimmers?'native-mt-tank4-swimmer-experiment':gus?'native-mt-tank4-gus-experiment':invasion?'native-mt-tank4-invasion-experiment':coins?'native-mt-tank4-coin-experiment':ultras?'native-mt-tank4-ultra-experiment':oscars?'native-mt-tank4-oscar-experiment':guppies?'native-mt-tank4-guppy-experiment':pets?'native-mt-tank4-pet-experiment':widgets?'native-mt-tank4-widget-experiment':runtime?'native-mt-tank4-runtime-experiment':'native-mt-tank4-experiment',argumentOrder,seed:board.snapshot(),global:global.snapshot()});
 return random;
}
export function nativeStreams(random:()=>number):NativeRunRandom['native']|undefined{
 return (random as Partial<NativeRunRandom>).native;
}
export function boundedRandom(random:()=>number,n:number):number{
 const bounded=(random as Partial<NativeRunRandom>).bounded;
 return bounded?bounded(n):Math.min(n-1,Math.max(0,Math.floor(random()*n)));
}

export function makeNativeRuntimeRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true);
}

export function makeNativeWidgetRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true);
}

export function makeNativePetRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true);
}

export function makeNativeGuppyRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true);
}

export function makeNativeOscarRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true);
}

export function makeNativeUltraRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true);
}

export function makeNativeCoinRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true);
}

export function makeNativeInvasionRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true);
}

export function makeNativeGusRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true);
}

export function makeNativeSwimmerRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeGroundRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeBilaterusRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeProtectionRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeInputRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeShotRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeDeadFishRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeWarpRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeBoardClockRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeBoardUIRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeSettlementRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeVisibilityRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeCaptureRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeModalRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeHeldDrawRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeDynamicDrawRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}

export function makeNativeCrownOrderRandom(seed:number,globalSeed:number,order:NativeArgumentOrder='rtl'):NativeRunRandom{
 return makeNativeRunRandom(seed,globalSeed,order,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true,true);
}
