// SPDX-License-Identifier: AGPL-3.0-only
// Local decoration, independent from game state, progress, clock and RNG.
import {CanvasReferenceRenderer,ResourceManager,createBrowserImageLoader,Graphics,Rect,Color} from 'poplib-web';
import {drawAquariumAmbience} from '../../dist/index.js';
export class PageAquarium{
 constructor(container,onError=()=>{},makeResources=source=>{const renderer=new CanvasReferenceRenderer(640,480);return {renderer,manager:new ResourceManager(createBrowserImageLoader(source,renderer))};}){this.container=container;this.onError=onError;this.makeResources=makeResources;this.settings={background:true,backgroundMotion:true};this.generation=0;this.renderer=null;this.manager=null;this.raf=0;this.elapsed=0;this.suspended=false;}
 setSuspended(value){this.suspended=!!value;this.schedule();}
 set(settings){this.settings=settings;this.container.hidden=!settings.background||!this.renderer;this.schedule();}
 async load(source){
  const generation=++this.generation;this.clear();
  let renderer,manager;
  try{
   ({renderer,manager}=this.makeResources(source));
   if(!await manager.ParseResourcesFile('properties/resources.xml'))throw Error(manager.GetErrorText());
   for(const id of ['IMAGE_AQUARIUM1','IMAGE_BUBBLES','IMAGE_SIMSWIM1','IMAGE_SIMSWIM2','IMAGE_SIMSWIM3'])
    if(!await manager.LoadImage(id))throw Error(manager.GetErrorText());
   if(generation!==this.generation){manager.Dispose();renderer.destroy();return;}
   this.renderer=renderer;this.manager=manager;this.elapsed=0;this.last=null;this.container.replaceChildren(renderer.canvas);
   this.container.hidden=!this.settings.background;this.draw();this.schedule();
  }catch(e){manager?.Dispose();renderer?.destroy();if(generation===this.generation){this.renderer=this.manager=null;this.container.hidden=true;this.onError(e);}}
 }
 draw(){
  if(!this.renderer||!this.manager)return;const g=new Graphics(640,480),bg=this.manager.GetImageThrow('IMAGE_AQUARIUM1');
  g.DrawImage(bg,new Rect(0,0,640,480),new Rect(0,0,bg.mWidth,bg.mHeight));
  if(this.settings.backgroundMotion)drawAquariumAmbience(g,this.manager,Math.floor(this.elapsed/28),new Rect(0,0,640,480),14,3);
  g.SetColor(new Color(4,22,38,65));g.FillRect(0,0,640,480);this.renderer.render(g.commands);
 }
 schedule(){
  if(this.raf){cancelAnimationFrame(this.raf);this.raf=0;}this.last=null;
  if(!this.renderer||!this.settings.background||document.hidden||this.suspended)return;
  this.draw();if(!this.settings.backgroundMotion)return;
  const frame=t=>{
   this.raf=0;if(document.hidden||this.suspended||!this.renderer||!this.settings.background||!this.settings.backgroundMotion){this.last=null;return;}
   if(this.last===null)this.last=t;
   if(t-this.last>=1000/20){this.elapsed+=Math.min(100,t-this.last);this.last=t;this.draw();}
   this.raf=requestAnimationFrame(frame);
  };
  this.raf=requestAnimationFrame(frame);
 }
 clear(){if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;this.manager?.Dispose();this.renderer?.destroy();this.manager=this.renderer=null;this.container.hidden=true;}
 dispose(){this.generation++;this.clear();}
}
