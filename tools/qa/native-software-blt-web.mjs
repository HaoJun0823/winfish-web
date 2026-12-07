// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {nativeSoftwareBlt,nativeSoftwareRLAlpha,nativeSoftwareCopyPixels,nativeSoftwareAlphaFlags,palletizeNativePixels,
 loadNativeLayeredImageFont,ImageLoader,Image,Rect,Color,Graphics,NativeTextureAtlas,native64PaletteTextureCaps,nativeFontLayout} from 'poplib-web';
const dir=process.argv[2],cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
function pixels(w,h,variant,seed){
 const data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){
  const k=variant===0?i%4:variant===1?i%91:variant===5?i%5:i;
  const a=variant===0?[0,1,128,255][(k+seed)%4]:variant===3?255:variant===4?0:variant===5?((k+seed)%2?255:0):[0,1,127,128,254,255][(k+seed)%6];
  const rgb=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;
  data.set([rgb>>>16,(rgb>>>8)&255,rgb&255,a],i*4);
 }
 return {width:w,height:h,data};
}
function image(p,cols=1,rows=1,anim=-1){
 const bits=[];for(let k=0;k<p.data.length;k+=4)bits.push(((p.data[k+3]<<24)|(p.data[k]<<16)|(p.data[k+1]<<8)|p.data[k+2])>>>0);
 return {width:p.width,height:p.height,bits,cols,rows,anim};
}
const target=(w,h,v)=>v<0?{width:w,height:h,data:new Uint8ClampedArray(w*h*4)}:pixels(w,h,v,37);
const descriptors=new Map();
for(const [id,c] of cases.entries()){
 if(c.kind==='B'){
  const src=pixels(c.W,c.H,c.variant,11),dst=target(c.DW,c.DH,c.bg);
  nativeSoftwareBlt(src,dst,c.dx+c.tx,c.dy+c.ty,new Rect(c.sx,c.sy,c.sw,c.sh),new Color(...c.color),c.mode,new Rect(c.cx,c.cy,c.cw,c.ch));
  console.log(JSON.stringify({case:id,sourceIndexed:!!(c.pal&&palletizeNativePixels(src)),rl:Array.from(nativeSoftwareRLAlpha(src)),image:image(dst)}));
 }else if(c.kind==='C'){
  let copy=nativeSoftwareCopyPixels(pixels(c.W,c.H,c.variant,11),new Rect(c.rx,c.ry,c.rw,c.rh));
  for(let i=1;i<c.depth;i++)copy=nativeSoftwareCopyPixels(copy);
  // CopyAttributes is audited/executed in C++; pixel API intentionally
  // does not claim to implement metadata. Project the controlled fixture
  // metadata for its separate source record.
  console.log(JSON.stringify({case:id,image:image(copy,3,2,17)}));
 }else{
  let text=descriptors.get(c.path);if(!text){text=readFileSync(join(dir,'assets',c.path),'utf8');descriptors.set(c.path,text);}
  const source={readText:async()=>null,readPixels:async path=>/^(base|shadow|small)\.png$/.test(path)?pixels(32,24,c.variant,path.includes('shadow')?53:path.includes('small')?97:11):null};
  const make=(p,pal=true)=>new Image(p.width,p.height,new NativeTextureAtlas(p,native64PaletteTextureCaps,0,true,pal));
  const loader=new ImageLoader(source,(p,path)=>{const i=make(p);i.mFilePath=path;return i;},undefined,false,make);
  let f=await loadNativeLayeredImageFont(text,c.path,loader);
  f.SetPointSize(c.point);f.SetScale(c.scale);f.SetForceScaledImagesWhite(!!c.white);
  if(c.tagged){f.AddTag('GLOW');f.AddTag('COLOR');}f.Prepare();
  for(let i=0;i<c.depth;i++)f=f.Duplicate();
  const layout=nativeFontLayout(f.data,c.point,c.scale,f.Tags),layers=[],raws=new Map(),softwareFlags=new Map();
  for(const l of layout.active){
   const raw=l.scaled?f.GetScaledAtlasPixels(l.index):l.layer.pixels,im=f.GetActiveImage(l.index);
   if(l.scaled){
    const flags={hasTrans:raw.width*raw.height>0,hasAlpha:false};
    layers.push({index:l.index,image:image(raw),softwareFlags:[flags.hasTrans,flags.hasAlpha,true]});
    if(im){assert.equal(im.source.palletization,'not-requested');softwareFlags.set(im,flags);}
   }
   if(im&&raw)raws.set(im,raw);
  }
  const gfx=new Graphics(96,48);gfx.ClipRect(2,3,90,42);gfx.SetDrawMode(id%2);
  const textRun='aB CABA',plan=f.DrawStringEx(gfx,4,26,textRun,new Color(99,151,231,127),new Rect(3,5,12,7));
  const dst=target(96,48,c.bg),df=nativeSoftwareAlphaFlags(dst);
  for(const cmd of gfx.commands){
   assert.equal(cmd.kind,'image');assert.equal(cmd.mirror,false);assert.equal(cmd.rotation,0);
   const src=raws.get(cmd.image);assert.ok(src);
   nativeSoftwareBlt(src,dst,cmd.dest.mX,cmd.dest.mY,cmd.src,cmd.color,cmd.mode,cmd.clip,softwareFlags.get(cmd.image)??nativeSoftwareAlphaFlags(src),df);
  }
  console.log(JSON.stringify({case:id,layers,width:f.StringWidth(textRun),drawWidth:plan.width,image:image(dst)}));
 }
}
