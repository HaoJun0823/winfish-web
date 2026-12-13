// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import {NativePixelSurface,Image} from 'poplib-web';
import {rasterCase} from './native-pixel-cases.mjs';
const rows=JSON.parse(readFileSync(process.argv[2],'utf8'));
const raw=JSON.parse(readFileSync(process.argv[3],'utf8').split('\n')[0]).texture;
const image=new Image(16,8,{width:16,height:8,data:Uint8ClampedArray.from(raw)}),surface=new NativePixelSurface(64,48);
const out=Buffer.alloc(rows.length*64*48*4);
for(const [i,c] of rows.entries()){surface.render(rasterCase(c,image));out.set(surface.data,i*surface.data.length);}
writeFileSync(process.argv[4],out);
