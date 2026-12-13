// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
const check=(v,m)=>{if(!v)throw Error(m);},eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const R=(...v)=>new Rect(...v);
const desc=`SetDefaultPointSize 8;
CreateLayer BASE;
LayerSetImage BASE 'atlas.tga';
LayerSetPointSize BASE 8;
LayerSetAscent BASE 2;
LayerSetImageMap BASE ('A') ((0,0,8,2));
LayerSetCharWidths BASE ('A') (8);`;
function atlas(){
 const bytes=new Uint8Array(18+8*2*4),d=new DataView(bytes.buffer);
 bytes[2]=2;d.setUint16(12,8,true);d.setUint16(14,2,true);bytes[16]=32;bytes[17]=40;
 for(let i=0;i<16;i++)d.setUint32(18+i*4,((i%5?255:128)<<24)|((i%2?255:0)<<16)|((i%3?96:255)<<8)|(i%4?64:240),true);
 return new File([bytes],'atlas.tga');
}
const manifest='<ResourceManifest><Resources id="A"><Font id="F" path="font.txt"/></Resources></ResourceManifest>';
export async function resourceBrowser(){
 const cases=[];
 for(const format of ['rgb565','rgb555','xrgb8888']){
  const r=new NativeSoftwareReferenceRenderer(48,24,format,{nativeIndexedResources:true});
  const files=[atlas(),new File([desc],'font.txt')];
  const loader=createBrowserImageLoader(new DirectoryAssetSource(files,new Map(files.map(f=>[f,f.name])),'native-straight'),r);
  const m=new ResourceManager(loader,undefined,true,true);
  const released=new Set(),created=new Set(),release=r.releaseImage.bind(r),make=r.fromPixels.bind(r);
  r.releaseImage=im=>{check(!released.has(im),'double release');released.add(im);release(im);};
  r.fromPixels=(...a)=>{const im=make(...a);created.add(im);return im;};
  try{
   check(m.ParseResources(manifest)&&await m.LoadResources('A'),m.GetErrorText());
   const f=m.GetFontThrow('F'),source=f.image.source;
   check(source.state.indexed&&!source.state.hasBits&&loader.readSharedFontPixels(f.image).indexedSource,'indexed source snapshot');
   f.SetScale(2);f.Prepare();const old=f.GetActiveImage(0),g=new Graphics(48,24);
   f.DrawString(g,3,10,'AA',Color.White,R(0,0,48,24));
   r.render(g.commands);const words=r.surface.target.data.slice(),rgba=r.surface.data.slice();
   check(eq(r.canvas.getContext('2d').getImageData(0,0,48,24).data,rgba),'canvas');
   function rejection(){
    let message='';try{f.Prepare();}catch(e){message=e.message;}
    check(/indexed source sample outside image/.test(message),'boundary rejection: '+message);
   }
   f.SetScale(3.25);rejection();
   check(f.ownershipState.ownedAtlases===1&&!f.ownershipState.activeValid&&old.source&&loader.retiredFontAtlasCount===0,'rollback');
   check(source.state.indexed&&!source.state.hasBits,'not deindexed');
   r.render(g.commands);check(eq(words,r.surface.target.data)&&eq(rgba,r.surface.data),'queued pixels');
   check(eq(r.canvas.getContext('2d').getImageData(0,0,48,24).data,rgba),'queued canvas');
   source.getPixels();check(!source.state.indexed&&!loader.readSharedFontPixels(f.image).indexedSource,'actual raw representation');
   f.Prepare();check(f.GetScaledAtlasPixels(0).width===26,'raw retry');
   check(m.CleanRetiredFontAtlases()===1&&!old.source,'retirement');
   const raw=f.GetActiveImage(0);source.palletize();f.SetScale(3.25);rejection();check(raw.source,'raw previous survives');
   f.SetScale(2);f.Prepare();check(m.CleanRetiredFontAtlases()===1&&!raw.source,'recovered retirement');
   m.Dispose();
   check(created.size===4&&released.size===4&&r.nativeResourceStats.configured===0&&loader.retiredFontAtlasCount===0&&loader.sharedResourceState.entries.length===0,'final release');
   cases.push({format,sourceIndexed:true,rejected:true,queuedPackedExact:true,queuedRgbaExact:true,canvasExact:true,rawRetry:true,rePalletizeRejected:true,created:created.size,released:released.size});
  }finally{r.destroy();}
 }
 return {cases,scenarios:[],optOutUnchanged:null};
}
