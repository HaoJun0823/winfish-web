// SPDX-License-Identifier: AGPL-3.0-only
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {NativeLayeredImageFont} from '../../../poplib-web/dist/resources/native-font.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Rect,Color} from '../../../poplib-web/dist/math.js';
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight],tint=c=>[c.mRed,c.mGreen,c.mBlue,c.mAlpha];
function check(a,b,label){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+' '+JSON.stringify(a).slice(0,300)+' != '+JSON.stringify(b).slice(0,300));}
export async function runFontFixtures(input,renderer,readback){
 const pairs=Object.entries(input.files).map(([path,b64])=>[new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],path.split('/').pop()),'root/'+path]);
 const source=new DirectoryAssetSource(pairs.map(p=>p[0]),new Map(pairs),'native-straight');
 const out=new Uint8Array(input.cases.length*64*48*4),rows=[];
 let paints=0,visibleFrames=0;
 for(const [index,{c,expected}] of input.cases.entries()){
  const m=new ResourceManager(createBrowserImageLoader(source,renderer),undefined,true);
  try{
   if(!m.ParseResources('<ResourceManifest><Resources id="T"><Font id="F" path="'+c.path+'"/></Resources></ResourceManifest>')||
      !await m.LoadResources('T'))throw Error(m.GetErrorText());
   const f=m.GetFontThrow('F');if(!(f instanceof NativeLayeredImageFont))throw Error('Native font not loaded');
   f.SetPointSize(c.point);f.SetScale(c.scale);
   const tagResults=c.tags.map(([op,t])=>op==='+'?f.AddTag(t):op==='-'?f.RemoveTag(t):f.HasTag(t));
   f.Prepare();
   check(tagResults,expected.tagResults,'tag result');check(f.Tags,expected.tags,'tags');
   check([f.GetAscent(),f.GetAscentPadding(),f.GetHeight(),f.GetLineSpacingOffset()],expected.metrics,'metrics');
   const text=c.text==='EMPTY'?'':c.text.replaceAll('_',' '),g=new Graphics(64,48);
   g.SetColor(new Color(9,8,7,6));g.SetDrawMode(c.mode);
   const plan=f.DrawStringEx(g,c.x,c.y,text,new Color(...c.color),new Rect(3,5,12,7));
   check(f.StringWidth(text),expected.width,'measure');check(plan.width,expected.drawWidth,'draw width');
   check(plan.areas.map(rect),expected.areas,'draw areas');
   const requests=g.commands.map(q=>({image:q.image.mFilePath.toUpperCase(),x:q.dest.mX,y:q.dest.mY,src:rect(q.src),mode:q.mode,color:tint(q.color)}));
   check(requests,expected.paints,'actual Graphics requests');
   check([tint(g.GetColor()),g.GetDrawMode(),g.GetColorizeImages()],expected.restored,'state restore');
   // Actual prepared font atlases, all losslessly indexed.
   if(f.images.some(i=>i.source.palletization!=='converted'))throw Error('Unconverted font atlas');
   renderer.render(g.commands);
   const pixels=readback(renderer);
   if(pixels.some((v,i)=>i%4!==3&&v!==0))visibleFrames++;
   out.set(pixels,index*64*48*4);paints+=g.commands.length;
   rows.push({case:expected.case,width:f.StringWidth(text),drawWidth:plan.width,commands:g.commands.length,formats:f.images.map(i=>i.source.format),tagResults});
  }finally{m.Dispose();}
 }
 // Test actual manifest reference-tag path, not only manual tag calls.
 const m=new ResourceManager(createBrowserImageLoader(source,renderer),undefined,true);
 const xml='<ResourceManifest><Resources id="T"><Font id="BASE" path="font0.txt"/><Font id="TAGGED" path="!ref:BASE" tags="GLOW,COLOR FLAT"/></Resources></ResourceManifest>';
 if(!m.ParseResources(xml)||!await m.LoadResources('T'))throw Error(m.GetErrorText());
 const base=m.GetFontThrow('BASE'),tagged=m.GetFontThrow('TAGGED');
 check(base.Tags,[],'base tags unchanged');check(tagged.Tags,['GLOW','COLOR','FLAT'],'ref tags');
 const reference={baseHeight:base.GetHeight(),taggedHeight:tagged.GetHeight(),sharedData:base.data===tagged.data};
 m.Dispose();
 return {cases:rows.length,paintCommands:paints,visibleFrames,reference,rows,pixels:out};
}
