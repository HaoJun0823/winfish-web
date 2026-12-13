// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,nativeRotatedClip,nativeMemoryRotate,nativePackedRotate,nativeMatrixShape,nativeTriangleShapes,nativeSWPackets,nativeDDTransformRoute} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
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
for(const [id,c] of cases.entries()){
 try{
  if(c.kind==='R'){
   const route=nativeDDTransformRoute(['rotate','float','matrix','triangles'][c.op],{is3D:!!c.is3d,drawSurface:!!c.screen,noLock:!!c.nolock,drawToBits:!!c.drawbits,hasAlpha:!!c.alpha,hasTrans:!!c.trans,firstPixelTrans:!!c.first},['full','partial','empty'][c.clipkind]);
   console.log(JSON.stringify({case:id,route}));continue;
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
   console.log(JSON.stringify({case:id,region:r?rect(r):null,bits:out}));
  }else{
   const shapes=c.kind==='M'?[nativeMatrixShape(c.W,c.H,s,c.x,c.y,c.matrix)]:nativeTriangleShapes(c.triangles.map(t=>t.map(([x,y,u,v,color])=>({x,y,u,v,color}))),c.x,c.y);
   const format=[0x8888,0x888,0x565,0x555,0x888][c.fmt];
   console.log(JSON.stringify({case:id,shapes:shapes.map(s=>({...s,format,mode:c.mode,blend:!!c.blend})),packets:shapes.flatMap(s=>nativeSWPackets(s,new Rect(0,0,24,20),c.W,c.H,false,true,!!c.blend,format))}));
  }
 }catch(e){console.log(JSON.stringify({case:id,error:String(e.message)}));}
}
