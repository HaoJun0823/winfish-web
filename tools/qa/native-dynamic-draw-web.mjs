// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeDynamicDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources} from './native-render-command-trace.mjs';
const ids=[1,2,3,4,9,10,11],xs=[18,87,144,217,290,363,436];
const keys={1:'breederUnlocked',2:'foodQualityUnlocked',3:'foodQuantityUnlocked',4:'oscarUnlocked',9:'ultraUnlocked',10:'weaponUnlocked',11:'eggUnlocked'};
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [id,rows] of cases.entries()){
 const m=new Tank1Model(makeNativeDynamicDrawRandom(101,101),4,[],4);
 m.alienTimer=10000;m.message='ORDER FIXTURE';m.messageTicks=100;
 const targets=[m.breeders[0],m.spawnOrdinaryGuppy(150,200),m.spawnOrdinaryGuppy(160,220)];
 m.fish.push(...targets.slice(1));m.sortNativeDrawOrder();
 let commands=[];const host=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:{width:640,height:480,render(q){commands=q;}}});
 for(const [step,[op,x,arg,aux]] of rows.entries()){
  if(op==='M')m.spawnNativeMissile(x,250,targets[aux],arg===1);
  else if(op==='F')m.spawnNativeBilFragment(x,250,arg);
  else if(op==='U'){m[keys[x]]=true;m.unlockBoardSlot(x);for(const s of m.nativeMenu)s.hatch=0;host.board.syncSlots();}
  else if(op==='C')m.coins.push(m.createBoardCoin(x,240,'silver',20));
  else if(op==='S'||op==='L')m.spawnUnifiedShot(x,240,3,op==='L');
  else if(op==='X')m.sortNativeDrawOrder();
  else if(op==='R'){
   const list=arg?m.nativeBilFragments:m.missiles,i=list.findIndex(q=>q.x===x);assert.ok(i>=0);list.splice(i,1);
  }else if(op==='H'){for(let i=0;i<20;i++)m.spawnUnifiedShot(400+i,240,3);}
  else if(op==='P'){m.setPaused(true);host.tick();m.setPaused(false);}
  else assert.equal(op,'D');
  host.game.DrawFrame();
  const order=[],seen=new Set();
  const add=id=>{if(!seen.has(id)){seen.add(id);order.push(id);}};
  for(const q of commands){
   if(q.kind==='qa-text'){if(q.text==='ORDER FIXTURE')add(89);continue;}
   if(q.kind!=='image')continue;
   const art=q.image.mFilePath,dx=q.dest.mX,y=q.dest.mY;
   if(art==='IMAGE_MENUBUTTONREFLECTION'){const i=xs.indexOf(dx);assert.ok(i>=0);add(100+ids[i]);}
   if((art==='IMAGE_MISSILE'||art==='IMAGE_ENERGYBALL')&&y===250)add(1000+dx);
   if(art==='IMAGE_BILATERUS'&&y===250)add(2000+dx);
   if((art==='IMAGE_EXPLOSION'||art==='IMAGE_LASERS')&&y===240)add(3000+dx);
   if(art==='IMAGE_MONEY'&&y===240)add(4000+dx);
   if(art==='IMAGE_BUBBLES')add(90);
  }
  console.log(JSON.stringify({case:id,step,order}));
  m.drainEvents();host.events.splice(0);
 }
 host.close();
}
