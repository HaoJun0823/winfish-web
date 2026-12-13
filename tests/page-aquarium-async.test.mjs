// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Image,ImageLoader,ResourceManager} from 'poplib-web';
import {PageAquarium} from '../examples/classic/page-aquarium.mjs';
const ids=['IMAGE_AQUARIUM1','IMAGE_BUBBLES','IMAGE_SIMSWIM1','IMAGE_SIMSWIM2','IMAGE_SIMSWIM3'];
const manifest='<ResourceManifest><Resources id="G">'+ids.map((id,i)=>`<Image id="${id}" path="${i}.tga" noalpha=""/>`).join('')+'</Resources></ResourceManifest>';
const pixels=()=>({width:8,height:8,data:new Uint8ClampedArray(8*8*4).fill(255)});
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function source(name,block){
 const started=deferred(),gate=deferred(),reads=[];
 return {name,reads,started,gate,
  async readText(path){reads.push(path);if(block==='manifest'){started.resolve();return gate.promise;}return manifest;},
  async readPixels(path){reads.push(path);if(path===block){started.resolve();return gate.promise;}return pixels();}};
}
function fixture(){
 const sessions=[],errors=[],container={hidden:true,children:[],replaceChildren(...nodes){this.children=nodes;}};
 const aq=new PageAquarium(container,e=>errors.push(e.message),src=>{
  const made=[],released=[];
  const renderer={canvas:{name:src.name},destroyed:0,draws:0,
   render(){assert.equal(this.destroyed,0);this.draws++;},
   destroy(){assert.equal(++this.destroyed,1);assert.equal(released.length,made.length);}};
  const loader=new ImageLoader(src,(p)=>{assert.equal(renderer.destroyed,0);const im=new Image(p.width,p.height,p);made.push(im);return im;},
   im=>{assert.equal(renderer.destroyed,0);assert.ok(!released.includes(im));released.push(im);});
  const manager=new ResourceManager(loader);
  sessions.push({renderer,manager,made,released});
  return {renderer,manager};
 });
 aq.set({background:true,backgroundMotion:false});
 return {aq,sessions,container,errors};
}
async function withFixture(fn){
 const old=globalThis.document;globalThis.document={hidden:false};
 try{await fn(fixture());}finally{globalThis.document=old;}
}
test('Replacing a blocked manifest abandons the old generation without reading its images',()=>withFixture(async({aq,sessions,container,errors})=>{
 const old=source('old','manifest'),next=source('new');
 const first=aq.load(old);await old.started.promise;const second=aq.load(next);await second;
 assert.deepEqual(container.children,[sessions[1].renderer.canvas]);assert.equal(container.hidden,false);
 assert.equal(sessions[0].renderer.destroyed,0);
 old.gate.resolve(manifest);await first;
 assert.deepEqual(old.reads,['properties/resources.xml']);assert.equal(sessions[0].renderer.destroyed,1);
 assert.equal(sessions[1].renderer.destroyed,0);assert.deepEqual(errors,[]);
 await aq.dispose();assert.deepEqual(container.children,[]);assert.equal(sessions[1].renderer.destroyed,1);
}));
test('Replacing a blocked image stops remaining old images and releases it before renderer shutdown',()=>withFixture(async({aq,sessions,container,errors})=>{
 const old=source('old','1.tga'),next=source('new');
 const first=aq.load(old);await old.started.promise;await aq.load(next);
 old.gate.resolve(pixels());await first;
 assert.deepEqual(old.reads,['properties/resources.xml','0.tga','1.tga']);
 assert.equal(sessions[0].made.length,2);assert.equal(sessions[0].released.length,2);assert.equal(sessions[0].renderer.destroyed,1);
 assert.equal(container.children[0].name,'new');assert.deepEqual(errors,[]);
 await aq.dispose();
}));
test('Repeated disposal waits for previously retired pending sessions and cannot resurrect a canvas',()=>withFixture(async({aq,sessions,container,errors})=>{
 const old=source('old','0.tga');const first=aq.load(old);await old.started.promise;
 const next=source('next','manifest');const second=aq.load(next);await next.started.promise;
 const close=aq.dispose();assert.equal(container.hidden,true);assert.deepEqual(container.children,[]);
 let done=false;Promise.resolve(close).then(()=>done=true);await Promise.resolve();assert.equal(done,false);
 next.gate.resolve(manifest);await second;await Promise.resolve();assert.equal(done,false);
 old.gate.resolve(pixels());await first;await close;
 assert.equal(sessions.length,2);assert.ok(sessions.every(s=>s.renderer.destroyed===1));
 assert.equal(container.hidden,true);assert.deepEqual(container.children,[]);assert.deepEqual(errors,[]);
 await aq.dispose();assert.ok(sessions.every(s=>s.renderer.destroyed===1));
}));
test('Failure of an obsolete source does not hide or report an error for the active preview',()=>withFixture(async({aq,sessions,container,errors})=>{
 const old=source('old','0.tga');const first=aq.load(old);await old.started.promise;
 await aq.load(source('new'));old.gate.reject(Error('old decode failed'));await first;
 assert.equal(container.hidden,false);assert.equal(container.children[0].name,'new');assert.equal(sessions[0].renderer.destroyed,1);
 assert.deepEqual(errors,[]);await aq.dispose();
}));
test('A current source failure clears its canvas and reports only the actual error',()=>withFixture(async({aq,sessions,container,errors})=>{
 const old=source('old','0.tga');const first=aq.load(old);await old.started.promise;old.gate.reject(Error('decode failed'));await first;
 assert.equal(container.hidden,true);assert.deepEqual(container.children,[]);
 assert.equal(sessions[0].renderer.destroyed,1);assert.equal(errors.length,1);assert.match(errors[0],/decode failed/);
 await aq.dispose();
}));
