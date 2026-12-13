// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,nativeSWMatrix,nativeSWTriangles,NativeDDImageResource} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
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
 const s=new Rect(c.sx,c.sy,c.sw,c.sh),clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color),source=pixels(c.W,c.H,c.variant,11),packets=[];
 let src=source;
 if(c.indexed){
  const resource=new NativeDDImageResource(source,'xrgb8888',c.forced>=0?{hasAlpha:!!(c.forced&2),hasTrans:!!(c.forced&1)}:undefined);
  try{if(!resource.palletize())throw Error('Expected lossless palette');resource.commit();src=resource.getPixels();}
  finally{resource.dispose();}
 }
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
for(const [id,c] of cases.entries())console.log(JSON.stringify(runCase(c,id)));
