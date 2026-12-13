// SPDX-License-Identifier: AGPL-3.0-only
import {NativeSoftwareSurface} from 'poplib-web';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
import {syntheticFont,attachPixels,captureCommands} from './native-software-scene.mjs';
const [file,out,format='xrgb8888']=process.argv.slice(2);
const t=JSON.parse(gunzipSync(readFileSync(file))),{spec,seed,order}=t;
const hash=v=>createHash('sha256').update(v).digest('hex');
const m=new Tank1Model(makeNativeCrownOrderRandom(seed,seed,order),spec.level,spec.pets,spec.tank);
const res=makeCommandResources(),fonts=new Map(),surface=new NativeSoftwareSurface(640,480,format),assets=new Map(),frames=[],fullSnapshots=[];
res.GetFontThrow=id=>{if(!fonts.has(id))fonts.set(id,syntheticFont(id));return fonts.get(id);};
let updates=0,draws=0,inputs=0,commands=0,lastKey='',currentRows=null,currentStats=null,selected=0,selectedFontCommands=0,selectedCommands=0,force=false;
const routeTotals={},resident=new Map(),budget=128*1024*1024;
let residentBytes=0,evictions=0,maxResidentBytes=0;
const renderer={width:640,height:480,render(cs){
 commands+=cs.length;draws++;
 const key=[m.paused,m.won,!!m.alien,m.aliens.length,m.livestock.length].join(',');
 // Sample first 3 draws, every 1800th, and state transitions
 // (cap transition samples at 24); the original game still Draws all.
 const sample=force||draws<=3||draws%1800===0||key!==lastKey&&selected<24;
 lastKey=key;if(!sample)return;
 for(const c of cs)if(c.kind==='image'){
  const im=attachPixels(c.image);
  if(im.mFilePath.includes(':layer'))continue;
  if(resident.has(im))resident.delete(im);
  else residentBytes+=im.source.data.byteLength;
  resident.set(im,im.source.data.byteLength);
 }
 maxResidentBytes=Math.max(maxResidentBytes,residentBytes);
 const start=performance.now();
 surface.render(cs);const ms=performance.now()-start;selected++;
 currentRows=captureCommands(cs,assets);currentStats=surface.stats;
 const glyphs=cs.filter(c=>c.kind==='image'&&c.image.mFilePath.includes(':layer')).length;
 selectedFontCommands+=glyphs;selectedCommands+=cs.length;
 for(const [k,v] of Object.entries(currentStats.routes))routeTotals[k]=(routeTotals[k]??0)+v;
 frames.push({draw:draws,updates,tick:m.tickCount,paused:m.paused,aliens:m.aliens.length,won:m.won,commands:cs.length,fontCommands:glyphs,stats:currentStats,ms,pixels:hash(surface.data),packed:hash(new Uint8Array(surface.target.data.buffer))});
 // Oversized synthetic atlases retain the old QA geometry, but are
 // regenerated on demand instead of accumulating for the whole level.
 for(const [im,bytes] of resident){
  if(residentBytes<=budget)break;
  surface.releaseImage(im);im.source=undefined;resident.delete(im);residentBytes-=bytes;evictions++;
 }
 globalThis.gc?.();
}};
const h=makePhysicalHost(m,{resources:res,renderer}),names={m:'pointermove',d:'pointerdown',u:'pointerup',c:'pointercancel'};
try{
 for(const [op,x,y,b] of t.commands){
  if(op==='t')for(let i=0;i<x;i++){h.events.splice(0);h.tick();updates++;
   if(updates%600===0&&!m.won&&m.livestock.length)fullSnapshots.push({tick:m.tickCount,hash:hash(JSON.stringify(captureRun(m)))});
  }
  else if(op==='r')h.game.DrawFrame();
  else{h.send(names[op],x,y,b);inputs++;}
 }
 // Compare actual final state before additional QA DrawFrame.
 const final={tick:m.tickCount,paused:m.paused,won:m.won,money:m.money,pending:m.pendingMoney,eggs:m.eggPieces,weapon:m.weaponLevel,livestock:m.livestock.map(f=>[f.constructor.name,f.x,f.y,f.hunger,f.size,f.timesFed]),food:m.food.map(f=>[f.x,f.y,f.delay,f.frameDelay]),rng:hash(JSON.stringify(m.random.snapshotState()))};
 if(!m.won&&m.livestock.length)fullSnapshots.push({tick:m.tickCount,hash:hash(JSON.stringify(captureRun(m)))});
 const recordedDraws=draws,recordedCommands=commands;
 // Capture one more frame from actual terminal screen, separately.
 force=true;h.game.DrawFrame();force=false;
 const input={format,width:640,height:480,assets:[...assets.values()].filter(a=>currentRows.some(c=>c.image===a.id)),commands:currentRows};
 writeFileSync(out+'.input.json',JSON.stringify(input));writeFileSync(out+'.rgba',surface.data);writeFileSync(out+'.packed',Buffer.from(surface.target.data.buffer));
 const report={scope:'full fixed physical input/Update/Draw schedule, selected actual software-rasterized frames with synthetic art and two-layer fonts. Not all pixel frames.',file:file.split('/').at(-1),format,seed,spec,updates,draws:recordedDraws,inputs,commands:recordedCommands,selected,selectedCommands,selectedFontCommands,routeTotals,assets:assets.size,fonts:fonts.size,residency:{budget,maxResidentBytes,residentBytes,evictions},frames,fullSnapshots,final};
 writeFileSync(out+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,frames:undefined,fullSnapshots:undefined}));
}finally{h.close();res.Dispose();}
