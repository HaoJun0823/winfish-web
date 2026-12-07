// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {nativeSoftwareStretchClipped,nativeStretchClip,nativeSurfaceStretch,nativeSurfaceAlphaWords,palletizeNativePixels,Rect,Color} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
function pixel(i,v,seed){
 const k=v===0?i%4:v===1?i%91:v===5?i%5:i;
 const a=v===0?[0,1,128,255][(k+seed)%4]:v===3?255:v===4?0:v===5?((k+seed)%2?255:0):[0,1,127,128,254,255][(k+seed)%6];
 return ((a<<24)|((Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff))>>>0;
}
function pixels(width,height,v,seed){
 const data=new Uint8ClampedArray(width*height*4);
 if(v>=0)for(let i=0;i<width*height;i++){const q=pixel(i,v,seed);data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 return {width,height,data};
}
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight];
const bits=p=>Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);
for(const [id,c] of cases.entries()){
 const src=pixels(c.W,c.H,c.variant,11),s=new Rect(c.sx,c.sy,c.sw,c.sh),d=new Rect(c.dx+c.tx,c.dy+c.ty,c.dw,c.dh),clip=new Rect(c.cx,c.cy,c.cw,c.ch),col=new Color(...c.color);
 const indexed=!!(c.pal&&palletizeNativePixels(src)),region=nativeStretchClip(s,d,clip,!!c.mirror);
 const row={case:id,region:region?{src:rect(region.src),dest:rect(region.dest)}:null,sourceIndexed:indexed};
 try{
 if(c.kind===0){
  const dst=pixels(c.DW,c.DH,c.bg,37);
  nativeSoftwareStretchClipped(src,dst,s,d,clip,col,c.mode,!!c.fast,!!c.mirror);
  Object.assign(row,{sourceIndexedAfter:indexed&&!(region&&c.fast&&!c.mirror),drawn:!c.mirror,bits:bits(dst)});
 }else{
  const pitch=c.DW+3,format=['rgb565','rgb555','xrgb8888'][c.format];
  const data=c.format===2?new Uint32Array(pitch*c.DH):new Uint16Array(pitch*c.DH);
  for(let i=0;i<data.length;i++)data[i]=i%pitch>=c.DW?0x5aa55aa5:pixel(i,c.bg<0?3:c.bg,37);
  nativeSurfaceStretch(src,{width:c.DW,height:c.DH,pitch,format,data},s,d,clip,col,c.mode,!!c.mirror);
  Object.assign(row,{sourceIndexedAfter:indexed,drawn:true,bits:Array.from(data),locks:region?[1,1,1]:[0,0,0],nativeAlpha:Array.from(nativeSurfaceAlphaWords(src,format))});
 }
 }catch(e){row.error=String(e.message);}
 console.log(JSON.stringify(row));
}
