// SPDX-License-Identifier: AGPL-3.0-only
// Local decoration, independent from game state, progress, clock and RNG.
import {CanvasReferenceRenderer,RendererInitializationCleanupError,ResourceManager,createBrowserImageLoader,Graphics,Rect,Color} from 'poplib-web';
import {drawAquariumAmbience} from '../../dist/index.js';
export class PageAquarium{
 constructor(container,onError=()=>{},makeResources=(source,own)=>{const renderer=new CanvasReferenceRenderer(640,480);own({renderer});const manager=new ResourceManager(createBrowserImageLoader(source,renderer));own({manager});return {renderer,manager};},{onChange=()=>{},onCleanupFailure=()=>{}}={}){
  this.container=container;this.onError=onError;this.makeResources=makeResources;this.onChange=onChange;this.onCleanupFailure=onCleanupFailure;
  this.settings={background:true,backgroundMotion:true};this.generation=0;this.session=null;this.retiring=new Set();
  this.cleanupErrors=[];this.renderer=null;this.manager=null;this.raf=0;this.frameToken=null;this.elapsed=0;this.suspended=false;
 }
 get pending(){return this.retiring.size!==0;}
 get blocked(){return this.cleanupErrors.length!==0;}
 notify(){try{this.onChange();}catch(error){console.warn('Page aquarium notification:',error);}}
 report(error){try{this.onError(error);}catch(observer){console.warn('Page aquarium diagnostic:',observer);}}
 recordFailure(phase,error){
  this.cleanupErrors.push({phase,error});
  try{this.onCleanupFailure(phase,error);}catch(observer){console.warn('Page aquarium cleanup notification:',observer);}
  console.warn('Page aquarium cleanup ('+phase+'):',error);
 }
 setSuspended(value){this.suspended=!!value;this.schedule();}
 set(settings){this.settings=settings;this.container.hidden=!settings.background||!this.renderer;this.schedule();}
 // Publish retirement before external cleanup callbacks. Idle resources
 // retain their synchronous drain; pending reads and async destruction
 // must settle before the retirement gate is opened.
 closeSession(session){
  if(!session)return Promise.resolve();
  if(session.close)return session.close;
  let finish;const completion=new Promise(resolve=>{finish=resolve;});
  session.close=completion;this.retiring.add(completion);this.notify();
  const fail=(phase,error)=>this.recordFailure(phase,error);
  const destroy=async()=>{
   // Await assimilation inside the catch boundary, including a throwing
   // then getter. A failed endpoint must not strand the retirement gate.
   try{if(session.renderer)await (session.renderer.destroyAsync??session.renderer.destroy).call(session.renderer);}
   catch(error){fail('preview-renderer',error);}
  };
  const close=async()=>{
   if(session.constructing)await session.constructed;
   try{
    if(session.ready)session.manager?.Dispose();
    else await session.manager?.DisposeAsync();
   }catch(error){fail('preview-resources',error);}
   await destroy();
   // A late failed owner invalidates even a newer optional preview.
   // Its exact session is detached once, without reopening the gate.
   if(this.blocked&&this.session)this.clear();
   this.retiring.delete(completion);finish();this.notify();
  };
  void close();
  return completion;
 }
 async load(source){
  const generation=this.generation+1;this.clear();
  if(this.blocked||generation!==this.generation)return;
  let constructed;
  const session={renderer:null,manager:null,ready:false,close:null,constructing:true,constructed:new Promise(resolve=>{constructed=resolve;})};
  this.session=session;
  // Factories can register each acquired owner before attempting the next.
  // A reentrant clear waits for the factory's synchronous ownership transfer.
  const own=pair=>{
   if(!session.constructing)throw Error('Preview construction already finished');
   for(const key of ['renderer','manager'])if(pair[key]){
    if(session[key]&&session[key]!==pair[key])throw Error('Preview owner already registered: '+key);
    session[key]=pair[key];
   }
  };
  try{
   try{own(this.makeResources(source,own));}
   finally{session.constructing=false;constructed();}
   const {renderer,manager}=session;
   const current=()=>generation===this.generation&&!this.blocked;
   if(!current()){await this.closeSession(session);return;}
   if(!renderer||!manager)throw Error('Incomplete preview resources');
   const parsed=await manager.ParseResourcesFile('properties/resources.xml');
   if(!current()){await this.closeSession(session);return;}
   if(!parsed)throw Error(manager.GetErrorText());
   for(const id of ['IMAGE_AQUARIUM1','IMAGE_BUBBLES','IMAGE_SIMSWIM1','IMAGE_SIMSWIM2','IMAGE_SIMSWIM3']){
    const image=await manager.LoadImage(id);
    if(!current()){await this.closeSession(session);return;}
    if(!image)throw Error(manager.GetErrorText());
   }
   session.ready=true;this.renderer=renderer;this.manager=manager;this.elapsed=0;this.last=null;this.container.replaceChildren(renderer.canvas);
   this.container.hidden=!this.settings.background;this.draw();this.schedule();
  }catch(e){
   if(e instanceof RendererInitializationCleanupError)this.recordFailure('preview-renderer',e);
   if(generation===this.generation){
    const closing=this.clear(),cleared=this.generation;await closing;
    if(cleared===this.generation)this.report(e);
   }else await this.closeSession(session);
  }
 }
 draw(){
  if(!this.renderer||!this.manager)return;const g=new Graphics(640,480),bg=this.manager.GetImageThrow('IMAGE_AQUARIUM1');
  g.DrawImage(bg,new Rect(0,0,640,480),new Rect(0,0,bg.mWidth,bg.mHeight));
  if(this.settings.backgroundMotion)drawAquariumAmbience(g,this.manager,Math.floor(this.elapsed/28),new Rect(0,0,640,480),14,3);
  g.SetColor(new Color(4,22,38,65));g.FillRect(0,0,640,480);this.renderer.render(g.commands);
 }
 stopFrames(){
  this.frameToken=null;const raf=this.raf;this.raf=0;this.last=null;
  if(raf)cancelAnimationFrame(raf);
 }
 schedule(){
  this.stopFrames();
  if(this.blocked||!this.renderer||!this.settings.background||document.hidden||this.suspended)return;
  const session=this.session,token={};this.frameToken=token;
  const current=()=>this.frameToken===token&&this.session===session&&!this.blocked;
  const draw=()=>{
   try{this.draw();return true;}
   catch(error){this.clear();this.report(error);return false;}
  };
  if(!draw()||!current()||!this.settings.backgroundMotion)return;
  const frame=t=>{
   // A queued old callback must not reset the new generation's RAF.
   if(!current())return;
   this.raf=0;if(document.hidden||this.suspended||!this.renderer||!this.settings.background||!this.settings.backgroundMotion){this.last=null;return;}
   if(this.last===null)this.last=t;
   if(t-this.last>=1000/20){this.elapsed+=Math.min(100,t-this.last);this.last=t;if(!draw())return;}
   if(current())this.raf=requestAnimationFrame(frame);
  };
  this.raf=requestAnimationFrame(frame);
 }
 clear(){
  this.generation++;
  const session=this.session;this.session=null;this.manager=this.renderer=null;
  try{this.stopFrames();}catch(error){this.recordFailure('preview-frame',error);}
  try{this.container.hidden=true;this.container.replaceChildren();}catch(error){this.recordFailure('preview-detach',error);}
  return this.closeSession(session);
 }
 async whenIdle(){while(this.retiring.size)await Promise.all([...this.retiring]);}
 dispose(){this.clear();return this.whenIdle();}
}
