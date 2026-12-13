// SPDX-License-Identifier: AGPL-3.0-only
// Fixed parent geometry, automatic palette indexing through actual loader.
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {NativeTextureAtlas,palletizeNativePixels} from '../../../poplib-web/dist/native-texture.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {rasterCase} from './native-pixel-cases.mjs';
export async function runRasterBrowser(rows,atlases){
 const base={minWidth:4,minHeight:4,maxWidth:8,maxHeight:8,maxAspect:4};
 const renderers=[new NativePixelReferenceRenderer(64,48,{...base,supportedFormats:7},true),new NativePixelReferenceRenderer(64,48,{...base,supportedFormats:15},true)];
 const sources=atlases.map(a=>{
  const rgba=a.format!==8?a.raw:a.raw.flatMap(i=>{
   const c=a.palette[i];return [(c>>>16)&255,(c>>>8)&255,c&255,c>>>24];
  });
  return {width:a.width,height:a.height,data:Uint8ClampedArray.from(rgba)};
 });
 const images=[],managers=[],formats=[],definedEntries=[];
 for(const [i,a] of atlases.entries()){
  const r=renderers[a.format===8?1:0],p=sources[i];
  const source={readText:async()=>null,readPixels:async path=>path==='atlas.png'?p:null};
  const m=new ResourceManager(createBrowserImageLoader(source,r));
  const flags=a.format===2?'a4r4g4b4':a.format===1?'a8r8g8b8':'';
  if(!m.ParseResources('<ResourceManifest><Resources id="T"><Image id="A" path="atlas.png" noalpha '+flags+'/></Resources></ResourceManifest>')||!await m.LoadResources('T'))throw Error(m.GetErrorText());
  const im=m.GetImageThrow('A'),t=im.source;
  if(t.format!==a.format||t.palletization!=='converted')throw Error('automatic texture conversion mismatch');
  const q=palletizeNativePixels(p);
  if(!q||q.colorCount!==t.definedPaletteEntries)throw Error('color count mismatch');
  // The former indexed fixture may have a different palette order.
  // Compare actual RGBA samples, rather than arbitrary index IDs.
  if(a.format!==8){
   for(const [j,piece] of t.pieces.entries()){
    if(piece.data.some((v,k)=>v!==a.pieces[j].bytes[k]))throw Error('fallback upload changed');
   }
  }else{
   const explicit=new NativeTextureAtlas({width:a.width,height:a.height,indices:Uint8Array.from(a.raw),colors:Uint32Array.from(a.palette)},{...base,supportedFormats:15});
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    const left=[],right=[];explicit.sample(x+.5,y+.5,false,left);t.sample(x+.5,y+.5,false,right);
    if(left.some((v,k)=>v!==right[k]))throw Error('indexed visible color changed');
   }
  }
  formats.push(t.format);definedEntries.push(t.definedPaletteEntries);images.push(im);managers.push(m);
 }
 const referenceBytes=new Uint8Array(rows.length*64*48*4);
 for(const [i,c] of rows.entries()){
  const r=renderers[c.set===3?1:0];r.render(rasterCase(c,images[c.set]));
  referenceBytes.set(r.canvas.getContext('2d').getImageData(0,0,64,48).data,i*64*48*4);
 }
 // Actual browser resource integration: alpha composition, presence-based
 // nopal, and the 257th unique color. No synthetic data change on failure.
 const rgba=(width,height,make)=>({width,height,data:Uint8ClampedArray.from(Array.from({length:width*height},(_,i)=>make(i)).flat())});
 const basePixels=rgba(2,1,()=>[238,34,17,255]),mask=rgba(2,1,i=>[0,0,i?0:255,255]),over=rgba(257,1,i=>[i>>>8,i&255,77,255]);
 const files={'base.png':basePixels,'mask.png':mask,'over.png':over};
 const m=new ResourceManager(createBrowserImageLoader({readText:async()=>null,readPixels:async path=>files[path]??null},renderers[1]));
 if(!m.ParseResources('<ResourceManifest><Resources id="T"><Image id="AUTO" path="base.png" alphaimage="mask.png"/><Image id="NO" path="base.png" nopal="false" noalpha/><Image id="OVER" path="over.png" noalpha/></Resources></ResourceManifest>')||!await m.LoadResources('T'))throw Error(m.GetErrorText());
 const manifest=['AUTO','NO','OVER'].map(id=>{const t=m.GetImageThrow(id).source;return {id,format:t.format,palletization:t.palletization,definedEntries:t.definedPaletteEntries};});
 if(manifest.map(v=>v.palletization).join(',')!=='converted,not-requested,too-many-colors')throw Error('manifest palette policy');
 const edge=[];m.GetImageThrow('AUTO').source.sample(1,.5,true,edge);
 if(edge.join(',')!=='238,34,17,127.5')throw Error('alpha composition order');
 m.Dispose();for(const v of managers)v.Dispose();for(const r of renderers)r.destroy();
 return {frames:rows.length,formats,definedEntries,manifest,edge,referenceBytes};
}
