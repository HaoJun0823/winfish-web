// SPDX-License-Identifier: AGPL-3.0-only
// GameObject::GameObject / UpdateCrosshairAnimation / DrawCrosshair.
// Ordinary mapped fish advance at their animation Update, only with an
// attached missile. Board::SpawnMissle and Missle::Remove do not reset it.
export interface NativeTargetMarkerState{nativeCrosshairTimer?:number}
export function advanceNativeTargetMarker(target:NativeTargetMarkerState,attached:boolean):void{
 if(!attached)return;
 const next=((target.nativeCrosshairTimer??0)+1)%20;
 if(next)target.nativeCrosshairTimer=next;
 else delete target.nativeCrosshairTimer; // canonical sparse zero
}
export function nativeTargetMarkerTimer(target:NativeTargetMarkerState,attached:boolean):number|undefined{
 return attached?(target.nativeCrosshairTimer??0):undefined;
}
