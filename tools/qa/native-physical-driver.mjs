// SPDX-License-Identifier: AGPL-3.0-only
// QA only: real synthetic PointerEvents -> AppBase.BindInput -> WidgetManager
// -> Board/ShopButton -> ordinary model receiver. No production policy installed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';
import {Widget,ResourceManager,Font,Image} from 'poplib-web';
import {Board} from '../../dist/gameplay/Board.js';
import {ClassicGame} from '../../dist/ClassicGame.js';

const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const slots={buyBreeder:1,buyFoodQuality:2,buyFoodQuantity:3,buyOscar:4,buyUltra:9,buyWeapon:10,buyEgg:11};
export function makeResources(){
 const res=new ResourceManager(null),font=new Font();
 font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 for(const name of ['BLANK','OPTIONSBUTTON','OPTIONSBUTTOND','MENUBTNU','MENUBTNO','MENUBTND2','DIALOGBUTTON','DIALOG'])
  res.loaded.set('Image:IMAGE_'+name,new Image(name==='DIALOGBUTTON'?330:100,40));
 for(const name of ['TINYBOLD','JUNGLEFEVER12OUTLINE','JUNGLEFEVER15OUTLINE','JUNGLEFEVER17OUTLINE','JUNGLEFEVER10OUTLINE'])
  res.loaded.set('Font:FONT_'+name,font);
 return res;
}
export function makePhysicalHost(m,{resources,renderer}={}){
 const events=[],res=resources??makeResources();
 const game=new ClassicGame(renderer??{width:640,height:480,render(){throw Error('QA does not render');}},res);
 const board=new Board(res,e=>events.push(e),()=>game.showTankMenu(),undefined,m.level,m.selectedPets,m.tank,0,false,[],3,undefined,'adventure',m);
 game.board=board;game.setScreen(board);
 const wm=game.mWidgetManager,handlers=new Map();let captured=null;
 const canvas={style:{},getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),
  setPointerCapture:id=>{captured=id;},hasPointerCapture:id=>captured===id,
  releasePointerCapture:id=>{if(captured===id)captured=null;},
  addEventListener:(k,f)=>handlers.set(k,f),removeEventListener:k=>handlers.delete(k)};
 game.BindInput(canvas);
 const send=(type,x,y,buttons=0,button=0)=>{
  const handler=handlers.get(type);assert.ok(handler,type);
  handler({pointerId:1,pointerType:'mouse',clientX:x,clientY:y,buttons,button});
  if(type==='pointerup'||type==='pointercancel'||type==='lostpointercapture')captured=null;
 };
 const click=(x,y)=>{send('pointermove',x,y);send('pointerdown',x,y,1);send('pointerup',x,y,0);};
 const tick=()=>game.UpdateFrame();
 return {game,board,wm,events,send,click,tick,close:()=>game.Shutdown()};
}
// Read-only probes, installed only in QA. The original callback is always
// invoked exactly once; return values are not synthesized from sound/health.
export function makeActionDriver({model:m,physical=false,tracePath=null,onAction,retainTrace=true}){
 assert.ok(m.nativeModalEnabled);
 const host=physical?makePhysicalHost(m):null;
 let current=null,pending=null,sequence=0,rows=[];
 const tally={actions:0,frames:0,physicalClicks:0,events:0,seedDraws:0,globalDraws:0,receivers:{},attempts:{},accepted:{},intercepted:{}};
 const rolling=createHash('sha256');
 const ids=new WeakMap();let nextId=1;
 const entity=o=>o===m?'Board':o?o.constructor.name+'#'+(ids.has(o)?ids.get(o):(ids.set(o,nextId),nextId++)):null;
 const food=f=>[f.x,f.y,f.delay,f.type];
 const pos=()=>[tally.seedDraws,tally.globalDraws,m.random.native.seed.index,m.random.native.global.index];
 const compact=()=>({money:m.money,pending:m.pendingMoney,delay:m.feedDelay,food:m.food.map(food),stock:[m.fish.length,m.breeders.length,m.oscars.length,m.ultras.length],upgrades:[m.foodType,m.foodLimit,m.weaponLevel,m.eggPieces],coins:m.coins.length,aliens:m.aliens.map(a=>[a.constructor.name,a.x,a.y,a.health,a.hitFlash]),missiles:m.missiles.length,lastLaser:[m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],rng:pos()});
 const originals=[];
 const wrap=(obj,key,fn)=>{const original=obj[key];assert.equal(typeof original,'function',key);obj[key]=function(...args){return fn(original.bind(this),args);};originals.push(()=>{obj[key]=original;});};
 const streams=m.random.native;
 streams.seed.trace=r=>{tally.seedDraws++;if(current)current.draws.push(['seed',r.site,r.before,r.after,r.raw]);};
 streams.global.trace=r=>{tally.globalDraws++;if(current)current.draws.push(['global',r.site,r.before,r.after,r.raw]);};
 wrap(m,'emit',(orig,args)=>{if(current)current.events.push(args[0]);tally.events++;return orig(...args);});
 wrap(m,'nativeInputDrop',(orig,args)=>{
  const n=m.food.length,result=orig(...args);
  if(current)current.drops.push({args:args.slice(0,3),accepted:result,food:result?food(m.food[n]):null});
  return result;
 });
 wrap(m,'nativeInputWorld',(orig,args)=>{
  const world=orig(...args);
  if(!current)return world;
  // Instrument the actual return values of the existing target callbacks.
  for(const key of ['ordinary','bilaterus','missiles']){
   const list=world[key];world[key]=()=>list().map(t=>({...t,shot:(x,y)=>{
    const r=t.shot(x,y);current?.shots.push([key,t.ix,t.iy,x,y,r.accepted,r.stop]);return r;
   }}));
  }
  const laser=world.laser;world.laser=(x,y,hit)=>{current?.lasers.push([x,y,hit]);return laser(x,y,hit);};
  const buyFood=world.buyFood;world.buyFood=(buzzer)=>{const r=buyFood(buzzer);current?.foodBuys.push([buzzer,r]);return r;};
  return world;
 });
 for(const name of Object.keys(slots))wrap(m,name,(orig,args)=>{const r=orig(...args);current?.purchases.push([name,r]);return r;});
 wrap(m,'collectPointerCoin',(orig,args)=>{const c=args[0],before=c.collected,r=orig(...args);if(current)current.pickups.push([c.kind,!before&&c.collected]);return r;});
 wrap(m,'nativeClickAmp',(orig,args)=>{const a=args[0],before=[a.chargeTicks,a.clicks],r=orig(...args);if(current)current.amp.push([before,[a.chargeTicks,a.clicks],r]);return r;});
 // Record actual dispatch from the selected receiver, not an inferred
 // coordinate-only label. Capture is created lazily by the model.
 const mp=m.capturePointer(),mh=mp.h;
 for(const name of ['down','up','drag'])wrap(mh,name,(orig,args)=>{
  if(current)current.receivers.push([name,entity(args[0]),...args.slice(1)]);
  return orig(...args);
 });
 if(host){
  const h=host.wm.mNativeCapture.h;
  for(const name of ['down','up','drag'])wrap(h,name,(orig,args)=>{
   if(current)current.outer.push([name,args[0]===host.board?'Board':args[0].mId===undefined?args[0].constructor.name:'Button#'+args[0].mId,...args.slice(1)]);
   return orig(...args);
  });
 }
 const record=(intent,args,execute,accept)=>{
  assert.equal(current,null);
  const r=current={seq:sequence++,tick:m.tickCount,intent,args,before:compact(),draws:[],events:[],drops:[],shots:[],lasers:[],foodBuys:[],purchases:[],pickups:[],amp:[],receivers:[],outer:[]};
  try{const ret=execute();r.accepted=accept?accept(r,ret):ret??null;}finally{current=null;}
  r.after=compact();r.hold=m.hold?{feed:!!m.hold.feed,laser:!!m.hold.laser,x:m.hold.x,y:m.hold.y}:null;
  r.capture=[mp.actual,mp.buttons,mp.captured?entity(mp.captured):null];
  if(host)r.hostCapture=[host.wm.mNativeCapture.actual,host.wm.mNativeCapture.buttons,host.wm.mNativeCapture.captured===host.board?'Board':host.wm.mNativeCapture.captured?.mId??null];
  tally.actions++;tally.attempts[intent]=(tally.attempts[intent]??0)+1;
  if(r.accepted===true)tally.accepted[intent]=(tally.accepted[intent]??0)+1;
  const receiver=r.receivers.find(x=>x[0]==='down')?.[1]?.split('#')[0]??r.outer.find(x=>x[0]==='down')?.[1]??'direct';
  tally.receivers[receiver]=(tally.receivers[receiver]??0)+1;
  if((intent==='dropFood'||intent==='shoot')&&r.accepted===false&&receiver!=='Board'&&receiver!=='direct')
   tally.intercepted[intent+':'+receiver]=(tally.intercepted[intent+':'+receiver]??0)+1;
  // Semantic comparison omits UI/capture-only metadata and BUTTONCLICK.
  // All mapped gameplay effects, coordinates, RNG counts and draw sites
  // remain in the projection. This is not a full snapshot on every action.
  const {outer,receivers,hold,capture,hostCapture,...semantic}=r;
  semantic.events=semantic.events.filter(e=>e.kind!=='sound'||e.name!=='BUTTONCLICK');
  r.semanticHash=sha(semantic);
  rolling.update(r.semanticHash+'\n');
  if(retainTrace)rows.push(JSON.stringify(r));
  onAction?.(r);
  return r.accepted;
 };
 const click=(x,y)=>{tally.physicalClicks++;host.click(x,y);};
 const acceptedDrop=r=>r.drops.some(d=>d.accepted);
 const acceptedShot=r=>r.shots.some(s=>s[5]);
 const act={
  drainEvents:()=>host?host.events.splice(0):m.drainEvents(),
  dropFood:(x,y)=>record('dropFood',[x,y],()=>physical?click(x,y):m.dropFood(x,y),(r,ret)=>physical?acceptedDrop(r):ret),
  shoot:(x,y)=>record('shoot',[x,y],()=>physical?click(x,y):m.shoot(x,y),(r,ret)=>physical?acceptedShot(r):ret),
  pointerDown:(x,y)=>{assert.equal(pending,null);pending=[x,y];},
  pointerUp:()=>{assert.ok(pending);const [x,y]=pending;pending=null;return record('collect',[x,y],()=>physical?click(x,y):(m.pointerDown(x,y),m.pointerUp()),r=>r.pickups.some(a=>a[1]));},
  tick:()=>{assert.equal(pending,null);if(physical)host.tick();else m.tick();tally.frames++;},
  finish(outcome){
   if(host)host.close();
   streams.seed.trace=undefined;streams.global.trace=undefined;
   for(const undo of originals.reverse())undo();
   const report={outcome,tally,semanticTraceHash:rolling.digest('hex'),finalHash:sha({state:compact(),tick:m.tickCount,won:m.won,paused:m.paused,rng:m.random.snapshotState()}),first:rows.length?JSON.parse(rows[0]):null};
   if(tracePath){writeFileSync(tracePath+'.jsonl.gz',gzipSync(rows.join('\n')+(rows.length?'\n':''),{level:5}));writeFileSync(tracePath+'.summary.json',JSON.stringify(report,null,2));}
   rows=[];return report;
  }
 };
 for(const [name,id] of Object.entries(slots))act[name]=()=>record(name,[],()=>{
   if(!physical)return m[name]();
   const slot=host.board.slots.get(id);
   // Unlocked slot must be present in the actual Board; never create it
   // or invoke ButtonPress directly in the physical player.
   assert.ok(slot,'Missing live slot '+id);
   click(slot.mX+Math.trunc(slot.mWidth/2),slot.mY+Math.trunc(slot.mHeight/2));
  },(r,ret)=>physical?r.purchases.some(([key,ok])=>key===name&&ok):ret);
 for(const [name,title] of [['acceptWarning','WARNING!'],['acceptLoan','OUT OF MONEY!'],['acceptRescue','YOUR LAST FISH HAS DIED!']])
  act[name]=()=>record(name,[],()=>{
   if(!physical)return m[name]();
   host.game.notice(title,'QA acknowledgement',()=>m[name](),'Continue');
   click(320,330);
  });
 return act;
}
