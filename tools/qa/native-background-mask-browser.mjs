// SPDX-License-Identifier: AGPL-3.0-only
// Real Chromium: WinFish Classic's actual mask preparation functions,
// native TGA decoding, native indexed source resources, CPU rasterization and
// Canvas2D readback. Synthetic test art; no claim of original C++ pixel parity.
import {Color} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {prepareTitleMask,prepareTankMasks} from '../../dist/screens/BackgroundMasks.js';

const check=(v,m)=>{if(!v)throw Error(m);};
const alpha=[0,64,128,255];
const rgba=(x,y)=>[(x%4)*50+20,(y%4)*40+30,((x+y)%4)*30+10,255];
const mask=(x,y)=>[255,255,255,alpha[(x+y)%4]];
function tga(name,w,h,fn){
 const bytes=new Uint8Array(18+w*h*4),d=new DataView(bytes.buffer);
 bytes[2]=2;d.setUint16(12,w,true);d.setUint16(14,h,true);bytes[16]=32;bytes[17]=40;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const [r,g,b,a]=fn(x,y);d.setUint32(18+(y*w+x)*4,((a<<24)|(r<<16)|(g<<8)|b)>>>0,true);
 }
 return new File([bytes],name);
}
const manifest=`<ResourceManifest>
 <Resources id="Title">
  <Image id="IMAGE_TITLEPAGE" path="title.tga"/>
  <Image id="IMAGE_TITLEPAGEMASK" path="titlemask.tga"/>
 </Resources>
 <Resources id="Tank">
  <Image id="IMAGE_AQUARIUM1" path="tank.tga"/>
  <Image id="IMAGE_TANKMASK1" path="tankmask.tga"/>
  <Image id="IMAGE_AQUARIUM6" path="TANK.TGA"/>
  <Image id="IMAGE_TANKMASK6" path="TANKMASK.TGA"/>
 </Resources>
 <Resources id="Alias"><Image id="ALIAS" path="!program"/></Resources>
 </ResourceManifest>`;
function checkPixels(image,x,y,w,h){
 const p=image.source;
 check(p.width===w&&p.height===h,'overlay geometry');
 const expected=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)expected.push(...rgba(x+i,y+j).slice(0,3),mask(i,j)[3]);
 check(p.data.length===expected.length&&p.data.every((v,i)=>v===expected[i]),'decoded RGB and alpha exact');
 return expected;
}
function draw(r,images){
 const g=new Graphics(r.width,r.height);g.SetColor(new Color(0x42678b));g.FillRect(0,0,r.width,r.height);
 images.forEach((im,i)=>g.DrawImage(im,1+i*4,1));r.render(g.commands);return g;
}
function canvasExact(r){
 const p=r.canvas.getContext('2d').getImageData(0,0,r.width,r.height).data;
 check(p.every((v,i)=>v===r.surface.data[i]),'Canvas2D byte readback');
}
export async function resourceBrowser(){
 const rows=[];
 for(const format of ['rgb565','rgb555','xrgb8888']){
  const r=new NativeSoftwareReferenceRenderer(16,8,format,{nativeIndexedResources:true});
  const released=new Set(),originalRelease=r.releaseImage.bind(r);
  r.releaseImage=im=>{check(!released.has(im),'double release');released.add(im);originalRelease(im);};
  const files=[tga('title.tga',388,392,rgba),tga('titlemask.tga',6,5,mask),tga('tank.tga',5,368,rgba),tga('tankmask.tga',6,4,mask)];
  const source=new DirectoryAssetSource(files,new Map(files.map(f=>[f,f.name])),'native-straight');
  const loader=createBrowserImageLoader(source,r),m=new ResourceManager(loader,undefined,true,true);
  try{
   check(m.ParseResources(manifest),m.GetErrorText());
   for(const group of ['Title','Tank','Alias'])check(await m.LoadResources(group),m.GetErrorText());
   const titleRaw=m.GetImageThrow('IMAGE_TITLEPAGEMASK'),tankRaw=m.GetImageThrow('IMAGE_TANKMASK1');
   check(tankRaw===m.GetImageThrow('IMAGE_TANKMASK6'),'raw mask shared across aliases');
   check(r.nativeResourceStats.configured===4&&r.nativeResourceStats.indexed===4,'four indexed original sources');
   await prepareTitleMask(m);await prepareTankMasks(m);
   const a=m.GetImageThrow('IMAGE_TITLEPAGEMASK'),b=m.GetImageThrow('IMAGE_TANKMASK1'),c=m.GetImageThrow('IMAGE_TANKMASK6');
   const titlePixels=checkPixels(a,384,388,4,4),tankPixels=checkPixels(b,0,365,5,3);
   checkPixels(c,0,365,5,3);check(b!==c,'private overlays do not alias');
   const g=draw(r,[a,b,c]);canvasExact(r);
   const packed=r.surface.target.data.slice(),rgbaBefore=r.surface.data.slice();
   check(m.ReplaceImage('ALIAS',a),'loaded borrowed alias');
   await prepareTitleMask(m);await prepareTankMasks(m);
   const a2=m.GetImageThrow('IMAGE_TITLEPAGEMASK'),b2=m.GetImageThrow('IMAGE_TANKMASK1'),c2=m.GetImageThrow('IMAGE_TANKMASK6');
   check(m.CleanRetiredFontAtlases()===0&&a.source&&b.source&&c.source,'no implicit mask retirement');
   r.render(g.commands);canvasExact(r);
   check(packed.every((v,i)=>v===r.surface.target.data[i])&&rgbaBefore.every((v,i)=>v===r.surface.data[i]),'old queued frame exact');
   check(m.CleanRetiredBackgroundMasks()===2&&!b.source&&!c.source&&a.source,'alias retains previous title');
   check(m.ReplaceImage('ALIAS',a2),'replace alias');
   check(m.CleanRetiredBackgroundMasks()===1&&!a.source,'last loaded alias gone');
   check(m.CleanSharedImages()===2&&!titleRaw.source&&!tankRaw.source,'raw zero-ref sources reclaimed');
   draw(r,[a2,b2,c2]);canvasExact(r);
   check(packed.every((v,i)=>v===r.surface.target.data[i]),'new overlays render identically');
   m.DeleteResources('Title');m.DeleteResources('Tank');
   check(m.CleanRetiredBackgroundMasks()===2&&a2.source&&!b2.source&&!c2.source,'loaded alias survives group deletion');
   m.DeleteResources('Alias');check(m.CleanRetiredBackgroundMasks()===1&&!a2.source,'last private overlay reclaimed');
   check(m.CleanSharedImages()===2&&loader.sharedResourceState.entries.length===0,'shared backgrounds reclaimed');
   check(r.nativeResourceStats.configured===0&&released.size===10,'four original and six private images released');
   check(await m.LoadResources('Title'),m.GetErrorText());await prepareTitleMask(m);
   checkPixels(m.GetImageThrow('IMAGE_TITLEPAGEMASK'),384,388,4,4);
   m.Dispose();check(released.size===13&&r.nativeResourceStats.configured===0&&loader.sharedResourceState.entries.length===0,'reload and final dispose');
   rows.push({format,actualClassicMaskFunctions:true,sourceFiles:4,initialPrivateMasks:3,queuedPackedAndRGBAExact:true,canvasExact:true,aliases:true,reload:true,createdAndReleased:13,titlePixels,tankPixels,packed:Array.from(packed)});
  }finally{r.destroy();}
 }
 return {cases:rows,scenarios:[],optOutUnchanged:null};
}
