// SPDX-License-Identifier: AGPL-3.0-only
import {DirectoryAssetSource} from '../../../poplib-web/dist/resources/browser.js';
import {nativeSoftwareStretchClipped,nativeStretchClip} from '../../../poplib-web/dist/resources/native-software-stretch.js';
import {nativeSurfaceStretch,nativeSurfaceAlphaWords} from '../../../poplib-web/dist/resources/native-surface-stretch.js';
import {Color,Rect} from '../../../poplib-web/dist/math.js';
function pixel(i,v,seed){
 const k=v===0?i%4:v===1?i%91:v===5?i%5:i;
 const a=v===0?[0,1,128,255][(k+seed)%4]:v===3?255:v===4?0:v===5?((k+seed)%2?255:0):[0,1,127,128,254,255][(k+seed)%6];
 return ((a<<24)|((Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff))>>>0;
}
function words(p){return Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);}
function eq(a,b,msg){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg);}
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight];
export async function runStretchFixtures(input){
 const pairs=Object.entries(input.files).map(([path,b64])=>[new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],path),'root/'+path]);
 const source=new DirectoryAssetSource(pairs.map(p=>p[0]),new Map(pairs),'native-straight');
 const loaded=new Map(),rows=[],buffers=[];
 let memory=0,surface=0,mirrored=0,outputWords=0,alphaWords=0,offset=0;
 for(const {c,expected:e,path} of input.cases){
  let src=loaded.get(path);
  if(!src){src=await source.readPixels(path);if(!src)throw Error('Missing '+path);loaded.set(path,src);}
  eq(words(src),Array.from({length:c.W*c.H},(_,i)=>pixel(i,c.variant,11)),'decoded source '+path);
  const s=new Rect(c.sx,c.sy,c.sw,c.sh),d=new Rect(c.dx+c.tx,c.dy+c.ty,c.dw,c.dh),clip=new Rect(c.cx,c.cy,c.cw,c.ch),color=new Color(...c.color);
  const r=nativeStretchClip(s,d,clip,!!c.mirror);
  eq(r?{src:rect(r.src),dest:rect(r.dest)}:null,e.region,'region '+e.case);
  let output,alpha=[];
  if(c.kind===0){
   memory++;
   const data=new Uint8ClampedArray(c.DW*c.DH*4);
   if(c.bg>=0)for(let i=0;i<c.DW*c.DH;i++){const q=pixel(i,c.bg,37);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
   const dst={width:c.DW,height:c.DH,data};
   nativeSoftwareStretchClipped(src,dst,s,d,clip,color,c.mode,!!c.fast,!!c.mirror);
   output=words(dst);
  }else{
   surface++;
   const pitch=c.DW+3,format=['rgb565','rgb555','xrgb8888'][c.format];
   const data=c.format===2?new Uint32Array(pitch*c.DH):new Uint16Array(pitch*c.DH);
   for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.DW?0x5aa55aa5:pixel(i,c.bg<0?3:c.bg,37);
   nativeSurfaceStretch(src,{width:c.DW,height:c.DH,pitch,format,data},s,d,clip,color,c.mode,!!c.mirror);
   output=Array.from(data);alpha=Array.from(nativeSurfaceAlphaWords(src,format));
   eq(alpha,e.nativeAlpha,'alpha words '+e.case);
  }
  if(c.mirror)mirrored++;
  eq(output,e.bits,'native words '+e.case);
  const bytes=new Uint8Array((output.length+alpha.length)*4),view=new DataView(bytes.buffer);
  let at=0;for(const x of output){view.setUint32(at,x,true);at+=4;}for(const x of alpha){view.setUint32(at,x,true);at+=4;}
  rows.push({case:e.case,offset,end:offset+bytes.length,outputWords:output.length,alphaWords:alpha.length});
  buffers.push(bytes);offset+=bytes.length;outputWords+=output.length;alphaWords+=alpha.length;
 }
 const pixels=new Uint8Array(offset);let at=0;for(const b of buffers){pixels.set(b,at);at+=b.length;}
 return {cases:rows.length,decodedAssets:loaded.size,memory,surface,mirrored,outputWords,alphaWords,rows,pixels};
}
