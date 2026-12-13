// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Image,ImageLoader,ResourceManager} from 'poplib-web';
import {PageAquarium} from '../examples/classic/page-aquarium.mjs';
const ids=['IMAGE_AQUARIUM1','IMAGE_BUBBLES','IMAGE_SIMSWIM1','IMAGE_SIMSWIM2','IMAGE_SIMSWIM3'];
const manifest='<ResourceManifest><Resources id="G">'+ids.map((id,i)=>`<Image id="${id}" path="${i}.png" noalpha=""/>`).join('')+'</Resources></ResourceManifest>';
const pixels=()=>({width:8,height:8,data:new Uint8ClampedArray(256).fill(255)});
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const source=name=>({name,readText:async()=>manifest,readPixels:async()=>pixels()});
const tick=()=>new Promise(setImmediate);
function fixture(){
 const events=[],faults=[],errors=[],sessions=[],frames=new Map(),container={hidden:true,children:[],replaceChildren(...children){this.children=children;}};
 const aq=new PageAquarium(container,e=>errors.push(e),src=>{
  const made=[],released=[];
  const renderer={canvas:{name:src.name},destroyed:0,draws:0,render(){this.draws++;},destroy(){this.destroyed++;}};
  const loader=new ImageLoader(src,p=>{const im=new Image(p.width,p.height,p);made.push(im);return im;},im=>released.push(im));
  const manager=new ResourceManager(loader);
  sessions.push({renderer,manager,loader,made,released});return {renderer,manager};
 },{onChange:()=>events.push(aq.pending),onCleanupFailure:(phase,error)=>faults.push({phase,error})});
 aq.set({background:true,backgroundMotion:false});
 return {aq,events,faults,errors,sessions,frames,container};
}
async function withFixture(fn){
 const saved=[globalThis.document,globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame];
 let next=0;globalThis.document={hidden:false};const f=fixture();
 globalThis.requestAnimationFrame=cb=>{f.frames.set(++next,cb);return next;};globalThis.cancelAnimationFrame=id=>f.frames.delete(id);
 try{await fn(f);}finally{[globalThis.document,globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=saved;}
}
test('Ready preview retains independent resource and renderer failures and never replaces uncertain ownership',()=>withFixture(async f=>{
 await f.aq.load(source('old'));const s=f.sessions[0],resourceFault=Error('preview release fault'),rendererFault=Error('preview destroy fault');
 const release=s.loader.dispose.bind(s.loader);s.loader.dispose=im=>{release(im);if(im===s.made[0])throw resourceFault;};
 s.renderer.destroy=()=>{s.renderer.destroyed++;throw rendererFault;};
 await f.aq.clear();
 assert.equal(s.released.length,5);assert.equal(s.renderer.destroyed,1);
 assert.equal(f.aq.blocked,true);assert.equal(f.aq.pending,false);
 assert.equal(f.faults.length,2);assert.equal(f.faults[0].phase,'preview-resources');assert.equal(f.faults[1].error,rendererFault);
 assert.equal(f.container.hidden,true);await f.aq.load(source('new'));assert.equal(f.sessions.length,1);
 await f.aq.dispose();assert.equal(s.renderer.destroyed,1);
}));
test('Async preview renderer closure keeps retirement pending and is awaited exactly once',()=>withFixture(async f=>{
 await f.aq.load(source('old'));const s=f.sessions[0],gate=defer();let calls=0,done=false;
 s.renderer.destroyAsync=async()=>{calls++;await gate.promise;s.renderer.destroy();};
 const pending=f.aq.clear();const all=f.aq.dispose();all.then(()=>done=true);
 await tick();const early={pending:f.aq.pending,calls,done,destroyed:s.renderer.destroyed};
 gate.resolve();await pending;await all;
 assert.deepEqual(early,{pending:true,calls:1,done:false,destroyed:0});
 assert.equal(f.aq.pending,false);assert.equal(s.renderer.destroyed,1);assert.equal(f.aq.blocked,false);
 assert.equal(f.events.includes(true),true);assert.equal(f.events.at(-1),false);
}));
test('Late obsolete preview release failure retires the newer preview without stale drawing',()=>withFixture(async f=>{
 const gate=defer(),started=defer(),old=source('old');
 old.readPixels=async()=>{started.resolve();return gate.promise;};
 const first=f.aq.load(old);await started.promise;
 const s=f.sessions[0],release=s.loader.dispose.bind(s.loader),error=Error('late image release fault');
 s.loader.dispose=im=>{release(im);throw error;};
 await f.aq.load(source('new'));assert.equal(f.container.children[0].name,'new');
 gate.resolve(pixels());await first;await f.aq.dispose();
 assert.equal(f.aq.blocked,true);assert.equal(f.faults.length,1);
 assert.equal(f.sessions[1].renderer.destroyed,1);assert.deepEqual(f.container.children,[]);
 assert.equal(s.released.length,1);assert.equal(s.renderer.destroyed,1);
}));
test('Obsolete RAF callback cannot overwrite or animate a replacement preview',()=>withFixture(async f=>{
 f.aq.set({background:true,backgroundMotion:true});await f.aq.load(source('old'));
 const stale=[...f.frames.values()][0];await f.aq.load(source('new'));
 const raf=f.aq.raf,draws=f.sessions[1].renderer.draws;stale(1234);
 assert.equal(f.aq.raf,raf);assert.equal(f.frames.size,1);assert.equal(f.sessions[1].renderer.draws,draws);await f.aq.dispose();
}));
test('Ordinary preview decode failure remains recoverable and does not poison next selection',()=>withFixture(async f=>{
 const old=source('old');old.readPixels=async()=>{throw Error('ordinary decode error');};
 await f.aq.load(old);assert.equal(f.errors.length,1);await f.aq.load(source('new'));
 assert.equal(f.container.children[0].name,'new');assert.equal(f.faults.length,0);await f.aq.dispose();
}));
