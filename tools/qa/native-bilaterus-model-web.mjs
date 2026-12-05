// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Fish,Oscar,Ultra,Breeder} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeBilaterusRandom} from '../../dist/gameplay/NativeRandom.js';
import {syncNativeBilaterus,nativeBilDrawSideEffect} from '../../dist/gameplay/NativeBilaterus.js';
import {tickGusShot} from '../../dist/gameplay/NativeGus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
function head(h){
 if(!h)return null;
 const n=h.native;
 return [h.x,h.y,h.vx,h.vy,n.ix,n.iy,n.prev,n.targetVX,n.targetVY,n.state,n.change,n.steer,n.swim,n.turn,n.delay,n.followX,n.followY,n.followVX,n.followVY,n.sample,+n.left,+n.suppressTurn,h.kind,h.health,h.hitFlash,h.frame];
}
function bone(b,i){
 const n=b.native;
 return [b.x,b.y,n.vx,n.vy,n.ix,n.iy,n.prev,n.followX,n.followY,n.followVX,n.followVY,n.sample,n.delay,n.flash,n.turn,i];
}
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeBilaterusRandom(1,1,order),4,[],4),r=makeNativeBilaterusRandom(c.seed,c.globalSeed,order);
 m.weaponLevel=c.weapon;m.fish=[];m.oscars=[];m.ultras=[];m.breeders=[];m.aliens=[];m.food=[];m.coins=[];m.missiles=[];
 const prey=c.fish.map(([x,y,kind,delay])=>{
  const f=kind===0?new Fish(x,y,()=>0,true):kind===5?new Oscar(x,y,()=>0,true):kind===6?new Ultra(x,y,()=>0,true):new Breeder(x,y,()=>0);
  (kind===0?m.fish:kind===5?m.oscars:kind===6?m.ultras:m.breeders).push(f);f.nativeMissileProtection=delay;return f;
 });
 m.nativeRuntime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 m.shots=Array.from({length:c.other},()=>({x:0,y:0,age:0,hit:false}));
 m.nativeGusShots=[];m.random=r;m.feedDelay=0;m.tickCount=0;m.paused=c.paused;m.drainEvents();
 let seed=[],global=[],events=[];
 r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 const eat=m.nativeBilEat.bind(m),kill=m.nativeMissileKill.bind(m),die=m.dieNativeBoardBilHead.bind(m);
 m.nativeBilEat=(f,x,y,big)=>{eat(f,x,y,big);events.push([2,prey.indexOf(f),0,0]);};
 m.nativeMissileKill=f=>{if(!f.dead)events.push([2,prey.indexOf(f),0,0]);kill(f);};
 m.dieNativeBoardBilHead=b=>{const before=m.coins.length;die(b);for(const coin of m.coins.slice(before))events.push([3,coin.x,coin.y,4]);};
 m.spawnNativeInvader('bilaterus',c.x,c.y);const a=m.aliens[0];
 a.switchTicks=c.switch;a.active.health=c.health;syncNativeBilaterus(a);
 for(let t=0;t<=c.frames;t++){
  let shotReturn=-1;
  if(t>0){
   m.tickCount=t;seed=[];global=[];events=[];
   if(!m.paused&&m.aliens.includes(a)&&c.shotEvery>0&&(t-1)%c.shotEvery===0){
    const h=a.active;
    if(c.mode===1)shotReturn=+m.shootNativeBoardBilaterus(a,Math.trunc(h.x)+c.offset[0],Math.trunc(h.y)+c.offset[1]);
    if(c.mode===2&&!prey[0].dead&&!m.missiles.some(q=>!q.removed&&q.target===prey[0])){
     const q=m.spawnNativeMissile(h.native.ix+15,h.native.iy+15,prey[0],true);q.reflected=true;q.shield=0;
    }
   }
   if(m.aliens.includes(a))m.tickBoardAlien(a);
   for(const q of [...m.missiles])if(!q.removed)m.tickBoardMissile(q);
   m.missiles=m.missiles.filter(q=>!q.removed);
   for(const q of [...m.nativeBilFragments])m.tickBoardBilFragment(q);
   if(!m.paused)for(const shot of [...m.nativeGusShots])if(tickGusShot(shot))m.nativeGusShots.splice(m.nativeGusShots.indexOf(shot),1);
   if(c.draw&&!m.paused&&m.aliens.includes(a))nativeBilDrawSideEffect(a);
  }
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  const missiles=m.missiles.map(q=>[q.x,q.y,q.vx,q.vy,q.nativeMissile.ix,q.nativeMissile.iy,q.age,q.shield,q.frame,1,q.nativeMissile.variant,1,prey.indexOf(q.target)]);
  const fragments=m.nativeBilFragments.map(q=>[q.x,q.y,q.vx,q.vy,q.nativeMissile.ix,q.nativeMissile.iy,q.age,q.shield,q.frame,q.cycle,q.nativeMissile.variant,q.kind,-1]);
  console.log(JSON.stringify({case:id,tick:t,parent:[a.nativeBilaterus.ix,a.nativeBilaterus.iy,a.age,a.spawn,a.switchTicks,+a.firstHeadDefeated,+!m.aliens.includes(a)],active:head(a.active),passive:head(a.passive),bones:a.bones.map(bone),feedDelay:m.feedDelay,shotReturn,events,missiles,fragments,shots:m.nativeGusShots.map(s=>[s.x,s.y,s.age,s.alpha,s.type]),bubbles:m.nativeRuntime.bubbles.slice(c.cap).map(b=>[b.type,b.x,b.y,b.vy,b.shake]),seed,global,sounds:audio}));
 }
}
