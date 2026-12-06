// SPDX-License-Identifier: AGPL-3.0-only
// Fixture drives actual unified Board spawn and production projected
// widget traversal, with stationary producer callbacks instead of fish AI.
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeShotRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeShotDraw,nativeShotSize} from '../../dist/gameplay/NativeShot.js';
const imageIds={LASERS:0,CHOMP:1,EXPLOSION:3,EXPLOSIONSMALL:4,EXPLOSIONTINY:5,SMOKETINY:6,SMOKESMALL:7,SMOKEMISSILE:8};
for(const c of JSON.parse(readFileSync(process.argv[2],'utf8'))){
 const m=new Tank1Model(makeNativeShotRandom(1,1),4,[],4);
 const r=makeNativeShotRandom(c.seed,c.seed);m.random=r;
 let draws=[],events=[],updates=[];r.native.seed.trace=d=>draws.push(d.raw);
 const ids=new Map(),owned=[];let frame=0;
 const origSpawn=m.spawnUnifiedShot.bind(m),origTick=m.tickUnifiedShot.bind(m),origRemove=m.removeUnifiedShot.bind(m);
 m.spawnUnifiedShot=(...args)=>{
  const s=origSpawn(...args);
  if(s){const id=100+owned.length;ids.set(s,id);owned.push(s);events.push([0,id,s.type]);}
  return s;
 };
 m.tickUnifiedShot=s=>{
  if(!m.paused)updates.push(ids.get(s));
  origTick(s);
 };
 m.removeUnifiedShot=s=>{if(m.nativeShotList.includes(s))events.push([1,ids.get(s),s.type]);origRemove(s);};
 function spawn(t,x,y,age=0,delay=0,alpha=-1){
  const s=m.spawnUnifiedShot(x,y,t,t===0);
  if(s){s.age=age;s.delay=delay;if(alpha>=0)s.alpha=alpha;s.frame=age===0?0:(t===0?age:Math.trunc(age/2))-1;}
 }
 function fire(owner){
  for(const [f,o,t,x,y] of c.actions)if(f===frame&&o===owner){
   if(t<0){
    if(x>=0&&x<m.nativeShotList.length)m.removeUnifiedShot(m.nativeShotList[x]);
   }else spawn(t,x,y);
  }
 }
 m.food=[new Food(500,300,0,3,0)];
 m.coins=[m.createBoardCoin(500,300,'silver')];
 m.tickBoardFood=()=>{updates.push(1);if(!m.paused)fire(1);};
 m.updateFish=()=>{updates.push(2);if(!m.paused)fire(2);};
 m.tickBoardCoin=()=>{updates.push(3);if(!m.paused)fire(3);};
 for(const a of c.initial)spawn(...a);
 for(frame=0;frame<c.frames;frame++){
  const [pause,weapon]=c.clock[frame];m.paused=!!pause;m.weaponLevel=weapon;
  fire(0);m.tickProjectedWidgets();
  const q=m.nativeShotList.map(s=>ids.get(s));
  const paint=m.nativeShotList.flatMap(s=>nativeShotDraw(s,weapon).map(d=>[imageIds[d.image],d.x,d.y,d.frame,d.row??-1,...d.rgba,+d.additive]));
  console.log(JSON.stringify({case:c.id,frame,queue:q,drawOrder:q,
   states:owned.map(s=>[ids.get(s),s.type,s.x,s.y,...nativeShotSize(s.type),s.age,s.frame,s.delay,s.alpha]),
   paint,updates,events,draws,lastLaser:[m.nativeInput.lastLaserX,m.nativeInput.lastLaserY]}));
  draws=[];events=[];updates=[];
 }
}
