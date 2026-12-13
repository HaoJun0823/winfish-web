// SPDX-License-Identifier: AGPL-3.0-only
// Controlled final-layer host test; explicitly seed the pet meal
// counter and position, then use actual Board Update/Draw and input.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const [root,out]=process.argv.slice(2);
if(!root||!out)throw Error('Usage: node native-feeding-pet-reward-draw-audit.mjs <built-repo> <new-output>');
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const {Tank1Model,Food,captureRun,restoreRun}=await load('dist/index.js');
const r=await load('dist/gameplay/NativeRandom.js');
const {makePhysicalHost}=await load('tools/qa/native-physical-driver.mjs');
const {makeRenderCommandResources,makeCommandTrace}=await load('tools/qa/native-render-command-trace.mjs');
mkdirSync(out);
const hash=s=>createHash('sha256').update(typeof s==='string'?s:JSON.stringify(s)).digest('hex');
const all=Array.from({length:24},(_,i)=>i);
const cases=[];
for(const layer of ['HeldDraw','DynamicDraw','CrownOrder'])for(const [tier,meal,value] of [[1,3,40],[2,15,200],[3,45,500],[4,135,2000]]){
 const make=()=>{
  const m=new Tank1Model(r[`makeNative${layer}Random`](17,101),4,[20],4,0,false,all,4);
  m.alienTimer=100000;
  Object.assign(m.breeders[0],{x:480,y:210,hunger:900,vx:0,vy:0,specialTimer:0});
  const p=m.brinkley;Object.assign(p,{x:200,y:200,vx:0,vy:0,chew:0,fed:meal-1});
  Object.assign(p.nativeMotion,{xd:200,yd:200,state:0,specialTimer:0});
  m.food=[new Food(220,220,0,3)];
  return m;
 };
 const direct=make(),physical=make(),trace=makeCommandTrace();
 const host=makePhysicalHost(physical,{resources:makeRenderCommandResources(),renderer:trace.renderer});
 const rows=[];let restored=null,clickTick=0,earnedTick=0;
 const startMoney=direct.money,initial=captureRun(direct);
 try{
  assert.deepEqual(captureRun(physical),initial);
  for(let tick=1;tick<=400;tick++){
   let action=null;
   if(!clickTick&&direct.coins[0]?.fade===5){
    const c=direct.coins[0];action=[c.displayX+1,c.displayY+1];
    direct.pointerDown(...action);direct.pointerUp(...action);host.click(...action);
    restored.pointerDown(...action);restored.pointerUp(...action);clickTick=tick;
    assert.equal(c.collected,true);assert.equal(c.fade,5);
    assert.equal(direct.pendingMoney,value);
   }
   direct.tick();host.tick();
   const events=direct.drainEvents();
   assert.deepEqual(host.events.splice(0),events);
   const snap=captureRun(direct);assert.deepEqual(captureRun(physical),snap);
   if(tick===1){
    const c=direct.coins[0];
    assert.equal(direct.coins.length,1);assert.equal(c.kind,`bonus-shell${tier}`);
    assert.equal(c.value,value);assert.equal(c.age,1);assert.equal(c.y,182);assert.ok(c.nativeMotion);
    restored=restoreRun(JSON.parse(JSON.stringify(snap)));
   }else{
    restored.tick();assert.deepEqual(restored.drainEvents(),events);
    assert.deepEqual(captureRun(restored),snap);
   }
   if(tick%10===0||tick===1||action){host.game.DrawFrame();assert.deepEqual(captureRun(physical),snap);}
   rows.push({tick,action,money:direct.money,pending:direct.pendingMoney,earned:direct.nativeCoinEarned,
    reward:direct.coins.filter(c=>c.shellTier).map(c=>({kind:c.kind,age:c.age,x:c.x,y:c.y,fade:c.fade,bottomTicks:c.bottomTicks,collected:c.collected,motion:{...c.nativeMotion}})),
    events,snapshot:hash(snap)});
   if(direct.nativeCoinEarned===value&&!earnedTick){
    assert.ok(clickTick);earnedTick=tick;assert.equal(direct.money,startMoney+value);
   }
   if(earnedTick&&tick===earnedTick+5)break;
  }
  assert.ok(clickTick&&earnedTick);assert.equal(direct.nativeCoinEarned,value);
  assert.equal(direct.money,startMoney+value);assert.equal(direct.pendingMoney,0);assert.equal(direct.coins.length,0);
  const file=`${layer}-${tier}.json.gz`,raw=JSON.stringify({layer,tier,meal,value,initial:hash(initial),clickTick,earnedTick,rows})+'\n';
  writeFileSync(join(out,file),gzipSync(raw),{flag:'wx'});
  cases.push({layer,tier,value,clickTick,earnedTick,updates:rows.length,continued:rows.length-1,draws:trace.summary().frames,file,sha256:hash(raw)});
 }finally{host.close();}
}
const report={scope:'Controlled Web reward fixture: actual Board creation, same-frame rise, expiry countdown, real host click, fade cancellation and exactly-once settlement. No native game/GPU claim.',cases,
 pairs:cases.length,pairedUpdates:cases.reduce((n,c)=>n+c.updates,0),
 checkpointContinuationChecks:cases.reduce((n,c)=>n+c.continued,0),
 physicalDraws:cases.reduce((n,c)=>n+c.draws,0),physicalClicks:cases.length,allExact:true};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report,null,2));
