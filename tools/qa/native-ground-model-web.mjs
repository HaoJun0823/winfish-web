// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Fish,Oscar,Ultra,Breeder} from '../../dist/gameplay/Tank1Model.js';
import {Destructor,Ulysees,EnergyBall} from '../../dist/gameplay/Destructor.js';
import {makeNativeGroundRandom} from '../../dist/gameplay/NativeRandom.js';
import {shootNativeMissile} from '../../dist/gameplay/NativeGround.js';
import {tickGusShot} from '../../dist/gameplay/NativeGus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
const keys=['x','y','vx','vy','prev','health','age','spawn','hitFlash','turn','frame','swim','worldX','worldY','chaseDelay','movementState','movementChange','steerCounter','targetVX','targetVY','special','foundFood'];
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeGroundRandom(1,1,order),4,[],4),r=makeNativeGroundRandom(c.seed,c.globalSeed,order);
 const a=c.kind===6?new Ulysees(0,1):new Destructor(0,1);
 Object.assign(a,Object.fromEntries(keys.slice(0,14).map(k=>[k,c.state[k]])));
 a.nativeGround=Object.fromEntries(keys.slice(14).map(k=>[k,k==='foundFood'?!!c.state[k]:c.state[k]]));
 Object.assign(a,{speedMod:c.state.speedMod,launchTimer:c.state.launchTimer,reload:c.state.reload,launchFlash:c.state.special});
 m.weaponLevel=c.weapon;m.fish=[];m.oscars=[];m.ultras=[];m.breeders=[];m.aliens=[a];m.food=[];m.coins=[];m.missiles=[];
 const prey=c.fish.map(([x,y,kind,delay])=>{
  const f=kind===0?new Fish(x,y,()=>0,true):kind===5?new Oscar(x,y,()=>0,true):kind===6?new Ultra(x,y,()=>0,true):new Breeder(x,y,()=>0);
  (kind===0?m.fish:kind===5?m.oscars:kind===6?m.ultras:m.breeders).push(f);f.nativeMissileProtection=delay;return f;
 });
 m.nativeRuntime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 m.shots=Array.from({length:c.other},()=>({x:0,y:0,age:0,hit:false}));
 m.nativeGusShots=[];m.random=r;m.feedDelay=0;m.drainEvents();
 if(c.projectile){
  const p=c.projectile,q=m.spawnNativeMissile(p.x,p.y,prey[0],!!p.energy);
  Object.assign(q,{vx:p.vx,vy:p.vy,shield:p.shield});if(p.energy)q.reflected=!!p.reflected;
  if(!p.valid){ // Fixture removes the reference target link without killing it.
   // Actual Web target validation is a live-membership projection.
   for(const xs of [m.fish,m.ultras]){const i=xs.indexOf(prey[0]);if(i>=0)xs.splice(i,1);}
  }
 }
 let orderedEvents=[];
 const kill=m.nativeMissileKill.bind(m),removeAlien=m.removeAlien.bind(m);
 m.nativeMissileKill=f=>{if(!f.dead)orderedEvents.push([2,prey.indexOf(f),0,0]);kill(f);};
 m.removeAlien=a=>{const before=m.coins.length;removeAlien(a);for(const coin of m.coins.slice(before))orderedEvents.push([3,coin.x,coin.y,4]);};
 let seed=[],global=[];r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 for(let t=0;t<c.frames;t++){
  m.tickCount=t+1;m.paused=c.paused;seed=[];global=[];
  orderedEvents=[];
  let shotReturn=-1;
  if(!m.paused&&c.shotEvery>0&&t%c.shotEvery===0){
   if(c.projectile){const q=m.missiles.find(q=>!q.removed);if(q)shotReturn=+shootNativeMissile(q,Math.trunc(q.x)+c.offset[0],Math.trunc(q.y)+c.offset[1],(x,y,type)=>m.nativeGusShot(x,y,type),()=>m.removeNativeMissile(q));}
   else if(m.aliens.includes(a))shotReturn=+m.shootNativeBoardGround(a,Math.trunc(a.x)+c.offset[0],Math.trunc(a.y)+c.offset[1]).killed;
  }
  if(!c.projectile&&m.aliens.includes(a))m.tickBoardAlien(a);
  for(const q of [...m.missiles])if(!q.removed)m.tickBoardMissile(q);
  m.missiles=m.missiles.filter(q=>!q.removed);
  if(!m.paused)for(const d of [...m.nativeDeadSwimmers])m.tickNativeDeadSwimmer(d);
  if(!m.paused)for(const shot of [...m.nativeGusShots])if(tickGusShot(shot))m.nativeGusShots.splice(m.nativeGusShots.indexOf(shot),1);
  const events=orderedEvents;
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  console.log(JSON.stringify({case:id,tick:t+1,state:[...keys.map((k,i)=>i<14?a[k]:k==='foundFood'?+a.nativeGround[k]:a.nativeGround[k]),a.speedMod,a.launchTimer,a.reload],removed:+!m.aliens.includes(a),feedDelay:m.feedDelay,shotReturn,dead:m.nativeDeadSwimmers.map(d=>[d.x,d.y,d.ix,d.iy,d.vx,d.vy,d.timer,d.opacity,d.frame,+d.right]),events,missiles:m.missiles.map(q=>[q.x,q.y,q.vx,q.vy,q.nativeMissile.ix,q.nativeMissile.iy,q.age,q.shield,q.frame,q.nativeMissile.variant,+(q.reflected??false),+(q instanceof EnergyBall),prey.indexOf(q.target)]),shots:m.nativeGusShots.map(s=>[s.x,s.y,s.age,s.alpha,s.type]),bubbles:m.nativeRuntime.bubbles.slice(c.cap).map(b=>[b.type,b.x,b.y,b.vy,b.shake]),seed,global,sounds:audio}));
 }
}
