// SPDX-License-Identifier: AGPL-3.0-only
// Normal-start full levels via real synthetic browser input. New held
// policy is intentionally separate from the historical single-click run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync,readFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost,slots} from './native-physical-driver.mjs';

const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const names={m:'pointermove',d:'pointerdown',u:'pointerup',c:'pointercancel'};
export function makeHeldTraceHost(m,{record=true}={}){
 const host=makePhysicalHost(m),mp=m.capturePointer(),commands=[],checkpoints=[],events=[];
 const tally={frames:0,activeFrames:0,pausedFrames:0,inputs:0,downs:0,ups:0,moves:0,cancels:0,heldFrames:0,immediateFood:0,repeatedFood:0,immediateLaser:0,repeatedLaser:0,immediateHits:0,repeatedHits:0,seedDraws:0,globalDraws:0,buys:{},sound:{}};
 const rngHash=createHash('sha256'),eventHash=createHash('sha256');
 const r=m.random.native;
 r.seed.trace=d=>{tally.seedDraws++;rngHash.update('s|'+d.site+'|'+d.before+'|'+d.after+'|'+d.raw+'\n');};
 r.global.trace=d=>{tally.globalDraws++;rngHash.update('g|'+d.site+'|'+d.before+'|'+d.after+'|'+d.raw+'\n');};
 let phase='input',result={food:0,hits:0,laser:0,buys:{}},closed=false;
 const wrap=(obj,key,f)=>{const orig=obj[key].bind(obj);obj[key]=(...args)=>f(orig,args);};
 wrap(m,'emit',(orig,args)=>{const e=args[0];eventHash.update(JSON.stringify([tally.frames,m.tickCount,e])+'\n');if(e.kind==='sound')tally.sound[e.name]=(tally.sound[e.name]??0)+1;return orig(...args);});
 wrap(m,'nativeInputDrop',(orig,args)=>{
  const ok=orig(...args);if(ok){result.food++;tally[phase==='frame'?'repeatedFood':'immediateFood']++;}return ok;
 });
 wrap(m,'nativeInputWorld',(orig,args)=>{
  const world=orig(...args);
  for(const key of ['ordinary','bilaterus','missiles']){
   const list=world[key];world[key]=()=>list().map(t=>({...t,shot:(x,y)=>{
    const v=t.shot(x,y);if(v.accepted){result.hits++;tally[phase==='frame'?'repeatedHits':'immediateHits']++;}return v;
   }}));
  }
  const laser=world.laser;world.laser=(...args)=>{result.laser++;tally[phase==='frame'?'repeatedLaser':'immediateLaser']++;return laser(...args);};
  return world;
 });
 for(const key of Object.keys(slots))wrap(m,key,(orig,args)=>{
  const v=orig(...args);result.buys[key]=v;
  if(v)tally.buys[key]=(tally.buys[key]??0)+1;return v;
 });
 function input(op,x,y,buttons){
  phase='input';result={food:0,hits:0,laser:0,buys:{}};
  if(record)commands.push([op,x,y,buttons]);
  tally.inputs++;tally[{d:'downs',u:'ups',m:'moves',c:'cancels'}[op]]++;
  host.send(names[op],x,y,buttons);
  return result;
 }
 function tick(){
  phase='frame';result={food:0,hits:0,laser:0,buys:{}};
  const before=m.tickCount,paused=m.paused;
  if(record){const last=commands.at(-1);if(last?.[0]==='t')last[1]++;else commands.push(['t',1]);}
  if(host.wm.mNativeCapture.actual&1)tally.heldFrames++;
  host.tick();tally.frames++;tally.activeFrames+=m.tickCount-before;tally.pausedFrames+=+paused;
  if(tally.frames%600===0&&!m.won&&m.livestock.length)checkpoints.push([tally.frames,m.tickCount,hash(captureRun(m))]);
  phase='input';return result;
 }
 function drainEvents(){return host.events.splice(0);}
 function finish(){
  assert.ok(!closed);closed=true;
  const report={tally,checkpoints,rngHash:rngHash.digest('hex'),eventHash:eventHash.digest('hex'),
   final:{tick:m.tickCount,paused:m.paused,won:m.won,money:m.money,pending:m.pendingMoney,eggs:m.eggPieces,weapon:m.weaponLevel,
    livestock:m.livestock.map(f=>[f.constructor.name,f.x,f.y,f.hunger,f.size,f.timesFed]),food:m.food.map(f=>[f.x,f.y,f.delay,f.frameDelay]),rng:hash(m.random.snapshotState()),activeHash:!m.won&&m.livestock.length?hash(captureRun(m)):null}};
  r.seed.trace=undefined;r.global.trace=undefined;host.close();return report;
 }
 return {...host,input,tick,drainEvents,commands,tally,finish};
}
export function makeHeldLevelDriver({model:m,spec,seed,order,feedingPolicy,tracePath}){
 const h=makeHeldTraceHost(m),buttons=()=>h.wm.mNativeCapture.actual;
 let held=null,last=[0,0],start=0,pending=null,pausedOnce=false;
 const send=(op,x,y,b)=>{last=[x,y];return h.input(op,x,y,b);};
 const release=()=>{if(buttons()&1)send('u',...last,0);held=null;};
 const click=(x,y)=>{release();send('m',x,y,0);const v=send('d',x,y,1);send('u',x,y,0);return v;};
 const aim=(kind,x,y)=>{
  if(kind==='laser'&&m.weaponLevel<12)return click(x,y);
  if(held!==kind||!(buttons()&1)||m.tickCount-start>=32||!m.hold?.[kind]){
   release();send('m',x,y,0);const v=send('d',x,y,1);held=kind;start=m.tickCount;return v;
  }
  return send('m',x,y,1);
 };
 const act={
  drainEvents:h.drainEvents,
  dropFood:(x,y)=>aim('feed',x,y).food>0,
  shoot:(x,y)=>aim('laser',x,y).hits>0,
  pointerDown:(x,y)=>{assert.equal(pending,null);pending=[x,y];},
  pointerUp:()=>{assert.ok(pending);click(...pending);pending=null;},
  tick(){
   // No hidden press to replace missed held actions. Release at 32
   // active ticks or when source itself clears the corresponding latch.
   if(held&&(m.tickCount-start>=32||!m.hold?.[held]))release();
   // One ordinary actual UI pause/resume in each sufficiently long run.
   if(!pausedOnce&&m.tickCount>=1000&&!m.paused&&!m.won){
    release();click(575,15);assert.ok(m.paused&&h.game.modal);
    for(let i=0;i<8;i++)h.tick();
    click(320,220);assert.ok(!m.paused&&!h.game.modal);pausedOnce=true;
   }
   h.tick();
  },
  finish(outcome){
   release();
   const report=h.finish();
   const data={schema:1,spec,seed,order,feedingPolicy,outcome,policy:{holdMax:32,weaponGoal:12,pauseAt:1000,pauseFrames:8},commands:h.commands,report};
   writeFileSync(tracePath,gzipSync(JSON.stringify(data),{level:5}));
   return report;
  }
 };
 for(const [name,id] of Object.entries(slots))act[name]=()=>{
  const s=h.board.slots.get(id);assert.ok(s,'Missing live slot '+id);return !!click(s.mX+Math.trunc(s.mWidth/2),s.mY+Math.trunc(s.mHeight/2)).buys[name];
 };
 // Ordinary scoped levels have no warning/loan/rescue path in the
 // inherited matrix. Do not silently mutate state if one appears.
 for(const key of ['acceptWarning','acceptLoan','acceptRescue'])act[key]=()=>{throw Error('Unexpected special dialog '+key);};
 return act;
}
export function readHeldTrace(path){return JSON.parse(gunzipSync(readFileSync(path)));}
