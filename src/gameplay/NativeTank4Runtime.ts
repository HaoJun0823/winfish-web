// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Tank 4, no bubbulator or cheat. Board's BubbleMgr
// has no automatic global spawning (SetBubbleConfig(0,0), maxFish=0).
import type {NativeRunRandom} from './NativeRandom.js';
import {consumeNativeBubble,nativePair} from './NativeTank4Start.js';
type Streams=NativeRunRandom['native'];
export interface NativeBubble {type:number;x:number;y:number;vy:number;shake:number}
export interface NativeRuntimeState {bubbles:NativeBubble[];slurpAt:number;chompAt:number;pointsAt:number;zapAt:number;zzamAt:number;ricochetAt:number;bubblesAt:number}
const speeds=[2,2.5,3,Math.fround(3.2),Math.fround(2.3),Math.fround(2.8)];
type InitialBubble=ReturnType<typeof consumeNativeBubble>;
const fromInitial=(b:InitialBubble):NativeBubble=>({type:b.type,x:b.x,y:b.y,vy:speeds[b.speed],shake:0});
export function createNativeRuntime(bubbles:InitialBubble[]):NativeRuntimeState {
 return {bubbles:bubbles.map(fromInitial),slurpAt:-1000,chompAt:-1000,pointsAt:-1000,zapAt:-1000,zzamAt:-1000,ricochetAt:-1000,bubblesAt:-1000};
}
export function spawnNativeBubble(s:NativeRuntimeState,r:Streams,x:number,y:number,limit=30):void{
 if(s.bubbles.length>=limit)return;
 s.bubbles.push(fromInitial({...consumeNativeBubble(r),x,y}));
}
export function updateNativeBubbles(s:NativeRuntimeState,r:Streams):void{
 for(const b of s.bubbles){
  b.shake=r.global.pick(2,'Bubble::Update');
  b.y=Math.fround(b.y-b.vy);
 }
 s.bubbles=s.bubbles.filter(b=>b.y>=82);
}
type Timer=Exclude<keyof NativeRuntimeState,'bubbles'>;
function canPlay(s:NativeRuntimeState,key:Timer,tick:number):boolean{
 if(tick-s[key]<3)return false;
 s[key]=tick;return true;
}
export function nativeAmbientBubbles(s:NativeRuntimeState,r:Streams,tick:number):string[]{
 if(r.seed.pick(1000,'Board::Update/bubbleChance')!==0)return [];
 const count=r.seed.pick(3,'Board::Update/bubbleCount')+2;
 for(let i=0;i<count;i++)if(s.bubbles.length<50){
  const [x,y]=nativePair(r,22,150,6,400,'Board::SpawnRandomBubble');
  spawnNativeBubble(s,r,x,y,50);
 }
 return canPlay(s,'bubblesAt',tick)?['BUBBLES']:[];
}
// These are Board functions, not a generic event-name interceptor. A caller
// must establish that the Web action invokes the corresponding native path.
export function nativeSound(s:NativeRuntimeState,r:Streams,tick:number,kind:'slurp'|'chomp'|'points'|'splash'|'zap',flag=false):string[]{
 const pick=(n:number)=>r.seed.pick(n,'Board::Play'+kind+'Sound');
 switch(kind){
 case 'slurp':
  if(!canPlay(s,'slurpAt',tick))return [];
  return [pick(5)===0?'SLURP3':pick(5)===1?'SLURP2':'SLURP'];
 case 'chomp':{
  if(!canPlay(s,'chompAt',tick))return [];
  const sound=pick(3)===0?'CHOMP2':'CHOMP';
  return [flag?'SLURP':sound];
 }
 case 'points':{
  if(!canPlay(s,'pointsAt',tick))return [];
  const n=pick(4);return [n===0||flag?'POINTS':'POINTS'+(n+1)];
 }
 case 'splash':{const n=pick(3);return [n===0?'SPLASH':'SPLASH'+(n+1)];}
 case 'zap':{
  const both=pick(2)!==0, sounds:string[]=[];
  if(canPlay(s,'zapAt',tick))sounds.push('ZAP');
  if(both&&canPlay(s,'zzamAt',tick))sounds.push('ZZAM');
  if(pick(10)===0&&canPlay(s,'ricochetAt',tick))sounds.push('RICOCHET');
  return sounds;
 }
 }
}
export function validNativeRuntime(s:NativeRuntimeState,tick:number):boolean{
 return s.bubbles.length<=50&&s.bubbles.every(b=>Number.isInteger(b.type)&&b.type>=0&&b.type<=3&&
  Number.isInteger(b.shake)&&b.shake>=0&&b.shake<=1&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&
  Math.fround(b.x)===b.x&&Math.fround(b.y)===b.y&&speeds.includes(b.vy))&&
  ([s.slurpAt,s.chompAt,s.pointsAt,s.zapAt,s.zzamAt,s.ricochetAt,s.bubblesAt]).every(n=>Number.isInteger(n)&&n>=-1000&&n<=tick);
}
