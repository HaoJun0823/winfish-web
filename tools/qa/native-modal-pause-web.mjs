// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom} from '../../dist/gameplay/NativeRandom.js';
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 const m=new Tank1Model(makeNativeModalRandom(101,101),4,[],4);
 m.revealBlip();m.alienTimer=10000;m.money=200;m.nativeEconomy.label='200';m.feedDelay=c.delay;m.messageTicks=c.message;
 const s=m.nativeMenu[0];s.hatch=c.hatch;s.activeUpdates=0;s.widgetUpdates=0;
 const p=m.capturePointer();
 for(const [step,[op,arg]] of c.ops.entries()){
  if(op===0)m.setPaused(!!arg);
  if(op===1)m.tick();
  if(op===2){m.hold={x:400,y:200,since:m.tickCount,feed:!!(arg&1),laser:!!(arg&2)};m.nativeInput.foodAt=m.tickCount;m.nativeInput.laserAt=m.tickCount;p.actual=arg&4?1:0;}
  if(op===3)p.actual=arg?1:0;
  if(op===4)m.money=arg;
  console.log(JSON.stringify({case:id,step,paused:+m.paused,tick:m.tickCount,widgetTick:m.nativeSoundTick,delay:m.feedDelay,feed:+!!m.hold?.feed,laser:+!!m.hold?.laser,left:+!!(p.actual&1),hatch:s.hatch,menuActive:s.activeUpdates,menuWidget:s.widgetUpdates,message:m.messageTicks,label:m.nativeEconomy.label}));
 }
}
