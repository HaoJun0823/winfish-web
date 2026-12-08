// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {Image} from '../../../poplib-web/dist/image.js';
import {NativeLayeredImageFont,newNativeFontLayer} from '../../../poplib-web/dist/resources/native-font.js';
import {NativeSoftwareSurface} from '../../../poplib-web/dist/native-software-renderer.js';
export function syntheticPixels(id,width,height,cols=1,rows=1){
 const data=new Uint8ClampedArray(width*height*4),d=new Uint32Array(data.buffer);
 let h=2166136261;for(const ch of id)h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;
 const bg=/AQUARIUM/.test(id),cw=Math.max(1,Math.trunc(width/cols)),ch=Math.max(1,Math.trunc(height/rows));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x%cw,v=y%ch,k=Math.trunc(x/cw)+Math.trunc(y/ch)*cols;
  const a=bg?255:u<2||v<2||u>=cw-2||v>=ch-2?0:(u+v+k)%9===0?96:((u^v)&7)===0?192:255;
  const r=bg?15+(x>>5)%32:(h+u*3+k*13)&255,g=bg?70+(y>>3)%64:((h>>>8)+v*5+k*7)&255,b=bg?120+((x+y)>>4)%48:((h>>>16)+u+v+k*11)&255;
  d[y*width+x]=(a<<24)|(b<<16)|(g<<8)|r;
 }
 return {width,height,data};
}
export function syntheticFont(id){
 const layers=[],images=[];
 for(let i=0;i<2;i++){
  const l=newNativeFontLayer(i?'face':'shadow'),width=128,height=160,data=new Uint8ClampedArray(width*height*4);
  l.ascent=9;l.height=12;l.spacing=0;l.order=i;l.x=i?0:1;l.y=i?0:1;l.mult=i?Color.White:new Color(20,30,50,255);
  for(let c=0;c<256;c++){
   const x=(c%16)*8,y=Math.trunc(c/16)*10;
   l.glyphs[c].rect=new Rect(x,y,6,9);l.glyphs[c].width=6;
   for(let v=0;v<9;v++)for(let u=0;u<6;u++){
    const k=((y+v)*width+x+u)*4;
    const a=c===32?0:((u===0||v===0||u===5||v===8||((c>>(u%6))&1)&&v===4)?255:0);
    data.set([255,255,255,a],k);
   }
  }
  l.pixels={width,height,data};l.image=new Image(width,height,l.pixels);l.image.mFilePath=id+':layer'+i;
  l.image.mNumCols=l.image.mNumRows=1;layers.push(l);images.push(l.image);
 }
 const f=new NativeLayeredImageFont({defaultPoint:10,map:Uint8Array.from({length:256},(_,i)=>i),layers},images,[],
  pixels=>{const im=new Image(pixels.width,pixels.height,pixels);im.mFilePath=id+':scaled';return im;});
 return f;
}
export function attachPixels(im){
 if(!im.source)im.source=syntheticPixels(im.mFilePath,im.mWidth,im.mHeight,im.mNumCols,im.mNumRows);
 return im;
}
const r=a=>new Rect(...a);
export function captureCommands(commands,assets){
 return commands.map(c=>{
  const state={clip:[c.clip.mX,c.clip.mY,c.clip.mWidth,c.clip.mHeight],color:[c.color.mRed,c.color.mGreen,c.color.mBlue,c.color.mAlpha],mode:c.mode,linear:c.linear,nearest:c.nearest};
  if(c.kind==='image'){
   const im=attachPixels(c.image);
   if(!assets.has(im)){
    const id=assets.size;
    assets.set(im,{id,path:im.mFilePath,width:im.mWidth,height:im.mHeight,cols:im.mNumCols,rows:im.mNumRows,font:im.mFilePath.includes(':layer')});
   }
   return {...state,kind:'image',image:assets.get(im).id,src:[c.src.mX,c.src.mY,c.src.mWidth,c.src.mHeight],dest:[c.dest.mX,c.dest.mY,c.dest.mWidth,c.dest.mHeight],mirror:c.mirror,rotation:c.rotation,cx:c.cx,cy:c.cy,sampling:c.sampling,softwareOperation:c.softwareOperation};
  }
  if(c.kind==='rect')return {...state,kind:'rect',rect:[c.rect.mX,c.rect.mY,c.rect.mWidth,c.rect.mHeight]};
  if(c.kind==='line')return {...state,kind:'line',x1:c.x1,y1:c.y1,x2:c.x2,y2:c.y2,antialias:c.antialias??false};
  throw Error('Unrecognized game command '+c.kind);
 });
}
export function restoreCommands(rows,assets,makeImage){
 const images=new Map();
 for(const a of assets){
  const p=a.font?syntheticFont(a.path.split(':layer')[0]).images[Number(a.path.split(':layer')[1])].source:syntheticPixels(a.path,a.width,a.height,a.cols,a.rows);
  const im=makeImage?makeImage(p):new Image(p.width,p.height,p);
  im.mFilePath=a.path;im.mNumCols=a.cols;im.mNumRows=a.rows;images.set(a.id,im);
 }
 return {images,commands:rows.map(c=>({...c,clip:r(c.clip),color:new Color(...c.color),...(c.kind==='image'?{image:images.get(c.image),src:r(c.src),dest:r(c.dest)}:c.kind==='rect'?{rect:r(c.rect)}:{})}))};
}
