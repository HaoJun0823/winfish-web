// SPDX-License-Identifier: AGPL-3.0-only
// Real Chromium Canvas2D; explicit CPU device faults and synthetic DOM
// context events, NOT an induced browser/GPU process loss.
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {AppBase} from '../../../poplib-web/dist/app.js';
import {Widget} from '../../../poplib-web/dist/widgets.js';
import {NativeSoftwareReferenceRenderer} from '../../../poplib-web/dist/native-software-renderer.js';
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
const check=(v,m)=>{if(!v)throw Error(m);};
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function tga(name,w,h,alpha){
 const bytes=new Uint8Array(18+w*h*4),d=new DataView(bytes.buffer);
 bytes[2]=2;d.setUint16(12,w,true);d.setUint16(14,h,true);bytes[16]=32;bytes[17]=40;
 for(let i=0;i<w*h;i++)d.setUint32(18+i*4,((alpha(i)<<24)|((i%4*47+20)<<16)|((i%5*30+30)<<8)|(i%3*55+10))>>>0,true);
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
const manifest=`<ResourceManifest><Resources id="G">
 <Image id="A" path="a.tga" ddsurface="" nopal=""/>
 <Image id="B" path="b.tga" ddsurface="" nopal=""/>
 <Image id="ATLAS" path="atlas.tga"/><Font id="F" path="font.txt"/>
 <Image id="BG" path="bg.tga"/><Image id="MASK" path="mask.tga"/>
 </Resources><Resources id="Alias"><Image id="ALIAS" path="A.TGA" ddsurface="" nopal=""/></Resources>
 <Resources id="Drop"><Image id="DROP" path="drop.tga" ddsurface="" nopal=""/></Resources>
 <Resources id="Reshape"><Image id="RESHAPE" path="a.tga" cols="2" rows="2" ddsurface="" nopal=""/></Resources>
 <Resources id="Retry"><Image id="NEW" path="new.tga" ddsurface="" nopal=""/></Resources></ResourceManifest>`;
export async function resourceBrowser(){
 const cases=[];
 for(const format of ['rgb565','rgb555','xrgb8888']){
  const r=new NativeSoftwareReferenceRenderer(64,40,format,{nativeIndexedResources:true}),ctx=r.canvas.getContext('2d');
  const read=()=>ctx.getImageData(0,0,64,40).data;
  const files=[tga('a.tga',4,4,i=>i%3?255:0),tga('b.tga',4,4,()=>255),tga('atlas.tga',16,12,i=>i%3?255:128),tga('bg.tga',12,12,()=>255),tga('mask.tga',6,6,i=>i%3*127),tga('drop.tga',4,4,()=>255),tga('new.tga',4,4,()=>255),new File([desc],'font.txt')];
  const loader=createBrowserImageLoader(new DirectoryAssetSource(files,new Map(files.map(f=>[f,f.name])),'native-straight'),r);
  const m=new ResourceManager(loader,undefined,true,true),created=new Set(),released=new Set(),make=r.fromPixels.bind(r),release=r.releaseImage.bind(r);
  r.fromPixels=(...args)=>{const im=make(...args);created.add(im);return im;};
  r.releaseImage=im=>{check(!released.has(im),'double release');released.add(im);release(im);};
  try{
   check(m.ParseResources(manifest),m.GetErrorText());for(const group of ['G','Alias','Drop'])check(await m.LoadResources(group),m.GetErrorText());
   const a=m.GetImageThrow('A'),b=m.GetImageThrow('B'),drop=m.GetImageThrow('DROP'),ds=drop.source,atlas=m.GetImageThrow('ATLAS'),font=m.GetFontThrow('F');
   check(a===m.GetImageThrow('ALIAS')&&atlas===font.GetActiveImage(0),'alias and font sharing');
   check(a.source.state.surface&&!a.source.state.hasBits&&b.source.state.surface&&atlas.source.state.indexed,'source representations');
   const mask=await m.ReplaceImageWithBackgroundMask('MASK','BG',2,2);check(m.CleanSharedImages()===1,'raw mask reclaimed');
   font.SetScale(1.5);font.Prepare();const old=font.GetActiveImage(0),g=new Graphics(64,40);
   g.SetColor(new Color(27,57,91));g.FillRect(0,0,64,40);g.DrawImage(a,1,1);g.DrawImage(b,6,1);g.SetFastStretch(true);g.DrawImage(a,new Rect(12,1,8,8),new Rect(0,0,4,4));g.DrawImage(mask,23,1);
   font.DrawString(g,3,25,'ABBA',Color.White,new Rect(0,0,64,40));r.render(g.commands);
   const packed=r.surface.target.data.slice(),rgba=r.surface.data.slice(),as=a.source.snapshot(),bs=b.source.snapshot(),stats=r.nativeResourceStats;
   check(eq(read(),rgba)&&r.surface.stats.routes['surface-copy']===2&&r.surface.stats.routes['surface-stretch-copy']===1,'initial canvas and routes');
   font.SetScale(2);font.Prepare();check(loader.retiredFontAtlasCount===2&&old.source,'queued font retirement');
   b.source.lockSurface();let locked=false;try{r.loseNativeDevice();}catch(e){locked=/locked/.test(e.message);}b.source.unlockSurface();check(locked&&!r.nativeDeviceLost&&a.source.state.surface,'all-resource preflight');
   r.loseNativeDevice();check(r.nativeDeviceLost&&!r.presentationAvailable&&r.nativeResourceStats.surfaceBytes===0&&r.nativeResourceStats.recoveryBytes===stats.surfaceBytes,'checkpoint bytes');
   let blocked=false;try{r.render(g.commands);}catch(e){blocked=/device lost/.test(e.message);}check(blocked&&eq(read(),rgba),'no lost-device partial rendering');
   b.source.failNextCreate();check(!r.restoreNativeDevice()&&a.source.state.deviceLost&&b.source.state.deviceLost&&r.nativeResourceStats.surfaceBytes===0,'create rollback');
   b.source.failNextLock();check(!r.restoreNativeDevice()&&a.source.state.deviceLost&&b.source.state.deviceLost&&r.nativeResourceStats.surfaceBytes===0,'lock rollback');
   m.DeleteResources('Drop');check(loader.cleanSharedResources()===1&&ds.state.disposed&&ds.state.recoveryBytes===0&&!drop.source,'release while lost');
   check(!await m.LoadResources('Reshape')&&a.mNumCols===1&&a.mNumRows===1&&m.GetImage('RESHAPE')===null,'shared hit rollback');
   check(!await m.LoadResources('Retry')&&/device lost/.test(m.GetErrorText()),'lost load rejected');
   check(loader.cleanSharedResources()===1,'failed acquisition cleaned');
   check(r.restoreNativeDevice()&&r.presentationAvailable&&r.nativeResourceStats.recoveryBytes===0,'retry');
   check(await m.LoadResources('Reshape')&&m.GetImageThrow('RESHAPE')===a&&a.mNumCols===2&&a.mNumRows===2,'shared hit retry');
   check(eq(a.source.snapshot().surfaceWords,as.surfaceWords)&&eq(b.source.snapshot().surfaceWords,bs.surfaceWords)&&a.source.state.colorKey===as.state.colorKey&&!a.source.state.hasBits&&atlas.source.state.indexed,'packed surfaces/key/index state');
   check(a===m.GetImageThrow('ALIAS')&&old.source,'resource identity');
   r.render(g.commands);check(eq(r.surface.target.data,packed)&&eq(r.surface.data,rgba)&&eq(read(),rgba),'queued packed/RGBA/canvas exact');
   check(m.CleanRetiredFontAtlases()===2&&!old.source,'drained old atlas');
   check(await m.LoadResources('Retry'),m.GetErrorText());
   const app=new AppBase(r);class MovingWidget extends Widget{Update(){this.MarkDirty();}Draw(g){g.SetColor(new Color(173,this.mUpdateCnt*41,99));g.FillRect(0,0,64,40);g.DrawImage(m.GetImageThrow('NEW'),this.mUpdateCnt,1);font.DrawString(g,2,28,'BA',Color.White,new Rect(0,0,64,40));}}
   const widget=new MovingWidget();widget.Resize(0,0,64,40);app.mWidgetManager.AddWidget(widget);app.Init();
   const contextLost=new Event('contextlost',{cancelable:true});r.canvas.dispatchEvent(contextLost);
   check(!contextLost.defaultPrevented&&!r.presentationAvailable&&!r.nativeDeviceLost,'synthetic Canvas2D loss; CPU still live');
   check(app.Step(30)===3&&app.mUpdateCount===3&&widget.mUpdateCnt===3,'fixed-step gameplay continues');const latest=r.surface.data.slice(),latestPacked=r.surface.target.data.slice();check(!eq(latest,rgba)&&eq(read(),rgba),'latest CPU frame retained, canvas not uploaded');
   r.canvas.dispatchEvent(new Event('contextrestored'));check(r.presentationAvailable&&eq(read(),latest)&&eq(r.surface.target.data,latestPacked),'restore latest CPU frame');
   app.mWidgetManager.RemoveWidget(widget);
   // Dispose all resource owners during explicit CPU loss, then restore
   // an empty device without resurrecting any old images.
   r.loseNativeDevice();m.Dispose();check(created.size===released.size&&r.nativeResourceStats.configured===0&&r.nativeResourceStats.recoveryBytes===0&&loader.sharedResourceState.entries.length===0&&loader.retiredFontAtlasCount===0,'all resources released while lost');
   check(r.restoreNativeDevice()&&r.nativeResourceStats.configured===0,'empty restore');
   cases.push({format,lockedPreflight:true,createFailureRollback:true,lockFailureRollback:true,loadFailureRetry:true,sharedMetadataRollback:true,updatesDuringPresentationLoss:app.mUpdateCount,releaseWhileLost:true,queuedPackedExact:true,queuedRGBAExact:true,canvasExact:true,syntheticContextEvents:true,latestFramePresented:true,physicalContextLoss:false,checkpointBytes:stats.surfaceBytes,created:created.size,released:released.size,finalStats:r.nativeResourceStats});
  }finally{r.destroy();}
 }
 return {cases,scenarios:[],optOutUnchanged:null};
}
