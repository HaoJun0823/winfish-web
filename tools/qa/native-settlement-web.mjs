// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {pickupNativeCoin} from '../../dist/gameplay/NativeCoin.js';
import {makeNativeSettlementRandom} from '../../dist/gameplay/NativeRandom.js';
import {refreshNativeMoneyLabel,drawNativeMoneyFlash,drawNativeMoneyLabel} from '../../dist/gameplay/NativeSettlement.js';
const kinds=['silver','gold','star','diamond','penta-diamond','gekko-pearl','treasure'];
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 const m=new Tank1Model(makeNativeSettlementRandom(101,101),c.level,[],4);
 m.money=c.cash;m.tickCount=c.tick;m.nativeBoardClock.updateTick=c.tick;
 refreshNativeMoneyLabel(m.nativeEconomyWorld());
 m.eggUnlocked=true;m.unlockBoardSlot(11);
 let events=[],label=m.nativeEconomy.label;
 Object.defineProperty(m.nativeEconomy,'label',{get:()=>label,set:v=>{label=v;events.push('label|'+v)},enumerable:true,configurable:true});
 const emit=m.emit.bind(m);m.emit=e=>{if(e.kind==='sound'&&['BUY','BUZZER'].includes(e.name))events.push('sound|'+e.name);if(e.kind==='won'||e.kind==='gameover')events.push('terminal|'+e.kind);emit(e);};
 const refresh=m.refreshBoardSlot.bind(m);m.refreshBoardSlot=id=>{refresh(id);events.push('configure|'+id);};
 const credit=m.tickBoardCoin.bind(m);
 // Keep unrelated motion and random ambient/invasion operations outside
 // this stationary fixture, without replacing the economy or menu paths.
 m.updateFish=()=>{};m.tickBoardCoin=()=>{};m.tickBoardFood=()=>{};m.tickNativeInvasionBoard=()=>{};
 m.nativeShadows=[];delete m.breeders[0].nativeShadowId;
 const owned=[];
 for(const [step,[op,a,b]] of c.ops.entries()){
  events=[];let accepted=-1;
  if(op===0)m.tick();
  if(op===1)accepted=+(b?m.buy(a):m.nativeInputWorld().buyFood(false));
  if(op===2)m.setPaused(!!a);
  if(op===3){const o=m.createBoardCoin(200,250,kinds[a]);if(b)pickupNativeCoin(o);owned.push(o);m.coins.push(o);}
  if(op===4){const o=owned[a];if(!o.removed)pickupNativeCoin(o);}
  if(op===5){const o=owned[a];if(!o.removed&&o.collected){o.y=39;o.nativeMotion.iy=39;credit(o);}}
  if(op===6){m.food=[new Food(200,200,0,4,0)];m.potionArmed=!!a;
   if(b)m.aliens=[{}];m.nativeInputDrop(200,200,0);m.aliens=[];m.food=[];m.potionArmed=false;}
  if(op===7)m.markNativeMeal();
  // Native ordinary GameObject::Unk03 returns before using wall time.
  // No VT bookkeeping or OS time is introduced into the Web model.
  if(op===8){}
  if(op===9)accepted=+m.buyEgg();
  if(op===10){m.breeders=[];m.fish=[];m.checkNativeBoardGameOver();}
  const paint=[];
  drawNativeMoneyFlash({DrawImage:(_im,x,y)=>paint.push('flash|'+x+'|'+y)},m.nativeEconomy,()=>1);
  let color=0;
  drawNativeMoneyLabel({SetFont:()=>{},SetColor:c=>color=c,DrawString:(t,x,y)=>paint.push('text|'+color+'|'+(x-535)+'|'+(y-40)+'|'+t)},
    m.nativeEconomy,{StringWidth:t=>t.length*6,GetAscent:()=>12},c=>c);
  console.log(JSON.stringify({case:id,step,accepted,cash:m.money,label:m.nativeEconomy.label,flash:m.nativeEconomy.flash,save:+m.nativeEconomy.saveEligible,earned:m.nativeCoinEarned,pending:m.pendingMoney,
   // Native HandleBuyEgg switches screens without setting mPause; Web
   // freezes its finished model. Compare the source Board pause bit only.
   gameTick:m.tickCount,updateTick:m.nativeSoundTick,paused:+(m.paused&&!m.won),eggs:m.eggPieces,hatch:m.nativeMenu.find(s=>s.id===11).hatch,score:m.nativeEnd?.scoreSeconds??-1,terminal:m.nativeEnd?.reason??'',
   coins:owned.flatMap((o,i)=>o.removed?[]:[[i,+o.collected,o.value]]),events,paint}));
  m.drainEvents();
 }
}
