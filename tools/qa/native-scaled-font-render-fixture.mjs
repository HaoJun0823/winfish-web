// SPDX-License-Identifier: AGPL-3.0-only
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {NativeLayeredImageFont,nativeFontLayout} from '../../../poplib-web/dist/resources/native-font.js';
import {palletizeNativePixels,nativeTextureAlpha} from '../../../poplib-web/dist/native-texture.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Rect,Color} from '../../../poplib-web/dist/math.js';
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight],tint=c=>[c.mRed,c.mGreen,c.mBlue,c.mAlpha];
function check(a,b,label){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+' '+JSON.stringify(a).slice(0,180)+' != '+JSON.stringify(b).slice(0,180));}
function imageRecord(p,white){
 const q=p.width&&p.height?palletizeNativePixels(p):{indices:[],colors:[],colorCount:0};
 const alpha=p.width&&p.height?nativeTextureAlpha(p):{hasTrans:!white,hasAlpha:false};
 const bits=[];
 for(let k=0;k<p.data.length;k+=4)bits.push(((p.data[k+3]<<24)|(p.data[k]<<16)|(p.data[k+1]<<8)|p.data[k+2])>>>0);
 return {width:p.width,height:p.height,bits,palletized:!!q,indices:q?Array.from(q.indices):[],colors:q?Array.from(q.colors.slice(0,q.colorCount)):[],hasTrans:alpha.hasTrans,hasAlpha:alpha.hasAlpha};
}
export async function runScaledFixtures(input,renderer,readback){
 const pairs=Object.entries(input.files).map(([path,b64])=>[new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],path.split('/').pop()),'root/'+path]);
 const source=new DirectoryAssetSource(pairs.map(p=>p[0]),new Map(pairs),'native-straight');
 const out=new Uint8Array(input.cases.length*64*48*4),rows=[];
 let paints=0,visibleFrames=0,scaledAtlases=0,converted=0,fallback=0,zeroArea=0;
 for(const [index,{c,expected}] of input.cases.entries()){
  const m=new ResourceManager(createBrowserImageLoader(source,renderer),undefined,true);
  try{
   const path='v'+c.variant+'/'+c.path;
   if(!m.ParseResources('<ResourceManifest><Resources id="T"><Font id="F" path="'+path+'"/></Resources></ResourceManifest>')||!await m.LoadResources('T'))throw Error(m.GetErrorText());
   const f=m.GetFontThrow('F');if(!(f instanceof NativeLayeredImageFont))throw Error('Native font not loaded');
   f.SetPointSize(c.point);f.SetScale(c.scale);f.SetForceScaledImagesWhite(!!c.white);
   for(const t of c.tags)f.AddTag(t);f.Prepare();
   const l=nativeFontLayout(f.data,c.point,c.scale,f.Tags),names=new Map(),layers=[],formats=[];
   for(const a of l.active){
    const im=f.GetActiveImage(a.index);
    if(im)names.set(im,a.scaled?'scaled:'+a.index:im.mFilePath.split('/').pop().toUpperCase());
    if(!a.scaled)continue;
    const raw=f.GetScaledAtlasPixels(a.index),record=imageRecord(raw,!!c.white);
    layers.push({index:a.index,image:record});scaledAtlases++;
    if(im){
     check(im.source.palletization,record.palletized?'converted':'too-many-colors','actual texture conversion');
     if(record.palletized){
      converted++;check(Array.from(im.source.palette.slice(0,record.colors.length)),record.colors,'actual texture palette');
     }else fallback++;
     formats.push(im.source.format);
    }else{if(raw.width&&raw.height)throw Error('Missing nonempty texture');zeroArea++;}
   }
   check(layers,expected.layers,'case '+expected.case+' generated atlas');
   check([f.GetAscent(),f.GetAscentPadding(),f.GetHeight(),f.GetLineSpacingOffset()],expected.metrics,'metrics');
   const text='aB CABA',g=new Graphics(64,48);g.SetColor(new Color(9,8,7,6));g.SetDrawMode(expected.case%2);
   const plan=f.DrawStringEx(g,5,20,text,new Color(99,151,231,127),new Rect(3,5,12,7));
   check(f.StringWidth(text),expected.width,'measure');check(plan.width,expected.drawWidth,'draw width');
   check(plan.areas.map(rect),expected.areas,'areas');
   check(g.commands.map(q=>({image:names.get(q.image),x:q.dest.mX,y:q.dest.mY,src:rect(q.src),mode:q.mode,color:tint(q.color)})),expected.paints,'actual draw requests');
   check([tint(g.GetColor()),g.GetDrawMode(),g.GetColorizeImages()],expected.restored,'restore');
   renderer.render(g.commands);
   const pixels=readback(renderer);if(pixels.some((v,i)=>i%4!==3&&v!==0))visibleFrames++;
   out.set(pixels,index*64*48*4);paints+=g.commands.length;
   rows.push({case:expected.case,width:expected.width,drawWidth:plan.width,commands:g.commands.length,formats});
  }finally{m.Dispose();}
 }
 return {cases:rows.length,scaledAtlases,converted,fallback,zeroArea,paintCommands:paints,visibleFrames,rows,pixels:out};
}
