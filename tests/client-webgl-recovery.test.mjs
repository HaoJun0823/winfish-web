// SPDX-License-Identifier: AGPL-3.0-only
// Structural WebGL call/state checks only, not real GL or shader pixels.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePresenter} from '../examples/classic/display.mjs';
function fixture(){
 const calls=[],made=[],deleted=[],failures=[];let lost=false,epoch=0,serial=0;
 const create=kind=>{const value={kind,epoch,id:++serial};made.push(value);return value;};
 const constants=['VERTEX_SHADER','FRAGMENT_SHADER','COMPILE_STATUS','LINK_STATUS','TEXTURE0','TEXTURE_2D','TEXTURE_WRAP_S','TEXTURE_WRAP_T','CLAMP_TO_EDGE','UNPACK_FLIP_Y_WEBGL','TEXTURE_MIN_FILTER','TEXTURE_MAG_FILTER','NEAREST','LINEAR','RGBA','UNSIGNED_BYTE','TRIANGLES'];
 const gl=Object.fromEntries(constants.map((name,i)=>[name,i+1]));gl.NO_ERROR=0;
 gl.isContextLost=()=>lost;gl.getError=()=>0;
 for(const name of ['Shader','Program','Texture','VertexArray']){
  gl['create'+name]=()=>{assert.equal(lost,false,'allocation during loss');return create(name);};
  gl['delete'+name]=value=>{assert.equal(lost,false,'delete during loss');if(value){assert.equal(value.epoch,epoch,'deleting invalid prior context object');assert.ok(!deleted.includes(value),'double delete');deleted.push(value);}};
 }
 for(const name of ['shaderSource','compileShader','attachShader','linkProgram','useProgram','bindVertexArray','activeTexture','bindTexture','texParameteri','pixelStorei','viewport','uniform1i','uniform1f','texImage2D','texSubImage2D','drawArrays'])gl[name]=(...args)=>{assert.equal(lost,false,'GL call during loss: '+name);calls.push({name,args});for(const value of args)if(value?.epoch!==undefined)assert.equal(value.epoch,epoch,'stale GL object in '+name);};
 gl.getShaderParameter=gl.getProgramParameter=()=>true;gl.getUniformLocation=(p,name)=>({epoch,name});
 class Canvas extends EventTarget{style={};hidden=false;removed=false;setAttribute(){}getContext(){return gl;}remove(){this.removed=true;}}
 const source={classList:{add(){}},style:{},width:8,height:6,getBoundingClientRect:()=>({width:64,height:48})};
 const parent={appendChild(c){this.child=c;}},document={hidden:false,createElement:()=>new Canvas()};
 const p=new FramePresenter(source,parent,e=>failures.push(e.message));
 const loss=(dispatch=true)=>{lost=true;if(dispatch){const e=new Event('webglcontextlost',{cancelable:true});assert.equal(parent.child.dispatchEvent(e),false);}};
 const restore=()=>{lost=false;epoch++;parent.child.dispatchEvent(new Event('webglcontextrestored'));};
 return {gl,source,parent,document,p,calls,made,deleted,failures,loss,restore};
}
async function withFixture(run){const f=fixture(),old=globalThis.document;globalThis.document=f.document;try{await run(f);}finally{globalThis.document=old;}}
test('FramePresenter restores fresh program/VAO/texture and forces a full upload at unchanged dimensions',()=>withFixture(({p,source,calls,loss,restore,failures})=>{
 p.set({filter:'scale2x',strength:.5});p.draw();const old=[p.program,p.vao,p.texture];assert.equal(source.style.opacity,'0');assert.equal(calls.filter(c=>c.name==='texImage2D').length,1);
 p.draw();assert.equal(calls.filter(c=>c.name==='texSubImage2D').length,1);
 loss();const before=calls.length;p.draw();assert.equal(calls.length,before);assert.equal(source.style.opacity,'1');assert.ok(p.canvas.hidden);assert.equal(p.gpuFailed,false);
 restore();assert.equal(calls.length,before);assert.equal(p.uploadedW,undefined);assert.equal(p.program,null);p.draw();
 assert.ok(old.every((v,i)=>v!==[p.program,p.vao,p.texture][i]));assert.equal(calls.filter(c=>c.name==='texImage2D').length,2);assert.equal(source.style.opacity,'0');assert.deepEqual(failures,[]);p.dispose();
}));
test('driver loss before DOM notification, filter change and resize preserve settings and defer rebuilding',()=>withFixture(({p,gl,source,calls,loss,restore})=>{
 p.set({filter:'sharp',strength:.5});p.draw();loss(false);const before=calls.length;p.draw();assert.equal(calls.length,before);assert.equal(p.contextLost,true);loss();
 p.set({filter:'smooth',strength:.8});source.width=10;restore();p.draw();assert.equal(calls.length,before);p.set({filter:'sharp',strength:.8});p.draw();
 assert.equal(p.uploadedW,10);assert.equal(p.mode,'sharp');assert.equal(p.strength,.8);assert.ok(calls.some(c=>c.name==='texParameteri'&&c.args[2]===gl.LINEAR));assert.ok(calls.some(c=>c.name==='uniform1f'&&c.args[1]===.8));p.dispose();
}));
test('repeat loss/restoration and disposal during loss never delete invalid handles or resurrect detached canvas',()=>withFixture(({p,parent,calls,loss,restore,failures})=>{
 p.set({filter:'scale2x',strength:.5});p.draw();for(let i=0;i<2;i++){loss();restore();p.draw();}
 loss();const canvas=parent.child,count=calls.length;p.dispose();p.dispose();assert.ok(canvas.removed);restore();p.draw();p.set({filter:'sharp',strength:1});assert.equal(calls.length,count);assert.equal(p.canvas,null);assert.deepEqual(failures,[]);
 const e=new Event('webglcontextlost',{cancelable:true});assert.equal(canvas.dispatchEvent(e),true);
}));
test('non-context failure cleans partially allocated GL handles and falls back exactly once',()=>withFixture(({p,gl,made,deleted,source,failures})=>{
 gl.createTexture=()=>null;p.set({filter:'sharp',strength:.5});p.draw();p.draw();assert.equal(p.gpuFailed,true);assert.equal(source.style.opacity,'1');assert.equal(p.program,null);assert.equal(p.texture,null);assert.equal(p.vao,null);
 assert.deepEqual(failures,['Texture allocation failed']);assert.ok(made.every(v=>deleted.includes(v)));p.dispose();
}));
test('context loss during upload is recoverable and does not trigger permanent fallback',()=>withFixture(({p,gl,loss,restore,failures})=>{
 const original=gl.texImage2D;gl.texImage2D=()=>{loss(false);throw Error('context interrupted');};p.set({filter:'sharp',strength:.5});p.draw();assert.equal(p.contextLost,true);assert.equal(p.gpuFailed,false);loss();restore();gl.texImage2D=original;p.draw();assert.equal(p.contextLost,false);assert.equal(p.canvas.hidden,false);assert.deepEqual(failures,[]);p.dispose();
}));

test('Zero source dimensions or empty layout suspend the effect without reallocating or permanently disabling it',()=>withFixture(({p,source,calls,made,failures})=>{
 p.set({filter:'sharp',strength:.55});p.draw();const before=calls.length,count=made.length;
 source.width=0;p.draw();assert.equal(calls.length,before);assert.equal(source.style.opacity,'1');assert.ok(p.canvas.hidden);
 source.width=8;source.getBoundingClientRect=()=>({width:0,height:48});p.draw();assert.equal(calls.length,before);
 source.getBoundingClientRect=()=>({width:64,height:48});p.draw();
 assert.equal(p.canvas.hidden,false);assert.equal(made.length,count);assert.deepEqual(failures,[]);p.dispose();
}));
test('An empty source before first draw does not create any GPU handles',()=>withFixture(({p,source,made,failures})=>{
 source.height=0;p.set({filter:'scale2x',strength:.55});p.draw();assert.equal(made.length,0);
 assert.ok(p.canvas.hidden);assert.equal(p.gpuFailed,false);source.height=6;p.draw();assert.ok(made.length>0);
 assert.equal(p.canvas.hidden,false);assert.deepEqual(failures,[]);p.dispose();
}));
test('A failure while attaching the presentation canvas removes partial DOM and listeners',()=>withFixture(({p,parent,source,failures})=>{
 parent.appendChild=c=>{parent.child=c;throw Error('mount failed');};
 p.set({filter:'sharp',strength:.55});
 assert.deepEqual(failures,['mount failed']);assert.equal(p.canvas,null);assert.equal(p.gl,null);
 assert.ok(parent.child.removed);assert.equal(source.style.opacity,'1');
 assert.equal(parent.child.dispatchEvent(new Event('webglcontextlost',{cancelable:true})),true);
 p.dispose();
}));
test('Ordinary exceptions at every shader construction stage clean all allocated handles once',async()=>{
 for(const [method,n] of [['shaderSource',1],['compileShader',2],['attachShader',2],['linkProgram',1]]){
  await withFixture(({p,gl,made,deleted,failures})=>{
   const original=gl[method];let calls=0;
   gl[method]=(...args)=>{if(++calls===n)throw Error(method+' interrupted');return original(...args);};
   p.set({filter:'scale2x',strength:.55});p.draw();p.draw();
   assert.deepEqual(failures,[method+' interrupted']);
   assert.ok(made.length>0);assert.ok(made.every(x=>deleted.includes(x)));
   assert.equal(deleted.length,made.length);p.dispose();
  });
 }
});
test('Shader setup loss does not delete invalid handles; restores with new shader epoch',()=>withFixture(({p,gl,loss,restore,made,deleted,failures})=>{
 const compile=gl.compileShader;let count=0;
 gl.compileShader=(...args)=>{if(++count===2){loss(false);throw Error('context lost while compiling');}return compile(...args);};
 p.set({filter:'sharp',strength:.55});p.draw();
 assert.ok(p.contextLost);assert.equal(p.gpuFailed,false);assert.deepEqual(failures,[]);
 const invalid=made.slice();assert.equal(deleted.length,0);
 loss();restore();gl.compileShader=compile;p.draw();assert.equal(p.canvas.hidden,false);
 assert.ok(!invalid.includes(p.program));p.dispose();assert.ok(deleted.every(x=>!invalid.includes(x)));
}));
test('A restoration notification without prior loss does not orphan live resources',()=>withFixture(({p,parent,made,deleted,failures})=>{
 p.set({filter:'sharp',strength:.55});p.draw();const old=[p.program,p.vao,p.texture],count=made.length;
 parent.child.dispatchEvent(new Event('webglcontextrestored'));p.draw();
 assert.deepEqual([p.program,p.vao,p.texture],old);assert.equal(made.length,count);
 p.dispose();assert.equal(deleted.length,made.length);assert.deepEqual(failures,[]);
}));
