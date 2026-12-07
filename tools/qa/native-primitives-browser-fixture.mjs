// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {nativePrimitiveLineClip,nativeMemoryPrimitive,nativePackedPrimitive} from '../../../poplib-web/dist/resources/native-software-primitives.js';
function pixel(i,bg){
 const a=bg===0?0:bg===1?255:bg===2?[0,1,127,128,254,255][i%6]:128;
 return ((a<<24)|((Math.imul(i,2654435761)+0x315b27)&0xffffff))>>>0;
}
function words(p){return Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);}
function eq(a,b,msg){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg);}
export function runPrimitiveFixtures(input){
 const rows=[],buffers=[];let accepted=0,rejected=0,offset=0,memory=0,surface=0;
 for(const {c,expected:e} of input.cases){
  const clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color),kind=['fill','clear','rect','line','lineAA'][c.kind];
  const op=c.kind<3?{kind,rect:new Rect(c.x,c.y,c.X,c.Y)}:{kind,x1:c.x,y1:c.y,x2:c.X,y2:c.Y};
  const region=c.kind<3?null:nativePrimitiveLineClip(c.x+c.tx,c.y+c.ty,c.X+c.tx,c.Y+c.ty,clip);
  let target,apply,read;
  if(c.path===2){
   const pitch=c.W+3,format=['rgb565','rgb555','xrgb8888'][c.fmt],data=c.fmt===2?new Uint32Array(pitch*c.H):new Uint16Array(pitch*c.H);
   for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.W?0x5aa55aa5:pixel(i,c.bg);
   target={width:c.W,height:c.H,pitch,format,data};
   apply=()=>nativePackedPrimitive(target,op,color,c.mode,clip,c.tx,c.ty);read=()=>Array.from(data);
  }else{
   const data=new Uint8ClampedArray(c.W*c.H*4);
   if(c.bg>=0)for(let i=0;i<c.W*c.H;i++){const q=pixel(i,c.bg);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
   target={width:c.W,height:c.H,data};
   apply=()=>nativeMemoryPrimitive(target,op,color,c.mode,clip,c.tx,c.ty,c.path===1);read=()=>words(target);
  }
  const before=read();let error=null;
  try{apply();}catch(err){error=String(err.message);}
  const output=read();
  if('error'in e){
   eq(error,e.error,'expected rejected primitive '+e.case);
   eq(output,before,'rejected primitive mutated target '+e.case);
   rows.push({case:e.case,error,unchanged:true});rejected++;continue;
  }
  if(error)throw Error('Unexpected error '+e.case+': '+error);
  eq(region,e.region,'region '+e.case);eq(output,e.bits,'native pixels '+e.case);
  accepted++;if(c.path===2)surface++;else memory++;
  const bytes=new Uint8Array(output.length*4),view=new DataView(bytes.buffer);
  for(let i=0;i<output.length;i++)view.setUint32(i*4,output[i],true);
  rows.push({case:e.case,offset,end:offset+bytes.length,words:output.length});
  buffers.push(bytes);offset+=bytes.length;
 }
 const pixels=new Uint8Array(offset);let at=0;for(const b of buffers){pixels.set(b,at);at+=b.length;}
 return {cases:input.cases.length,accepted,rejected,memory,surface,outputWords:offset/4,rows,pixels};
}
