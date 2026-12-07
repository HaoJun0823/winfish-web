// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import {NativePixelSurface,NativeTextureAtlas,native64PaletteTextureCaps,Image} from 'poplib-web';
import {runScaledFixtures} from './native-scaled-font-render-fixture.mjs';
const input=JSON.parse(readFileSync(process.argv[2],'utf8')),surface=new NativePixelSurface(64,48);
const renderer={fromPixels(p,flags,pal){return new Image(p.width,p.height,new NativeTextureAtlas(p,native64PaletteTextureCaps,flags,true,pal));},fromNativeFontPixels(p,pal=true){return this.fromPixels(p,0,pal);},fromCanvas(){throw Error('Unexpected Canvas');},releaseImage(i){i.source=undefined;},render(cs){surface.render(cs);}};
const r=await runScaledFixtures(input,renderer,()=>surface.data);
writeFileSync(process.argv[3]+'.rgba',r.pixels);delete r.pixels;
writeFileSync(process.argv[3]+'.json',JSON.stringify(r));console.log(JSON.stringify({...r,rows:undefined}));
