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
  const format=formats[c.fmt],renderer=new NativeSoftwareReferenceRenderer(12,10,format,{nativeResourceLifecycle:true});
  const spec={...c,id:'A'},loader=createBrowserImageLoader(sourceFor([spec]),renderer),m=new ResourceManager(loader);
  try{
   check(m.ParseResources(xml([spec])),m.GetErrorText());check(await m.LoadResources('G'),m.GetErrorText());
   const im=m.GetImageThrow('A'),r=im.source;
   const expectedStateful=!!(c.dd||c.purge);
   check((r instanceof NativeDDImageResource)===expectedStateful,'resource selection');
   const g=new Graphics(12,10);g.DrawImage(im,1,1);renderer.render(g.commands);canvasExact(renderer);
   const q=Array.from(renderer.surface.target.data);
   check(q.length===c.expected.length&&q.every((v,i)=>v===c.expected[i]),'Native first draw mismatch '+c.case);
   const state=r instanceof NativeDDImageResource?r.state:null;
   if(state){
    const n=c.nativeState;
    check([+state.flags.hasTrans,+state.flags.hasAlpha,+state.hasBits,+(state.nativeFormat!==null),+state.alpha,+state.additive,+state.surface,+state.wantSurface,+state.videoMemory].every((v,i)=>v===n[i]),'Native state mismatch '+c.case);
    check(state.colorKey===c.key,'Native color key mismatch '+c.case);
   }
   m.Dispose();check(renderer.nativeResourceStats.configured===0&&renderer.nativeResourceStats.rawAndNativeBytes===0&&renderer.nativeResourceStats.surfaceBytes===0,'release');
   if(state)check(r.state.disposed,'resource not disposed');
   rows.push({case:c.case,format,stateful:expectedStateful,packedExact:true,canvasExact:true,released:true,route:renderer.surface.stats.routes});
  }finally{renderer.destroy();}
 }
 const scenarios=[];
 for(const format of formats){
  const renderer=new NativeSoftwareReferenceRenderer(40,30,format,{nativeResourceLifecycle:true});
  const base=[
   {id:'A',W:3,H:2,bits:[0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],dd:1},
   {id:'B',W:3,H:2,bits:[0x00123456,0xff123456,0xff123457,0x00abcdef,0xff000000,0xfff8fcf8],dd:1},
   {id:'C',W:3,H:2,bits:[0x80123456,0xff123456,0x00123456,0xff000000,0x01abcdef,0xffffffff],dd:1},
   {id:'D',W:3,H:2,bits:[0x80123456,0xff123456,0x00123456,0xff000000,0x01abcdef,0xffffffff],purge:1},
   {id:'E',W:3,H:2,bits:[0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],dd:1,nopal:false},
   {id:'F',W:3,H:2,bits:[0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],only3d:1}
  ];
  const m=new ResourceManager(createBrowserImageLoader(sourceFor(base),renderer));
  try{
   check(m.ParseResources(xml(base)),m.GetErrorText());check(await m.LoadResources('G'),m.GetErrorText());
   const images=base.map(q=>m.GetImageThrow(q.id)),resources=images.slice(0,4).map(i=>i.source);
   check(resources.every(r=>r instanceof NativeDDImageResource),'raw resource selection');
   check(images.slice(4).every(i=>!(i.source instanceof NativeDDImageResource)),'unscoped resource selection');
   check(resources[0].state.surface&&!resources[0].state.hasBits,'opaque state');
   check(resources[1].state.surface&&!resources[1].state.hasBits,'keyed state');
   check(!resources[2].state.surface&&resources[2].state.hasBits,'partial alpha rejected surface');
   check(!resources[3].state.surface&&!resources[3].state.hasBits,'raw native purge');
   const g=new Graphics(40,30),sr=new Rect(0,0,3,2);
   g.DrawImage(images[0],1,1);g.DrawImage(images[1],5,1);
   g.SetColorizeImages(true);g.SetColor(new Color(99,151,231,127));g.DrawImage(images[2],9,1);g.DrawImageMirror(images[3],13,1,true);
   g.SetColor(Color.White);g.SetFastStretch(true);g.DrawImage(images[0],new Rect(1,5,7,5),sr);
   g.DrawImageMirror(images[3],new Rect(10,5,7,5),sr,true);
   g.SetFastStretch(false);g.DrawImage(images[0],new Rect(1,14,5,4),sr);g.DrawImage(images[4],20,1);g.DrawImage(images[5],24,1);
   renderer.render(g.commands);canvasExact(renderer);
   const words=renderer.surface.target.data.slice(),pixels=renderer.surface.data.slice();
   renderer.render(g.commands);canvasExact(renderer);
   check(words.every((v,i)=>v===renderer.surface.target.data[i])&&pixels.every((v,i)=>v===renderer.surface.data[i]),'repeat mismatch');
   check(resources[0].state.hasBits&&!resources[1].state.hasBits&&!resources[3].state.hasBits,'source recovery order');
   const route=renderer.surface.stats.routes,stats=renderer.nativeResourceStats;
   check(route['surface-copy']===2&&route['surface-stretch-copy']===1&&route['slow-stretch']===1,'routes');
   check(stats.configured===4&&stats.skippedPaletteResources===1,'resource statistics');
   m.DeleteResources('G');check(m.GetImage('A')===null&&!resources[0].state.disposed,'group retention');
   check(await m.LoadResources('G'),m.GetErrorText());check(m.GetImageThrow('A')!==images[0]&&renderer.nativeResourceStats.configured===8,'group reload');
   m.Dispose();check(resources.every(r=>r.state.disposed)&&renderer.nativeResourceStats.configured===0,'final disposal');
   scenarios.push({format,route,stats,repeatExact:true,canvasExact:true,groupReload:true,released:true,packed:Array.from(words)});
  }finally{renderer.destroy();}
 }
 // Opt-out leaves even explicitly marked raw resources unchanged.
 const renderer=new NativeSoftwareReferenceRenderer(12,10,'rgb565');
 const spec={id:'A',W:3,H:2,bits:[0xff123456,0xffabcdef,0xffffffff,0xff000000,0xff908070,0xff101010],dd:1};
 const m=new ResourceManager(createBrowserImageLoader(sourceFor([spec]),renderer));
 try{check(m.ParseResources(xml([spec])),m.GetErrorText());check(await m.LoadResources('G'),m.GetErrorText());
  check(!(m.GetImageThrow('A').source instanceof NativeDDImageResource),'opt-out changed');m.Dispose();
 }finally{renderer.destroy();}
 return {cases:rows,scenarios,optOutUnchanged:true};
}
