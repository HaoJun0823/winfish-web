// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {nativeDDImageUploadSurface,nativeDDImageRecoverSurfaceBits,nativeDDImageFirstPixelKey} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
for(const [id,c] of cases.entries()){
 const data=new Uint8ClampedArray(c.W*c.H*4);
 for(let i=0;i<c.bits.length;i++){const q=c.bits[i];data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 const format=['rgb565','rgb555','xrgb8888'][c.fmt],pitch=c.W+3,words=c.fmt===2?new Uint32Array(pitch*c.H):new Uint16Array(pitch*c.H);
 words.fill(c.fmt===2?0x5aa55aa5:0x5aa5);
 const s={width:c.W,height:c.H,pitch,format,data:words},p={width:c.W,height:c.H,data};
 const r=nativeDDImageUploadSurface(p,s,!!c.first,c.forced<0?undefined:{hasTrans:!!(c.forced&1),hasAlpha:!!(c.forced&2)});
 const out={case:id,created:r.created,flags:[+r.flags.hasTrans,+r.flags.hasAlpha],key:r.colorKey,words:r.created?Array.from(words):null,rekey:null,recovered:null};
 if(r.created){
  if(c.change)words[0]=c.fmt===2?0x12345678:0x6bcd;
  out.rekey=nativeDDImageFirstPixelKey(s,r.flags.hasTrans,!!c.first,!!c.noLock)??r.colorKey;
  if(!c.noLock){
   const d=nativeDDImageRecoverSurfaceBits(s).data;
   out.recovered=Array.from({length:c.W*c.H},(_,i)=>((d[i*4+3]<<24)|(d[i*4]<<16)|(d[i*4+1]<<8)|d[i*4+2])>>>0);
  }
 }else if(!words.every(q=>q===(c.fmt===2?0x5aa55aa5:0x5aa5)))throw Error('Rejected upload modified target');
 console.log(JSON.stringify(out));
}
