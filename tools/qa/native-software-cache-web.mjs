// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {NativeSurfaceBltSource} from 'poplib-web';
function pixel(i,v,seed){
 if(v===6)return i%2?0x80ff7f3f:0x00c86432;
 const k=v===0?i%6:v===1?i%7:v===2?i%5:v===3?i%3:v===4?i%4:i%2;
 const a=v===1?255:v===2?((k+seed)%2?255:0):v===3?0:v===4?1:v===5?255:[0,1,127,128,254,255][(k+seed)%6];
 let rgb=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;
 if(v===5)rgb=k?0:0xffffff;if(v===4)rgb=k?0xffffff:0x10203;
 return ((a<<24)|rgb)>>>0;
}
function pixels(width,height,v,seed){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++){const q=pixel(i,v,seed);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 return {width,height,data};
}
const formats=['rgb565','rgb555','xrgb8888'];
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
for(const [id,c] of cases.entries()){
 let fmt=formats[c.fmt];
 const src=new NativeSurfaceBltSource(pixels(c.W,c.H,c.variant,11),c.forced<0?undefined:{hasTrans:!!(c.forced&1),hasAlpha:!!(c.forced&2)}),steps=[];
 for(let j=0;j<11;j++){
  if(j===1){if(c.sequence%2===0){src.rlAlpha();src.rlAdditive(fmt);}src.purgeBits(fmt);}
  if(j===2){src.rlAlpha();src.rlAdditive(fmt);}
  if(j===3){if(c.sequence%3===0)src.getPixels();else if(c.sequence%3===1)src.deleteNativeData();else src.deleteSoftwareBuffers();}
  if(j===4)src.reinit(fmt);
  if(j===5){src.deleteNativeData();fmt=formats[(c.fmt+1)%3];}
  if(j===6)src.reinit(fmt);
  if(j===7)src.getPixels();
  if(j===8)src.replacePixels(pixels(c.W,c.H,(c.variant+1)%6,21));
  if(j===9)src.reinit(fmt);
  if(j===10){src.deleteSoftwareBuffers();src.getPixels();}
  const s=src.lifecycleState,f=src.storedFlags;
  // Copy diagnostics only when buffer already exists; do not alter
  // state by requesting absent buffers.
  steps.push({state:[+s.dirty,+f.hasTrans,+f.hasAlpha,+s.hasBits,+(s.nativeFormat!==null),+s.alpha,+s.additive,+s.purgeRequested],
   raw:s.hasBits?Array.from({length:src.width*src.height},(_,i)=>src.rawWord(i)):null,
   native:s.nativeFormat?Array.from(src.nativeWords(fmt)):null,
   alpha:s.alpha?Array.from(src.rlAlpha()):null,additive:s.additive?Array.from(src.rlAdditive(fmt)):null});
 }
 console.log(JSON.stringify({case:id,steps}));
}
