// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeDynamicDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {changeNativeBilHead,nativeBilPartId} from '../../dist/gameplay/NativeBilaterus.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources} from './native-render-command-trace.mjs';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
const xs=[199,200,209,210,219,220,229,230,245,279,280,289,290,299,300,309,310];
function placeFish(f,x){
 Object.assign(f,{x,y:200,vx:1,prevVX:1,turn:0,eat:0,growth:0,frame:0,hunger:700,hungerFade:0,nativeMouseVisible:true,bought:0,coinTicks:0,coinInterval:3000});
}
export function crownMeal(m,f,type){
 f.hunger=100;
 const p=new Food(Math.trunc(f.x)+20,Math.trunc(f.y)+20,0,10,type);
 m.food=[p];m.updateFish(f);assert.ok(p.removed,'fixture meal not consumed');assert.equal(f.size,4);
}
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeDynamicDrawRandom(101,101),4,[],4);
 m.alienTimer=10000;const breeder=m.breeders[0];placeFish(breeder,230);
 m.fish=[0,1,2].map(i=>m.spawnOrdinaryGuppy(200+i*10,200));
 for(const [i,f] of m.fish.entries()){
  placeFish(f,200+i*10);f.size=i===2?4:2+c.variant%2;f.foodNeeded=4+c.variant%3;f.foodAte=f.foodNeeded*15-1;
 }
 let bil,partIds;
 if(c.kind===1){
  m.spawnNativeInvader('bilaterus',350,220);bil=m.aliens[0];bil.spawn=0;
  if(bil.active.kind!==c.variant%2)changeNativeBilHead(bil,()=>{});
  // The native fixture's original bones are indexed from the current
  // logical list at construction. Preserve those physical identities.
  partIds=new Map([[bil.active,30+bil.active.kind],[bil.passive,30+bil.passive.kind],...bil.bones.map((p,i)=>[p,32+i])]);
  if(c.variant&2)changeNativeBilHead(bil,()=>{});
  m.setNativeVisibility(true);
  m.nativeWarps=[];
 }
 m.sortNativeDrawOrder();
 const posParts=()=>{
  if(!bil)return;
  for(const [p,i] of partIds){
   const x=350+(i-30)*20;Object.assign(p,{x,y:300,hitFlash:0,frame:0});
   Object.assign(p.native,{ix:x,iy:300,flash:0,turn:0});
  }
 };
 posParts();
 let commands=[];const h=makePhysicalHost(m,{resources:makeRenderCommandResources(),renderer:{width:640,height:480,render(q){commands=q;}}});
 for(const [step,[op,x,arg]] of c.rows.entries()){
  if(op==='E'){const f=m.fish[x];crownMeal(m,f,arg);placeFish(f,200+x*10);}
  else if(op==='B')changeNativeBilHead(bil,()=>{});
  else if(op==='K'){
   // Match the isolated source removal subset, rather than introducing
   // random explosion and fragment effects into the order fixture.
   const dead=bil.active;changeNativeBilHead(bil,()=>{});bil.firstHeadDefeated=true;bil.passive=null;
   bil.nativeBilOrder=bil.nativeBilOrder.filter(i=>i!==nativeBilPartId(dead));
  }else if(op==='S'||op==='L')m.spawnUnifiedShot(x,240,3,op==='L');
  else if(op==='C')m.coins.push(m.createBoardCoin(x,240,'silver',20));
  else if(op==='H'){for(let i=0;i<20;i++)m.spawnUnifiedShot(400+i,240,3);}
  else if(op==='M')m.spawnNativeMissile(x,250,m.fish[arg],false);
  else if(op==='X')m.sortNativeDrawOrder();
  else if(op==='V')m.fish[x].nativeMouseVisible=!!arg;
  else if(op==='P'){m.setPaused(true);h.tick();m.setPaused(false);}
  else assert.equal(op,'D');
  posParts();h.game.DrawFrame();
  const order=[],seen=new Set(),add=i=>{if(!seen.has(i)){seen.add(i);order.push(i);}};
  for(const q of commands){
   if(q.kind!=='image')continue;
   const art=q.image.mFilePath,dx=q.dest.mX,y=q.dest.mY;
   if(y===200&&/^IMAGE_(SMALL|HUNGRY)(SWIM|TURN|EAT)$/.test(art)&&dx>=200&&dx<=220)add(10+(dx-200)/10);
   if(y===200&&art==='IMAGE_BREEDER')add(20);
   if(y===300&&art==='IMAGE_BILATERUS')add(30+(dx-350)/20);
  }
  const hits=xs.map(x=>{const f=m.nativeTankReceiver(x,235)?.ref;return f===m?0:f===breeder?20:m.fish.includes(f)?10+m.fish.indexOf(f):-1;});
  console.log(JSON.stringify({case:id,step,sizes:m.fish.map(f=>f.size),active:bil?partIds.get(bil.active):-1,order,hits}));
  m.drainEvents();h.events.splice(0);
 }
 h.close();
}
