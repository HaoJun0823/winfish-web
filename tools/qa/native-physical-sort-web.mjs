// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
const ids=[1,2,3,4,9,10,11],xs=[18,87,144,217,290,363,436];
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 const m=new Tank1Model(makeNativeModalRandom(101,101),4,[16],4);
 m.revealBlip();
 // Settled states reconstructed through the same real Board constructor
 // as a saved game. The one fresh slot has not passed a sort boundary.
 for(const s of m.nativeMenu)s.widgetUpdates=s.id===ids[c.slot]&&!c.sorted?0:2;
 const x=xs[c.slot]+c.shift,flags=c.pattern,refs=new Map([[m,0]]);
 const pos=(f,id,x,y,visible)=>{Object.assign(f,{x,y,nativeMouseVisible:visible});refs.set(f,id);return f;};
 const f=pos(m.spawnOrdinaryGuppy(x,30),1,x,30,!!(flags&1)),b=pos(m.breeders[0],2,x+5,30,!!(flags&2)),crown=pos(m.spawnOrdinaryGuppy(x+10,30),3,x+10,30,!!(flags&4));
 crown.size=4;m.fish=[f,crown];
 pos(m.amp,4,x-40,35,!!(flags&8));m.amp.chargeTicks=m.amp.chargeInterval;
 const coin=m.createBoardCoin(x+15,20,'diamond');coin.collected=!(flags&16);m.coins=[coin];refs.set(coin,5);
 const {board,wm,close}=makePhysicalHost(m);
 for(const slot of board.slots.values())slot.mMouseVisible=!(flags&32);
 if(!c.sorted)board.BringToFront(board.slots.get(ids[c.slot]));
 const hits=[];
 for(const dx of [-1,0,4,10,18,28,40,57,58,59,78,85])for(const y of [2,3,19,20,29,30,31,34,35,40,59,60,61,62,63,64,89,90,109,110]){
  const px=xs[c.slot]+dx,w=wm.GetWidgetAt(px,y);
  if(w===board){const h=m.nativeTankReceiver(px,y);hits.push(h?[refs.get(h.ref),h.localX,h.localY]:[-1,-999,-999]);}
  else if(w)hits.push([100+w.mId,px-w.mX,y-w.mY]);
  else hits.push([-1,-999,-999]);
 }
 close();console.log(JSON.stringify({case:id,hits}));
}
