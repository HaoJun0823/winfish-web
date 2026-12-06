// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeShotRandom} from '../../dist/gameplay/NativeRandom.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeShotRandom(1,1,order),4,[16],4);
 const b=m.breeders[0];b.x=510;b.y=110;const fs=[],mm=[];
 m.fish=[];m.coins=[];m.missiles=[];m.deadFish=[];
 for(let i=0;i<c.count;i++){
  const f=m.spawnOrdinaryGuppy(100+i*5,160+i%10);f.vx=1;f.vy=-.5;fs.push(f);m.fish.push(f);
  if(c.attached&&i<2)mm.push(m.spawnNativeMissile(80,90,f,!!(i%2)));
 }
 m.nativeShotList=Array.from({length:c.cap},()=>({x:0,y:0,type:0,age:0,frame:0,delay:0,alpha:255}));
 const amp=m.amp;amp.x=200;amp.y=200;amp.chargeTicks=amp.chargeInterval=3000;amp.pulse=.5;amp.clicks=0;
 const r=makeNativeShotRandom(c.seed,c.globalSeed,order);m.random=r;
 let seed=[],global=[],events=[];
 r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 const remove=m.removeNativeMissile.bind(m);m.removeNativeMissile=q=>{if(!q.removed)events.push([5,mm.indexOf(q),0,0]);remove(q);};
 const sp=m.fish.splice.bind(m.fish);m.fish.splice=(i,n,...xs)=>{if(n)for(const f of m.fish.slice(i,i+n))events.push([2,fs.indexOf(f),0,0]);return sp(i,n,...xs);};
 const dp=m.deadFish.push.bind(m.deadFish);m.deadFish.push=(...ds)=>{for(const d of ds)events.push([4,d.x,d.y,0]);return dp(...ds);};
 const cp=m.coins.push.bind(m.coins);m.coins.push=(...cs)=>{for(const c of cs)events.push([3,c.x,c.y,5]);return cp(...cs);};
 m.drainEvents();
 for(let click=0;click<3;click++){
  m.tickCount=10+click*c.spacing;
  const accepted=m.nativeClickAmp(amp,240,240);
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  console.log(JSON.stringify({case:id,click,accepted:+accepted,amp:[amp.clicks,amp.chargeTicks,amp.chargeInterval,amp.pulse],
   fish:m.fish.length,missiles:m.missiles.length,feedDelay:m.feedDelay,shots:m.nativeShotList.slice(c.cap).map(s=>[s.x,s.y,s.type,s.alpha]),events,seed,global,sounds:audio}));
  seed=[];global=[];events=[];
 }
}
