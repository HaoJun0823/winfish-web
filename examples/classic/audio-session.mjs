// SPDX-License-Identifier: AGPL-3.0-only
import {BrowserSoundManager,WebAudioSoundManager,WebAudioInitializationCleanupError,BrowserMusicPlayer,OpenmptMusicPlayer,releaseFailureCauses} from 'poplib-web';

/** The host owns the AudioContext; neither of its shared adapters does.
 * Construct and unlock inside the initial user gesture. Dispose music and
 * samples before closing the context, even on a partially failed startup.
 */
export class ClassicAudioSession{
 constructor(source,{nativeMusic=false,runtime,onError,onDiagnostic,onReleaseFailure,createContext=()=>typeof AudioContext==='function'?new AudioContext():null}={}){
  this.source=source;this.context=null;this.retiredContextClose=Promise.resolve();this.disposed=false;this.closePromise=null;this.unlockRequested=false;this.initialization=null;this.initializationReady=true;
  this.onDiagnostic=onDiagnostic;this.onReleaseFailure=onReleaseFailure;this.closeErrors=[];this.releaseCauses=new Set();
  this.report=error=>{if(!this.disposed)onError?.(error);};
  let context;
  try{
   context=createContext();
   if(context){
    this.sounds=new WebAudioSoundManager(source,this.report,context,{ownsContext:false});
    this.context=context;
   }
  }catch(error){
   // Failed master-gain construction may leave a live context. It never
   // becomes the shared context of an HTMLAudio-only fallback session.
   // A failed adapter may have lost its only reference to a partial gain.
   // Record its original and cleanup causes before waiting for our context.
   if(error instanceof WebAudioInitializationCleanupError)this.closeFailure(error);
   else this.diagnostic(error);
   if(context){
    this.initializationReady=false;
    this.retiredContextClose=this.closeContext(context);
    this.initialization=this.retiredContextClose.then(()=>{
     if(this.closeErrors.length)throw new AggregateError(this.closeErrors.slice(),'Audio initialization cleanup failed');
     this.initializationReady=true;
    });
    void this.initialization.catch(()=>{});
   }
  }
  this.sounds??=new BrowserSoundManager(source,this.report);
  this.music=this.context&&nativeMusic
   ?new OpenmptMusicPlayer(this.context,source,this.report,runtime)
   :new BrowserMusicPlayer(source,this.report);
  this.watch(this.sounds,'sound');this.watch(this.music,'music');
 }
 watch(adapter,phase){
  adapter.onReleaseFailure=error=>{
   if(this.disposed||(phase==='sound'?this.sounds:this.music)!==adapter)return;
   this.closeFailure(error,phase);
  };
 }
 diagnostic(error){try{this.onDiagnostic?.(error);}catch{/* Cleanup must continue. */}}
 closeFailure(error,phase='context'){
  const causes=releaseFailureCauses(error),fresh=causes.filter(c=>!this.releaseCauses.has(c));
  if(!fresh.length)return;
  for(const cause of fresh)this.releaseCauses.add(cause);
  this.closeErrors.push(error);this.diagnostic(error);
  if(!this.disposed)for(const cause of fresh)try{this.onReleaseFailure?.(phase,cause);}catch{/* diagnostic only */}
 }
 collect(adapter,phase){
  for(const error of adapter?.releaseErrors??[])this.closeFailure(error,phase);
 }
 closeContext(context){
  try{
   if(!context||context.state==='closed')return Promise.resolve();
   return Promise.resolve(context.close()).catch(error=>this.closeFailure(error));
  }
  catch(error){this.closeFailure(error);return Promise.resolve();}
 }
 Unlock(){
  if(this.disposed||!this.initializationReady)return;
  this.unlockRequested=true;void this.sounds.Unlock();
  // SFX already resumes the shared context. HTMLAudio needs its own
  // explicit unlock. Do not issue two concurrent resume calls to WebAudio.
  if(!(this.music instanceof OpenmptMusicPlayer))this.music.Unlock();
 }
 fallbackMusic(){
  if(this.disposed||!(this.music instanceof OpenmptMusicPlayer))return this.music;
  const old=this.music;const volume=old.volume;
  try{old.Dispose();}catch(error){this.closeFailure(error,'music');throw error;}
  this.collect(old,'music');
  if(this.closeErrors.length)throw new AggregateError(this.closeErrors.slice(),'Audio fallback cleanup uncertain');
  old.onReleaseFailure=undefined;
  this.music=new BrowserMusicPlayer(this.source,this.report);this.watch(this.music,'music');this.music.volume=volume;
  if(this.unlockRequested)this.music.Unlock();
  return this.music;
 }
 Dispose(){
  if(this.closePromise)return this.closePromise;
  this.disposed=true;
  // Publish completion before calling external adapters (reentrant Dispose
  // must be idempotent), and never route old teardown errors to live UI.
  let finish;this.closePromise=new Promise(resolve=>{finish=resolve;});
  const context=this.context;this.context=null;
  try{this.music.Dispose();}catch(error){this.closeFailure(error,'music');}
  this.collect(this.music,'music');
  try{this.sounds.Dispose();}catch(error){this.closeFailure(error,'sound');}
  this.collect(this.sounds,'sound');
  void Promise.all([this.retiredContextClose,this.closeContext(context)]).then(()=>finish());
  return this.closePromise;
 }
}
