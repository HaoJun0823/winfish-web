// SPDX-License-Identifier: AGPL-3.0-only
// Geometry-only renderer for QA. No changes to production Graphics.
// Hash all actual ordered image/line/rect commands, plus font requests
// emitted by synthetic font DrawString. Float64 little-endian payload.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Font} from 'poplib-web';
import {makeCommandResources} from './native-command-resources.mjs';
export function makeRenderCommandResources(){
 const res=makeCommandResources();
 const fontById=new Map();
 const get=id=>{
  if(!fontById.has(id)){
   const f=new Font();f.mHeight=12;f.mAscent=9;f.StringWidth=s=>s.length*6;
   f.DrawString=(g,x,y,text,color,clip)=>g.commands.push({
    kind:'qa-text',font:id,text,x:x+g.mTransX,y:y+g.mTransY,color:color.clone(),clip:clip.clone(),
    mode:g.mDrawMode,linear:g.mLinearBlend,nearest:g.mFastStretch
   });
   fontById.set(id,f);
  }
  return fontById.get(id);
 };
 res.GetFontThrow=get;
 return res;
}
const rect=(a,i,r)=>{a[i]=r.mX;a[i+1]=r.mY;a[i+2]=r.mWidth;a[i+3]=r.mHeight;};
export function makeCommandTrace(){
 const hash=createHash('sha256'),dictionary=new Map(),counts={image:0,rect:0,line:0,'qa-text':0};
 let frames=0,total=0,max=0,empty=0;
 // Fixed-width rows: frame headers plus all applicable DrawCommand fields.
 // Explicit little endian check: supported current Node QA environments.
 assert.equal(new Uint8Array(new Uint16Array([1]).buffer)[0],1,'requires little endian');
 let buffer=new Float64Array(32*512);
 function id(s){
  let v=dictionary.get(s);if(v===undefined){v=dictionary.size+1;dictionary.set(s,v);hash.update('D'+JSON.stringify([v,s])+'\n');}return v;
 }
 const renderer={width:640,height:480,render(commands){
  const size=32*(commands.length+1);
  if(buffer.length<size)buffer=new Float64Array(Math.max(size,buffer.length*2));
  buffer.fill(0,0,size);buffer[0]=++frames;buffer[1]=commands.length;
  total+=commands.length;max=Math.max(max,commands.length);empty+=+(commands.length===0);
  let i=32;
  for(const q of commands){
   assert.ok(Object.hasOwn(counts,q.kind),'unrecognized command '+q.kind);counts[q.kind]++;
   buffer[i]=q.kind==='image'?1:q.kind==='rect'?2:q.kind==='line'?3:4;
   rect(buffer,i+1,q.clip);
   buffer[i+5]=q.color.mRed;buffer[i+6]=q.color.mGreen;buffer[i+7]=q.color.mBlue;buffer[i+8]=q.color.mAlpha;
   buffer[i+9]=q.mode;buffer[i+10]=+q.linear;buffer[i+11]=+q.nearest;
   if(q.kind==='image'){
    buffer[i+12]=id('image:'+q.image.mFilePath);buffer[i+13]=q.image.mWidth;buffer[i+14]=q.image.mHeight;
    rect(buffer,i+15,q.src);rect(buffer,i+19,q.dest);
    buffer[i+23]=+q.mirror;buffer[i+24]=q.rotation;buffer[i+25]=q.cx;buffer[i+26]=q.cy;
   }else if(q.kind==='rect')rect(buffer,i+12,q.rect);
   else if(q.kind==='line'){buffer[i+12]=q.x1;buffer[i+13]=q.y1;buffer[i+14]=q.x2;buffer[i+15]=q.y2;}
   else{buffer[i+12]=id('font:'+q.font);buffer[i+13]=id('text:'+q.text);buffer[i+14]=q.x;buffer[i+15]=q.y;}
   i+=32;
  }
  hash.update(Buffer.from(buffer.buffer,0,size*8));
 }};
 const digest=()=>hash.copy().digest('hex');
 return {renderer,digest,summary:()=>({frames,commands:total,maxPerFrame:max,emptyFrames:empty,counts:{...counts},dictionaryEntries:dictionary.size,sha256:digest()})};
}
