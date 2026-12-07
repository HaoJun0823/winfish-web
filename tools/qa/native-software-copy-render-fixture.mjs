// SPDX-License-Identifier: AGPL-3.0-only
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {NativeLayeredImageFont,nativeFontLayout} from '../../../poplib-web/dist/resources/native-font.js';
import {nativeSoftwareBlt,nativeSoftwareAlphaFlags} from '../../../poplib-web/dist/resources/native-software-blt.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Rect,Color} from '../../../poplib-web/dist/math.js';
function check(a,b,label){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+' '+JSON.stringify(a).slice(0,180)+' != '+JSON.stringify(b).slice(0,180));}
function record(p){
 const bits=[];for(let k=0;k<p.data.length;k+=4)bits.push(((p.data[k+3]<<24)|(p.data[k]<<16)|(p.data[k+1]<<8)|p.data[k+2])>>>0);
 return {width:p.width,height:p.height,bits,cols:1,rows:1,anim:-1};
}
function target(bg){
 const width=96,height=48,data=new Uint8ClampedArray(width*height*4);
 if(bg>=0){
  if(bg!==3)throw Error('Unsupported fixture background');
  for(let i=0;i<width*height;i++){
   const rgb=(Math.imul(i,2654435761)+Math.imul(37,0x123456))&0xffffff;
   data.set([rgb>>>16,(rgb>>>8)&255,rgb&255,255],i*4);
  }
 }
 return {width,height,data};
}
export async function runCopyFixtures(input,renderer,readback){
 const pairs=Object.entries(input.files).map(([path,b64])=>[new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],path.split('/').pop()),'root/'+path]);
 const source=new DirectoryAssetSource(pairs.map(p=>p[0]),new Map(pairs),'native-straight');
 const out=new Uint8Array(input.cases.length*96*48*4),rows=[];
 let paints=0,visibleFrames=0,copiedAtlases=0,copiedPixels=0,changedCopies=0;
 for(const [index,{c,expected}] of input.cases.entries()){
  const m=new ResourceManager(createBrowserImageLoader(source,renderer),undefined,true);
  try{
   const path='v'+c.variant+'/'+c.path;
   if(!m.ParseResources('<ResourceManifest><Resources id="T"><Font id="F" path="'+path+'"/></Resources></ResourceManifest>')||!await m.LoadResources('T'))throw Error(m.GetErrorText());
   let f=m.GetFontThrow('F');if(!(f instanceof NativeLayeredImageFont))throw Error('Native font not loaded');
   f.SetPointSize(c.point);f.SetScale(c.scale);f.SetForceScaledImagesWhite(!!c.white);
   if(c.tagged){f.AddTag('GLOW');f.AddTag('COLOR');}
   f.Prepare();
   const initial=new Map();
   for(const a of nativeFontLayout(f.data,c.point,c.scale,f.Tags).active)if(a.scaled)initial.set(a.index,record(f.GetScaledAtlasPixels(a.index)));
   for(let i=0;i<c.depth;i++)f=f.Duplicate();
   const l=nativeFontLayout(f.data,c.point,c.scale,f.Tags),layers=[],raws=new Map(),flags=new Map(),formats=[];
   for(const a of l.active){
    const im=f.GetActiveImage(a.index);
    const raw=a.scaled?f.GetScaledAtlasPixels(a.index):a.layer.pixels;
    if(a.scaled){
     const rec=record(raw);
     const sf={hasTrans:raw.width*raw.height>0,hasAlpha:false};
     layers.push({index:a.index,image:rec,softwareFlags:[sf.hasTrans,sf.hasAlpha,true]});
     copiedAtlases++;copiedPixels+=raw.width*raw.height;
     if(JSON.stringify(rec)!==JSON.stringify(initial.get(a.index)))changedCopies++;
     if(im){check(im.source.palletization,'not-requested','copy must not repalletize');flags.set(im,sf);formats.push(im.source.format);}
    }
    if(im&&raw)raws.set(im,raw);
   }
   check(layers,expected.layers,'case '+expected.case+' copied atlas');
   const g=new Graphics(96,48);g.ClipRect(2,3,90,42);g.SetDrawMode(expected.case%2);
   const text='aB CABA',plan=f.DrawStringEx(g,4,26,text,new Color(99,151,231,127),new Rect(3,5,12,7));
   check(f.StringWidth(text),expected.width,'measure');check(plan.width,expected.drawWidth,'draw width');
   // Isolated native pre-upload software state; the actual texture
   // renderer independently uses committed alpha for its upload.
   const dst=target(c.bg),df=nativeSoftwareAlphaFlags(dst);
   for(const cmd of g.commands){
    if(cmd.kind!=='image'||cmd.mirror||cmd.rotation!==0)throw Error('Unexpected noninteger fixture command');
    const src=raws.get(cmd.image);if(!src)throw Error('Missing source pixels');
    nativeSoftwareBlt(src,dst,cmd.dest.mX,cmd.dest.mY,cmd.src,cmd.color,cmd.mode,cmd.clip,flags.get(cmd.image)??nativeSoftwareAlphaFlags(src),df);
   }
   check(record(dst),expected.image,'case '+expected.case+' native software output');
   renderer.render(g.commands);
   const pixels=readback(renderer);
   if(pixels.some((v,i)=>i%4!==3&&v!==0))visibleFrames++;
   out.set(pixels,index*96*48*4);paints+=g.commands.length;
   rows.push({case:expected.case,commands:g.commands.length,formats,drawWidth:plan.width});
  }finally{m.Dispose();}
 }
 return {cases:rows.length,copiedAtlases,copiedPixels,changedCopies,softwareFrames:rows.length,paintCommands:paints,visibleFrames,rows,pixels:out};
}
