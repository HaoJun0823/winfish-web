// SPDX-License-Identifier: AGPL-3.0-only
// Scoped normal Adventure Tank 4 startup: Board ctor / StartGame / SpawnPet,
// Bubble::Bubble, Fish::Init (six global draws), Shadow::Shadow.
// Two-argument call evaluation is compiler-dependent; explicit variant.
import type {NativeRunRandom} from './NativeRandom.js';
type Streams=NativeRunRandom['native'];
export type InitialPet={id:number;x:number;y:number;speedMod:number;prev:number;vx:number;state:number;shadowY:number};
export function nativePair(streams:Streams,xRange:number,xOffset:number,yRange:number,yOffset:number,site='nativePair'):[number,number]{
 const r=(n:number)=>streams.seed.pick(n,site);
 if(streams.argumentOrder==='rtl'){const y=r(yRange)+yOffset;return [r(xRange)+xOffset,y];}
 const x=r(xRange)+xOffset;return [x,r(yRange)+yOffset];
}
export function consumeNativeBubble(streams:Streams){
 const r=(n:number)=>streams.global.pick(n,'Bubble::Bubble');
 let type=r(4);if(type===3)type=r(4);
 const y=r(6)+400,x=r(22)+150,speed=r(6);
 return {type,x,y,speed};
}
// Fish::Init's six global Rand calls. The source does not explicitly
// initialize positive-facing mVX; retain the established zero-storage
// projection (not a claim about uninitialized native heap bytes).
export function nativeFishPetInitialFields(global:Streams['global'],id:number){
 const g=(n:number)=>global.pick(n);
 const negative=g(2)!==0;
 let speedMod=[2,1.8,1.6][g(3)];
 g(200);g(3);const state=g(10);g(200);
 if(id===16)speedMod=.5;
 else if(id===4)speedMod=3; // Zorf overrides the consumed Fish::Init speed roll.
 return {speedMod,prev:negative?-1:1,vx:negative?-.1:0,state};
}
// Feeding pets use the ordinary FishTypePet projection throughout the
// pet-and-higher experimental ladder; no extra species are admitted.
export function nativeTank4SupportsPet(streams:Streams,id:number):boolean{
 return [3,13,16,17].includes(id)||streams.pets&&[4,20].includes(id);
}
export function nativeFishPetConstructorProjection(streams:Streams,id:number){
 if(![3,4,13,16,17,20,21].includes(id))throw Error('Pet outside constructor projection');
 const init=nativeFishPetInitialFields(streams.global,id);
 return id===21?{...init,dropInterval:streams.seed.pick(300,'FishTypePet::Nostradamus/dropInterval')+300}:init;
}
export function nativeTank4Prelude(streams:Streams,pets:readonly number[]){
 if(new Set(pets).size!==pets.length||pets.some(id=>!nativeTank4SupportsPet(streams,id)))throw Error('Pet outside Tank 4 RNG experiment');
 // Scope restricted at the caller: ordinary non-bonus Adventure 4-3/4-4,
 // no cheat, relax mode, screen saver or VT. Inputs at Board ctor entry.
 const r=(n:number)=>streams.seed.pick(n);
 const lighting=[r(640),r(640),r(640)];
 const bubbleCount=r(4)+3;
 const bubbles=Array.from({length:bubbleCount},()=>{
  const [x,y]=nativePair(streams,22,150,6,400);
  return {...consumeNativeBubble(streams),x,y};
 });
 const initialPets:InitialPet[]=[];
 for(const id of [...pets].sort((a,b)=>a-b)){
  // SpawnPet assigns X before Y (not two function arguments).
  const x=r(265)+105,y=r(520)+20;
  // FishTypePet derives from Fish. These six calls use GLOBAL Rand.
  const init=nativeFishPetConstructorProjection(streams,id);
  initialPets.push({id,x,y,...init,shadowY:r(5)+410});
 }
 const [x,y]=nativePair(streams,520,20,265,105);
 // Breeder::Init and ctor execute next in the real model; then Shadow.
 return {lighting,bubbles,pets:initialPets,x,y};
}
