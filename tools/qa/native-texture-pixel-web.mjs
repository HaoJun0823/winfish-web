// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {NativeTextureAtlas,NativePixelSurface,Image} from 'poplib-web';
import {rasterCase} from './native-pixel-cases.mjs';
const rows=JSON.parse(readFileSync(process.argv[2],'utf8')),atlases=JSON.parse(readFileSync(process.argv[3],'utf8').split('\n')[0]).atlases;
const caps={minWidth:4,minHeight:4,maxWidth:8,maxHeight:8,maxAspect:4,supportedFormats:15};
const images=atlases.map(a=>{
 const {width,height}=a,input=a.format===8?{width,height,indices:Uint8Array.from(a.raw),colors:Uint32Array.from(a.palette)}:{width,height,data:Uint8ClampedArray.from(a.raw)};
 const atlas=new NativeTextureAtlas(input,caps,a.format===2?4:a.format===1?8:0);
 assert.equal(atlas.format,a.format);
 assert.deepEqual(atlas.pieces.map(p=>({width:p.width,height:p.height,bytes:Array.from(p.data)})),a.pieces);
 return new Image(width,height,atlas);
});
const surface=new NativePixelSurface(64,48),out=Buffer.alloc(rows.length*64*48*4);
for(const [i,c] of rows.entries()){surface.render(rasterCase(c,images[c.set]));out.set(surface.data,i*surface.data.length);}
writeFileSync(process.argv[4],out);
