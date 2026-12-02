// SPDX-License-Identifier: AGPL-3.0-only
// Run the original Tank4-3 test with an observational preloader.
// The original player, gate, seed, assertions and exit status remain intact.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
export function ampCoverageObserver(){
 const gates={ready:0,noAlien:0,fish12:0,breeders5:0,food2:0,oscars2:0,ultra1:0,all:0,allExceptFish:0,maxFishWhenOthers:0,firstReady:null,firstAllExceptFish:null};
 const activations=[],clicks=[];
 let final=null;
 return {
  observe(m,count=true){
   if(!m.amp||m.tank!==4||m.level!==3)return;
   if(count){
   const checks={ready:!!m.amp.ready,noAlien:!m.alien,fish12:m.fish.length>=12,breeders5:m.breeders.length>=5,food2:m.foodType===2,oscars2:m.oscars.length>=2,ultra1:m.ultras.length>=1};
   for(const [k,ok] of Object.entries(checks))if(ok)gates[k]++;
   if(checks.ready&&gates.firstReady===null)gates.firstReady=m.tickCount;
   if(Object.entries(checks).every(([k,v])=>k==='fish12'||v)){
    gates.allExceptFish++;
    gates.maxFishWhenOthers=Math.max(gates.maxFishWhenOthers,m.fish.length);
    if(gates.firstAllExceptFish===null)gates.firstAllExceptFish=m.tickCount;
   }
   if(Object.values(checks).every(Boolean))gates.all++;
   }
   final={tick:m.tickCount,won:m.won,money:m.money,eggs:m.eggPieces,fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,chargeInterval:m.amp.chargeInterval,chargeTicks:m.amp.chargeTicks,eggUnlocked:m.eggUnlocked};
  },
  pointer(m,x,y,invoke,source){
   if(!m.amp||m.tank!==4||m.level!==3)return invoke();
   const p=m.amp,old={interval:p.chargeInterval,clicks:p.clicks,fish:m.fish.filter(f=>!f.dead).length};
   const overlap=m.coins.filter(c=>c.hit(x,y)).map(c=>c.kind);
   const result=invoke();
   if(p.clicks!==old.clicks||p.chargeInterval!==old.interval){
    const row={tick:m.tickCount,x,y,source,overlap,before:old,after:{interval:p.chargeInterval,clicks:p.clicks,fish:m.fish.filter(f=>!f.dead).length}};
    clicks.push(row);
    if(row.after.interval!==row.before.interval)activations.push(row);
   }
   return result;
  },
  result(){return {gates,activations,clicks,final};}
 };
}
const self=fileURLToPath(import.meta.url);
if(process.env.WINFISH_AMP_PRELOAD==='1'){
 const dir=process.cwd(),{Tank1Model}=await import(pathToFileURL(resolve(dir,'dist/index.js')).href);
 const observer=ampCoverageObserver(),proto=Tank1Model.prototype,tick=proto.tick,pointerDown=proto.pointerDown;
 // Initial observation once per model; after each tick observes the
 // next loop boundary, excluding the final won state from gate counts.
 const seen=new WeakSet();
 const init=m=>{if(!seen.has(m)){seen.add(m);observer.observe(m);}};
 proto.tick=function(...args){init(this);const result=tick.apply(this,args);observer.observe(this,!this.won);return result;};
 proto.pointerDown=function(x,y,...args){
  init(this);
  // Capture the original caller location, not inferred intent. Stack
  // creation is limited to ready-Amp clicks.
  const source=this.amp?.ready?new Error().stack?.split('\n').find(l=>l.includes('tank4-final.test.mjs'))?.trim().replaceAll(dir+'/','')??'unknown':'not-ready';
  return observer.pointer(this,x,y,()=>pointerDown.call(this,x,y,...args),source);
 };
 process.on('exit',()=>{const data=observer.result();if(data.final)writeFileSync(process.env.WINFISH_AMP_TRACE,JSON.stringify(data));});
}else if(process.argv[1]&&resolve(process.argv[1])===self){
 const dirs=process.argv.slice(2);
 if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const scratch=mkdtempSync(join(tmpdir(),'winfish-amp-trace-'));
 try{
  const runs=[];
  for(const directory of dirs){
   const trace=join(scratch,'trace.json');rmSync(trace,{force:true});
   const run=spawnSync(process.execPath,['--import',self,'--test','--test-name-pattern=Tank 4-3 normal-action','tests/tank4-final.test.mjs'],{
    cwd:resolve(directory),encoding:'utf8',maxBuffer:16*1024*1024,env:{...process.env,WINFISH_AMP_PRELOAD:'1',WINFISH_AMP_TRACE:trace}
   });
   if(run.error)throw run.error;
   runs.push({directory:resolve(directory),exitCode:run.status,testOutput:run.stdout,...JSON.parse(readFileSync(trace,'utf8'))});
  }
  console.log(JSON.stringify({schema:1,runs},null,2));
 }finally{rmSync(scratch,{recursive:true,force:true});}
}
