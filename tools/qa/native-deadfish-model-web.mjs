// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Fish,Breeder,Oscar,Ultra,Gekko,Penta,Grubber} from '../../dist/gameplay/Tank1Model.js';
import * as petTypes from '../../dist/gameplay/Tank1Pets.js';
import {makeNativeDeadFishRandom} from '../../dist/gameplay/NativeRandom.js';
import {Sylv} from '../../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
import {nativeCorpseDraw,nativeShadowDraw} from '../../dist/gameplay/NativeDeadFish.js';
const art={SMALLDIE:1,ULTRA:2,GEKKO:3,GRUBBER:4,STARCATCHER:5,HUNGRYBREEDER:6};
for(const c of JSON.parse(readFileSync(process.argv[2],'utf8'))){
 const m=new Tank1Model(makeNativeDeadFishRandom(1,1),4,[],4);
 m.fish=[];m.breeders=[];m.oscars=[];m.ultras=[];m.gekkos=[];m.pentas=[];m.grubbers=[];m.nativeShadows=[];m.deadFish=[];
 const r=makeNativeDeadFishRandom(c.seed,c.seed);m.random=r;let draws=[];r.native.seed.trace=d=>draws.push(d.raw);
 const ids=new Map();
 const add=(t,id,x,y)=>{
  if(t>=20){
   let f;
   if(t>=38){f=t===40?new Bilaterus(x,y,1):new Sylv(x,y,1,false,true);m.aliens.push(f);if(t!==40)m.makeNativeShadow(f,2);}
   else{const {Prego,Blip,Amp,Gash}=petTypes,C=t===23?Prego:t===33?Blip:t===36?Amp:Gash;f=new C(x,y);m[t===23?"prego":t===33?"blip":t===36?"amp":"gash"]=f;m.makeNativeShadow(f,t===36?2:0);}
   ids.set(f,id);return f;
  }
  const C=t>=10?Breeder:t===5?Oscar:t===6?Ultra:t===7?Gekko:t===8?Penta:t===9?Grubber:Fish;
  // Constructor RNG excluded from this stationary lifecycle fixture.
  const f=t===8||t===9?new C(x,()=>0):new C(x,y,()=>0);Object.assign(f,{x,y,vx:c.vx,vy:c.vy,speedMod:c.speed,size:t>=10?t-10:t<=4?t:0});
  const list=t>=10?m.breeders:t===5?m.oscars:t===6?m.ultras:t===7?m.gekkos:t===8?m.pentas:t===9?m.grubbers:m.fish;
  list.push(f);ids.set(f,id);m.makeNativeShadow(f,t===6?2:t===8||t===9?1:0);return f;
 };
 m.updateFish=()=>{};m.updatePenta=()=>{};m.updateGrubber=()=>{};m.tickBoardAlien=()=>{};m.tickPrego=()=>{};m.tickBlip=()=>{};m.tickAmp=()=>{};m.tickGash=()=>{};
 for(let i=0;i<c.fill;i++)add(0,10+i,20+i*3,120+i);
 const f=add(c.t,1,c.x,c.y);if(c.t!==40)m.makeNativeShadow(f,c.t===6||c.t===36||c.t===38?2:c.t===8||c.t===9?1:0);
 let d=null,extra=null,frame=0;
 const kill=()=>{
  m.nativeRemoveFish(f,c.mode%2===0);
  if(c.mode%2===0){d=m.deadFish.at(-1);ids.set(d,2);}
  if(c.fill>=39)extra=add(0,3,300,200);
 };
 m.updateFish=q=>{if(q===f&&c.mode>=2&&frame===c.deathAt&&!f.dead)kill();};
 for(frame=0;frame<c.frames;frame++){
  m.paused=frame>=c.pauseAt&&frame<c.pauseAt+3;
  if(c.mode<2&&frame===c.deathAt)kill();
  if(frame===c.deathAt+4&&c.fill>=39&&!extra.dead)m.nativeRemoveFish(extra);
  m.tickProjectedWidgets();
  const shadows=m.nativeShadows.map(s=>[ids.get(m.nativeShadowOwner(s)),s.x,s.y,s.size,s.shade,s.opacity]);
  const alive=d&&m.deadFish.includes(d),n=d?.nativeCorpse;
  const corpse=alive?[d.x,d.y,Math.trunc(d.x),Math.trunc(d.y),n.vx,n.vy,n.speedMod,n.type,n.frame,n.heal,d.remaining,n.opacity,+d.mirror,d.age]:null;
  const paint=[];
  for(const s of m.nativeShadows){const owner=m.nativeShadowOwner(s);if(ids.get(owner)>3)continue;
   const p=nativeShadowDraw(s,owner,80,40);paint.push([0,p.x,p.y,p.width,p.height,0,0,80,40,0,110,83,72,p.alpha]);
  }
  if(alive){const p=nativeCorpseDraw(d);paint.push([art[p.art],p.x,p.y,p.size,p.size,p.frame*p.size,p.row*p.size,p.size,p.size,+p.mirror,...p.rgba]);}
  console.log(JSON.stringify({case:c.id,frame,shadowCount:shadows.length,shadows,counters:[m.nativeDeathCounts.guppy,m.nativeDeathCounts.oscar,m.nativeDeathCounts.ultra],corpse,paint,draws}));draws=[];
 }
}
