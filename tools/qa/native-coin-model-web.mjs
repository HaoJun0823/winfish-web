// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCoinRandom} from '../../dist/gameplay/NativeRandom.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),sounds=JSON.parse(readFileSync(process.argv[3],'utf8'));
const kinds=['','silver','gold','star','diamond','penta-diamond','gekko-pearl','treasure'];
for(const [id,v] of cases.entries()){
 const m=new Tank1Model(makeNativeCoinRandom(1,1),4,[],4),r=makeNativeCoinRandom(v.seed,v.seed);
 m.random=r;m.money=v.money;m.coins=[];m.drainEvents();
 let draws=[];r.native.seed.trace=d=>draws.push(d.raw);
 const c=m.createBoardCoin(v.x,v.y,kinds[v.kind],20);m.coins=[c];const n=c.nativeMotion;
 const out=(tick,phase,hit,bought)=>{
  const audio=m.drainEvents().filter(e=>e.kind==='sound').map(e=>{if(!(e.name in sounds))throw Error(e.name);return sounds[e.name];});
  console.log(JSON.stringify({case:id,tick,phase,state:[c.x,c.y,n.ix,n.iy,c.age,c.bottomTicks,c.fade,+c.collected,+c.removed,n.animationTimer,n.animationFrame,+n.riseFinished,n.pickupPhase,n.pickupX,n.pickupY],value:c.value,money:m.money,pending:m.pendingMoney,earned:m.nativeCoinEarned,hit,bought,draws,sounds:audio}));
 };
 out(0,0,-1,-1);
 for(let t=0;t<v.frames;t++){
  m.tickCount=t;m.paused=false;draws=[];
  let hit=-1,bought=-1;
  if(t===v.click||v.repeat&&t===v.click+1){
   const x=n.ix+[36,0,71,72][v.probe],y=n.iy+36;
   hit=+c.hit(x,y);if(hit)m.collectPointerCoin(c);
  }
  if(t===v.purchase||v.purchase>=0&&t===v.purchase+1)bought=+m.buy(v.cost);
  out(t,1,hit,bought);
  draws=[];m.paused=v.paused&&t%11===0;
  if(!m.paused)m.tickBoardCoin(c);
  out(t,2,-1,-1);if(c.removed)break;
 }
 draws=[];m.breeders=[];m.checkNativeBoardGameOver();out(v.frames,3,-1,-1);
}
