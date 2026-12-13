// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {SecondaryInput} from '../examples/classic/secondary-input.mjs';
function make(){
 let width=640,fail=false,allowed=true;const held=new Set(),actions=[],states=[],normal=[],released=[];
 const canvas={getBoundingClientRect:()=>({left:10,top:20,width,height:480}),
  setPointerCapture(id){if(fail)throw Error('capture failed');held.add(id);},
  hasPointerCapture:id=>held.has(id),
  releasePointerCapture(id){held.delete(id);released.push(id);send('lostpointercapture',id);}};
 const input=new SecondaryInput(canvas,{canStart:()=>allowed,beforeAction:()=>actions.push(['cancel-primary']),
  onAction:(...p)=>actions.push(['right',...p]),onArmed:v=>states.push(v)});
 function send(type,pointerId=1,opts={}){
  let stopped=false;const e={type,pointerId,pointerType:'touch',clientX:110,clientY:140,...opts,
   preventDefault(){},stopImmediatePropagation(){stopped=true;}};
  const handled=type==='pointerdown'?input.down(e):input.event(e);
  assert.equal(handled,stopped);
  if(!stopped)normal.push([type,pointerId]);return handled;
 }
 return {input,send,held,actions,states,normal,released,hide:()=>width=0,show:()=>width=640,
  fail:()=>fail=true,allow:()=>fail=false,block:()=>allowed=false,unblock:()=>allowed=true};
}
test('One armed touch performs one secondary action at logical coordinates',()=>{
 const f=make();f.input.arm(true);f.send('pointerdown');f.send('pointermove');f.send('pointerup');
 assert.deepEqual(f.actions,[['cancel-primary'],['right',100,120]]);
 assert.deepEqual(f.states,[true,false]);assert.equal(f.held.size,0);assert.equal(f.input.owner,null);
 assert.ok(!f.normal.some(r=>r[0]==='pointerdown'||r[0]==='pointermove'||r[0]==='pointerup'));
 f.send('pointerdown',2);assert.deepEqual(f.normal.at(-1),['pointerdown',2]);
});
test('Unarmed touch and mouse pass through without a synthetic action',()=>{
 const f=make();f.send('pointerdown');f.send('pointerup');f.input.arm(true);
 f.send('pointerdown',2,{pointerType:'mouse'});assert.equal(f.actions.length,0);
 assert.equal(f.input.armed,true);assert.equal(f.normal.length,3);
});
test('Invalid geometry does not acquire capture or consume the armed ability',()=>{
 const f=make();f.input.arm(true);f.hide();f.send('pointerdown');f.send('pointermove');f.send('pointerup');
 assert.equal(f.input.owner,null);assert.equal(f.held.size,0);assert.equal(f.actions.length,0);assert.equal(f.input.armed,true);
 f.show();f.send('pointerdown',2);assert.equal(f.input.owner,2);assert.deepEqual(f.actions.at(-1),['right',100,120]);
});
test('Out-of-bounds and nonfinite coordinates do not activate a pet',()=>{
 for(const opts of [{clientX:9},{clientX:650},{clientY:500},{clientX:NaN},{clientY:Infinity}]){
  const f=make();f.input.arm(true);assert.equal(f.send('pointerdown',1,opts),true);
  assert.equal(f.input.owner,null);assert.equal(f.actions.length,0);assert.equal(f.held.size,0);
 }
});
test('Failed capture cannot execute secondary action or block a new attempt',()=>{
 const f=make();f.input.arm(true);f.fail();f.send('pointerdown');assert.equal(f.input.owner,null);
 assert.equal(f.input.armed,true);assert.deepEqual(f.actions,[]);
 f.send('pointerup');f.allow();f.send('pointerdown',2);assert.equal(f.input.owner,2);assert.deepEqual(f.actions.at(-1),['right',100,120]);
});
test('Pen uses the same explicit one-shot auxiliary path',()=>{
 const f=make();f.input.arm(true);f.send('pointerdown',3,{pointerType:'pen'});
 f.send('pointermove',3,{pointerType:'pen'});f.send('pointerup',3,{pointerType:'pen'});
 assert.deepEqual(f.actions,[['cancel-primary'],['right',100,120]]);assert.equal(f.held.size,0);
});
test('Foreign fingers and mouse downs, moves and ups cannot reach ordinary input during auxiliary ownership',()=>{
 const f=make();f.input.arm(true);f.send('pointerdown',1);
 f.send('pointerdown',2);f.held.add(2);f.send('pointermove',2);f.send('pointerdown',3,{pointerType:'mouse'});
 f.send('pointermove',3,{pointerType:'mouse'});f.send('pointerup',2);f.send('pointerup',3,{pointerType:'mouse'});
 assert.equal(f.input.owner,1);assert.deepEqual([...f.held],[1]);
 assert.equal(f.actions.filter(x=>x[0]==='right').length,1);
 assert.ok(!f.normal.some(r=>['pointerdown','pointermove','pointerup'].includes(r[0])));
 f.send('pointerup',1);assert.equal(f.input.owner,null);
});
test('Secondary reset disarms, releases the exact owner and suppressed touch captures',()=>{
 const f=make();f.input.arm(true);f.send('pointerdown',1);f.send('pointerdown',2);f.held.add(2);
 f.input.reset();assert.equal(f.input.owner,null);assert.equal(f.input.armed,false);assert.equal(f.held.size,0);
 f.input.arm(true);f.send('pointerdown',3);assert.equal(f.input.owner,3);
 f.send('lostpointercapture',1);f.send('pointercancel',2);assert.equal(f.input.owner,3);
});
test('Lost capture terminates only that gesture and next finger can acquire',()=>{
 const f=make();f.input.arm(true);f.send('pointerdown',1);f.held.delete(1);f.send('lostpointercapture',1);
 assert.equal(f.input.owner,null);f.input.arm(true);f.send('pointerdown',2);
 f.send('lostpointercapture',1);assert.equal(f.input.owner,2);
 f.send('pointercancel',2);assert.equal(f.input.owner,null);assert.equal(f.held.size,0);
});
test('Blocked host state cannot arm or dispatch an already armed action',()=>{
 const f=make();f.block();f.input.arm(true);assert.equal(f.input.armed,false);
 f.unblock();f.input.arm(true);f.block();f.send('pointerdown',1);assert.equal(f.actions.length,0);
 assert.equal(f.input.armed,false);assert.equal(f.held.size,0);
});
test('Disposal is terminal and does not affect the next canvas controller',()=>{
 const f=make(),next=make();f.input.arm(true);f.send('pointerdown',1);
 next.input.arm(true);next.send('pointerdown',1);f.input.dispose();f.input.dispose();f.input.arm(true);
 assert.equal(f.input.closed,true);assert.equal(f.held.size,0);assert.equal(f.input.armed,false);
 assert.equal(f.send('pointerdown',2),false);assert.deepEqual([...next.held],[1]);assert.equal(next.input.owner,1);
});
test('Reentrant cancellation during primary cleanup prevents stale action dispatch',()=>{
 const f=make();f.input.beforeAction=()=>f.input.reset();f.input.arm(true);f.send('pointerdown',1);
 assert.equal(f.input.owner,null);assert.equal(f.actions.length,0);assert.equal(f.held.size,0);
});
test('Action exception resets the owner while retaining original error',()=>{
 const f=make();const failure=Error('action failed');f.input.onAction=()=>{throw failure;};
 f.input.arm(true);assert.throws(()=>f.send('pointerdown'),e=>e===failure);
 assert.equal(f.input.owner,null);assert.equal(f.held.size,0);assert.equal(f.input.armed,false);
});

test('Primary cleanup exception retires auxiliary capture without hiding the error',()=>{
 const f=make(),error=Error('primary cleanup failed');f.input.beforeAction=()=>{throw error;};
 f.input.arm(true);assert.throws(()=>f.send('pointerdown'),e=>e===error);
 assert.equal(f.input.owner,null);assert.equal(f.held.size,0);assert.equal(f.input.armed,false);
 assert.equal(f.actions.length,0);
});
