// SPDX-License-Identifier: AGPL-3.0-only
// Coin.cpp, normal Adventure currency objects and Brinkley rewards, no bonus-round/bomb/larva
// or pet collector callbacks. Keep Widget coordinates separate from doubles.
import type {CoinKind} from './Tank1Model.js';
export interface NativeCoinMotion {
 ix:number;iy:number;animationTimer:number;animationFrame:number;
 riseFinished:boolean;pickupPhase:number;pickupX:number;pickupY:number;
}
export function supportsNativeCoin(kind:CoinKind):boolean{
 return ['silver','gold','star','diamond','penta-diamond','gekko-pearl','treasure','bonus-shell1','bonus-shell2','bonus-shell3','bonus-shell4'].includes(kind);
}
export function isBrinkleyReward(kind:CoinKind):boolean{return /^bonus-shell[1-4]$/.test(kind);}
export function initialNativeCoin(x:number,y:number):NativeCoinMotion{
 return {ix:Math.trunc(x),iy:Math.trunc(y),animationTimer:0,animationFrame:0,riseFinished:false,pickupPhase:0,pickupX:0,pickupY:0};
}
interface Currency {
 x:number;y:number;kind:CoinKind;age:number;bottomTicks:number;fade:number;collected:boolean;removed:boolean;
 readonly value:number;nativeMotion?:NativeCoinMotion;
}
export function nativeCoinHit(c:Currency,x:number,y:number):boolean{
 const n=c.nativeMotion!;x=Math.trunc(x);y=Math.trunc(y);
 return !c.removed&&!c.collected&&x>=n.ix&&x<n.ix+72&&y>=n.iy&&y<n.iy+72;
}
// The caller is responsible for actual Widget hit dispatch and sound.
// In source, mDisappearTimer is cancelled by Update, NOT MouseDown.
export function pickupNativeCoin(c:Currency):boolean{
 if(c.removed||c.collected)return false;
 const n=c.nativeMotion!;
 n.pickupPhase=1;n.pickupX=Math.trunc(c.x);n.pickupY=Math.trunc(c.y);c.collected=true;
 return true;
}
export function tickNativeCoin(c:Currency,seymour=false,firstLevel=false):number{
 if(c.removed)return 0;
 const n=c.nativeMotion!;const move=()=>{n.ix=Math.trunc(c.x);n.iy=Math.trunc(c.y);};
 c.age++;if(++n.animationTimer>79)n.animationTimer=0;
 n.animationFrame=Math.trunc(n.animationTimer/(seymour?4:2))%10;
 if(c.fade!==0){
  if(!c.collected){if(--c.fade===0)c.removed=true;return 0;}
  c.fade=0;
 }
 if(c.collected){
  // Preserve the exact branch order and old Widget mY check.
  if(c.x<550)c.x=(550-c.x)/7+c.x;else if(c.x>550)c.x=c.x-(c.x-550)/7;
  if(c.y<30)c.y=(30-c.y)/7+c.y;else if(c.y>30)c.y=c.y-(c.y-30)/7;
  if(n.iy<40){c.removed=true;return c.value;}
 }else if(!(c.kind==='penta-diamond'||isBrinkleyReward(c.kind))||n.riseFinished){
  c.y+=seymour?.8:1.5;
  if(c.y>370){
   c.y=370;c.bottomTicks++;
   if(c.bottomTicks>=(seymour?200:firstLevel?150:20))c.fade=5;
  }
 }else{
  if(c.y<120)n.riseFinished=true;
  else c.y-=c.y>=150?8:c.y>=135?2.5:c.y>=130?1.5:c.y>=125?1:.5;
 }
 move();return 0;
}
