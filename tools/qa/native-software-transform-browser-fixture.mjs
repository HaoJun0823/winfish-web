// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {nativeRotatedClip,nativeMemoryRotate,nativePackedRotate,nativeDDTransformRoute} from '../../../poplib-web/dist/resources/native-software-rotation.js';
import {nativeMatrixShape,nativeTriangleShapes,nativeSWPackets} from '../../../poplib-web/dist/resources/native-software-transform.js';
function pixel(i,v,seed){
 const k=v===0?i%6:v===1?i%7:v===2?i%5:v===3?i%3:i%4;
 const a=v===1?255:v===2?((k+seed)%2?255:0):v===3?0:v===4?1:[0,1,127,128,254,255][(k+seed)%6];
 return ((a<<24)|((Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff))>>>0;
}
function pixels(width,height,v,seed){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){const q=pixel(i,v,seed);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 return {width,height,data};
}
function bits(p){return Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);}
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight];
function runCase(c,id){
 try{
  if(c.kind==='R'){
   const route=nativeDDTransformRoute(['rotate','float','matrix','triangles'][c.op],{is3D:!!c.is3d,drawSurface:!!c.screen,noLock:!!c.nolock,drawToBits:!!c.drawbits,hasAlpha:!!c.alpha,hasTrans:!!c.trans,firstPixelTrans:!!c.first},['full','partial','empty'][c.clipkind]);
   return {case:id,route};
  }
  const s=new Rect(c.sx,c.sy,c.sw,c.sh);
  if(c.kind==='B'){
   const src=pixels(c.W,c.H,c.variant,11),clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color);
   const r=nativeRotatedClip(s,clip,c.x,c.y,c.angle,c.px,c.py);
   let out;
   if(c.fmt===0){
    const dst=pixels(c.DW,c.DH,0,37);
    nativeMemoryRotate(src,dst,c.x,c.y,s,c.angle,c.px,c.py,clip,color,c.mode);out=bits(dst);
   }else{
    const pitch=c.DW+3,format=['rgb565','rgb555','xrgb8888'][c.fmt-1],data=c.fmt===3?new Uint32Array(pitch*c.DH):new Uint16Array(pitch*c.DH);
    for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.DW?0x5aa55aa5:pixel(i,0,37);
    nativePackedRotate(src,{width:c.DW,height:c.DH,pitch,format,data},c.x,c.y,s,c.angle,c.px,c.py,clip,color,c.mode);out=Array.from(data);
   }
   return {case:id,region:r?rect(r):null,bits:out};
  }else{
   const shapes=c.kind==='M'?[nativeMatrixShape(c.W,c.H,s,c.x,c.y,c.matrix)]:nativeTriangleShapes(c.triangles.map(t=>t.map(([x,y,u,v,color])=>({x,y,u,v,color}))),c.x,c.y);
   const format=[0x8888,0x888,0x565,0x555,0x888][c.fmt];
   return {case:id,shapes:shapes.map(s=>({...s,format,mode:c.mode,blend:!!c.blend})),packets:shapes.flatMap(s=>nativeSWPackets(s,new Rect(0,0,24,20),c.W,c.H,false,true,!!c.blend,format))};
  }
 }catch(e){return {case:id,error:String(e.message)};}
}

export function runTransformFixtures(input){
 const rows=[],buffers=[];let offset=0,rotation=0,matrix=0,triangles=0,dispatch=0,packetCount=0;
 for(const {c,expected} of input.cases){
  const r=runCase(c,expected.case);
  if(JSON.stringify(r)!==JSON.stringify(expected))throw Error('Native transform comparison failed for '+expected.case);
  let values=[];
  if(c.kind==='B'){rotation++;values=r.bits;}
  else if(c.kind==='M'||c.kind==='T'){
   if(c.kind==='M')matrix++;else triangles++;
   packetCount+=r.packets.length;
   for(const t of r.packets)for(const v of t.vertices)values.push(v.x,v.y,v.u,v.v,v.a??0,v.r??0,v.g??0,v.b??0);
  }else dispatch++;
  const bytes=new Uint8Array(values.length*4),view=new DataView(bytes.buffer);
  for(let i=0;i<values.length;i++)view.setUint32(i*4,values[i],true);
  rows.push({case:r.case,offset,end:offset+bytes.length});
  offset+=bytes.length;buffers.push(bytes);
 }
 const pixels=new Uint8Array(offset);let at=0;for(const b of buffers){pixels.set(b,at);at+=b.length;}
 return {cases:rows.length,rotation,matrix,triangles,dispatch,packetCount,outputWords:offset/4,rows,pixels};
}
