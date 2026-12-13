// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeInputRandom,makeNativeShotRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeBoardMouseDown,nativeFishMouseDown,nativeHeldInput} from '../../dist/gameplay/NativeInput.js';
import {syncNativeBilaterus} from '../../dist/gameplay/NativeBilaterus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8')),order=process.argv[4];
const names={3:'balrog',4:'gus',5:'destructor',6:'ulysees',7:'psychosquid'};
const kinds=['silver','silver','gold','star','diamond','penta-diamond','gekko-pearl','treasure'];
const unified=process.argv.includes('--shot-queue'),makeFixtureRandom=unified?makeNativeShotRandom:makeNativeInputRandom;
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeFixtureRandom(1,1,order),4,[],4);
 m.aliens=[];m.fish=[];m.breeders=[];m.food=[];m.coins=[];m.missiles=[];m.nativeRuntime.bubbles=[];
 const aa=c.aliens.map(([t,x,y,health,flash,heal,special])=>{
  m.spawnNativeInvader(names[t],x,y);const a=m.aliens.at(-1);
  Object.assign(a,{x,y,worldX:Math.trunc(x),worldY:Math.trunc(y),health,hitFlash:flash,vx:3,vy:-.5,prev:1,speedMod:t===7?(heal?2:.5):t===5||t===6?.8:1.6,frame:1});
  if(t===5||t===6)a.launchFlash=special;
  if(t===7){a.healing=!!heal;a.hasHealed=!!heal;a.switchTicks=0;a.transition=special;}
  (a.nativeSwimmer??a.nativeGus??a.nativeGround).special=special;
  return a;
 });
 const bb=c.bils.map(([x,y,health,flash],i)=>{
  m.random=makeFixtureRandom((c.seed+i)>>>0,c.globalSeed,order);
  m.spawnNativeInvader('bilaterus',x,y);const b=m.aliens.at(-1);b.active.health=health;b.active.hitFlash=flash;syncNativeBilaterus(b);return b;
 });
 const mm=c.missiles.map(([energy,x,y,shield])=>{
  const f=m.spawnOrdinaryGuppy(500,100);m.fish.push(f);
  const q=m.spawnNativeMissile(x,y,f,!!energy);q.shield=shield;return q;
 });
 const coin=m.createBoardCoin(Math.trunc(c.fx),Math.trunc(c.fy),kinds[c.coin]);coin.x=c.fx;coin.y=c.fy;if(c.coin)m.coins.push(coin);
 if(c.pending){const reserve=m.createBoardCoin(500,300,'silver');reserve.collected=true;m.coins.push(reserve);}
 m.food=Array.from({length:c.filled},()=>new Food(500,200,0,3,1));
 if(unified){m.nativeShotList=Array.from({length:c.cap},()=>({x:0,y:0,type:1,age:0,frame:0,delay:0,alpha:50}));}else m.shots=Array.from({length:c.cap},()=>({x:0,y:0,age:0,hit:false}));
 if(!unified){m.nativeGusShots=[];m.nativeOscarShots=[];}m.nativeBilFragments=[];m.nativeDeadSwimmers=[];
 const r=makeFixtureRandom(c.seed,c.globalSeed,order);m.random=r;
 m.money=c.money;m.weaponLevel=c.weapon;m.foodType=1;m.foodLimit=c.limit;m.feedDelay=c.delay;m.potionArmed=!!c.potion;
 Object.assign(m.nativeInput,{lastLaserX:c.last[0],lastLaserY:c.last[1],foodAt:c.foodAt,laserAt:c.laserAt,dropSoundAt:-1000});
 m.nativeRuntime.pointsAt=m.nativeRuntime.zapAt=m.nativeRuntime.zzamAt=m.nativeRuntime.ricochetAt=-1000;
 for(const o of [m.nativeCoinSoundAt,m.nativeGroundSoundAt,m.nativeSwimmerSoundAt,m.nativeGusSoundAt])for(const k of Object.keys(o))o[k]=-1000;
 m.nativeInvasion.rattleAt=-1000;
 m.nativeCoinForwarding=!!c.guard;m.hold={x:c.x,y:c.y,since:c.tick,feed:!!c.feed,laser:!!c.laser};
 let seed=[],global=[],events=[];const createdShots=[];
 r.native.seed.trace=d=>seed.push(d.raw);r.native.global.trace=d=>global.push(d.raw);
 if(unified){const add=m.nativeShotList.push.bind(m.nativeShotList);m.nativeShotList.push=(...ss)=>{for(const q of ss)createdShots.push([q.x,q.y,q.type,q.alpha]);return add(...ss);};}
 else{
  const add=m.shots.push.bind(m.shots);m.shots.push=(...ss)=>{for(const q of ss)createdShots.push([q.x,q.y,0,255]);return add(...ss);};
 const addParticle=m.nativeGusShots.push.bind(m.nativeGusShots);m.nativeGusShots.push=(...ss)=>{for(const q of ss)createdShots.push([q.x,q.y,q.type,q.alpha]);return addParticle(...ss);};
 }
 const addCoin=m.coins.push.bind(m.coins);m.coins.push=(...cs)=>{for(const q of cs)events.push([3,q.x,q.y,4]);return addCoin(...cs);};
 const remove=m.removeNativeMissile.bind(m);m.removeNativeMissile=q=>{if(!q.removed)events.push([5,mm.indexOf(q),0,0]);remove(q);};
 m.drainEvents();
 for(let step=0;step<c.repeat;step++){
  m.tickCount=c.tick+step;seed=[];global=[];events=[];
  const w=m.nativeInputWorld();
  if(c.action===0)nativeBoardMouseDown(w,c.x,c.y);
  if(c.action===1)m.nativeInputCoin(coin,c.x,c.y);
  if(c.action===2||c.action===3)nativeFishMouseDown(w,c.x,c.y,c.fx,c.fy);
  if(c.action===4){if(!c.left){m.hold.feed=false;m.hold.laser=false;}else nativeHeldInput(w,m.hold);}
  if(c.action===5)nativeBoardMouseDown(w,c.x,c.y,-1);
  if(c.action===6)m.nativeInputCoin(coin,c.x,c.y,-1);
  if(c.action===7||c.action===8)nativeFishMouseDown(w,c.x,c.y,c.fx,c.fy,-1);
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  const s=m.nativeInput,cn=coin.nativeMotion??{pickupPhase:coin.collected?1:0,pickupX:coin.collected?Math.trunc(coin.x):0,pickupY:coin.collected?Math.trunc(coin.y):0};
  console.log(JSON.stringify({case:id,step,board:[m.money,m.feedDelay,s.lastLaserX,s.lastLaserY,s.foodAt,s.laserAt,+!!m.hold.feed,+!!m.hold.laser,+m.potionArmed,s.dropSoundAt],coin:[+coin.collected,cn.pickupPhase,cn.pickupX,cn.pickupY,+m.nativeCoinForwarding],
   aliens:aa.map(a=>[a.health,a.vx,a.vy,a.hitFlash,+!!a.healing,+!!a.hasHealed,(a.nativeSwimmer??a.nativeGus??a.nativeGround).special,a.switchTicks??0,+!m.aliens.includes(a)]),
   bilaterus:bb.map(b=>[b.active.health,b.active.vx,b.active.vy,b.active.hitFlash,b.active.kind,+b.firstHeadDefeated,+!m.aliens.includes(b)]),
   missiles:mm.map(q=>[q.vx,q.vy,q.shield,+!!q.reflected,+q.removed]),food:m.food.slice(c.filled).map(f=>[f.x,f.y,f.delay,f.frameDelay,f.type]),
   shots:createdShots,events,seed,global,sounds:audio}));
 }
}
