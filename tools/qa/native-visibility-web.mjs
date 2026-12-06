// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeVisibilityRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeAmpReady,nativeAmpDischarge,nativeInitialFishVisible} from '../../dist/gameplay/NativeVisibility.js';
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 const m=new Tank1Model(makeNativeVisibilityRandom(101,101),3,[16],4),s=c.shift;
 const place=(o,x,y)=>{o.x=x+s;o.y=y;return o;};
 const fish=place(m.createOrdinaryGuppy(100+s,100),100,100),breeder=place(m.breeders[0],120,120),crown=place(m.createOrdinaryGuppy(140+s,140),140,140);crown.size=4;
 const amp=place(m.amp,155,155);amp.chargeTicks=2999;
 const coin=m.createBoardCoin(175+s,175,'diamond');
 m.fish=[fish,crown];m.coins=[coin];m.nativeShadows=[];delete breeder.nativeShadowId;delete amp.nativeShadowId;
 const newfish=place(m.createOrdinaryGuppy(155+s,30),155,30),newbreeder=Object.create(Object.getPrototypeOf(breeder));Object.assign(newbreeder,breeder,{x:155+s,y:30,nativeMouseVisible:true});
 const oscar=place(m.createNativeOscar(120+s,120),120,120);m.oscars=[oscar];
 const alien={},missile={},food=new Food(150+s,150,0,4),shot={};
 const ids=new Map([[m,0],[fish,1],[breeder,2],[crown,3],[amp,4],[coin,5],[newfish,6],[newbreeder,7]]);
 const refresh=()=>{if(!m.paused)m.refreshNativeVisibility();};
 const ready=()=>{if(m.paused||m.aliens.length)return;if(++amp.chargeTicks>=amp.chargeInterval)nativeAmpReady(amp);};
 const dirty=()=>m.markNativeVisibilityDirty(),finish=()=>{if(!m.aliens.length&&!m.missiles.length){m.feedDelay=36;m.setNativeVisibility(true);}};
 const xs=[-1,0,99,100,119,120,139,140,154,155,174,175,179,180,199,200,219,220,246,247,314,315,639,640];
 const ys=[-1,0,29,30,39,40,54,55,60,61,99,100,119,120,139,140,154,155,174,175,179,180,199,200,209,210,219,220,246,247,479,480];
 for(let phase=0;phase<18;phase++){
  if(phase===1){refresh();ready();}
  if(phase===2){m.aliens.push(alien);dirty();m.setNativeVisibility(false);}
  if(phase===3){newfish.nativeMouseVisible=nativeInitialFishVisible(false,true);newbreeder.nativeMouseVisible=nativeInitialFishVisible(true,true);m.fish.push(newfish);m.breeders.push(newbreeder);dirty();}
  if(phase===4){m.paused=true;refresh();}
  if(phase===5){m.paused=false;refresh();}
  if(phase===6){m.missiles.push(missile);m.aliens=[];dirty();finish();}
  if(phase===7){refresh();ready();}
  if(phase===8){/* shot add has no dirty flag */}
  if(phase===9){m.food.push(food);dirty();}
  if(phase===10){refresh();ready();}
  if(phase===11){coin.collected=true;}
  if(phase===12){m.missiles=[];finish();}
  if(phase===13){nativeAmpDischarge(amp);amp.chargeTicks=-20;}
  if(phase===14){m.food=[];m.coins=[];dirty();}
  if(phase===15){refresh();ready();}
  if(phase===16){m.fish=m.fish.filter(x=>x!==newfish);m.breeders=m.breeders.filter(x=>x!==newbreeder);dirty();}
  if(phase===17){refresh();ready();}
  const hits=[];
  for(const x of xs)for(const y of ys){
   const h=m.nativeTankReceiver(x+s+(c.pattern===1?1:0),y+(c.pattern===2?1:0));
   hits.push(h?[ids.get(h.ref),h.localX,h.localY]:[-1,-999,-999]);
  }
  console.log(JSON.stringify({case:id,phase,enabled:+m.nativeVisibility.enabled,dirty:+m.nativeVisibility.dirty,delay:m.feedDelay,ampTimer:amp.chargeTicks,ampFinger:+amp.nativeDoFinger,flags:[fish,breeder,crown,amp,newfish,newbreeder].map(x=>+x.nativeMouseVisible),hits}));
 }
}
