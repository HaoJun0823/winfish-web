// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {ClassicAudioSession} from '../examples/classic/audio-session.mjs';
import {BrowserSoundManager,WebAudioSoundManager,BrowserMusicPlayer,OpenmptMusicPlayer} from 'poplib-web';
const source={getFile:()=>null};
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function context(failure=''){
 const events=[],ctx={state:'suspended',destination:{},resumes:0,closes:0,
  createGain(){
   if(failure==='gain')throw Error('gain failed');
   return {gain:{value:1},connect(){if(failure==='connect')throw Error('connect failed');},disconnect(){events.push('gain-disconnect');}};
  },
  async resume(){this.resumes++;this.state='running';},
  async close(){this.closes++;events.push('close');this.state='closed';}};
 return {ctx,events};
}
test('Host owns one shared context and releases music before mixer before close',async()=>{
 const f=context(),a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx});
 assert.ok(a.sounds instanceof WebAudioSoundManager);assert.ok(a.music instanceof OpenmptMusicPlayer);
 a.Unlock();assert.equal(f.ctx.resumes,1);
 const old=a.music.Dispose.bind(a.music);a.music.Dispose=()=>{f.events.push('music');old();};
 const close=a.Dispose();assert.equal(a.Dispose(),close);await close;
 assert.deepEqual(f.events,['music','gain-disconnect','close']);assert.equal(f.ctx.closes,1);assert.equal(a.context,null);
 a.Unlock();assert.equal(f.ctx.resumes,1);
});
test('AudioContext construction failure falls back to both HTMLAudio adapters',async()=>{
 const diagnostics=[],a=new ClassicAudioSession(source,{nativeMusic:true,createContext(){throw Error('unsupported device');},onDiagnostic:e=>diagnostics.push(e.message)});
 assert.ok(a.sounds instanceof BrowserSoundManager);assert.ok(a.music instanceof BrowserMusicPlayer);
 assert.equal(a.context,null);a.Unlock();await a.Dispose();assert.deepEqual(diagnostics,['unsupported device']);
});
test('Master allocation/connect failure closes orphan once and cannot select native music',async()=>{
 for(const failure of ['gain','connect']){
  const f=context(failure),diagnostics=[],a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx,onDiagnostic:e=>diagnostics.push(e.message)});
  assert.equal(a.context,null);assert.ok(a.sounds instanceof BrowserSoundManager);assert.ok(a.music instanceof BrowserMusicPlayer);
  await a.Dispose();assert.equal(f.ctx.closes,1);assert.equal(diagnostics.length,1);
  assert.deepEqual(f.events,failure==='connect'?['gain-disconnect','close']:['close']);
 }
});
test('Fallback after native preparation failure retains mixer context and unlock/volume intent',async()=>{
 const f=context(),a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx});
 a.Unlock();const old=a.music;old.volume=.35;
 const next=a.fallbackMusic();assert.ok(next instanceof BrowserMusicPlayer);assert.equal(next.volume,.35);
 assert.equal(next.unlocked,true);assert.equal(old.disposed,true);
 assert.equal(a.fallbackMusic(),next);assert.equal(f.ctx.closes,0);
 await a.Dispose();assert.equal(f.ctx.closes,1);
});
test('Host close promise waits for failed constructor context retirement',async()=>{
 const f=context('connect'),gate=defer();f.ctx.close=()=>{f.ctx.closes++;return gate.promise;};
 const a=new ClassicAudioSession(source,{createContext:()=>f.ctx});let done=false;
 const close=a.Dispose();close.then(()=>done=true);await Promise.resolve();
 assert.equal(done,false);assert.equal(f.ctx.closes,1);gate.resolve();await close;assert.equal(done,true);
});
test('Cleanup failures do not suppress context closure or report stale UI errors',async()=>{
 const f=context(),errors=[],diagnostics=[],gate=defer();
 f.ctx.resume=()=>gate.promise;f.ctx.close=()=>{f.ctx.closes++;return Promise.reject(Error('close failed'));};
 const a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx,onError:e=>errors.push(e),onDiagnostic:e=>diagnostics.push(e.message)});
 a.Unlock();a.music.Dispose=()=>{throw Error('music teardown');};a.sounds.Dispose=()=>{throw Error('sound teardown');};
 await a.Dispose();gate.reject(Error('stale resume'));await Promise.resolve();await Promise.resolve();
 assert.equal(f.ctx.closes,1);assert.deepEqual(diagnostics,['music teardown','sound teardown','close failed']);assert.deepEqual(errors,[]);
});
test('No AudioContext keeps media fallback fully disposable',async()=>{
 const a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>null});
 assert.ok(a.sounds instanceof BrowserSoundManager);assert.ok(a.music instanceof BrowserMusicPlayer);
 const close=a.Dispose();assert.equal(a.Dispose(),close);await close;
});

test('Audio session records async close rejection for its retiring host',async()=>{
 const f=context(),diagnostics=[],error=Error('device refused close');
 f.ctx.close=()=>Promise.reject(error);
 const a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx,onDiagnostic:e=>diagnostics.push(e)});
 await a.Dispose();assert.deepEqual(a.closeErrors,[error]);assert.deepEqual(diagnostics,[error]);assert.equal(a.disposed,true);
});

test('A failed native fallback retains the original terminal fault even after idempotent disposal',async()=>{
 const f=context(),diagnostics=[],error=Error('native release uncertain');
 const a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx,onDiagnostic:e=>diagnostics.push(e)});
 const player=a.music;
 player.Dispose=()=>{if(player.disposed)return;player.disposed=true;throw error;};
 assert.throws(()=>a.fallbackMusic(),e=>e===error);
 await a.Dispose();
 assert.equal(a.music,player);assert.equal(f.ctx.closes,1);
 assert.deepEqual(a.closeErrors,[error]);assert.deepEqual(diagnostics,[error]);
});

test('Failed master gain release is carried into the host ledger even after context closes',async()=>{
 const f=context('connect'),initial=Error('master connect failed'),release=Error('master disconnect uncertain');
 f.ctx.createGain=()=>({gain:{value:1},connect(){throw initial;},disconnect(){f.events.push('gain-disconnect');throw release;}});
 const a=new ClassicAudioSession(source,{createContext:()=>f.ctx});
 const includes=(e,x)=>e===x||e instanceof AggregateError&&e.errors.some(v=>includes(v,x));
 await assert.rejects(a.initialization,e=>includes(e,initial)&&includes(e,release));
 a.Unlock();assert.equal(a.unlockRequested,false);
 await a.Dispose();assert.equal(f.ctx.closes,1);
 assert.ok(a.closeErrors.some(e=>includes(e,initial)&&includes(e,release)));
 assert.deepEqual(f.events,['gain-disconnect','close']);
});
test('Successful fallback waits for retired context and can then unlock',async()=>{
 const f=context('connect'),gate=defer();f.ctx.close=()=>{f.ctx.closes++;return gate.promise;};
 const a=new ClassicAudioSession(source,{createContext:()=>f.ctx});
 assert.ok(a.initialization instanceof Promise);let ready=false;a.initialization.then(()=>ready=true,()=>{});
 a.Unlock();assert.equal(a.unlockRequested,false);await Promise.resolve();assert.equal(ready,false);
 gate.resolve();await a.initialization;a.Unlock();assert.equal(a.unlockRequested,true);
 await a.Dispose();assert.equal(f.ctx.closes,1);
});
test('Rejected orphan context close fences fallback, with a single terminal owner',async()=>{
 const f=context('connect'),gate=defer(),failure=Error('orphan close refused');
 f.ctx.close=()=>{f.ctx.closes++;return gate.promise;};
 const a=new ClassicAudioSession(source,{createContext:()=>f.ctx});
 assert.ok(a.initialization instanceof Promise);
 const close=a.Dispose();gate.reject(failure);
 await assert.rejects(a.initialization,e=>e instanceof AggregateError&&e.errors.includes(failure));
 await close;assert.deepEqual(a.closeErrors,[failure]);assert.equal(f.ctx.closes,1);
});

test('Audio session forwards live adapter release causes separately and retains them through terminal close',async()=>{
 const f=context(),notices=[],a=new ClassicAudioSession(source,{nativeMusic:true,createContext:()=>f.ctx,onReleaseFailure:(phase,e)=>{notices.push([phase,e]);throw Error('observer');}});
 const error=Error('music release uncertain');
 assert.equal(typeof a.music.onReleaseFailure,'function');
 a.music.onReleaseFailure(error);a.music.onReleaseFailure(error);
 assert.deepEqual(notices,[['music',error]]);
 await a.Dispose();assert.ok(a.closeErrors.includes(error));
 a.music.onReleaseFailure(Error('late diagnostic'));
 assert.equal(notices.length,1);
});
