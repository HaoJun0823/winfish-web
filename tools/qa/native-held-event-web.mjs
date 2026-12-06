// SPDX-License-Identifier: AGPL-3.0-only
// Actual host event adapter, actual Board dispatch and input phase.
// Deliberately freeze unrelated GameObject motion to match the native fixture.
import {readFileSync} from 'node:fs';
import {Widget} from 'poplib-web';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {beginNativeBoardUpdate} from '../../dist/gameplay/NativeBoardClock.js';
import {tickNativeMoneyFlash} from '../../dist/gameplay/NativeSettlement.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
const rows=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [id,c] of rows.entries()){
 const m=new Tank1Model(makeNativeModalRandom(1,1),4,[],4);
 m.revealBlip();m.food=[];m.fish=[];m.aliens=[];m.missiles=[];m.coins=[];
 const breeder=m.breeders[0];Object.assign(breeder,{x:200.75,y:180.5,nativeMouseVisible:c.receiver===1});
 const coin=m.createBoardCoin(200,180,'diamond');if(c.receiver===2)m.coins.push(coin);
 // Source target positions are stationary, but its actual Board performs
 // the scan and drop/laser/coin mechanics. Keep damage callbacks as probes.
 let mode=c.mode,effects=[],seed=[];
 const ordinary={ix:180,iy:160,width:160,height:160,gus:false,shot:(x,y)=>{effects.push('alien:'+x+':'+y);return {accepted:false,stop:false};}};
 const bil={ix:220,iy:200,width:80,height:80,shot:(x,y)=>{effects.push('bilaterus:'+x+':'+y);return {accepted:false,stop:false};}};
 const missile={ix:220,iy:200,width:80,height:80,shot:(x,y)=>{effects.push('missile:'+x+':'+y);return {accepted:false,stop:false};}};
 const battle=v=>{mode=v;ordinary.gus=v===2||v===5;m.aliens=v?[{}]:[];};
 battle(mode);
 const r=makeNativeModalRandom(c.seed,c.seed);m.random=r;
 r.native.seed.trace=d=>seed.push(d.raw);
 m.tickCount=c.tick;m.nativeBoardClock.updateTick=c.tick;m.money=c.money;m.nativeEconomy.label=String(c.money);
 m.foodType=1;m.foodLimit=c.limit;m.weaponLevel=c.weapon;
 const world=m.nativeInputWorld.bind(m);
 m.nativeInputWorld=(...args)=>{
  const w=world(...args);
  // Use actual Board scan and coordinates; isolate target damage and
  // native zap audio RNG (separately tested in previous input oracle).
  return {...w,ordinary:()=>[1,2,4,5].includes(mode)?[ordinary]:[],bilaterus:()=>[3,4,5].includes(mode)?[bil]:[],missiles:()=>mode===4?[missile]:[],zap:()=>effects.push('zap')};
 };
 const emit=m.emit.bind(m);
 m.emit=e=>{if(e.kind==='sound'){
  const code={DROPFOOD:1,BUZZER:2,TAPGLASS:3,PEARL:4,DIAMOND:5,TREASURE:6,BONUSCOLLECT:7}[e.name];
  if(code!==undefined)effects.push('sound:'+code);
  else throw Error('Unexpected sound '+e.name);
 }emit(e);};
 const foodPush=m.food.push.bind(m.food);
 m.food.push=(...fs)=>{for(const f of fs)effects.push(['food',f.x,f.y,f.delay,f.type,f.frameDelay].join(':'));return foodPush(...fs);};
 const shotPush=m.nativeShotList.push.bind(m.nativeShotList);
 m.nativeShotList.push=(...ss)=>{for(const s of ss)effects.push(['laser',s.x,s.y].join(':'));return shotPush(...ss);};
 const host=makePhysicalHost(m),{wm,board,game}=host,mp=m.capturePointer(),hp=wm.mNativeCapture;
 // Use actual Board.Update to synchronize outer input and run the
 // exact existing model updateHeldInput. Only the unrelated model
 // callbacks are omitted by this stationary input-phase fixture.
 m.tick=()=>{
  m.feedDelay=beginNativeBoardUpdate(m.nativeBoardClock,m.feedDelay);
  if(m.paused)return;
  m.tickCount++;m.updateHeldInput();tickNativeMoneyFlash(m.nativeEconomy);
 };
 const modal=new Widget();modal.Resize(0,0,640,480);
 const ref=o=>o===m?0:o===breeder?1:o===coin?2:o===modal?3:-1;
 let actual=0;
 m.drainEvents();host.events.splice(0);
 for(const [step,[op,x,y,k]] of c.ops.entries()){
  effects=[];seed=[];
  if(op===0){
   // Reproduce browser's pointerdown -> pointermove chord transitions ->
   // pointerup. The native driver also explicitly delivers MouseMove
   // after every mask transition.
   const old=actual;actual=k;
   if(!old&&k)host.send('pointerdown',x,y,k);
   else if(old&&!k)host.send('pointerup',x,y,0);
   host.send('pointermove',x,y,k);
  }
  if(op===1)host.tick();
  if(op===2){wm.AddWidget(modal);wm.AddBaseModal(modal);m.setPaused(true);}
  if(op===3){wm.RemoveWidget(modal);wm.RemoveBaseModal(modal);m.setPaused(false);}
  if(op===4){const was=mp.captured===coin;mp.disable(coin);m.coins=[];if(was)wm.ReleaseProjectedCapture(board);}
  if(op===5){const was=mp.captured===breeder;mp.disable(breeder);m.breeders=[];if(was)wm.ReleaseProjectedCapture(board);}
  if(op===6)m.food.length=0;
  if(op===7)battle(k);
  if(op===8){host.send('pointercancel',x,y,0);actual=0;}
  if(op===9){m.money=k;m.nativeEconomy.label=String(k);}
  if(op===10)m.weaponLevel=k;
  if(op===11)m.feedDelay=k;
  // The outer Board proxy represents exactly one captured source sibling.
  // No comparison of unobservable redundant inner hover identities.
  const capture=hp.captured===board?ref(mp.captured):ref(hp.captured);
  const s=m.nativeInput;
  console.log(JSON.stringify({case:id,step,tick:m.tickCount,baseTick:m.nativeSoundTick,pause:+m.paused,actual:hp.actual,buttons:hp.buttons,capture,pos:[hp.x,hp.y],latches:[+!!m.hold?.feed,+!!m.hold?.laser,s.foodAt,s.laserAt],lastLaser:[s.lastLaserX,s.lastLaserY],money:m.money,delay:m.feedDelay,flash:m.nativeEconomy.flash,food:m.food.length,coin:+coin.collected,effects,seed}));
 }
 host.close();
}
