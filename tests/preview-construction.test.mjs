// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {PageAquarium} from '../examples/classic/page-aquarium.mjs';
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const tick=()=>new Promise(setImmediate);
const fixture=make=>{
 const events=[],faults=[],errors=[],container={hidden:true,replaceChildren(){}};
 const aq=new PageAquarium(container,e=>errors.push(e),make,{onChange:()=>events.push(aq.pending),onCleanupFailure:(phase,error)=>faults.push({phase,error})});
 return {aq,events,faults,errors};
};
test('Partially constructed preview renderer is registered before manager construction and awaited on failure',async()=>{
 const gate=defer(),initial=Error('manager allocation failed'),calls=[];
 const renderer={async destroyAsync(){calls.push('begin');await gate.promise;calls.push('end');}};
 const f=fixture((source,own)=>{own?.({renderer});throw initial;});
 const load=f.aq.load({});await tick();const early={pending:f.aq.pending,calls:calls.slice()};
 gate.resolve();await load;await f.aq.dispose();
 assert.deepEqual(early,{pending:true,calls:['begin']});assert.deepEqual(calls,['begin','end']);
 assert.equal(f.aq.pending,false);assert.equal(f.aq.blocked,false);assert.deepEqual(f.errors,[initial]);assert.deepEqual(f.faults,[]);
});
test('Preview constructor rollback failure reaches the protected host and prevents another allocation',async()=>{
 let allocations=0,closes=0;const initial=Error('manager construction failed'),cleanup=Error('orphan renderer failed');
 const f=fixture((source,own)=>{allocations++;own?.({renderer:{destroy(){closes++;throw cleanup;}}});throw initial;});
 await f.aq.load({});await f.aq.load({});await f.aq.dispose();
 assert.equal(allocations,1);assert.equal(closes,1);assert.equal(f.aq.blocked,true);assert.equal(f.aq.pending,false);
 assert.deepEqual(f.errors,[initial]);assert.deepEqual(f.faults,[{phase:'preview-renderer',error:cleanup}]);
});
test('Reentrant preview clear joins construction and releases all registered owners before settling',async()=>{
 const calls=[];let closing;
 const renderer={destroy(){calls.push('renderer');}},manager={async DisposeAsync(){calls.push('manager');},async ParseResourcesFile(){calls.push('parse');return false;}};
 const f=fixture((source,own)=>{own?.({renderer});closing=f.aq.clear();own?.({manager});return {renderer,manager};});
 await f.aq.load({});await closing;await f.aq.dispose();
 assert.deepEqual(calls,['manager','renderer']);assert.equal(f.aq.pending,false);assert.equal(f.aq.blocked,false);assert.deepEqual(f.errors,[]);
});

test('Preview renderer destroy result with throwing then getter settles the retirement gate as blocked',async()=>{
 const fault=Error('then getter failed');
 const f=fixture((source,own)=>{own({renderer:{destroyAsync(){return {get then(){throw fault;}};}}});throw Error('manager failed');});
 const completed=await Promise.race([f.aq.load({}).then(()=>true),new Promise(r=>setTimeout(()=>r(false),100))]);
 assert.equal(completed,true);assert.equal(f.aq.pending,false);assert.equal(f.aq.blocked,true);
 assert.deepEqual(f.faults,[{phase:'preview-renderer',error:fault}]);
});
