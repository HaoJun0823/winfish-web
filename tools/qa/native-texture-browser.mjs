// SPDX-License-Identifier: AGPL-3.0-only
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {NativeTextureAtlas} from '../../../poplib-web/dist/native-texture.js';
import {Image} from '../../../poplib-web/dist/image.js';
import {createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {rasterCase} from './native-pixel-cases.mjs';
export async function runRasterBrowser(rows,atlases){
 const caps={minWidth:4,minHeight:4,maxWidth:8,maxHeight:8,maxAspect:4,supportedFormats:15};
 const renderer=new NativePixelReferenceRenderer(64,48,caps);
 const source={readText:async()=>null,readPixels:async path=>{
  const a=atlases[Number(path.replace('.png',''))];return a&&a.format!==8?{width:a.width,height:a.height,data:Uint8ClampedArray.from(a.raw)}:null;
 }};
 const loader=createBrowserImageLoader(source,renderer),images=[];
 for(const a of atlases){
  const im=a.format===8?new Image(a.width,a.height,new NativeTextureAtlas({width:a.width,height:a.height,indices:Uint8Array.from(a.raw),colors:Uint32Array.from(a.palette)},caps)):
   await loader.load(a.set+'.png',{autoAlpha:false,nativeTextureFlags:a.format===2?4:a.format===1?8:0});
  if(im.source.format!==a.format)throw Error('Format mismatch');
  for(const [i,p] of im.source.pieces.entries()){
   const expected=a.pieces[i];
   if(p.width!==expected.width||p.height!==expected.height||p.data.some((v,j)=>v!==expected.bytes[j]))throw Error('Browser uploaded bytes mismatch');
  }
  images.push(im);
 }
 const referenceBytes=new Uint8Array(rows.length*64*48*4);
 for(const [i,c] of rows.entries()){
  renderer.render(rasterCase(c,images[c.set]));
  referenceBytes.set(renderer.canvas.getContext('2d').getImageData(0,0,64,48).data,i*64*48*4);
 }
 for(const im of images)loader.dispose(im);renderer.destroy();
 return {frames:rows.length,packedTexturesExact:true,formats:atlases.map(a=>a.format),referenceBytes};
}
