// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,nativePrimitiveLineClip,nativeMemoryPrimitive,nativePackedPrimitive} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
function pixel(i,bg){
 const a=bg===0?0:bg===1?255:bg===2?[0,1,127,128,254,255][i%6]:128;
 return ((a<<24)|((Math.imul(i,2654435761)+0x315b27)&0xffffff))>>>0;
}
for(const [id,c] of cases.entries()){
 const clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color);
 const kind=['fill','clear','rect','line','lineAA'][c.kind];
 const op=c.kind<3?{kind,rect:new Rect(c.x,c.y,c.X,c.Y)}:{kind,x1:c.x,y1:c.y,x2:c.X,y2:c.Y};
 try{
  const region=c.kind<3?null:nativePrimitiveLineClip(c.x+c.tx,c.y+c.ty,c.X+c.tx,c.Y+c.ty,clip);
  let bits;
  if(c.path===2){
   const pitch=c.W+3,format=['rgb565','rgb555','xrgb8888'][c.fmt];
   const data=c.fmt===2?new Uint32Array(pitch*c.H):new Uint16Array(pitch*c.H);
   for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.W?0x5aa55aa5:pixel(i,c.bg);
   nativePackedPrimitive({width:c.W,height:c.H,pitch,format,data},op,color,c.mode,clip,c.tx,c.ty);
   bits=Array.from(data);
  }else{
   const data=new Uint8ClampedArray(c.W*c.H*4);
   if(c.bg>=0)for(let i=0;i<c.W*c.H;i++){const q=pixel(i,c.bg);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
   nativeMemoryPrimitive({width:c.W,height:c.H,data},op,color,c.mode,clip,c.tx,c.ty,c.path===1);
   bits=Array.from({length:c.W*c.H},(_,i)=>((data[4*i+3]<<24)|(data[4*i]<<16)|(data[4*i+1]<<8)|data[4*i+2])>>>0);
  }
  console.log(JSON.stringify({case:id,region,bits}));
 }catch(e){console.log(JSON.stringify({case:id,error:String(e.message)}));}
}
