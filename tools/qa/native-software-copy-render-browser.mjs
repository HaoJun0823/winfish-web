// SPDX-License-Identifier: AGPL-3.0-only
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {native64PaletteTextureCaps} from '../../../poplib-web/dist/native-texture.js';
import {runCopyFixtures} from './native-software-copy-render-fixture.mjs';
export async function renderInBrowser(input){
 const renderer=new NativePixelReferenceRenderer(96,48,native64PaletteTextureCaps,true);
 try{return await runCopyFixtures(input,renderer,r=>r.canvas.getContext('2d').getImageData(0,0,96,48).data);}
 finally{renderer.destroy();}
}
