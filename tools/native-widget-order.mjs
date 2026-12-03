// SPDX-License-Identifier: AGPL-3.0-only
// Diagnostic model: WidgetContainer.cpp AddWidget/RemoveWidget,
// BringToFront/PutBehind and UpdateAll. Equal-z flat sibling lists only.
// IDs denote persistent object identity, not reusable array slots.
// A live list cursor survives insertions; deleting/moving the current
// list node advances it to the old successor. Update stamps are per frame.
export class NativeFlatOrder{
 constructor(ids=[]){
  if(new Set(ids).size!==ids.length)throw Error('Duplicate widget identity');
  this.order=[...ids];this.running=false;this.cursor=null;this.modified=false;
 }
 add(id){if(!this.order.includes(id))this.order.push(id);}
 remove(id){
  const i=this.order.indexOf(id);if(i<0)return false;
  if(this.running&&this.cursor===id){this.cursor=this.order[i+1]??null;this.modified=true;}
  this.order.splice(i,1);return true;
 }
 front(id){if(this.remove(id))this.add(id);}
 behind(id,ref){
  if(id===ref)return;
  if(!this.remove(id))return;
  const i=this.order.indexOf(ref);if(i<0)this.order.push(id);else this.order.splice(i,0,id);
 }
 frame(update){
  if(this.running)throw Error('Reentrant frame');
  this.running=true;this.cursor=this.order[0]??null;
  const visited=[],updated=[],stamped=new Set();
  try{
   while(this.cursor!==null){
    const id=this.cursor;this.modified=false;visited.push(id);
    if(!stamped.has(id)){stamped.add(id);updated.push(id);update(id,this);}
    if(!this.modified)this.cursor=this.order[this.order.indexOf(id)+1]??null;
   }
   return {visited,updated,order:[...this.order]};
  }finally{this.running=false;this.cursor=null;this.modified=false;}
 }
}
// Current PopLib UpdateAll takes a copy of siblings after its own Update.
// This diagnostic comparison intentionally excludes the owning container.
export class SnapshotFlatOrder extends NativeFlatOrder{
 frame(update){
  const visited=[],updated=[];
  for(const id of [...this.order])if(this.order.includes(id)){
   visited.push(id);updated.push(id);update(id,this);
  }
  return {visited,updated,order:[...this.order]};
 }
}
const birthOrder=['board','overlay1','guppy','oscar','ultra','breederA','breederB','pet','coin','overlay2'];
// Representative equal-z subset of Board::SortGameObjects, not a trace
// of the native binary. Board itself is not brought to front.
export const nativeOrderCases=[
 {id:'append',initial:['a','b','c'],at:'a',actions:[['add','d']]},
 {id:'insert-before-cursor',initial:['a','b','c'],at:'b',actions:[['add','d'],['behind','d','a']]},
 {id:'remove-current',initial:['a','b','c'],at:'a',actions:[['remove','a'],['add','d']]},
 {id:'move-current-to-front',initial:['a','b','c'],at:'a',actions:[['front','a']]},
 {id:'move-successor-before-cursor',initial:['a','b','c'],at:'b',actions:[['behind','c','a']]},
 {id:'remove-last-append',initial:['a','b'],at:'b',actions:[['remove','b'],['add','d']]},
 {id:'birth-full-sort',initial:birthOrder,at:'breederA',actions:[
  ['add','baby'],...['overlay1','guppy','baby','oscar','ultra','breederA','breederB','pet','coin','overlay2'].map(id=>['front',id])
 ]},
 {id:'birth-full-sort-with-unmoved-tail',initial:[...birthOrder.slice(0,6),'unmoved',...birthOrder.slice(6)],at:'breederA',actions:[
  ['add','baby'],...['overlay1','guppy','baby','oscar','ultra','breederA','breederB','pet','coin','overlay2'].map(id=>['front',id])
 ]}
];
export function runOrderCase(spec,Order=NativeFlatOrder){
 const list=new Order(spec.initial);
 let fired=false;
 const first=list.frame((id,order)=>{
  if(id===spec.at&&!fired){fired=true;for(const [op,...args] of spec.actions)order[op](...args);}
 });
 return {first,second:list.frame(()=>{})};
}
