// SPDX-License-Identifier: AGPL-3.0-only
// Replays a structurally audited v2 Food observation packet against the
// compiled Web Food class. This is conditional state replay, NOT a
// constructor-initialization oracle or a native trace generator.
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const hash=b=>createHash('sha256').update(b).digest('hex');
const keys=['x','y','ix','iy','vx','vy','delay','frameDelay','animation','fade','foodType','rising','riseFinished','pickedUp'];
const floats=new Set(['x','y','vx','vy']);
const same=(k,a,b)=>floats.has(k)?Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-9:a===b;
function differences(a,b){return keys.filter(k=>!same(k,a[k],b[k])).map(k=>({field:k,observed:a[k],web:b[k]}));}
const modeOK=n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647;
const validSample=s=>s&&keys.every(k=>Number.isFinite(s[k]))&&
 [0,1,2].includes(s.foodType)&&s.exotic===0&&s.pickedUp===0&&
 [0,1].includes(s.rising)&&[0,1].includes(s.riseFinished)&&(!s.riseFinished||!!s.rising)&&
 [3,4].includes(s.frameDelay)&&Number.isInteger(s.animation)&&s.animation>=0&&s.animation<s.frameDelay*10&&
 Number.isInteger(s.delay)&&s.delay>=0&&Number.isInteger(s.fade)&&s.fade>=0&&s.fade<=15&&
 Math.abs(s.vx)<=3&&s.vy>=-2&&s.vy<=0&&Number.isInteger(s.vy*2)&&
 Math.abs(s.x)<=1e9&&Math.abs(s.y)<=1e9;
function restoreFood(Food,s,mode){
 assert.ok(validSample(s)&&modeOK(mode),'unsupported Food state');
 const f=new Food(s.x,s.y,s.delay,s.frameDelay,s.foodType);
 f.age=s.animation;f.fade=s.fade;f.vx=s.vx;f.nativeLaunch={mode,vy:s.vy};
 // These are the actual Web runtime fields for the rise-origin and latch.
 // They are supplied only by this QA adapter, not by production gameplay.
 f.bounced=!!s.rising;f.bounceRise=!!s.rising&&!s.riseFinished;
 return f;
}
function observe(f){
 return {x:f.x,y:f.y,ix:Math.trunc(f.x),iy:Math.trunc(f.y),vx:f.vx,vy:f.nativeLaunch.vy,
  delay:f.delay,frameDelay:f.frameDelay,animation:f.age%(f.frameDelay*10),fade:f.fade,
  foodType:f.type,rising:+f.bounced,riseFinished:+(f.bounced&&!f.bounceRise),pickedUp:+f.pickedUp};
}
function completion(f,before){return f.removed?'remove':before.fade?'fade-return':'published';}
function resultDiff(t,f,before){
 const fields=differences(t.after,observe(f)),kind=completion(f,before);
 if(t.completion!==kind)fields.push({field:'completion',observed:t.completion,web:kind});
 return fields;
}
export async function replay(packet,root){
 const {Food}=await import(pathToFileURL(join(root,'dist/gameplay/Tank1Model.js')).href);
 assert.ok(['native','fixture'].includes(packet.source)&&packet.status==='passed-food-observation-audit');
 assert.ok(Array.isArray(packet.transitions)&&packet.transitions.length===packet.beforeUpdates);
 assert.ok(Array.isArray(packet.unpairedFoodDeliveries)&&Number.isSafeInteger(packet.widgetDeliveries));
 assert.equal(packet.widgetDeliveries,packet.beforeUpdates+packet.unpairedFoodDeliveries.length);
 assert.equal(packet.deliveryCoverageComplete,packet.unpairedFoodDeliveries.length===0);
 const byGen=new Map(packet.lifecycles.map(l=>[l.generation,l]));
 assert.equal(byGen.size,packet.lifecycles.length);
 const continuous=new Map(),results=[],skips=[],first={local:null,continuous:null};
 const firstGapByGeneration=new Map();
 for(const gap of packet.unpairedFoodDeliveries){
  assert.ok(byGen.has(gap.generation));
  const old=firstGapByGeneration.get(gap.generation);
  if(!old||gap.seq<old.seq)firstGapByGeneration.set(gap.generation,gap);
 }
 const totals={local:{matched:0,different:0,skipped:0},continuous:{matched:0,different:0,skipped:0}};
 const reportResult=(t,domain,fields,reason=null)=>{
  const status=reason?'skipped':fields.length?'different':'matched';
  totals[domain][status]++;
  const r={generation:t.generation,step:t.step,beforeSeq:t.beforeSeq,afterSeq:t.afterSeq,domain,status,
   ...(reason?{reason}:{differences:fields})};
  if(status==='different'&&!first[domain])first[domain]=r;
  if(reason)skips.push(r);
  results.push(r);
 };
 // Only a stable observed value across all actual reads can initialize a
 // continuous instance. A fixed value is a conditional replay assumption,
 // never a claim about what the native constructor originally stored.
 for(const l of packet.lifecycles){
  const mode=l.constantObservedMode;
  if(packet.foodTrace===2&&modeOK(mode)&&validSample(l.configured))
   continuous.set(l.generation,restoreFood(Food,l.configured,mode));
 }
 for(const t of packet.transitions){
  const l=byGen.get(t.generation);assert.ok(l,'unknown generation');
  const values=t.reads.map(r=>r.mode);
  assert.ok(values.every(modeOK),'invalid observed mode');
  const unique=new Set(values);
  // Fade updates evaluate no launch condition. Mode is immaterial then;
  // use a lifetime observation if available, otherwise leave incomplete.
  const mode=values.length===0?l.constantObservedMode:unique.size===1?values[0]:null;
  let reason=null;
  if(packet.foodTrace!==2)reason='v1-branch-coverage-incomplete';
  else if(unique.size>1)reason='inconsistent-reads-within-update';
  else if(!modeOK(mode))reason='no-fixed-observed-mode';
  else if(!validSample(t.before)||!validSample(t.after))reason='unsupported-ordinary-state';
  else if(!values.length&&t.before.fade===0)reason='no-motion-branch-observation';
  if(reason)reportResult(t,'local',[],reason);
  else{
   const f=restoreFood(Food,t.before,mode);
   // Compare the input projection as well: an integer position that the
   // Web class cannot represent must not vanish when reconstructing it.
   const pre=differences(t.before,observe(f)).map(x=>({...x,field:'before.'+x.field}));
   f.tick();
   reportResult(t,'local',[...pre,...resultDiff(t,f,t.before)]);
  }
  const f=continuous.get(t.generation),gap=firstGapByGeneration.get(t.generation);
  const coverageGap=gap&&gap.seq<t.beforeSeq;
  if(!f||reason||f.removed||coverageGap){
   reportResult(t,'continuous',[],reason??(coverageGap?'earlier-unpaired-widget-delivery':!f?'lifetime-mode-not-constant-or-unrepresentable':'web-already-removed'));
   continuous.delete(t.generation);
  }else{
   const pre=differences(t.before,observe(f)).map(x=>({...x,field:'before.'+x.field}));
   const before=observe(f);
   f.tick();
   reportResult(t,'continuous',[...pre,...resultDiff(t,f,before)]);
  }
 }
 const different=totals.local.different+totals.continuous.different;
 const skipped=totals.local.skipped+totals.continuous.skipped;
 const status=different?'different':skipped||!packet.transitions.length||!packet.deliveryCoverageComplete?'incomplete':'matched-scoped';
 return {status,source:packet.source,foodTrace:packet.foodTrace,case:packet.case,traceSha256:packet.traceSha256,
  transitionCount:packet.transitions.length,externalRemovalCount:packet.externalRemovals.length,
  widgetDeliveries:packet.widgetDeliveries,deliveryCoverageComplete:packet.deliveryCoverageComplete,
  unpairedFoodDeliveries:packet.unpairedFoodDeliveries,
  firstCoverageGap:packet.unpairedFoodDeliveries[0]??null,
  totals,firstDifference:first,skipped:skips,results,comparedFields:keys,
  floatAbsoluteTolerance:1e-9,webModules:Object.fromEntries(['Tank1Model','FoodMotion'].map(n=>[n,hash(readFileSync(join(root,'dist/gameplay',n+'.js')))])),
  scope:'Actual Web Food.tick, ordinary explicit modes only. Local replay resets to observed state; continuous replay starts from configured state. External removals, RNG, full Board scheduling and original initialization are not simulated.'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,root,expected]=process.argv.slice(2);assert.ok(input&&root&&/^[0-9a-f]{64}$/.test(expected??''),'Usage: node replay-food-observations.mjs PACKET BUILT_WEB PACKET_SHA256');
 const raw=readFileSync(input);assert.equal(hash(raw),expected,'observation packet changed');
 console.log(JSON.stringify(await replay(JSON.parse(raw),resolve(root))));
}
