// SPDX-License-Identifier: AGPL-3.0-only
// Fixed producer callbacks isolate source sibling traversal from autonomous
// combat. Actual spawnNativeInvader and tickProjectedWidgets are used.
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
import {makeNativeWarpRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeBilParts,nativeBilPartId,changeNativeBilHead} from '../../dist/gameplay/NativeBilaterus.js';
import {nativeWarpDraw} from '../../dist/gameplay/NativeWarp.js';
const cs=JSON.parse(readFileSync(process.argv[2],'utf8')),soundMap=JSON.parse(readFileSync(process.argv[3],'utf8'));
const kinds={4:'gus',5:'destructor',6:'ulysees',7:'psychosquid',8:'bilaterus'};
for(const [id,c] of cs.entries()){
 const m=new Tank1Model(makeNativeWarpRandom(1,1),4,[],4);
 m.nativeShadows=[];delete m.breeders[0].nativeShadowId;
 const r=makeNativeWarpRandom(c.seed,c.seed);m.random=r;
 let draws=[];r.native.seed.trace=d=>draws.push(d.raw);
 m.food=[new Food(500,300,0,3,0)];m.coins=[m.createBoardCoin(500,300,'silver')];
 // createBoardCoin may use old constructor-side entropy; exclude the
 // stationary fixture's construction from the invasion RNG comparison.
 m.random=makeNativeWarpRandom(c.seed,c.seed);m.random.native.seed.trace=d=>draws.push(d.raw);draws=[];
 m.drainEvents();
 const added=[];for(const xs of [m.nativeWarps,m.aliens,m.nativeShadows]){const push=xs.push.bind(xs);xs.push=(...v)=>{added.push(...v);return push(...v);};}
 if(c.kind===10){m.spawnNativeInvader('psychosquid',c.x,c.y);m.spawnNativeInvader('balrog',c.x2,c.y2);}
 else if(c.kind===11){m.spawnNativeInvader('destructor',c.x,c.y);m.spawnNativeInvader('ulysees',c.x2,c.y2);}
 else if(c.kind===12){m.spawnNativeInvader('balrog',c.x,c.y);m.spawnNativeInvader('bilaterus',c.x2,c.y2);}
 else m.spawnNativeInvader(kinds[c.kind],c.x,c.y);
 const ids=new Map([[m.food[0],1],[m.breeders[0],2],[m.coins[0],3]]);
 for(const [i,a] of m.aliens.entries()){ids.set(a,100+i*10);if(a instanceof Bilaterus)for(const p of nativeBilParts(a))ids.set(p,100+i*10+1+nativeBilPartId(p));}
 m.nativeWarps.forEach((w,i)=>ids.set(w,200+i));m.nativeShadows.forEach((s,i)=>ids.set(s,300+i));
 const bil=m.aliens.find(a=>a instanceof Bilaterus);
 let frame=0;
 m.tickBoardFood=()=>{};m.updateFish=()=>{};
 m.tickBoardCoin=()=>{if(c.mode===3&&frame===4)m.nativeShotSchedule.reconcile(true);};
 m.tickBoardAlien=a=>{
  if(a!==bil)return;
  if(frame===4&&c.mode>=1)changeNativeBilHead(a,()=>m.nativeBilRattle());
  if(frame===7&&c.mode===2&&a.passive){
   const old=a.active;changeNativeBilHead(a,()=>m.nativeBilRattle());
   a.firstHeadDefeated=true;a.passive=null;a.nativeBilOrder=a.nativeBilOrder.filter(i=>i!==old.kind);
  }
  if(frame===11&&c.mode===2)m.aliens=m.aliens.filter(q=>q!==bil);
 };
 for(frame=0;frame<c.frames;frame++){
  m.tickCount=frame+1;m.paused=frame===1||frame===2||frame===17;
  const up=[],vis=[];
  const order=m.tickProjectedWidgets((o,fresh)=>{
   if(!ids.has(o))return;const id=ids.get(o);vis.push(id);
   if(fresh&&(!m.paused||id<200||id>=300))up.push(id);
  }).filter(o=>ids.has(o));
  const warps=m.nativeWarps.map(w=>[ids.get(w),w.x,w.y,w.remaining]);
  const paint=m.nativeWarps.flatMap(w=>nativeWarpDraw(w).map(d=>[d.art==='WARPHOLE'?2:3,d.x,d.y,d.frame,+d.additive]));
  const parts=bil&&m.aliens.includes(bil)?order.filter(q=>q.widgetTicks!==undefined&&ids.get(q)>ids.get(bil)&&ids.get(q)<=ids.get(bil)+8).map(q=>[ids.get(q),q.widgetTicks,+(q===bil.active)]):[];
  const sounds=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in soundMap))throw Error(e.name);return soundMap[e.name];});
  console.log(JSON.stringify({case:id,frame,order:order.map(q=>ids.get(q)),updates:up,visits:vis,warps,paint,parts,added:added.map(q=>ids.get(q)),draws,sounds}));draws=[];added.length=0;
 }
}
