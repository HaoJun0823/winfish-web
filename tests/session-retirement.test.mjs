// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {SessionRetirement} from '../examples/classic/session-retirement.mjs';
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture({withGame=true,fail=[]}={}){
 const events=[],resourceGate=defer(),audioGate=defer(),audioStarted=defer();
 const step=name=>{events.push(name);if(fail.includes(name))throw Error(name);};
 const renderer={render(c){assert.deepEqual(c,[]);step('clear');},destroy(){step('renderer');}};
 const resources={async DisposeAsync(){step('resources-start');await resourceGate.promise;step('resources-end');}};
 const audio={music:{SetPaused(v){assert.equal(v,true);step('music-pause');}},sounds:{SetPaused(v){assert.equal(v,true);step('sounds-pause');}},
  async Dispose(){step('audio-start');audioStarted.resolve();await audioGate.promise;step('audio-end');}};
 const session={renderer,resources,audio,input:()=>step('input'),presenter:{dispose:()=>step('presenter')},glyphCache:{Dispose:()=>step('glyph')},
  game:withGame?{Stop:()=>step('stop'),async CloseAsync(cleanup){await resources.DisposeAsync();await cleanup();renderer.destroy();}}:undefined};
 const diagnostics=[],changes=[],retirement=new SessionRetirement({onChange:()=>changes.push(retirement.pending),onDiagnostic:(phase,e)=>diagnostics.push([phase,e.message])});
 return {events,resourceGate,audioGate,audioStarted,session,diagnostics,changes,retirement,step};
}
test('Retirement closes the startup gate synchronously, then awaits both resource and audio drains',async()=>{
 const f=fixture(),r=f.retirement,close=r.retire(f.session,()=>f.step('ui'));
 assert.equal(r.pending,true);assert.equal(r.retire(f.session),close);
 assert.deepEqual(f.events,['stop','input','music-pause','sounds-pause','ui','presenter','clear','resources-start']);
 f.resourceGate.resolve();await f.audioStarted.promise;
 assert.equal(r.pending,true);assert.equal(f.events.includes('renderer'),false);
 f.audioGate.resolve();assert.deepEqual(await close,{errors:[]});await r.whenIdle();
 assert.deepEqual(f.events.slice(-5),['resources-end','glyph','audio-start','audio-end','renderer']);
 assert.equal(r.pending,false);assert.deepEqual(f.changes,[true,false]);assert.equal(r.retire(f.session),close);
});
test('Partially initialized session follows the same resource-to-renderer ordering',async()=>{
 const f=fixture({withGame:false}),close=f.retirement.retire(f.session);
 f.resourceGate.resolve();await f.audioStarted.promise;
 assert.equal(f.retirement.pending,true);f.audioGate.resolve();await close;
 assert.deepEqual(f.events.slice(-5),['resources-end','glyph','audio-start','audio-end','renderer']);
 assert.equal(f.events.includes('stop'),false);
});
test('Blank frame and glyph teardown failures are diagnosed without skipping audio or renderer',async()=>{
 const f=fixture({fail:['clear','glyph']}),close=f.retirement.retire(f.session);
 f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();const result=await close;
 assert.deepEqual(f.diagnostics,[['clear-frame','clear'],['glyph-cache','glyph']]);
 assert.deepEqual(result.errors.map(x=>x.phase),['clear-frame','glyph-cache']);
 assert.equal(f.events.at(-1),'renderer');assert.equal(f.retirement.pending,false);
});
test('Partial resource rejection still retires adapters and attempts renderer destruction',async()=>{
 const f=fixture({withGame:false,fail:['resources-end','audio-end','renderer']}),close=f.retirement.retire(f.session);
 f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();
 const result=await close;
 assert.deepEqual(result.errors.map(x=>x.phase),['resources','audio-session','renderer']);
 assert.equal(f.events.at(-1),'renderer');assert.equal(f.retirement.pending,false);
});
test('Multiple partial sessions are independently captured and the gate stays closed until all settle',async()=>{
 const a=fixture({withGame:false}),b=fixture({withGame:false}),r=a.retirement;
 const pa=r.retire(a.session),pb=r.retire(b.session);let done=false;r.whenIdle().then(()=>done=true);
 a.resourceGate.resolve();await a.audioStarted.promise;a.audioGate.resolve();await pa;
 assert.equal(r.pending,true);assert.equal(done,false);assert.equal(b.events.includes('audio-start'),false);
 b.resourceGate.resolve();await b.audioStarted.promise;b.audioGate.resolve();await pb;await r.whenIdle();
 assert.equal(r.pending,false);assert.equal(done,true);assert.deepEqual(a.changes,[true,true,true,false]);
});
test('Reentrant retirement during UI callback returns the original completion',async()=>{
 const f=fixture();let nested;
 const close=f.retirement.retire(f.session,()=>{nested=f.retirement.retire(f.session);});
 assert.equal(nested,close);f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();await close;
 assert.equal(f.events.filter(x=>x==='renderer').length,1);
});

test('Slow status never opens startup gate and is cleared on real completion',async()=>{
 const f=fixture(),callbacks=[],cancelled=[],states=[];
 const r=new SessionRetirement({slowAfterMs:10000,schedule:(fn,ms)=>{callbacks.push(fn);assert.equal(ms,10000);return 1;},
  cancel:id=>cancelled.push(id),onChange:()=>states.push([r.pending,r.slow])});
 const close=r.retire(f.session);assert.deepEqual(states,[[true,false]]);
 callbacks[0]();assert.deepEqual(states.at(-1),[true,true]);assert.equal(r.pending,true);
 f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();await close;
 assert.deepEqual(states.at(-1),[false,false]);assert.deepEqual(cancelled,[1]);
 callbacks[0]();assert.deepEqual(states,[[true,false],[true,true],[false,false]]);
});
test('Resolved audio close with external cleanup failures is surfaced to retirement',async()=>{
 const f=fixture(),failure=Error('audio device close rejected');
 f.session.audio.closeErrors=[failure];
 const close=f.retirement.retire(f.session);f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();
 const result=await close;
 assert.deepEqual(result.errors,[{phase:'audio-session',error:failure}]);
 assert.deepEqual(f.retirement.lastErrors,result.errors);assert.equal(f.retirement.pending,false);
});

test('A renderer close failure keeps a sticky restart block even after another clean retirement',async()=>{
 const a=fixture({withGame:false,fail:['renderer']}),r=a.retirement;
 const close=r.retire(a.session);a.resourceGate.resolve();await a.audioStarted.promise;a.audioGate.resolve();await close;
 const blocked=r.blocked;
 const b=fixture({withGame:false});const next=r.retire(b.session);
 b.resourceGate.resolve();await b.audioStarted.promise;b.audioGate.resolve();await next;
 assert.equal(blocked,true);assert.equal(r.pending,false);assert.equal(r.blocked,true);
 assert.equal(r.blockingErrors[0].phase,'renderer');
});
test('An ordinary blank-frame submission failure alone does not prevent a safe subsequent boot',async()=>{
 const f=fixture({fail:['clear']}),r=f.retirement;
 const close=r.retire(f.session);f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();await close;
 assert.equal(r.blocked,false);assert.equal(r.lastErrors[0].phase,'clear-frame');
});
test('A failed game close that never called its cleanup still attempts the host-owned adapters',async()=>{
 const f=fixture(),r=f.retirement;
 f.session.game.CloseAsync=async()=>{throw Error('game close rejected before adapters');};
 const close=r.retire(f.session);f.audioGate.resolve();await close;
 assert.equal(f.events.filter(x=>x==='glyph').length,1);
 assert.equal(f.events.filter(x=>x==='audio-end').length,1);
 assert.equal(r.blocked,true);assert.equal(r.pending,false);
});
test('A game already closed without its cleanup callback still releases the host-owned adapters',async()=>{
 const f=fixture(),r=f.retirement;
 f.session.game.CloseAsync=async()=>{};
 const close=r.retire(f.session);f.audioGate.resolve();await close;
 assert.equal(f.events.filter(x=>x==='glyph').length,1);
 assert.equal(f.events.filter(x=>x==='audio-end').length,1);
 assert.equal(r.blocked,false);
});

test('Partial-session teardown uses explicit async renderer destruction and awaits terminal result',async()=>{
 const f=fixture({withGame:false}),gate=defer(),started=defer();
 f.session.renderer.destroyAsync=()=>{started.resolve();return gate.promise;};
 let done=false;const close=f.retirement.retire(f.session);close.then(()=>done=true);
 f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();
 // Bounded turns let the exact parent finish instead of hanging on
 // the new callback it does not implement.
 await new Promise(setImmediate);const early=done;
 gate.resolve();await close;
 assert.equal(early,false);assert.equal(f.events.includes('renderer'),false);
});

test('Glyph history after earlier idempotent disposal still blocks the next startup',async()=>{
 const f=fixture({withGame:false}),error=Error('earlier glyph release fault');
 f.session.glyphCache.releaseErrors=[error];const close=f.retirement.retire(f.session);
 f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();
 assert.deepEqual((await close).errors,[{phase:'glyph-cache',error}]);assert.equal(f.retirement.blocked,true);
});
test('Nested terminal aggregates and adapter histories deduplicate by phase and cause identity',async()=>{
 const f=fixture({withGame:false}),first=Error('same message'),second=Error('same message');
 f.session.audio.Dispose=async()=>{throw new AggregateError([first,new AggregateError([first,second])]);};
 f.session.audio.closeErrors=[first,second];
 const close=f.retirement.retire(f.session);f.resourceGate.resolve();f.audioGate.resolve();
 const result=await close;assert.deepEqual(result.errors,[{phase:'audio-session',error:first},{phase:'audio-session',error:second}]);
 assert.equal(f.diagnostics.length,2);assert.equal(f.retirement.blockingErrors.length,2);
});
test('Same cause reported at a blocking phase is not suppressed by an earlier nonblocking phase',async()=>{
 const f=fixture({withGame:false}),error=Error('shared cause');
 f.session.renderer.render=()=>{throw error;};f.session.renderer.destroy=()=>{throw error;};
 const close=f.retirement.retire(f.session);f.resourceGate.resolve();await f.audioStarted.promise;f.audioGate.resolve();
 assert.deepEqual((await close).errors.map(x=>x.phase),['clear-frame','renderer']);assert.equal(f.retirement.blocked,true);
});

test('Diagnostic snapshot bounds entries, identifies shared causes and excludes untrusted phase text',()=>{
 const r=new SessionRetirement(),first=Error('private secret');
 r.recordFailure('runtime-images',first);r.recordFailure('renderer',first);
 r.recordFailure('private-location',Error('private secret'));
 for(let i=0;i<140;i++)r.recordFailure('runtime-audio-music',Error('same'));
 assert.equal(typeof r.diagnosticSnapshot,'function');
 const report=r.diagnosticSnapshot();
 assert.equal(report.blocked,true);assert.equal(report.total,143);
 assert.equal(report.failures.length,128);assert.equal(report.omitted,15);
 assert.equal(report.failures[0].causeId,report.failures[1].causeId);
 assert.equal(report.failures[2].phase,'other');assert.doesNotMatch(JSON.stringify(report),/private/);
});
