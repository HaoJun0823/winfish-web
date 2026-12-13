// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeRenderCommandResources} from './native-render-command-trace.mjs';
const ids=[1,2,3,4,9,10,11],xs=[18,87,144,217,290,363,436];
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeHeldDrawRandom(101,101),4,c.mask&32?[3,13,c.pet]:[],4);
 m.revealBlip();m.money=100000;m.nativeEconomy.label='100000';
 // Create actual model entities using the existing construction paths.
 const put=(f,x,y,size)=>{Object.assign(f,{x,y,vx:1,prevVX:1,frame:0,turn:0,eat:0,growth:0,hunger:700,hungerFade:0});if(size!==undefined)f.size=size;return f;};
 put(m.breeders[0],200,200);
 m.fish=[];
 if(c.mask&2)m.fish.push(put(m.spawnOrdinaryGuppy(110,200),110,200,0));
 if(c.mask&4)m.fish.push(put(m.spawnOrdinaryGuppy(150,200),150,200,4));
 if(c.mask&8){assert.ok(m.buyOscar());put(m.oscars[0],250,200);}
 if(c.mask&16){assert.ok(m.buyUltra());put(m.ultras[0],300,200);}
 if(c.mask&1)m.food=[new Food(80,220,0,10,0)];
 if(c.mask&64){m.spawnNativeInvader('gus',350,220);m.aliens[0].spawn=0;}
 if(c.mask&32){
  for(const [pet,x] of [[m.prego,50],[m.blip,120],[m.amp??m.gash,210]])Object.assign(pet,{x,y:310,frame:0,turn:0,vx:1,prev:1});
 }
 if(c.mask&128)m.coins=[m.createBoardCoin(400,240,'silver'),m.createBoardCoin(450,240,'gold')];
 m.message='LAYER FIXTURE';m.messageTicks=100;m.alienTimer=10000;
 m.nativeEconomy.label=String(m.money);
 // Source sorting leaves original shop slots behind all game objects;
 // one freshly attached slot is appended after the sorted overlay.
 const slots=m.nativeMenu;
 assert.deepEqual(slots.map(s=>s.id).sort((a,b)=>a-b),ids);
 slots.sort((a,b)=>a.id-b.id);
 for(const s of slots){s.widgetUpdates=s.id===c.fresh?0:2;s.hatch=0;}
 if(c.fresh!==-1){const i=slots.findIndex(s=>s.id===c.fresh);slots.push(slots.splice(i,1)[0]);}
 const res=makeRenderCommandResources();let commands=[];
 const host=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(q){commands=q;}}});
 if(c.hidden!==-1)host.board.slots.get(c.hidden).mVisible=false;
 host.game.DrawFrame();
 const order=[];
 const add=x=>order.push(x);
 for(const q of commands){
  if(q.kind==='qa-text'){
   if(q.text===m.nativeEconomy.label&&q.x>500)add(124);
   if(q.text==='LAYER FIXTURE'&&!order.includes(89))add(89);
   continue;
  }
  if(q.kind!=='image')continue;
  const art=q.image.mFilePath,x=q.dest.mX,y=q.dest.mY;
  if(art==='IMAGE_AQUARIUM5')add(0);
  if(['IMAGE_BLANK','IMAGE_OPTIONSBUTTON','IMAGE_OPTIONSBUTTOND'].includes(art)&&x===525)add(123);
  if(art==='IMAGE_MENUBUTTONREFLECTION'){const i=xs.indexOf(x);assert.ok(i>=0);add(100+ids[i]);}
  if(art==='IMAGE_FOOD'&&y===216)add(1);
  if(art==='IMAGE_SMALLSWIM'&&y===200)add(x===110?2:x===150?6:3);
  if(art==='IMAGE_ULTRA'&&x===300&&y===200)add(4);
  if(art==='IMAGE_BREEDER'&&x===200&&y===200)add(5);
  if(art==='IMAGE_GUS'&&x===350&&y===220)add(7);
  if(art==='IMAGE_PREGO'&&y===310)add(8);
  if(art==='IMAGE_BLIP'&&y===310)add(9);
  if(art==='IMAGE_AMP'&&y===310)add(10);
  if(art==='IMAGE_GASH'&&y===310)add(11);
  if(art==='IMAGE_MONEY'&&y===240)add(x===400?12:13);
  if(art==='IMAGE_BUBBLES'&&!order.includes(90))add(90);
 }
 host.close();console.log(JSON.stringify({case:id,order}));
}
