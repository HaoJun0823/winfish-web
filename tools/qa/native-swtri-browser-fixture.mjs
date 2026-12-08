// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {nativeSWMatrix,nativeSWTriangles} from '../../../poplib-web/dist/resources/native-swtri.js';
function pixel(i,v,seed){
 const a=v===1?255:v===2?(i%2?255:0):v===3?0:v===4?1:v===5?8:v===6?9:v===7?239:v===8?240:v===9?254:[0,1,127,128,254,255][i%6];
 return ((a<<24)|((Math.imul(i,2654435761)+Math.imul(seed,0x123456))&0xffffff))>>>0;
}
function pixels(width,height,v,seed){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){const q=pixel(i,v,seed);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 return {width,height,data};
}
function bits(p){return 'format'in p?Array.from(p.data):Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);}
export function runCase(c,id){
 const s=new Rect(c.sx,c.sy,c.sw,c.sh),clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color),src=pixels(c.W,c.H,c.variant,11),packets=[];
 let dst;
 if(c.fmt<2)dst=pixels(24,20,c.bg,37);
 else{
  const pitch=27,format=['rgb565','rgb555','xrgb8888'][c.fmt-2],data=c.fmt===4?new Uint32Array(pitch*20):new Uint16Array(pitch*20);
  for(let i=0;i<data.length;i++)data[i]=i%pitch>=24?0x5aa55aa5:pixel(i,c.bg,37);
  dst={width:24,height:20,pitch,format,data};
 }
 const before=bits(dst),opts={clip,color,mode:c.mode,blend:!!c.blend,forceOpaque:c.fmt===1,textureAlpha:c.forced>=0?!!c.forced:undefined,onPacket:p=>packets.push(p)};
 try{
  if(c.kind==='M')nativeSWMatrix(src,dst,s,c.x,c.y,c.matrix,opts);
  else nativeSWTriangles(src,dst,c.triangles.map(t=>t.map(([x,y,u,v,color])=>({x,y,u,v,color}))),c.x,c.y,opts);
  return {case:id,bits:bits(dst),packets};
 }catch(e){return {case:id,error:String(e.message),unchanged:JSON.stringify(before)===JSON.stringify(bits(dst))};}
}

function canonical(v){return v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
export function runSWTriFixtures(input){
 const buffers=[],rows=[];let offset=0,accepted=0,rejected=0,packetCount=0;
 const dispatch=new Set();
 for(const {c,expected} of input.cases){
  const r=runCase(c,expected.case);
  if(canonical(r)!==canonical(expected))throw Error('Native SWTri comparison failed '+expected.case);
  let values=[];
  if('error'in r){if(!r.unchanged)throw Error('Target changed after rejection');rejected++;}
  else{
   accepted++;values.push(...r.bits);packetCount+=r.packets.length;
   for(const p of r.packets){dispatch.add(JSON.stringify([p.format,p.textureAlpha,p.vertexColor,p.globalColor,p.blend]));for(const v of p.vertices)values.push(v.x,v.y,v.u,v.v,v.a??0,v.r??0,v.g??0,v.b??0);}
  }
  const bytes=new Uint8Array(values.length*4),view=new DataView(bytes.buffer);
  for(let i=0;i<values.length;i++)view.setUint32(i*4,values[i],true);
  rows.push({case:r.case,offset,end:offset+bytes.length,error:r.error??null});
  offset+=bytes.length;buffers.push(bytes);
 }
 const pixels=new Uint8Array(offset);let at=0;for(const b of buffers){pixels.set(b,at);at+=b.length;}
 return {cases:rows.length,accepted,rejected,packetCount,dispatchVariants:dispatch.size,outputWords:offset/4,rows,pixels};
}
