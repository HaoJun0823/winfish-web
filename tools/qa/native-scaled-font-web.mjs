// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {nativeSoftwareStretchBlt,palletizeNativePixels,nativeTextureAlpha,loadNativeLayeredImageFont,ImageLoader,Image,Rect,Color,Graphics,NativeTextureAtlas,native64PaletteTextureCaps,nativeFontLayout} from 'poplib-web';
const dir=process.argv[2],cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
function pixels(w,h,variant,seed){
 const data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){
  const k=variant===0?i%4:variant===1?i%91:i;
  const a=variant===0?[0,1,128,255][(k+seed)%4]:variant===3?255:variant===4?0:[0,1,127,128,254,255][(k+seed)%6];
  const rgb=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;
  data.set([rgb>>>16,(rgb>>>8)&255,rgb&255,a],i*4);
 }
 return {width:w,height:h,data};
}
function image(p,white=false){
 // Original zero-area Quantize succeeds with no defined palette.
 const q=p.width&&p.height?palletizeNativePixels(p):{indices:[],colors:[],colorCount:0};
 const alpha=p.width&&p.height?nativeTextureAlpha(p):{hasTrans:!white,hasAlpha:false};
 const bits=[];for(let k=0;k<p.data.length;k+=4)bits.push(((p.data[k+3]<<24)|(p.data[k]<<16)|(p.data[k+1]<<8)|p.data[k+2])>>>0);
 return {width:p.width,height:p.height,bits,palletized:!!q,indices:q?Array.from(q.indices):[],colors:q?Array.from(q.colors.slice(0,q.colorCount)):[],...alpha};
}
const descriptors=new Map();
for(const [id,c] of cases.entries()){
 if(c.kind==='S'){
  const src=pixels(c.W,c.H,c.variant,11),dst=c.background<0?{width:c.DW,height:c.DH,data:new Uint8ClampedArray(c.DW*c.DH*4)}:pixels(c.DW,c.DH,c.background,37);
  const indexed=!!(c.pal&&palletizeNativePixels(src));
  nativeSoftwareStretchBlt(src,dst,new Rect(c.sx,c.sy,c.sw,c.sh),new Rect(c.dx,c.dy,c.dw,c.dh));
  console.log(JSON.stringify({case:id,sourceIndexed:indexed,image:image(dst)}));
 }else{
  let text=descriptors.get(c.path);if(!text){text=readFileSync(join(dir,'assets',c.path),'utf8');descriptors.set(c.path,text);}
  const source={readText:async()=>null,readPixels:async path=>/^(base|shadow|small)\.png$/.test(path)?pixels(32,24,c.variant,path.includes('shadow')?53:path.includes('small')?97:11):null};
  const make=(p,pal=true)=>new Image(p.width,p.height,new NativeTextureAtlas(p,native64PaletteTextureCaps,0,true,pal));
  const loader=new ImageLoader(source,(p,path)=>{const i=make(p);i.mFilePath=path;return i;},undefined,false,make);
  const f=await loadNativeLayeredImageFont(text,c.path,loader);
  f.SetPointSize(c.point);f.SetScale(c.scale);f.SetForceScaledImagesWhite(!!c.white);
  for(const t of c.tags)f.AddTag(t);f.Prepare();
  const layout=nativeFontLayout(f.data,c.point,c.scale,f.Tags),layers=[];
  for(const l of layout.active){
   if(!l.scaled)continue;
   const raw=f.GetScaledAtlasPixels(l.index);assert.ok(raw);
   const im=f.GetActiveImage(l.index),record=image(raw,!!c.white);
   if(im)assert.equal(im.source.palletization,record.palletized?'converted':'too-many-colors');
   else assert.ok(!raw.width||!raw.height);
   layers.push({index:l.index,image:record});
  }
  const names=new Map();
  for(const l of layout.active){
   const im=f.GetActiveImage(l.index);
   if(im)names.set(im,l.scaled?'scaled:'+l.index:im.mFilePath.toUpperCase());
  }
  const g=new Graphics(640,480);g.SetColor(new Color(9,8,7,6));g.SetDrawMode(id%2);
  const textRun='aB CABA',plan=f.DrawStringEx(g,5,20,textRun,new Color(99,151,231,127),new Rect(3,5,12,7));
  const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight],tint=c=>[c.mRed,c.mGreen,c.mBlue,c.mAlpha];
  const paints=g.commands.map(q=>({image:names.get(q.image),x:q.dest.mX,y:q.dest.mY,src:rect(q.src),mode:q.mode,color:tint(q.color)}));
  const metrics=[f.GetAscent(),f.GetAscentPadding(),f.GetHeight(),f.GetLineSpacingOffset()];
  console.log(JSON.stringify({case:id,layers,metrics,width:f.StringWidth(textRun),drawWidth:plan.width,areas:plan.areas.map(rect),paints,restored:[tint(g.GetColor()),g.GetDrawMode(),g.GetColorizeImages()]}));
 }
}
