// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,openSync,writeSync,closeSync} from 'node:fs';
import assert from 'node:assert/strict';
import {palletizeNativePixels,NativeTextureAtlas,nativeTextureAlpha,chooseNativeTextureFormat,NativeTextureFormat} from 'poplib-web';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),fd=openSync(process.argv[3],'w');
let offset=0;
function emit(bytes){writeSync(fd,bytes);offset+=bytes.length;}
function input(c){
 const data=new Uint8ClampedArray(c.w*c.h*4);
 for(let i=0;i<c.w*c.h;i++){
  let k=i%c.count;if(c.order===1)k=c.count-1-k;else if(c.order===2)k=(k+Math.floor(c.count/2))%c.count;
  const a=c.mode===0?255:c.mode===1?(k%3===0?0:255):(k*43+17)%256;
  const rgb=(Math.imul(k,2654435761)+0x123456)&0xffffff;
  data.set([rgb>>>16,(rgb>>>8)&255,rgb&255,a],i*4);
 }
 return {width:c.w,height:c.h,data};
}
for(const [id,c] of cases.entries()){
 const p=input(c),q=palletizeNativePixels(p),converted=!!(c.attempt&&q);
 const alpha=nativeTextureAlpha(p),choice=chooseNativeTextureFormat(alpha.hasAlpha,alpha.hasTrans,converted,c.flags,c.mask,!!c.palette);
 const row={case:id,directSuccess:!!q,converted,rawPreserved:!converted,idempotent:converted,expandedExact:converted,...alpha,...choice,allocatedBytes:0,definedPaletteEntries:converted?q.colorCount:0,payloadOffset:offset};
 if(converted){
  assert.equal(q.colorCount,c.count);
  for(let i=0;i<q.indices.length;i++){
   const color=q.colors[q.indices[i]],j=i*4;
   assert.deepEqual([(color>>>16)&255,(color>>>8)&255,color&255,color>>>24],Array.from(p.data.slice(j,j+4)));
  }
  emit(q.indices);const table=Buffer.alloc(q.colorCount*4);
  for(let i=0;i<q.colorCount;i++)table.writeUInt32LE(q.colors[i],i*4);emit(table);
 }
 const caps={minWidth:8,minHeight:8,maxWidth:16,maxHeight:16,maxAspect:2,supportedFormats:c.mask};
 if(choice.allocationSupported){
  const atlas=new NativeTextureAtlas(p,caps,c.flags,!!c.palette,!!c.attempt);
  assert.equal(atlas.format,choice.format);
  assert.equal(atlas.palletization,converted?'converted':c.attempt?'too-many-colors':'not-requested');
  for(const piece of atlas.pieces)emit(piece.data);
  if(atlas.palette){
   const bytes=Buffer.alloc(1024);for(let i=0;i<256;i++){const v=atlas.palette[i];bytes.set([(v>>>16)&255,(v>>>8)&255,v&255,v>>>24],i*4);}emit(bytes);
  }
  row.allocatedBytes=atlas.allocatedBytes;
 }else assert.throws(()=>new NativeTextureAtlas(p,caps,c.flags,!!c.palette,!!c.attempt),/unavailable/);
 row.payloadEnd=offset;console.log(JSON.stringify(row));
}
closeSync(fd);
