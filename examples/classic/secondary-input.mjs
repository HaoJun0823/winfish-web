// SPDX-License-Identifier: AGPL-3.0-only
import {isTouchPointer,logicalPoint} from './display.mjs';

/** Session-local owner of the optional touch/pen secondary action.
 * All handled pointer events are stopped in the canvas capture phase,
 * before AppBase sees them. The action is still a one-shot down, not
 * a simulated right-button drag or a second game pointer.
 */
export class SecondaryInput{
 constructor(canvas,{canStart=()=>true,beforeAction=()=>{},onAction=()=>{},onArmed=()=>{}}={}){
  this.canvas=canvas;this.canStart=canStart;this.beforeAction=beforeAction;this.onAction=onAction;this.onArmed=onArmed;
  this.armed=false;this.owner=null;this.suppressed=new Set();this.closed=false;this.resetting=false;
 }
 arm(value){
  const next=!!value&&!this.closed&&!this.resetting&&this.owner===null&&this.canStart();
  if(next===this.armed)return;
  this.armed=next;this.onArmed(next);
 }
 stop(event){event.preventDefault();event.stopImmediatePropagation();return true;}
 release(id){
  try{if(this.canvas.hasPointerCapture?.(id))this.canvas.releasePointerCapture(id);}catch{}
 }
 reset(){
  if(this.resetting)return;
  this.resetting=true;
  const ids=new Set(this.suppressed);
  if(this.owner!==null)ids.add(this.owner);
  this.owner=null;this.suppressed.clear();
  try{this.arm(false);}finally{
   try{for(const id of ids)this.release(id);}finally{this.resetting=false;}
  }
 }
 dispose(){if(this.closed)return;this.closed=true;this.reset();}
 down(e){
  if(this.closed||this.resetting)return false;
  const id=e.pointerId;
  if(this.owner!==null){
   // No second ordinary pointer while the auxiliary action owns input.
   this.suppressed.add(id);return this.stop(e);
  }
  // A new down may reuse a pointerId from a gesture whose up was outside
  // the canvas. Only new downs can begin actions.
  this.suppressed.delete(id);
  if(!this.armed||!isTouchPointer(e))return false;
  this.stop(e);this.suppressed.add(id);
  if(!this.canStart()){this.reset();return true;}
  const point=logicalPoint(this.canvas,e.clientX,e.clientY);
  if(!point)return true;
  try{this.canvas.setPointerCapture(id);}catch{
   // Failure to acquire input must not become a pet action or cancel
   // the ordinary pointer. Keep the one-shot armed for an explicit retry.
   this.release(id);return true;
  }
  this.owner=id;
  try{
   this.beforeAction();
   // Primary release may synchronously change screens, retire this
   // session, or reset the auxiliary gesture.
   if(this.owner!==id||this.closed)return true;
   if(!this.armed||!this.canStart()){this.reset();return true;}
   this.arm(false);
   this.onAction(...point);
  }catch(error){this.reset();throw error;}
  return true;
 }
 event(e){
  if(this.closed||this.resetting)return false;
  const id=e.pointerId,owns=this.owner===id,handled=owns||this.suppressed.has(id);
  if(!handled&&!(this.owner!==null&&e.type==='pointermove'))return false;
  this.stop(e);
  if(['pointerup','pointercancel','lostpointercapture'].includes(e.type)){
   if(owns)this.owner=null;
   this.suppressed.delete(id);
   if(e.type!=='lostpointercapture')this.release(id);
  }
  return true;
 }
}
