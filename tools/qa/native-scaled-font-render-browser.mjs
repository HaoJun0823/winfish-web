// SPDX-License-Identifier: AGPL-3.0-only
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {native64PaletteTextureCaps} from '../../../poplib-web/dist/native-texture.js';
import {runScaledFixtures} from './native-scaled-font-render-fixture.mjs';
export async function renderInBrowser(input){
 const renderer=new NativePixelReferenceRenderer(64,48,native64PaletteTextureCaps,true);
 try{return await runScaledFixtures(input,renderer,r=>r.canvas.getContext('2d').getImageData(0,0,64,48).data);}
 finally{renderer.destroy();}
}
