// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Rect,nativeSlowStretchTemporary,NativeSlowStretchWorkspace} from 'poplib-web';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),work=new NativeSlowStretchWorkspace();
function source(c){
 const data=new Uint8ClampedArray(c.w*c.h*4);
 for(let i=0;i<c.w*c.h;i++){
  const q=c.variant===0?[i*41%256,i*73%256,i*19%256,255]:
   c.variant===1?[i*97%256,i*31%256,i*59%256,i%3===0?128:255]:
   c.variant===2?[0,0,0,255]:[255,255,255,255];
  data.set(q,4*i);
 }return {width:c.w,height:c.h,data};
}
for(const c of cases)for(const indexed of [0,1]){
 try{
  const r=nativeSlowStretchTemporary(source(c),new Rect(...c.s),new Rect(...c.d),new Rect(...c.clip),work,!!indexed);
  if(!r)throw Error('unexpected empty intersection');
  const d=r.pixels.data,words=[];
  for(let i=0;i<d.length;i+=4)words.push(((d[i+3]<<24)|(d[i]<<16)|(d[i+1]<<8)|d[i+2])>>>0);
  console.log(JSON.stringify({id:c.id,indexed,status:'ok',words}));
 }catch(e){console.log(JSON.stringify({id:c.id,indexed,status:'rejected',error:e.message}));}
}
