// SPDX-License-Identifier: AGPL-3.0-only
import {LiveWidgetList} from 'poplib-web/widget-order';
// Mapped ordinary Tank 4 projection of Board::SortGameObjects. The two
// overlays are inert ordering sentinels, not actual render widgets.
// At the start of each tick, Board sorts all mapped objects. Reconciliation
// occurs after each existing Web model callback, not every native side effect.
// Each list is in Board's insertion order. Crowns are moved once as
// ordinary guppies and again after breeders; the duplicate move matters
// to the live cursor, even though the final order contains one entry.
export function projectedSortMoves<T extends object>(groups:{
 overlay1:T;shadows?:T[];dead:T[];warps?:T[];pentas:T[];grubbers:T[];food:T[];fish:T[];oscars:T[];
 gekkos:T[];ultras:T[];breeders:T[];crowns:T[];aliens:T[];bilaterus:T[];
 pets:T[];missiles:T[];energyBalls:T[];shots:T[];coins:T[];message?:T;overlay2:T;
}):T[]{
 const q=groups;
 return [q.overlay1,...(q.shadows??[]),...q.dead,...(q.warps??[]),...q.pentas,...q.grubbers,...q.food,...q.fish,...q.oscars,
  ...q.gekkos,...q.ultras,...q.breeders,...q.crowns,...q.aliens,...q.bilaterus,
  ...q.pets,...q.missiles,...q.energyBalls,...q.shots,...q.coins,...(q.message?[q.message]:[]),q.overlay2];
}
function finalOrder<T extends object>(moves:T[]):T[]{return [...new Set([...moves].reverse())].reverse();}
export class NativeTank4WidgetSchedule<T extends object>{
 private readonly list:LiveWidgetList<T>;
 private readonly stamps=new Set<T>();
 private members:Set<T>;
 constructor(private readonly sortMoves:()=>T[],private readonly isMissile:(x:T)=>boolean=()=>false,
   private readonly overlay2?:T,private readonly matches?:(members:ReadonlySet<T>)=>boolean,private readonly restack?:()=>void,private readonly stationary:()=>T[]=()=>[]){
  this.list=new LiveWidgetList(finalOrder([...stationary(),...sortMoves()]));this.members=new Set(this.list.order);
 }
 reconcile(forceSort=false):void{
  if(!forceSort&&this.matches?.(this.members))return;
  const moves=this.sortMoves(),stationary=this.stationary(),keep=new Set([...stationary,...moves]);
  const current=this.list.order,existing=this.members;
  // Most callbacks do not alter membership; leave the live cursor untouched.
  if(!forceSort&&keep.size===existing.size&&current.every(obj=>keep.has(obj)))return;
  for(const obj of [...current])if(!keep.has(obj))this.list.remove(obj);
  const added=finalOrder([...stationary,...moves]).filter(obj=>!existing.has(obj));
  for(const obj of added)this.list.add(obj);
  // SpawnMissle brings the projectile and overlay2 to front, rather than
  // doing a whole Board sort. Other represented spawns request a full sort.
  // Multiple side effects in one Web callback are a documented projection.
  if(forceSort||added.some(obj=>!stationary.includes(obj)&&!this.isMissile(obj))){this.restack?.();for(const obj of this.restack?this.sortMoves():moves)this.list.front(obj);}
  else if(added.some(obj=>!stationary.includes(obj))&&this.overlay2){for(const obj of added)if(!stationary.includes(obj))this.list.front(obj);this.list.front(this.overlay2);}
  this.members=keep;
 }
 get order():readonly T[]{return this.list.order;}
 run(update:(obj:T)=>void,visit?:(obj:T,updated:boolean)=>void):void{
  this.stamps.clear();
  this.list.visit(obj=>{
   const fresh=!this.stamps.has(obj);visit?.(obj,fresh);
   if(!fresh)return;
   this.stamps.add(obj);update(obj);this.reconcile();
  });
 }
}
