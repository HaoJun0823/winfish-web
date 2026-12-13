// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {ImageFont} from '../../../poplib-web/dist/resources/imagefont.js';
import {ButtonWidget} from '../../../poplib-web/dist/controls.js';
import {UnicodeFallbackFont} from '../../../poplib-web/dist/unicode-font.js';
const check=(v,m)=>{if(!v)throw Error(m);};
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const desc=`SetDefaultPointSize 8;
CreateLayer BASE;
LayerSetImage BASE 'atlas.tga';
LayerSetPointSize BASE 8;
LayerSetAscent BASE 5;
LayerSetCharWidths BASE ('A','B') (5,6);
LayerSetImageMap BASE ('A','B') ((1,1,4,5),(5,1,5,5));
LayerSetCharOffsets BASE ('A','B') ((1,0),(0,1));
LayerSetKerningPairs BASE ('AB') (-1);`;
const manifest=`<ResourceManifest>
<Resources id="A"><Image id="ATLAS" path="atlas.tga" cols="2"/><Font id="F" path="font.txt"/></Resources>
<Resources id="B"><Font id="G" path="!ref:F"/><Font id="H" path="font2.txt"/></Resources>
<Resources id="X"><Font id="EXT" path="font.txt" image="atlas.tga"/></Resources>
<Resources id="Y"><Font id="COPY" path="!ref:EXT"/><Font id="ALIAS" path="!program"/></Resources>
<Resources id="BAD"><Font id="BAD" path="bad.txt" image="atlas.tga"/></Resources>
</ResourceManifest>`;
function tga(){
 const w=12,h=8,bytes=new Uint8Array(18+w*h*4),d=new DataView(bytes.buffer);
 bytes[2]=2;d.setUint16(12,w,true);d.setUint16(14,h,true);bytes[16]=32;bytes[17]=40;
 for(let i=0;i<w*h;i++)d.setUint32(18+i*4,((i%3?255:128)<<24)|((i%2?224:64)<<16)|0x60a0,true);
 return new File([bytes],'atlas.tga');
}
function capture(r,font){
 const g=new Graphics(64,32);font.DrawString(g,3,16,'ABBA',Color.White,new Rect(0,0,64,32));
 r.render(g.commands);check(equal(r.canvas.getContext('2d').getImageData(0,0,64,32).data,r.surface.data),'Canvas readback');
 return {g,packed:r.surface.target.data.slice(),rgba:r.surface.data.slice()};
}
function compare(r,p){r.render(p.g.commands);check(equal(r.surface.target.data,p.packed)&&equal(r.surface.data,p.rgba),'queued commands changed');
 check(equal(r.canvas.getContext('2d').getImageData(0,0,64,32).data,p.rgba),'queued Canvas readback');}
export async function resourceBrowser(){
 const cases=[];
 for(const format of ['rgb565','rgb555','xrgb8888']){
  const r=new NativeSoftwareReferenceRenderer(64,32,format,{nativeIndexedResources:true});
  const files=[tga(),new File([desc],'font.txt'),new File([desc.replace('atlas.tga','ATLAS.TGA')],'font2.txt'),new File([desc.replace('(5,1,5,5)','(5,1,99,5)')],'bad.txt')];
  const loader=createBrowserImageLoader(new DirectoryAssetSource(files,new Map(files.map(f=>[f,f.name])),'native-straight'),r);
  const m=new ResourceManager(loader,undefined,false,true),layered=new ResourceManager(loader,undefined,true,true);
  const released=new Set(),created=new Set(),release=r.releaseImage.bind(r),make=r.fromPixels.bind(r);
  r.releaseImage=im=>{check(!released.has(im),'double release');released.add(im);release(im);};
  r.fromPixels=(...a)=>{const im=make(...a);created.add(im);return im;};
  try{
   check(m.ParseResources(manifest)&&layered.ParseResources(manifest),'manifest');
   check(await m.LoadResources('A')&&await m.LoadResources('B'),m.GetErrorText());
   const f=m.GetFontThrow('F'),g=m.GetFontThrow('G'),h=m.GetFontThrow('H'),shared=m.GetImageThrow('ATLAS');
   check(f.image===shared&&g.image===shared&&h.image===shared&&shared.mNumCols===2,'shared legacy atlas');
   check(loader.sharedResourceState.entries[0].refs===3,'shared references');
   const p=capture(r,g);m.DeleteResources('A');check(f.ownershipState.disposed&&m.CleanSharedImages()===0,'shared alive');compare(r,p);
   m.DeleteResources('B');check(m.CleanSharedImages()===1&&shared.source===undefined,'shared last release');
   check(await layered.LoadResources('X')&&await layered.LoadResources('Y'),layered.GetErrorText());
   const e=layered.GetFontThrow('EXT'),copy=layered.GetFontThrow('COPY'),im=e.image;
   check(e instanceof ImageFont&&copy.image===im&&loader.sharedResourceState.entries.length===0,'private external');
   const expected=capture(r,copy);
   const legacy=await ImageFont.load(desc,'font.txt',loader,im),old=capture(r,legacy);
   check(equal(expected.packed,old.packed)&&equal(expected.rgba,old.rgba),'legacy pixel parity');
   const button=new ButtonWidget(1);button.SetFont(new UnicodeFallbackFont(copy,{glyph(){throw Error('not needed');}}));
   check(layered.ReplaceFont('ALIAS',e),'alias');layered.DeleteResources('X');check(!e.ownershipState.disposed,'alias kept owner');
   layered.DeleteResources('Y');check(e.ownershipState.disposed&&copy.ownershipState.disposed&&layered.CleanRetiredFontAtlases()===0,'button kept owner');
   compare(r,expected);button.ReleaseOwnedFonts();check(loader.retiredFontAtlasCount===1&&im.source!==undefined,'retired pending');compare(r,expected);
   check(layered.CleanRetiredFontAtlases()===1&&im.source===undefined,'retired drain');
   check(await layered.LoadFont('BAD')===null&&/outside atlas/.test(layered.GetErrorText()),'failed descriptor rollback');
   check(await layered.LoadResources('X'),layered.GetErrorText());check(layered.GetFontThrow('EXT').image!==im,'fresh external');
   layered.Dispose();m.Dispose();
   check(created.size===released.size&&created.size===4&&r.nativeResourceStats.configured===0&&loader.sharedResourceState.entries.length===0&&loader.retiredFontAtlasCount===0,'all released');
   cases.push({format,sharedLegacy:true,privateExternal:true,alias:true,buttonDuplicate:true,queuedPackedExact:true,queuedRgbaExact:true,canvasExact:true,legacyPixelExact:true,rollback:true,created:created.size,released:released.size});
  }finally{r.destroy();}
 }
 return {cases,scenarios:[],optOutUnchanged:null};
}
