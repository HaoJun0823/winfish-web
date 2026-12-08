// SPDX-License-Identifier: AGPL-3.0-only
import {NativeSoftwareSurface,NativeDDImageResource} from 'poplib-web';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
import {syntheticFont,attachPixels,captureCommands} from './native-software-scene.mjs';
const out=process.argv[2],format=process.argv[3]??'xrgb8888',seed=Number(process.argv[4]??101),level=Number(process.argv[5]??4);
const hash=v=>createHash('sha256').update(v).digest('hex');
const m=new Tank1Model(makeNativeCrownOrderRandom(seed,seed),level,[16],4);
m.alienTimer=10000;
const res=makeCommandResources(),fonts=new Map(),surface=new NativeSoftwareSurface(640,480,format),assets=new Map(),frames=[];
res.GetFontThrow=id=>{if(!fonts.has(id))fonts.set(id,syntheticFont(id));return fonts.get(id);};
const managed=new Map(),prepared=new Set(),enabled=process.argv[6]!=='control';
let lastCommands=[],lastStats=null;
const renderer={width:640,height:480,render(cs){
 for(const c of cs)if(c.kind==='image'){
  const im=attachPixels(c.image);
  if(!prepared.has(im)&& (im.mFilePath==='IMAGE_FOOD'||im.mFilePath.includes(':layer'))){
   prepared.add(im);
   if(im.mFilePath==='IMAGE_FOOD'){
    const d=im.source.data;
    // Test-only reduction of the synthetic fixture, not a production
    // quantizer. Four deterministic RGBs plus original alpha classes.
    for(let i=0;i<d.length;i+=4){const k=(d[i]>>>6);d[i]=[24,104,188,240][k];d[i+1]=[30,72,151,220][k];d[i+2]=[52,105,90,48][k];}
   }
   if(enabled){
    const r=new NativeDDImageResource(im.source,format);if(!r.palletize())throw Error('Test resource exceeds palette');
    managed.set(im,r);im.source=r;
   }
  }
 }
 const start=performance.now();surface.render(cs);const ms=performance.now()-start;
 lastCommands=captureCommands(cs,assets);lastStats=surface.stats;
 frames.push({tick:m.tickCount,pixels:hash(surface.data),packed:hash(new Uint8Array(surface.target.data.buffer)),commands:cs.length,stats:lastStats,ms,
  fontCommands:cs.filter(c=>c.kind==='image'&&c.image.mFilePath.includes(':layer')).length});
}};
const h=makePhysicalHost(m,{resources:res,renderer});
try{
 h.game.DrawFrame();
 for(let i=0;i<10;i++){
  if(i%3===0)h.click(300+i*3,130+i*5);
  h.tick();h.game.DrawFrame();
 }
 const before=JSON.stringify(captureRun(m));
 h.game.DrawFrame();h.game.DrawFrame();
 assert.equal(frames.at(-1).pixels,frames.at(-2).pixels);assert.equal(frames.at(-1).packed,frames.at(-2).packed);assert.equal(JSON.stringify(captureRun(m)),before);
 assert.ok(frames.every(f=>f.commands>0&&f.fontCommands>0));
 assert.ok(new Set(frames.map(f=>f.pixels)).size>1);
 const input={format,width:640,height:480,assets:[...assets.values()].filter(a=>lastCommands.some(c=>c.image===a.id)),commands:lastCommands};
 // Exact final ordered Board commands and reproducible synthetic images.
 writeFileSync(out+'.input.json',JSON.stringify(input));
 writeFileSync(out+'.rgba',surface.data);
 writeFileSync(out+'.packed',Buffer.from(surface.target.data.buffer));
 writeFileSync(out+'.json',JSON.stringify({scope:'actual ClassicGame/Board/Graphics draw frames with synthetic image atlases and actual two-layer NativeLayeredImageFont; not commercial art',format,seed,level,frames,assets:assets.size,fonts:fonts.size,stateHash:hash(before),profile:enabled?'explicit synthetic indexed lifecycle':'control',managed:[...managed].map(([im,r])=>({path:im.mFilePath,state:r.state,counts:r.deviceCounts})),repeatDrawExact:true,repeatStateExact:true,finalStats:lastStats},null,2));
 console.log(JSON.stringify({format,seed,level,frames:frames.length,assets:assets.size,fonts:fonts.size,commands:frames.reduce((s,f)=>s+f.commands,0),fontCommands:frames.reduce((s,f)=>s+f.fontCommands,0),lastStats,avgMs:frames.reduce((s,f)=>s+f.ms,0)/frames.length}));
}finally{h.close();for(const [im,r] of managed){r.dispose();im.source=undefined;assert.equal(r.cacheBytes+r.state.surfaceBytes,0);}res.Dispose();}
