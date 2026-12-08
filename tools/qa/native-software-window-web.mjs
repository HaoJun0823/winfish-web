// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,Image,Graphics,NativeSoftwareSurface} from 'poplib-web';
function pixel(i,v,seed){
 const k=v===0?i%6:v===1?i%7:v===2?i%5:v===3?i%3:v===4?i%4:i%2;
 const a=v===1?255:v===2?((k+seed)%2?255:0):v===3?0:v===4?1:v===5?255:[0,1,127,128,254,255][(k+seed)%6];
 let rgb=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;
 if(v===5)rgb=k?0:0xffffff;
 if(v===4)rgb=k?0xffffff:0x10203;
 return ((a<<24)|rgb)>>>0;
}
export function runCase(c,id){
 const data=new Uint8ClampedArray(c.W*c.H*4);
 for(let i=0;i<c.W*c.H;i++){const q=pixel(i,c.variant,11);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 const im=new Image(c.W,c.H,{width:c.W,height:c.H,data}),g=new Graphics(c.DW,c.DH),format=['rgb565','rgb555','xrgb8888'][c.fmt];
 const optimized=new NativeSoftwareSurface(c.DW,c.DH,format),control=new NativeSoftwareSurface(c.DW,c.DH,format,{clipLargeSources:false,reuseStretchWorkspace:false,maxBytes:0});
 const steps=[];
 for(const q of c.steps){
  g.SetClipRect(new Rect(...q.clip));g.SetColorizeImages(true);g.SetColor(new Color(...q.color));g.SetDrawMode(q.mode);g.SetFastStretch(!!q.fast);
  const src=new Rect(...q.src),d=new Rect(...q.dest);
  if(q.op===0)g.DrawImage(im,d.mX,d.mY,src);
  else if(q.op===1)g.DrawImageMirror(im,d.mX,d.mY,src,true);
  else if(q.op===2)g.DrawImage(im,d,src);
  else g.DrawImageMirror(im,d,src,true);
  optimized.render(g.commands);control.render(g.commands);
  if(!optimized.target.data.every((v,i)=>v===control.target.data[i]))throw Error('window mismatch '+id);
  const out=[],pad=c.fmt===2?0x5aa55aa5:0x5aa5;
  for(let y=0;y<c.DH;y++){out.push(...optimized.target.data.subarray(y*c.DW,(y+1)*c.DW),pad,pad,pad);}
  steps.push(out);
 }
 if(!optimized.cacheStats.windowedRequests)throw Error('No large clipped source optimization exercised '+id);
 return {case:id,steps};
}
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
for(const [id,c] of cases.entries())console.log(JSON.stringify(runCase(c,id)));
