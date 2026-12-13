// SPDX-License-Identifier: AGPL-3.0-only
import {releaseFailureCauses} from 'poplib-web';

/** Retire captured sessions, never whichever session happens to be current.
 * The host owns the UI and save preflight. All close attempts settle before
 * the next boot is permitted; external operations are not force-cancelled.
 */
export class SessionRetirement{
 constructor({onChange,onDiagnostic,slowAfterMs=10000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  this.tasks=new Set();this.slowTasks=new Set();this.lastErrors=[];this.blockingErrors=[];this.slowAfterMs=slowAfterMs;this.schedule=schedule;this.cancel=cancel;this.sessions=new WeakMap();this.onChange=onChange;this.onDiagnostic=onDiagnostic;
 }
 get pending(){return this.tasks.size!==0;}
 get slow(){return this.slowTasks.size!==0;}
 // A settled failure is not proof of resource release. The quarantine
 // is page-lifetime and independent of storage integrity.
 get blocked(){return this.blockingErrors.length!==0;}
 recordFailure(phase,error){
  for(const cause of releaseFailureCauses(error)){
   if(this.blockingErrors.some(e=>e.phase===phase&&Object.is(e.error,cause)))continue;
   const entry={phase,error:cause};this.blockingErrors.push(entry);this.lastErrors.push(entry);
   try{this.onDiagnostic?.(phase,cause);}catch{}
  }
  try{this.onChange?.();}catch{}
 }
 /** Redacted point-in-time diagnostic. Retain correlation between phases
  * without serializing user-controlled error fields or resource paths. */
 diagnosticSnapshot(){
  const allowed=new Set(['runtime-images','runtime-renderer','runtime-glyphs','runtime-widget-fonts','runtime-presenter','input-init-cleanup',
   'runtime-audio-sound','runtime-audio-music','runtime-audio-context','runtime-fault-detach',
   'preview-resources','preview-renderer','preview-frame','preview-detach','preview-fault-detach',
   'late-audio-session','renderer-init-cleanup','late-renderer','stop','host-input','music-pause',
   'sound-pause','detach-ui','presenter','clear-frame','slow-timer','gate','glyph-cache','audio-session',
   'game-close','host-adapters','resources','renderer']);
  const seen=new Map(),causeIds=new Map(),failures=[];
  let total=0;
  const add=(entry,blocking)=>{
   let phases=seen.get(entry.error);
   if(!phases){phases=new Set();seen.set(entry.error,phases);}
   if(phases.has(entry.phase))return;phases.add(entry.phase);
   total++;
   if(failures.length>=128)return;
   if(!causeIds.has(entry.error))causeIds.set(entry.error,causeIds.size+1);
   failures.push({phase:allowed.has(entry.phase)?entry.phase:'other',causeId:causeIds.get(entry.error),blocking});
  };
  for(const entry of this.blockingErrors)add(entry,true);
  for(const entry of this.lastErrors)add(entry,false);
  return {blocked:this.blocked,pending:this.pending,slow:this.slow,total,omitted:total-failures.length,failures};
 }
 whenIdle(){return Promise.all([...this.tasks]).then(()=>{});}
 retire(session,detachUI=()=>{}){
  const existing=this.sessions.get(session);if(existing)return existing;
  let finish;const completion=new Promise(resolve=>{finish=resolve;});
  if(!this.pending)this.lastErrors=[];
  this.sessions.set(session,completion);this.tasks.add(completion);
  const errors=[];
  const report=(phase,error)=>{
   for(const cause of releaseFailureCauses(error)){
    if(errors.some(e=>e.phase===phase&&Object.is(e.error,cause)))continue;
    const entry={phase,error:cause};errors.push(entry);
    // A blank frame or notification fault is not itself a failed release.
    if(!['clear-frame','slow-timer','gate'].includes(phase))this.blockingErrors.push(entry);
    try{this.onDiagnostic?.(phase,cause);}catch{}
   }
  };
  const attempt=(phase,fn)=>{try{return fn();}catch(error){report(phase,error);}};
  const settle=async(phase,fn)=>{try{await fn();}catch(error){report(phase,error);}};
  attempt('gate',()=>this.onChange?.());
  const timer=attempt('slow-timer',()=>this.schedule(()=>{
   if(!this.tasks.has(completion))return;
   this.slowTasks.add(completion);attempt('gate',()=>this.onChange?.());
  },this.slowAfterMs));
  const {game,renderer,resources,presenter,glyphCache,audio,input}=session;
  attempt('stop',()=>game?.Stop());
  attempt('host-input',()=>input?.());
  attempt('music-pause',()=>audio?.music.SetPaused(true));
  attempt('sound-pause',()=>audio?.sounds.SetPaused(true));
  attempt('detach-ui',detachUI);
  attempt('presenter',()=>presenter?.dispose());
  for(const error of presenter?.releaseErrors??[])report('presenter',error);
  // A failed blank-frame submission must never veto resource retirement.
  attempt('clear-frame',()=>renderer?.render([]));
  let adapterClose;
  const adapters=()=>{
   if(adapterClose)return adapterClose;
   // Publish the single cleanup operation before invoking an adapter,
   // including when CloseAsync already attempted a callback.
   adapterClose=Promise.resolve().then(async()=>{
    await settle('glyph-cache',()=>glyphCache?.Dispose());
    for(const error of glyphCache?.releaseErrors??[])report('glyph-cache',error);
    await settle('audio-session',()=>audio?.Dispose());
    for(const error of audio?.closeErrors??[])report('audio-session',error);
   });
   return adapterClose;
  };
  const close=async()=>{
   if(game){
    // ClassicGame owns the WidgetManager and the final renderer boundary.
    await settle('game-close',()=>game.CloseAsync(adapters));
    // Already-closed or failed game implementations may never invoke
    // the host callback. Do not skip our glyph/audio ownership.
    // Never repeat the game's renderer/resource teardown.
    await settle('host-adapters',adapters);
   }else{
    // Startup may have created only some of these objects.
    await settle('resources',()=>resources?.DisposeAsync());
    await adapters();
    await settle('renderer',()=>renderer&&(renderer.destroyAsync??renderer.destroy)?.call(renderer));
   }
   for(const error of renderer?.releaseErrors??[])report('renderer',error);
   attempt('slow-timer',()=>{if(timer!==undefined)this.cancel(timer);});
   this.slowTasks.delete(completion);this.lastErrors.push(...errors);
   this.tasks.delete(completion);
   attempt('gate',()=>this.onChange?.());
   finish({errors});
  };
  void close();
  return completion;
 }
}
