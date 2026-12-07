// SPDX-License-Identifier: AGPL-3.0-only
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {CanvasReferenceRenderer} from '../../../poplib-web/dist/canvas-reference.js';
import {createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Rect,Color} from '../../../poplib-web/dist/math.js';
import {rasterCase} from './native-pixel-cases.mjs';
export async function runRasterBrowser(rows,raw){
 const reference=new NativePixelReferenceRenderer(64,48),canvas=new CanvasReferenceRenderer(64,48,'native-accelerated');
 const pixels={width:16,height:8,data:Uint8ClampedArray.from(raw)};
 const source={readText:async()=>null,readPixels:async path=>path==='atlas.png'?pixels:null};
 const direct=createBrowserImageLoader(source,reference),old=createBrowserImageLoader(source,canvas);
 const image=await direct.load('atlas.png',{autoAlpha:false}),legacy=await old.load('atlas.png',{autoAlpha:false});
 const rawPreserved=Array.from(image.source.data).every((v,i)=>v===raw[i]);
 const storedCanvas=legacy.source.getContext('2d').getImageData(0,0,16,8).data;
 const hiddenRgbLoss=Array.from({length:raw.length/4},(_,i)=>i*4).filter(i=>raw[i+3]===0&&raw.slice(i,i+3).some((v,j)=>v!==storedCanvas[i+j])).length;
 const a=new Uint8Array(rows.length*64*48*4),b=new Uint8Array(a.length);
 for(const [i,c] of rows.entries()){
  reference.render(rasterCase(c,image));canvas.render(rasterCase(c,legacy));
  a.set(reference.canvas.getContext('2d').getImageData(0,0,64,48).data,i*64*48*4);
  b.set(canvas.canvas.getContext('2d').getImageData(0,0,64,48).data,i*64*48*4);
 }
 // Direct split RGB/mask loader, not a hand-written texture only.
 const base={width:2,height:1,data:Uint8ClampedArray.from([255,0,0,255,0,255,0,255])};
 const mask={width:2,height:1,data:Uint8ClampedArray.from([0,0,255,255,0,0,0,255])};
 const split=createBrowserImageLoader({readText:async()=>null,readPixels:async p=>p==='f.png'?base:p==='a.png'?mask:null},reference);
 const merged=await split.load('f.png',{alphaImage:'a.png'});
 const splitPreserved=Array.from(merged.source.data);
 // Scale a 2x1 red/hidden-green strip to 8px. At interior linear
 // positions the hidden green must contribute BEFORE alpha is applied.
 const g=new Graphics(64,48);g.DrawImage(merged,new Rect(4,4,8,4),new Rect(0,0,2,1));reference.render(g.commands);
 const edge=Array.from(reference.canvas.getContext('2d').getImageData(7,5,1,1).data);
 split.dispose(merged);direct.dispose(image);old.dispose(legacy);reference.destroy();canvas.destroy();
 return {frames:rows.length,rawPreserved,hiddenRgbLoss,splitPreserved,edge,referenceBytes:a,canvasBytes:b};
}
