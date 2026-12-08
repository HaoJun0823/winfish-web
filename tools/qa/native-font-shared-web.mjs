// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Image,ImageLoader,NativeDDImageResource,loadNativeLayeredImageFont} from 'poplib-web';
const dir=process.argv[2],cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
const words=p=>Array.from({length:p.width*p.height},(_,i)=>((p.data[i*4+3]<<24)|(p.data[i*4]<<16)|(p.data[i*4+1]<<8)|p.data[i*4+2])>>>0);
function makePixels(v,seed){
 const width=32,height=24,data=new Uint8ClampedArray(width*height*4),levels=[0,1,127,128,254,255],small=[0,1,128,255];
 for(let i=0;i<width*height;i++){
  const k=v===0?i%4:v===5?i%5:i,a=v===0?small[(k+seed)%4]:v===5?(k+seed)%2?255:0:levels[(k+seed)%6];
  const q=(Math.imul(k,2654435761)+Math.imul(seed,0x123456))&0xffffff;data.set([(q>>>16)&255,(q>>>8)&255,q&255,a],i*4);
 }return {width,height,data};
}
for(const [id,c] of cases.entries()){
 let loads=0,created=0,destroyed=0;const live=new Set();
 const make=p=>{const im=new Image(p.width,p.height,{...p,data:p.data.slice()});live.add(im);created++;return im;};
 const loader=new ImageLoader({async readText(){return null;},async readPixels(path){if(path.includes('_')||!/^assets\/(base|shadow|small)\.tga$/i.test(path))return null;loads++;const k=path.toUpperCase();return makePixels(c.variant,k.includes('SHADOW')?53:k.includes('SMALL')?97:11);}},
  p=>make(p),im=>{if(!live.delete(im))throw Error('double release');destroyed++;if(im.source instanceof NativeDDImageResource)im.source.dispose();im.source=undefined;},
  false,p=>make(p),(im,o)=>{if(o.nativePalletize){const r=new NativeDDImageResource(im.source,'xrgb8888');r.palletize();im.source=r;}},
  im=>im.source instanceof NativeDDImageResource?im.source.indexedReadPixels():im.source);
 const fs=Array(4).fill(null),steps=[];let external=null;
 for(const [op,slot,arg] of c.ops){
  if(op===0){const next=await loadNativeLayeredImageFont(readFileSync(join(dir,'assets',`font${arg}.txt`),'utf8'),`assets/font${arg}.txt`,loader,[],true);fs[slot]?.Dispose();fs[slot]=next;}
  if(op===1){const next=fs[arg].Duplicate();fs[slot]?.Dispose();fs[slot]=next;}
  if(op===2)fs[slot].SetScale(arg/4);
  if(op===3)fs[slot].Prepare();
  if(op===4){fs[slot]?.Dispose();fs[slot]=null;}
  if(op===5)loader.cleanSharedResources();
  if(op===6)fs[slot].SetPointSize(arg);
  if(op===7)fs[slot].AddTag(arg?'COLOR':'GLOW');
  if(op===8){const q=await loader.acquireSharedResource('assets/base',{nativePalletize:false});external?.release();external=q.ref;}
  if(op===9){external?.release();external=null;}
  loader.cleanRetiredFontAtlases();
  const state=loader.sharedResourceState,fonts=fs.map(f=>{
   if(!f)return null;const q=f.ownershipState,atlases=[];
   if(q.activeValid)for(let i=0;i<f.data.layers.length;i++){const p=f.GetScaledAtlasPixels(i);if(p)atlases.push([p.width,p.height,words(p)]);}
   return {dataRefs:q.fontDataRefs,layerRefs:q.layerRefs,valid:+q.activeValid,owned:q.ownedAtlases,atlases};
  });
  steps.push({loads,cleanup:+state.cleanupPending,map:state.entries.map(e=>[e.file,e.variant,e.refs]),ownedLive:live.size-state.entries.filter(e=>e.value).length,created,destroyed,fonts});
 }
 for(const f of fs)f?.Dispose();external?.release();loader.cleanRetiredFontAtlases();loader.cleanSharedResources();if(live.size)throw Error('Font ownership leak');
 console.log(JSON.stringify({case:id,steps}));
}
