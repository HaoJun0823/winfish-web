// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePresenter} from '../examples/classic/display.mjs';
const has=(e,x)=>e===x||e instanceof AggregateError&&e.errors.some(c=>has(c,x));
function fixture(fn){
 const old=globalThis.document,calls=[],callbacks=[],failures=[],notices=[];
 const gl={isContextLost:()=>false,deleteTexture:t=>calls.push(['texture',t]),deleteVertexArray:t=>calls.push(['vao',t]),deleteProgram:t=>calls.push(['program',t])};
 const canvas={width:300,height:150,hidden:false,listeners:new Map(),setAttribute(){},getContext:()=>gl,
  addEventListener(k,v){this.listeners.set(k,v);callbacks.push(v);},
  removeEventListener(k,v){calls.push(['remove-listener',k]);if(this.listeners.get(k)===v)this.listeners.delete(k);},
  remove(){calls.push(['canvas']);this.attached=false;}};
 const source={classList:{add(){}},style:{opacity:'1'},width:640,height:480,getBoundingClientRect:()=>({width:640,height:480})};
 const parent={appendChild(c){c.attached=true;}};
 globalThis.document={hidden:false,createElement:()=>canvas};
 try{fn({gl,canvas,source,parent,calls,callbacks,failures,notices,
  create(){const p=new FramePresenter(source,parent,e=>failures.push(e));p.onReleaseFailure=e=>{notices.push(e);throw Error('observer');};return p;}});}
 finally{globalThis.document=old;}
}
test('Presenter ordinary missing WebGL rolls back its provisional canvas and keeps source visible',()=>fixture(f=>{
 f.canvas.getContext=()=>null;const p=f.create();p.set({filter:'sharp',strength:.5});
 assert.equal(f.canvas.width,0);assert.equal(f.canvas.height,0);assert.equal(f.source.style.opacity,'1');assert.equal(p.canvas,null);
 assert.equal(f.failures.length,1);assert.deepEqual(f.notices,[]);p.dispose();
}));
test('Presenter registration and rollback failures retain original and cleanup, detach both listeners and invalidate callbacks',()=>fixture(f=>{
 const initial=Error('add failed'),cleanup=Error('remove failed'),add=f.canvas.addEventListener.bind(f.canvas),remove=f.canvas.removeEventListener.bind(f.canvas);
 f.canvas.addEventListener=(k,v)=>{add(k,v);if(k==='webglcontextrestored')throw initial;};
 f.canvas.removeEventListener=(k,v)=>{remove(k,v);if(k==='webglcontextlost')throw cleanup;};
 const p=f.create();p.set({filter:'sharp',strength:.5});
 assert.deepEqual(f.notices,[cleanup]);assert.equal(p.canvas,null);assert.equal(f.canvas.width,0);assert.equal(f.canvas.height,0);assert.equal(f.canvas.listeners.size,0);
 let prevented=0;f.callbacks[0]({preventDefault(){prevented++;}});f.callbacks[1]();assert.equal(prevented,0);
 assert.equal(f.failures.length,0);assert.throws(()=>p.dispose(),e=>has(e,cleanup));p.dispose();
}));
test('Presenter append failure after attachment is a recoverable fallback when all cleanup succeeds',()=>fixture(f=>{
 const initial=Error('append failed');f.parent.appendChild=c=>{c.attached=true;throw initial;};
 const p=f.create();p.set({filter:'sharp',strength:.5});
 assert.equal(f.canvas.attached,false);assert.equal(f.canvas.width,0);assert.equal(f.canvas.height,0);assert.deepEqual(f.notices,[]);
 assert.deepEqual(f.failures,[initial]);p.dispose();
}));
test('Presenter terminal cleanup drains all GL handles and DOM after texture deletion failure',()=>fixture(f=>{
 const p=f.create();p.set({filter:'sharp',strength:.5});p.texture=1;p.vao=2;p.program=3;
 const fault=Error('texture release failed'),del=f.gl.deleteTexture;f.gl.deleteTexture=t=>{del(t);throw fault;};
 assert.throws(()=>p.dispose(),e=>has(e,fault));assert.deepEqual(f.notices,[fault]);
 assert.deepEqual(f.calls.filter(c=>['texture','vao','program'].includes(c[0])),[['texture',1],['vao',2],['program',3]]);
 assert.equal(p.canvas,null);assert.equal(f.canvas.width,0);assert.equal(f.canvas.height,0);assert.equal(f.source.style.opacity,'1');
 p.dispose();assert.equal(f.calls.filter(c=>c[0]==='canvas').length,1);
}));
test('Presenter shader cleanup attempts both shaders and all published handles after first delete fails',()=>fixture(f=>{
 const p=f.create(),g=f.gl;let next=0;
 Object.assign(g,{createProgram:()=>99,createShader:()=>++next,shaderSource(){},compileShader(){},getShaderParameter:()=>true,attachShader(){},linkProgram(){},deleteShader(s){f.calls.push(['shader',s]);if(s===1)throw Error('shader release failed');}});
 p.set({filter:'sharp',strength:.5});p.draw();
 assert.deepEqual(f.calls.filter(c=>c[0]==='shader'),[['shader',1],['shader',2]]);
 assert.deepEqual(f.calls.filter(c=>c[0]==='program'),[['program',99]]);
 assert.equal(p.canvas,null);assert.equal(f.canvas.width,0);assert.equal(f.notices.length,1);
 assert.throws(()=>p.dispose(),/release/i);
}));
