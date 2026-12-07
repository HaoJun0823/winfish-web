// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,openSync,writeSync,closeSync} from 'node:fs';
import {nativeTextureLayout,nativeTextureSlices,nativeTextureAlpha,chooseNativeTextureFormat,nativeTextureBytesPerPixel,uploadNativeTexturePiece,NativeTextureFormat} from 'poplib-web';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),fd=openSync(process.argv[3],'w');
let offset=0;
function color(i,mode){
 const a=mode===0?255:mode===1?(i%3===0?0:255):(i*43+17)%256;
 return ((a<<24)|((i*73+19)%256<<16)|((i*11+203)%256<<8)|(i*31+7)%256)>>>0;
}
function input(c){
 const {w:width,h:height,alpha:mode,indexed}=c;
 if(indexed)return {width,height,colors:Uint32Array.from({length:256},(_,i)=>color(i,mode)),indices:Uint8Array.from({length:width*height},(_,i)=>(i*17+3)%256)};
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){const c=color(i,mode);data.set([(c>>>16)&255,(c>>>8)&255,c&255,c>>>24],i*4);}
 return {width,height,data};
}
function emit(data){writeSync(fd,data);offset+=data.length;}
for(const [id,c] of cases.entries()){
 const layout=nativeTextureLayout(c.w,c.h,c.caps,c.flags);
 const row={case:id,layout,slices:nativeTextureSlices(layout,c.sx,c.sy,c.sw,c.sh)};
 if(c.kind){
  const pixels=input(c),a=nativeTextureAlpha(pixels),f=chooseNativeTextureFormat(a.hasAlpha,a.hasTrans,!!c.indexed,c.flags,c.caps.supportedFormats,!!c.palette);
  Object.assign(row,a,f,{allocatedBytes:0,payloadOffset:offset,pitches:[],paletteBytes:0});
  if(f.allocationSupported){
   const bpp=nativeTextureBytesPerPixel(f.format);
   for(const piece of layout.pieces){
    const pitch=Math.ceil(piece.width*bpp/4)*4+8;
    const bytes=new Uint8Array(pitch*piece.height);bytes.fill(0xa5);
    uploadNativeTexturePiece(pixels,piece,f.format,bytes,pitch);emit(bytes);
    row.pitches.push(pitch);row.allocatedBytes+=piece.width*piece.height*bpp;
   }
   if(f.format===NativeTextureFormat.Palette8){
    const bytes=new Uint8Array(1024);
    for(let i=0;i<256;i++){const c=pixels.colors[i];bytes.set([(c>>>16)&255,(c>>>8)&255,c&255,c>>>24],i*4);}
    emit(bytes);row.paletteBytes=1024;row.allocatedBytes+=1024;
   }
  }
  row.payloadEnd=offset;
 }
 console.log(JSON.stringify(row));
}
closeSync(fd);
