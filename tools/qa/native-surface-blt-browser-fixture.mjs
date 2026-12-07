// SPDX-License-Identifier: AGPL-3.0-only
import {Color,Rect} from '../../../poplib-web/dist/math.js';
import {nativeSoftwareAlphaFlags} from '../../../poplib-web/dist/resources/native-software-blt.js';
import {nativeSurfaceBlt,NativeSurfaceBltSource,nativeDDImageBltDecision} from '../../../poplib-web/dist/resources/native-surface-blt.js';
function pixel(i,v,seed){
 const k=v===0?i%6:v===1?i%7:v===2?i%5:v===3?i%3:v===4?i%4:i%2;
 const a=v===1?255:v===2?((k+seed)%2?255:0):v===3?0:v===4?1:v===5?255:[0,1,127,128,254,255][(k+seed)%6];
 let rgb=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;
 if(v===5)rgb=k?0:0xffffff;
 if(v===4)rgb=k?0xffffff:0x10203;
 return ((a<<24)|rgb)>>>0;
}
function pixels(width,height,v,seed){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){const q=pixel(i,v,seed);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 return {width,height,data};
}
const format=i=>['rgb565','rgb555','xrgb8888'][i];
const forced=c=>c.forced<0?undefined:{hasTrans:!!(c.forced&1),hasAlpha:!!(c.forced&2)};
function state(s){const c=s.cacheState,f=s.storedFlags;return [+c.dirty,+f.hasTrans,+f.hasAlpha,+(c.nativeFormat!==null),+c.alpha,+c.additive];}
function caches(s,f){return {native:Array.from(s.nativeWords(f)),rlAlpha:Array.from(s.rlAlpha()),rlAdditive:Array.from(s.rlAdditive(f))};}
function runCase(c,id){
 if(c.kind==='B'){
  const f=format(c.fmt),src=new NativeSurfaceBltSource(pixels(c.W,c.H,c.variant,11),forced(c)),pitch=c.DW+3;
  const data=f==='xrgb8888'?new Uint32Array(pitch*c.DH):new Uint16Array(pitch*c.DH);
  for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.DW?0x5aa55aa5:pixel(i,0,37);
  const route=nativeSurfaceBlt(src,{width:c.DW,height:c.DH,pitch,format:f,data},c.x+c.tx,c.y+c.ty,new Rect(c.sx,c.sy,c.sw,c.sh),new Color(...c.color),c.mode,new Rect(c.cx,c.cy,c.cw,c.ch),!!c.mirror,!!c.vol);
  return {case:id,route,state:state(src),bits:Array.from(data),...caches(src,f)};
 }else if(c.kind==='C'){
  let f=format(c.fmt);const s=new NativeSurfaceBltSource(pixels(c.W,c.H,c.variant,11),forced(c)),steps=[];
  for(let step=0;step<5;step++){
   if(step===1)s.deleteNativeData();
   if(step===2){f=format((c.fmt+1)%3);s.deleteNativeData();}
   if(step===3)s.replacePixels(pixels(c.W,c.H,(c.variant+1)%6,21));
   if(step===4)s.deleteSoftwareBuffers();
   const row={before:state(s),...caches(s,f),after:state(s)};
   const data=f==='xrgb8888'?new Uint32Array(14):new Uint16Array(14);
   for(let i=0;i<14;i++)data[i]=i%7>=5?0x5aa55aa5:pixel(i,0,37);
   const dst={width:5,height:2,pitch:7,format:f,data},rect=new Rect(Math.max(0,c.W-3),0,Math.min(3,c.W),2);
   nativeSurfaceBlt(s,dst,1,0,rect,new Color(101,151,211,173),0,undefined,true);
   nativeSurfaceBlt(s,dst,0,0,rect,Color.White,1);
   row.redraw=Array.from(data);steps.push(row);
  }
  return {case:id,steps};
 }else{
  const f=nativeSoftwareAlphaFlags(pixels(2,2,c.variant,11));
  const state={is3D:!!c.is3d,targetIsDrawSurface:!!c.screen,cursorArea:!!c.cursor,transformEmpty:!!c.transform,
   drawToBits:!!c.drawbits,targetHasAlpha:!!c.ta,targetHasTrans:!!c.tt,firstPixelTrans:!!c.first,noLock:!!c.nolock,targetVideoMemory:!!c.tvideo,
   sourceKind:['memory','ddimage','other'][c.sk],sourceSurface:!!c.ssurface,sourceVideoMemory:!!c.svideo,sourceVolatile:!!c.vol,sourceStoredHasAlpha:!!c.stored,sourceStoredHasTrans:!!(c.variant%2),sourceHasAlpha:f.hasAlpha,sourceHasTrans:f.hasTrans};
  return {case:id,...nativeDDImageBltDecision(state,c.white?Color.White:new Color(99,151,231,127),c.mode,!!c.mirror)};
 }
}

export function runBltFixtures(input){
 const rows=[],buffers=[];let offset=0,blt=0,cache=0,dispatch=0;
 for(const {c,expected} of input.cases){
  const r=runCase(c,expected.case);
  if(JSON.stringify(r)!==JSON.stringify(expected))throw Error('Native comparison failed for case '+expected.case);
  let values=[];
  if(c.kind==='B'){blt++;values=[...r.bits,...r.native,...r.rlAlpha,...r.rlAdditive];}
  else if(c.kind==='C'){cache++;for(const t of r.steps)values.push(...t.native,...t.rlAlpha,...t.rlAdditive,...t.redraw);}
  else dispatch++;
  const bytes=new Uint8Array(values.length*4),view=new DataView(bytes.buffer);
  for(let i=0;i<values.length;i++)view.setUint32(i*4,values[i],true);
  rows.push({case:r.case,offset,end:offset+bytes.length});
  offset+=bytes.length;buffers.push(bytes);
 }
 const pixels=new Uint8Array(offset);let at=0;for(const b of buffers){pixels.set(b,at);at+=b.length;}
 return {cases:rows.length,blt,cache,dispatch,outputWords:offset/4,rows,pixels};
}
