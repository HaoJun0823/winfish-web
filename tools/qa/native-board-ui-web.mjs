// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeBoardUIRandom} from '../../dist/gameplay/NativeRandom.js';
import {unlockNativeMenuSlot,configureNativeMenuSlot,nativeMenuPose,drawNativeMenuSlot,drawNativeMessage,nativeInvasionMessage,resetNativeMessage} from '../../dist/gameplay/NativeBoardUI.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
const arts=['SMALLSWIM','SCL_BREEDER','FOOD','SCL_OSCAR','SCL_STARCATCHER','SCL_GRUBBER','SCL_GEKKO','SCL_ULTRA','LASERUPGRADES','EGGPIECES','HATCHANIMATION','MENUBUTTONREFLECTION','MENUBTNU','MENUBTND2','MENUBTNO'];
const cols=[10,8,10,7,10,10,10,9,11,3,3,1,1,1,1];
const fontNames=['CONTINUUMBOLD14OUTLINE','CONTINUUMBOLD14','CONTINUUMBOLD12OUTLINE','TINY'];
const font=name=>{const i=fontNames.indexOf(name);return {id:i+1,GetHeight:()=>[18,16,15,10][i],GetAscent:()=>[13,12,11,8][i],StringWidth:t=>t.length*[7,6,6,5][i]};};
const image=name=>({id:arts.indexOf(name)+1,mNumCols:cols[arts.indexOf(name)]});
function recorder(log,ox=0,oy=0){
 let f=font(fontNames[0]),color=0,clip=0;const stack=[];
 return {SetFont:v=>f=v,SetColor:v=>color=v,PushState:()=>stack.push({f,color,clip}),PopState:()=>{({f,color,clip}=stack.pop());},
  ClipRect:(x,y,w,h)=>{if(x!==0||y!==40||w!==58||h!==20)throw Error('clip');clip=1;},
  DrawString:(t,x,y)=>log.push(`text|${f.id}|${color}|${x-ox}|${y-oy}|${t}`),
  DrawImageCel:(im,x,y,col,row=0)=>log.push(`cel|${im.id}|${x}|${y}|${col}|${row}`),
  DrawImage:(im,x,y)=>log.push(`image|${im.id}|${x}|${y}|${clip}`)};
}
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeBoardUIRandom(101,101),c.level,[],4);
 const f=m.breeders[0];m.nativeShadows=[];delete f.nativeShadowId;
 const coin=m.createBoardCoin(200,300,'silver');m.coins=[coin];m.drainEvents();
 let frame=0;
 const world=()=>m.nativeMessageWorld(),show=(t,b,i)=>m.showBoardMessage(t,b,i),reset=i=>resetNativeMessage(world(),i);
 const warn=()=>nativeInvasionMessage(world(),'warning');
 const unlock=(id,flag=true)=>flag?m.unlockBoardSlot(id):unlockNativeMenuSlot(m.nativeMenu,id,false);
 const config=id=>{m.refreshBoardSlot(id);if(id===10&&m.nativeMenu.some(s=>s.id===10)&&m.weaponLevel===12)show('Hold down mouse button for Rapid Fire!',false,-1);};
 m.updateFish=()=>{
  if(frame===2)unlock(1);
  if(frame===5){unlock(2);unlock(3);unlock(4);}
  if(frame===8){unlock(9);unlock(10);unlock(11);}
  if(frame===9)unlock(1);
  if(frame===12)show('late blink',true,21);
  if(frame===20)reset(-1);
  if(frame===22&&c.style===1)show('late replace',false,-1);
 };
 m.tickBoardCoin=()=>{if(c.style===2&&[5,8,12].includes(frame))m.nativeShotSchedule.reconcile(true);};
 for(frame=0;frame<c.frames;frame++){
  m.paused=c.pattern===0?false:c.pattern===1?frame%9<3:frame>=25&&frame<42;
  if(!m.paused)m.tickCount++;
  if(frame===0){show('intro',c.style===1,7);if(c.style===3)unlock(10,false);}
  if(frame===1)warn();
  if(frame===3)show('duplicate',true,7);
  if(frame===4)show('free',true,-1);
  if(frame===10){m.foodType=1;config(2);}
  if(frame===11){m.foodType=2;config(2);}
  if(frame===13){m.foodLimit=8;config(3);}
  if(frame===14){m.foodLimit=9;config(3);}
  if(frame===15){m.weaponLevel=11;config(10);}
  if(frame===16){m.weaponLevel=12;config(10);}
  if(frame===17){m.eggPieces=1;config(11);}
  if(frame===18){m.eggPieces=2;config(11);}
  if(frame===19)reset(21);
  if(frame===21)show('repeatable',false,-1);
  if(frame===23)show('repeatable',false,-1);
  if(frame===24)show('blink',true,-1);
  if(frame===60)show('one time',true,53);
  if(frame===61)warn();
  if(frame===62)show('already shown',false,53);
  if(frame===65)m.message='joke';
  if(frame===66)reset(53);
  if(frame===70)show('expiry',false,-1);
  let overlay=0;
  const order=m.tickProjectedWidgets().map(o=>o===f?2:o===coin?3:o===m.nativeMessage?4:m.nativeMenu.includes(o)?100+o.id:++overlay===1?1:5);
  const messagePaint=[];drawNativeMessage(recorder(messagePaint,90,445),world(),font,c=>c);
  const menu=order.filter(x=>x>=100).map(x=>{
   const s=m.nativeMenu.find(q=>q.id===x-100),paint=[];
   const p=nativeMenuPose(s,m,1);
   drawNativeMenuSlot(recorder(paint),s,m,image,font,c=>c,()=>paint.push('body'));
   return {id:s.id,hatch:s.hatch,activeUpdates:s.activeUpdates,widgetUpdates:s.widgetUpdates,mouseVisible:+p.mouseVisible,paint};
  });
  const q=m.nativeMessage;
  console.log(JSON.stringify({case:id,frame,order,message:[m.message,m.messageTicks,q.id,+q.blinking,q.foreground,q.background],seen:[...q.seen].sort((a,b)=>a-b),messagePaint,menu}));
  m.drainEvents();
 }
}
