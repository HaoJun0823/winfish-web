// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Tank4: Board::Unk14 / m0x2a6 / m0x2a7,
// Fish/Breeder constructor flags, Amp readiness and source Widget hit
// rectangles. Native menus, modals, OS capture and nonordinary pets
// are separate scopes.
export interface NativeVisibilityState {enabled:boolean;dirty:boolean}
export interface VisibleSwimmer {nativeMouseVisible?:boolean;x:number;y:number;dead:boolean}
export interface VisibleAmp {nativeMouseVisible?:boolean;nativeDoFinger?:boolean;ready:boolean;x:number;y:number}
export function initialNativeVisibility():NativeVisibilityState{return {enabled:true,dirty:false};}
export function nativeInitialFishVisible(breeder:boolean,aliens:boolean):boolean{return !breeder||!aliens;}
export function nativeSetVisibility(state:NativeVisibilityState,enabled:boolean,fish:VisibleSwimmer[],breeders:VisibleSwimmer[],amp:VisibleAmp|null){
 state.enabled=enabled;
 for(const f of fish)f.nativeMouseVisible=enabled;
 for(const f of breeders)f.nativeMouseVisible=enabled;
 if(amp?.ready)amp.nativeMouseVisible=enabled;
}
export function nativeRefreshVisibility(state:NativeVisibilityState,fish:VisibleSwimmer[],breeders:VisibleSwimmer[],amp:VisibleAmp|null){
 if(state.dirty){state.dirty=false;nativeSetVisibility(state,state.enabled,fish,breeders,amp);}
}
export function nativeAmpReady(amp:VisibleAmp){
 amp.nativeMouseVisible=true;amp.nativeDoFinger=true;
}
export function nativeAmpDischarge(amp:VisibleAmp){
 amp.nativeMouseVisible=false;amp.nativeDoFinger=false;
}
export interface NativeReceiver<T>{ref:T;kind:'board'|'fish'|'breeder'|'amp'|'coin';x:number;y:number;width:number;height:number;mouseVisible:boolean}
export interface NativeHit<T>{ref:T;kind:NativeReceiver<T>['kind'];localX:number;localY:number}
export function nativeReceiverAt<T>(xs:readonly NativeReceiver<T>[],x:number,y:number):NativeHit<T>|undefined{
 x=Math.trunc(x);y=Math.trunc(y);
 // Ordinary visible, enabled siblings. Source reverses the Widget list.
 for(let i=xs.length-1;i>=0;i--){
  const q=xs[i],lx=x-Math.trunc(q.x),ly=y-Math.trunc(q.y);
  if(q.mouseVisible&&lx>=0&&lx<q.width&&ly>=0&&ly<q.height)return {ref:q.ref,kind:q.kind,localX:lx,localY:ly};
 }
 return undefined;
}
