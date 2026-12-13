// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {ButtonWidget} from '../../../poplib-web/dist/controls.js';
import {UnicodeFallbackFont} from '../../../poplib-web/dist/unicode-font.js';
import {Widget} from '../../../poplib-web/dist/widgets.js';
const check=(v,m)=>{if(!v)throw Error(m);};
function tga(name,v=0){
 const w=16,h=12,bytes=new Uint8Array(18+w*h*4),d=new DataView(bytes.buffer);
 bytes[2]=2;d.setUint16(12,w,true);d.setUint16(14,h,true);bytes[16]=32;bytes[17]=40;
 for(let i=0;i<w*h;i++)d.setUint32(18+i*4,((i%3?255:128)<<24)|((v?255:100)<<16)|0x96c8,true);
 return new File([bytes],name);
}
const desc=`SetDefaultPointSize 8;
CreateLayer BASE;
LayerSetImage BASE 'atlas.tga';
LayerSetPointSize BASE 8;
LayerSetAscent BASE 5;
LayerSetCharWidths BASE ('A','B') (5,5);
LayerSetImageMap BASE ('A','B') ((2,2,4,5),(6,2,4,5));
CreateLayerFrom SHADOW BASE;
LayerSetColorMult SHADOW (0.5,0.5,0.5,1);`;
function canvasExact(r){
 const p=r.canvas.getContext('2d').getImageData(0,0,r.width,r.height).data;
 check(p.every((v,i)=>v===r.surface.data[i]),'Canvas readback');
}
export async function resourceBrowser(input){
 const rows=[];
 for(const format of ['rgb565','rgb555','xrgb8888']){
  const r=new NativeSoftwareReferenceRenderer(80,50,format,{nativeIndexedResources:true});
  const files=[tga('atlas.tga'),new File([desc],'font.txt'),new File([desc.replace('atlas.tga','ATLAS.TGA')],'font2.txt')];
  const source=new DirectoryAssetSource(files,new Map(files.map(f=>[f,f.name])),'native-straight'),loader=createBrowserImageLoader(source,r);
  const m=new ResourceManager(loader,undefined,true,true);
  try{
   const manifest='<ResourceManifest><Resources id="A"><Image id="ATLAS" path="atlas.tga" cols="2"/><Font id="F" path="font.txt"/></Resources><Resources id="B"><Font id="G" path="!ref:F"/><Font id="H" path="font2.txt"/></Resources></ResourceManifest>';
   check(m.ParseResources(manifest),m.GetErrorText());check(await m.LoadResources('A'),m.GetErrorText());check(await m.LoadResources('B'),m.GetErrorText());
   const a=m.GetImageThrow('ATLAS'),f=m.GetFontThrow('F'),g=m.GetFontThrow('G'),h=m.GetFontThrow('H');
   check(a===f.GetActiveImage(0)&&a===g.GetActiveImage(1)&&a===h.GetActiveImage(0)&&a.mNumCols===2,'shared original atlas');
   check(loader.sharedResourceState.entries.length===1&&loader.sharedResourceState.entries[0].refs===5,'layer references');
   check(f.ownershipState.fontDataRefs===2&&h.ownershipState.fontDataRefs===1,'FontData refs');
   g.SetScale(1.5);g.Prepare();const old=g.GetActiveImage(0),copy=g.Duplicate();
   check(old!==copy.GetActiveImage(0),'independent atlas copy');
   const graphics=new Graphics(80,50);
   g.DrawString(graphics,4,22,'ABBA',Color.White,new Rect(0,0,80,50));
   r.render(graphics.commands);canvasExact(r);const expected=r.surface.target.data.slice();
   g.SetScale(2);check(g.ownershipState.ownedAtlases===2&&!g.ownershipState.activeValid&&loader.retiredFontAtlasCount===0,'lazy invalidation');
   g.Prepare();check(loader.retiredFontAtlasCount===2&&old.source!==undefined,'retirement');
   r.render(graphics.commands);canvasExact(r);
   check(expected.every((v,i)=>v===r.surface.target.data[i]),'queued commands exact');
   check(m.CleanRetiredFontAtlases()===2&&old.source===undefined,'drained retirement');
   m.DeleteResources('A');check(f.ownershipState.disposed&&m.CleanSharedImages()===0&&a.source!==undefined,'font duplicate retained');
   m.DeleteResources('B');check(m.CleanSharedImages()===0&&a.source!==undefined,'external duplicate retained');
   const button=new ButtonWidget(1),parent=new Widget(),wrapped=new UnicodeFallbackFont(copy,{glyph(){throw Error('not needed');}});
   parent.AddWidget(button);button.SetFont(wrapped);button.SetFont(wrapped);
   copy.Dispose();check(m.CleanSharedImages()===0&&a.source!==undefined,'button retained duplicate');
   parent.ReleaseOwnedFonts();check(m.CleanSharedImages()===1&&a.source===undefined,'last reference');

   check(r.nativeResourceStats.configured===0&&loader.retiredFontAtlasCount===0,'all released');
   check(await m.LoadResources('A'),m.GetErrorText());check(m.GetImageThrow('ATLAS')!==a,'reload new image');
   m.Dispose();check(r.nativeResourceStats.configured===0&&loader.sharedResourceState.entries.length===0,'manager dispose');
   rows.push({format,aliases:true,fontDataRefs:true,queuedFrameExact:true,canvasExact:true,retirement:true,independentCopy:true,allReleased:true,reloaded:true,words:Array.from(expected)});
  }finally{r.destroy();}
 }
 return {cases:rows,scenarios:[],optOutUnchanged:null};
}
