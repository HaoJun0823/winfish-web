// SPDX-License-Identifier: AGPL-3.0-only
// GameObject.cpp ctor / UpdateCounters; Breeder::DropCoin;
// FishTypePet::DropCoin (Prego). mCantEatTimer is NOT this counter.
export interface NativeCaptureProtection {nativeCanBeEatenDelay?:number}
export function nativeBirthDelay(virtualTank:boolean,source:'breeder'|'prego',exotic=false):number{
 return virtualTank?(source==='breeder'&&!exotic?150:40):0;
}
export function nativeCaptureDelay(f:NativeCaptureProtection){return f.nativeCanBeEatenDelay??0;}
export function tickNativeCaptureDelay(f:NativeCaptureProtection){
 if(nativeCaptureDelay(f)!==0)f.nativeCanBeEatenDelay=nativeCaptureDelay(f)-1;
}
