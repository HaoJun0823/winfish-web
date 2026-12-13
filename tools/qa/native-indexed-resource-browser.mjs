// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {NativeDDImageResource} from '../../../poplib-web/dist/resources/native-ddimage-resource.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
function fileFor(name,width,height,bits){
 const bytes=new Uint8Array(18+width*height*4),h=new DataView(bytes.buffer);
 bytes[2]=2;h.setUint16(12,width,true);h.setUint16(14,height,true);bytes[16]=32;bytes[17]=40;
 for(let i=0;i<bits.length;i++)h.setUint32(18+i*4,bits[i],true);
 return new File([bytes],name+'.tga',{type:'application/octet-stream'});
}
function sourceFor(rows){
 const files=rows.map(r=>fileFor(r.id,r.W,r.H,r.bits)),paths=new Map(files.map(f=>[f,'assets/'+f.name]));
 return new DirectoryAssetSource(files,paths,'native-straight');
}
function check(v,message){if(!v)throw Error(message);}
function xml(rows){
 return '<ResourceManifest><Resources id="G">'+rows.map(r=>`<Image id="${r.id}" path="${r.id}.tga" ${r.nopal===false?'':'nopal=""'} ${r.dd?'ddsurface=""':''} ${r.purge?'nobits2d=""':''} ${r.only3d?'nobits3d=""':''}/>`).join('')+'</Resources></ResourceManifest>';
}
function canvasExact(renderer){
 const pixels=renderer.canvas.getContext('2d').getImageData(0,0,renderer.width,renderer.height).data;
 check(pixels.every((v,i)=>v===renderer.surface.data[i]),'Canvas readback mismatch');
}
export async function resourceBrowser(input){
 const formats=['rgb565','rgb555','xrgb8888'],rows=[];
 for(const c of input.cases){
  const format=formats[c.fmt],renderer=new NativeSoftwareReferenceRenderer(12,10,format,{nativeIndexedResources:true});
  const spec={...c,id:'A',nopal:false},m=new ResourceManager(createBrowserImageLoader(sourceFor([spec]),renderer),undefined,false,true);
  try{
   check(m.ParseResources(xml([spec])),m.GetErrorText());check(await m.LoadResources('G'),m.GetErrorText());
   const im=m.GetImageThrow('A'),r=im.source;
   check(r instanceof NativeDDImageResource,'indexed profile selection');
   const g=new Graphics(12,10);g.DrawImage(im,1,1);renderer.render(g.commands);canvasExact(renderer);
   const q=Array.from(renderer.surface.target.data);
   check(q.length===c.expected.length&&q.every((v,i)=>v===c.expected[i]),'Native first draw mismatch '+c.case);
   const state=r.state,n=c.nativeState;
   check([+state.flags.hasTrans,+state.flags.hasAlpha,+state.hasBits,+(state.nativeFormat!==null),+state.alpha,+state.additive,+state.surface,+state.wantSurface,+state.videoMemory,+state.wantPal,+state.indexed].every((v,i)=>v===n[i]),'Native indexed state mismatch '+c.case);
   check(state.colorKey===c.key,'Native color key mismatch '+c.case);
   m.Dispose();check(renderer.nativeResourceStats.configured===0&&r.state.disposed&&r.cacheBytes===0,'resource release');
   rows.push({case:c.case,format,packedExact:true,canvasExact:true,indexed:state.indexed,released:true});
  }finally{renderer.destroy();}
 }
 const scenarios=[];
 for(const format of formats){
  const renderer=new NativeSoftwareReferenceRenderer(40,30,format,{nativeIndexedResources:true});
  const bits=[0xff123456,0xffabcdef,0x80123456,0x00123456,0xff000000,0xff101010];
  const base=[{id:'A',W:3,H:2,bits},{id:'MASK',W:3,H:2,bits:[0xff000080,0xff0000ff,0xff000000,0xff000080,0xff0000ff,0xff000000]}];
  const source=sourceFor(base),loader=createBrowserImageLoader(source,renderer),m=new ResourceManager(loader,undefined,false,true);
  try{
   const manifest='<ResourceManifest><Resources id="G1"><Image id="A" path="A.tga" variant="Warm" alphaimage="MASK.tga" nobits2d=""/></Resources><Resources id="G2"><Image id="B" path="a.TGA" variant="WARM" alphaimage="missing.tga" cols="3"/><Image id="C" path="a.tga" variant="blue" nopal="" ddsurface=""/></Resources></ResourceManifest>';
   check(m.ParseResources(manifest),m.GetErrorText());check(await m.LoadResources('G1'),m.GetErrorText());
   const a=m.GetImageThrow('A'),r=a.source,keep=m.RetainSharedImage('A');
   check(r.state.indexed&&!r.state.hasBits&&r.state.nativeFormat===format,'initial palette and native table');
   check(await m.LoadResources('G2'),m.GetErrorText());const b=m.GetImageThrow('B'),c=m.GetImageThrow('C');
   check(a===b&&a.mNumCols===3&&c!==a,'path/variant aliases');
   check(r.indexedReadPixels().data[3]===128,'first explicit alpha mask retained');
   check(r.state.indexed&&r.state.wantPal&&!r.state.purgeRequested,'reconfigure existing resource');
   const g=new Graphics(40,30);g.DrawImage(a,1,1);g.SetColorizeImages(true);g.SetColor(new Color(91,121,191,127));
   g.DrawImageMirror(b,4,4,new Rect(0,0,3,2),true);g.SetFastStretch(true);g.DrawImage(a,new Rect(1,6,11,9),new Rect(0,0,3,2));
   g.SetDrawMode(1);g.DrawImage(c,6,1);renderer.render(g.commands);canvasExact(renderer);
   check(r.state.indexed&&!r.state.hasBits,'indexed draw preserved representation');
   const pixels=renderer.surface.data.slice(),words=renderer.surface.target.data.slice();
   renderer.render(g.commands);canvasExact(renderer);check(words.every((v,i)=>v===renderer.surface.target.data[i])&&pixels.every((v,i)=>v===renderer.surface.data[i]),'repeat exact');
   const stats=renderer.nativeResourceStats;
   check(stats.configured===2&&stats.indexed===1&&stats.skippedPaletteResources===0,'renderer resource accounting');
   m.DeleteResources('G1');m.DeleteResources('G2');
   check(m.CleanSharedImages()===1&&c.source===undefined&&keep.value===a&&!r.state.disposed,'retained shared ownership');
   check(await m.LoadResources('G1'),m.GetErrorText());check(m.GetImageThrow('A')===a,'resurrection before final cleanup');
   m.DeleteResources('G1');keep.release();check(m.CleanSharedImages()===1&&r.state.disposed&&a.source===undefined,'deferred final reclamation');
   check(await m.LoadResources('G1'),m.GetErrorText());const next=m.GetImageThrow('A');check(next!==a,'reload after cleanup');
   m.Dispose();check(renderer.nativeResourceStats.configured===0&&loader.sharedResourceState.entries.length===0,'all resources released');
   scenarios.push({format,repeatExact:true,canvasExact:true,aliases:true,firstMask:true,retainedRef:true,resurrection:true,reloaded:true,released:true,stats});
  }finally{renderer.destroy();}
 }
 const renderer=new NativeSoftwareReferenceRenderer(12,10,'rgb565');
 const spec={id:'A',W:3,H:2,bits:[0xff123456,0xffabcdef,0xff000000,0xff101010,0xff223344,0xffaabbcc],dd:1,nopal:false};
 const loader=createBrowserImageLoader(sourceFor([spec]),renderer),m=new ResourceManager(loader);
 try{
  check(m.ParseResources(xml([spec])),m.GetErrorText());check(await m.LoadResources('G'),m.GetErrorText());
  check(!(m.GetImageThrow('A').source instanceof NativeDDImageResource)&&loader.sharedResourceState.entries.length===0,'opt-out changed');
  m.Dispose();
 }finally{renderer.destroy();}
 return {cases:rows,scenarios,optOutUnchanged:true};
}
