// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {syntheticPixels,syntheticFont} from './native-software-scene.mjs';
export async function renderInBrowser(input){
 const renderer=new NativeSoftwareReferenceRenderer(input.width,input.height,input.format);
 document.body.appendChild(renderer.canvas);
 const images=new Map(),byPath=new Map(input.assets.map(a=>['synthetic/'+a.id+'.png',a]));
 const loader=createBrowserImageLoader({
  async readText(){return null;},
  async readPixels(path){
   const a=byPath.get(path);if(!a)return null;
   return a.font?syntheticFont(a.path.split(':layer')[0]).images[Number(a.path.split(':layer')[1])].source:syntheticPixels(a.path,a.width,a.height,a.cols,a.rows);
  }
 },renderer);
 try{
  for(const a of input.assets){
   const im=await loader.load('synthetic/'+a.id+'.png',{autoAlpha:false,rows:a.rows,cols:a.cols});
   im.mFilePath=a.path;images.set(a.id,im);
  }
  const rect=a=>new Rect(...a);
  const commands=input.commands.map(c=>({...c,clip:rect(c.clip),color:new Color(...c.color),
   ...(c.kind==='image'?{image:images.get(c.image),src:rect(c.src),dest:rect(c.dest)}:c.kind==='rect'?{rect:rect(c.rect)}:{})}));
  renderer.render(commands);
  const pixels=renderer.surface.data.slice(),packed=new Uint8Array(renderer.surface.target.data.buffer).slice();
  const read=renderer.canvas.getContext('2d').getImageData(0,0,input.width,input.height).data;
  if(!pixels.every((v,i)=>v===read[i]))throw Error('Canvas2D readback differs from CPU presentation');
  renderer.render(commands);
  if(!pixels.every((v,i)=>v===renderer.surface.data[i]))throw Error('Repeated browser draw differs');
  const stats=renderer.surface.stats;
  const cache=renderer.surface.cacheStats;
  const workspaceBytes=renderer.surface.stretchWorkspaceBytes;
  if(cache.hits<=0||cache.bytes>cache.maxBytes)throw Error('Invalid software cache');
  for(const im of images.values())loader.dispose(im);
  if([...images.values()].some(im=>im.source!==undefined))throw Error('Software release did not clear image ownership');
  if(renderer.surface.cacheStats.bytes!==0||renderer.surface.cacheStats.entries!==0)throw Error('Software cache retained released source');
  renderer.surface.clearCaches();if(renderer.surface.stretchWorkspaceBytes!==0)throw Error("Workspace retained after clear");
  return {cache,workspaceBytes,releaseCacheExact:true,format:input.format,width:input.width,height:input.height,assets:images.size,commands:commands.length,stats,canvasExact:true,repeatedExact:true,released:true,pixels,packed};
 }finally{renderer.destroy();}
}
