// SPDX-License-Identifier: AGPL-3.0-only
// Replay every original Update/Draw and rasterize ALL scheduled Draws.
// Optional archived compiled parent renderer enables paired full-frame
// comparisons. Synthetic atlas geometry and font metrics are unchanged.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,rmSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Image,ImageLoader,NativeDDImageResource,NativeFontDataOwner,NativeLayeredImageFont} from 'poplib-web';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
import {syntheticFont,attachPixels,captureCommands} from './native-software-scene.mjs';
const [file,out,format='xrgb8888',dist='../../../poplib-web/dist',mode='all',budget]=process.argv.slice(2);
assert.ok(file&&out,'trace and output prefix are required');
assert.ok(mode==='all'||mode==='sample','mode must be all or sample');
const {NativeSoftwareSurface}=await import(pathToFileURL(join(dist,'native-software-renderer.js')).href);
const hash=v=>createHash('sha256').update(v).digest('hex');
// Never accept a completion marker left by a previous invocation with this prefix.
rmSync(out+'.release.json',{force:true});
const traceBytes=readFileSync(file),traceSha256=hash(traceBytes);
const t=JSON.parse(gunzipSync(traceBytes)),{spec,seed,order}=t;
let reportSha256=null;
const m=new Tank1Model(makeNativeCrownOrderRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
const res=makeCommandResources(),fonts=new Map(),surface=new NativeSoftwareSurface(640,480,format,budget===undefined?{}:{maxBytes:Number(budget)}),assets=new Map(),frames=[],fullSnapshots=[];
const prototype=syntheticFont('FONT_SHARED'),released=new Set(),created=new Set(),loader=new ImageLoader({
 async readText(){return null;},async readPixels(path){const i=['font0.tga','font1.tga'].indexOf(path.toLowerCase());return i<0?null:prototype.data.layers[i].pixels;}
},p=>{const im=new Image(p.width,p.height,p);created.add(im);return im;},im=>{assert.ok(!released.has(im));released.add(im);if(im.source instanceof NativeDDImageResource)im.source.dispose();im.source=undefined;surface.releaseImage(im);},false,
 p=>{const im=new Image(p.width,p.height,p);created.add(im);return im;},(im,o)=>{if(o.nativePalletize){const r=new NativeDDImageResource(im.source,format);r.palletize();im.source=r;}},
 im=>im.source instanceof NativeDDImageResource?im.source.indexedReadPixels():im.source);
const sourceRefs=await Promise.all([0,1].map(i=>loader.acquireSharedFontAtlas(`font${i}.tga`)));
for(let i=0;i<2;i++)sourceRefs[i].image.mFilePath='FONT_SHARED:layer'+i;
prototype.Dispose();
res.GetFontThrow=id=>{
 if(!fonts.has(id)){
  const template=syntheticFont(id);
  for(let i=0;i<2;i++){template.data.layers[i].image=sourceRefs[i].image;template.data.layers[i].pixels=undefined;}
  const owner=new NativeFontDataOwner(sourceRefs.map(q=>q.ref.copy()),im=>loader.readSharedFontPixels(im),im=>loader.retireFontAtlas(im));
  const f=new NativeLayeredImageFont(template.data,sourceRefs.map(q=>q.image),[],loader.nativeFontAtlasFactory,owner);
  template.Dispose();fonts.set(id,f);
 }return fonts.get(id);
};
let updates=0,draws=0,inputs=0,commands=0,lastKey='',currentRows=null,currentStats=null,selected=0,selectedFontCommands=0,selectedCommands=0,force=false,rawBytes=0;
const routeTotals={},seen=new Set();
// Optional explicit quiescent CPU-device simulation on the two real
// indexed font sources, plus derived-cache invalidation before Draw.
// No context/GPU loss or DDImage surface allocation is implied here.
const deviceCycles=[],injectDeviceCycles=process.env.WINFISH_QA_DEVICE_CYCLES==='1';
function cycleFontDevice(){
 if(!injectDeviceCycles||![1,50,100].includes(draws))return;
 const resources=sourceRefs.map(q=>q.image.source),before=resources.map(r=>r.snapshot());
 assert.ok(resources.every(r=>r.paletteState.indexed));
 for(const r of resources)r.assertCanLoseDevice();
 for(const r of resources)r.loseDevice();
 assert.ok(resources.every(r=>r.state.deviceLost));surface.clearCaches();
 assert.equal(surface.cacheStats.entries,0);assert.equal(surface.stretchWorkspaceBytes,0);
 for(const r of resources)assert.equal(r.restoreDevice(),true);
 for(let i=0;i<resources.length;i++)assert.deepEqual(resources[i].snapshot(),before[i]);
 deviceCycles.push({draw:draws,updates,indexedSources:resources.length,restored:true,cacheCleared:true});
}
const renderer={width:640,height:480,render(cs){
 commands+=cs.length;draws++;
 const key=[m.paused,m.won,!!m.alien,m.aliens.length,m.livestock.length].join(',');
 const sample=mode==='all'||force||draws<=3||draws%1800===0||key!==lastKey&&selected<24;
 lastKey=key;if(!sample)return;
 for(const c of cs)if(c.kind==='image'){
  const im=attachPixels(c.image);if(!seen.has(im)){seen.add(im);rawBytes+=im.source instanceof NativeDDImageResource?im.source.cacheBytes:im.source.data.byteLength;}
 }
 cycleFontDevice();
 const start=performance.now();
 try{surface.render(cs);}catch(e){
  let first=-1;
  for(let i=1;i<=cs.length;i++){
   try{surface.render(cs.slice(0,i));}catch(err){first=i-1;break;}
  }
  const aa=new Map(),rows=captureCommands(cs,aa),bad=rows[first],asset=bad?.kind==='image'?[...aa.values()].find(a=>a.id===bad.image):null;
  writeFileSync(out+'.failure.json',JSON.stringify({draw:draws,updates,tick:m.tickCount,error:String(e.message),commandIndex:first,bad,asset,commands:rows,assets:[...aa.values()],completedFrames:frames},null,2));
  throw e;
 }
 const ms=performance.now()-start;selected++;
 currentStats=surface.stats;
 const glyphs=cs.filter(c=>c.kind==='image'&&c.image.mFilePath.includes(':layer')).length;
 selectedFontCommands+=glyphs;selectedCommands+=cs.length;
 for(const [k,v] of Object.entries(currentStats.routes))routeTotals[k]=(routeTotals[k]??0)+v;
 frames.push({draw:draws,updates,tick:m.tickCount,paused:m.paused,aliens:m.aliens.length,won:m.won,commands:cs.length,fontCommands:glyphs,stats:currentStats,ms,pixels:hash(surface.data),packed:hash(new Uint8Array(surface.target.data.buffer))});
 if(force)currentRows=captureCommands(cs,assets);
 if(draws%600===0){
  console.log(JSON.stringify({progress:draws,updates,selected,rawBytes,cache:surface.cacheStats??null,memory:process.memoryUsage()}));
 }
 if(surface.cacheStats)assert.ok(surface.cacheStats.bytes<=surface.cacheStats.maxBytes&&surface.cacheStats.entries<=surface.cacheStats.maxEntries);
}};
const h=makePhysicalHost(m,{resources:res,renderer}),names={m:'pointermove',d:'pointerdown',u:'pointerup',c:'pointercancel'};
try{
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.events.splice(0);h.tick();updates++;
   if(updates%600===0&&!m.won&&m.livestock.length)fullSnapshots.push({tick:m.tickCount,hash:hash(JSON.stringify(captureRun(m)))});
  }else if(op==='r')h.game.DrawFrame();
  else{h.send(names[op],x,y,b);inputs++;}
 }
 const final={tick:m.tickCount,paused:m.paused,won:m.won,money:m.money,pending:m.pendingMoney,eggs:m.eggPieces,weapon:m.weaponLevel,livestock:m.livestock.map(f=>[f.constructor.name,f.x,f.y,f.hunger,f.size,f.timesFed]),food:m.food.map(f=>[f.x,f.y,f.delay,f.frameDelay]),rng:hash(JSON.stringify(m.random.snapshotState()))};
 if(!m.won&&m.livestock.length)fullSnapshots.push({tick:m.tickCount,hash:hash(JSON.stringify(captureRun(m)))});
 const recordedDraws=draws,recordedCommands=commands;
 force=true;h.game.DrawFrame();force=false;
 const input={format,width:640,height:480,assets:[...assets.values()],commands:currentRows};
 writeFileSync(out+'.input.json',JSON.stringify(input));writeFileSync(out+'.rgba',surface.data);writeFileSync(out+'.packed',Buffer.from(surface.target.data.buffer));
 const report={scope:'actual complete fixed physical input/Update/Draw replay; all or sampled software frames, synthetic art, managed shared indexed two-layer NativeLayeredImageFont',sharedFonts:loader.sharedResourceState.entries.map(e=>({file:e.file,refs:e.refs,indexed:e.value.source.state.indexed,bytes:e.value.source.cacheBytes})),createdFontImages:created.size,file:file.split('/').at(-1),format,mode,seed,spec,updates,draws:recordedDraws,inputs,commands:recordedCommands,selected,selectedCommands,selectedFontCommands,routeTotals,rawBytes,assets:seen.size,fonts:fonts.size,frames,fullSnapshots,final,cache:surface.cacheStats??null,memory:process.memoryUsage()};
 if(mode==='all')assert.equal(selected,recordedDraws+1);
 if(injectDeviceCycles){assert.equal(mode,'all','device cycles require all-frame replay');assert.equal(deviceCycles.length,[1,50,100].filter(draw=>draw<=draws).length);report.deviceCycles=deviceCycles;}
 const reportBytes=JSON.stringify(report,null,2);
 writeFileSync(out+'.json',reportBytes);reportSha256=hash(reportBytes);
 console.log(JSON.stringify({rasterizationComplete:true,updates,draws:recordedDraws,selected,won:final.won,cache:report.cache}));
}finally{h.close();res.Dispose();for(const f of fonts.values())f.Dispose();for(const q of sourceRefs)q.ref.release();
 loader.cleanRetiredFontAtlases();loader.cleanSharedResources();surface.clearCaches?.();
 assert.equal(created.size,released.size);
 const sharedEntries=loader.sharedResourceState.entries.length;assert.equal(sharedEntries,0);
 assert.equal(loader.retiredFontAtlasCount,0);
 if(reportSha256!==null){
  writeFileSync(out+'.release.json',JSON.stringify({created:created.size,released:released.size,sharedEntries,
   retiredFontAtlases:loader.retiredFontAtlasCount,reportSha256,traceSha256,format,mode}));
  console.log(JSON.stringify({complete:true,teardownPassed:true,reportSha256,traceSha256}));
 }
}
