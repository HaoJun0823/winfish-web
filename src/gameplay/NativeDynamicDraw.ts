// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Tank 4 projection of the upper physical sibling suffix.
// Board::SortGameObjects puts all mapped game objects in canonical
// order, Overlay2 last, while leaving already attached menu slots behind.
// MakeAndUnlockMenuButton appends a slot; SpawnMissle appends a projectile
// then brings Overlay2 to front. Deletion alone does not sort.
import type {NativeMenuSlot} from './NativeBoardUI.js';
import type {HomingMissile} from './Destructor.js';
import type {NativeBilFragment} from './NativeBilaterus.js';
export interface NativeDrawRank {drawRank?:number}
export interface NativeDrawOrder {drawRank:number}
export interface NativeDynamicDrawWorld{
 nativeDrawOrder?:NativeDrawOrder;
 nativeMenu?:NativeMenuSlot[];
 missiles:HomingMissile[];
 nativeBilFragments?:NativeBilFragment[];
}
export type NativeDrawTailEntry=
 |{kind:'overlay';rank:NativeDrawOrder}
 |{kind:'slot';ref:NativeMenuSlot;rank:NativeDrawRank}
 |{kind:'missile';ref:HomingMissile;rank:NativeDrawRank}
 |{kind:'fragment';ref:NativeBilFragment;rank:NativeDrawRank};
export function nativeDrawTail(w:NativeDynamicDrawWorld):NativeDrawTailEntry[]{
 if(!w.nativeDrawOrder)return [];
 const entries:NativeDrawTailEntry[]=[{kind:'overlay',rank:w.nativeDrawOrder}];
 for(const s of w.nativeMenu??[])if(s.drawRank!==undefined)entries.push({kind:'slot',ref:s,rank:s});
 for(const m of w.missiles)if(!m.removed&&m.nativeMissile?.drawRank!==undefined)entries.push({kind:'missile',ref:m,rank:m.nativeMissile});
 for(const f of w.nativeBilFragments??[])if(!f.removed&&f.nativeMissile.drawRank!==undefined)entries.push({kind:'fragment',ref:f,rank:f.nativeMissile});
 return entries.sort((a,b)=>a.rank.drawRank!-b.rank.drawRank!);
}
export function sortNativeDrawTail(w:NativeDynamicDrawWorld):void{
 if(!w.nativeDrawOrder)return;
 for(const s of w.nativeMenu??[])delete s.drawRank;
 for(const m of w.missiles)if(m.nativeMissile)delete m.nativeMissile.drawRank;
 for(const f of w.nativeBilFragments??[])delete f.nativeMissile.drawRank;
 w.nativeDrawOrder.drawRank=0;
}
export function appendNativeDrawTail(w:NativeDynamicDrawWorld,rank:NativeDrawRank,projectile:boolean):void{
 if(!w.nativeDrawOrder)return;
 const ordered=nativeDrawTail(w).map(e=>e.rank).filter(r=>r!==rank);
 // Compact live ranks on insertion. A remove creates no reorder; gaps
 // are allowed until the next insertion. No ever-increasing serial.
 if(projectile){
  const i=ordered.indexOf(w.nativeDrawOrder);ordered.splice(i,1);
  ordered.push(rank,w.nativeDrawOrder);
 }else ordered.push(rank);
 ordered.forEach((r,i)=>r.drawRank=i);
}
export function validNativeDrawTail(w:NativeDynamicDrawWorld,enabled:boolean):boolean{
 const ranks:unknown[]=[...(w.nativeMenu??[]).map(s=>s.drawRank),...w.missiles.map(m=>m.nativeMissile?.drawRank),
  ...(w.nativeBilFragments??[]).map(f=>f.nativeMissile.drawRank)].filter(r=>r!==undefined);
 if(!enabled)return w.nativeDrawOrder===undefined&&ranks.length===0;
 if(!w.nativeDrawOrder)return false;
 ranks.push(w.nativeDrawOrder.drawRank);
 // Bounded sparse ranks (deletion leaves gaps). New insertion always
 // compacts; source-mapped live-list size is separately bounded by save.
 if(ranks.some(r=>typeof r!=='number'||!Number.isSafeInteger(r)||r<0||r>8192)||new Set(ranks).size!==ranks.length)return false;
 // Overlay2 is brought to front of every newly spawned projectile;
 // a slot alone may be later than Overlay2.
 return !w.missiles.some(m=>m.nativeMissile?.drawRank!==undefined&&m.nativeMissile.drawRank>=w.nativeDrawOrder!.drawRank)&&
  !(w.nativeBilFragments??[]).some(f=>f.nativeMissile.drawRank!==undefined&&f.nativeMissile.drawRank>=w.nativeDrawOrder!.drawRank);
}
