// SPDX-License-Identifier: AGPL-3.0-only
import {spawnSync} from 'node:child_process';
import {openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {levelCases,levelSeeds,groundLevelCases,ultraLevelCases,gekkoLevelCases} from './compare-level-matrix.mjs';
import {breederCases} from './compare-breeder-feeding.mjs';
import {feedingPolicies} from './bonus-adventure-replay.mjs';

const suites={levels:levelCases,breeder:breederCases,ground:groundLevelCases,ultra:ultraLevelCases,gekko:gekkoLevelCases};
const modulePath=new URL('./compare-level-matrix.mjs',import.meta.url).href;
const worker=`const {runLevelMatrix}=await import(${JSON.stringify(modulePath)});
const [directory,spec,seed,feedingPolicy]=JSON.parse(process.argv[1]);
const rows=await runLevelMatrix(directory,[spec],[seed],{feedingPolicy});
console.log(JSON.stringify(rows[0]));`;

export function selectLevelTasks({suite='breeder',cases=[],seeds=levelSeeds,policies}={}){
 if(!Object.hasOwn(suites,suite))throw Error('Unknown suite: '+suite);
 if(!Array.isArray(cases)||new Set(cases).size!==cases.length||cases.some(c=>!suites[suite].some(s=>s.id===c)))throw Error('Unknown or duplicate case');
 if(!Array.isArray(seeds)||!seeds.length||new Set(seeds).size!==seeds.length||seeds.some(s=>!Number.isInteger(s)||s<0||s>0xffffffff))throw Error('Expected distinct uint32 seeds');
 policies??=suite==='breeder'?['legacy','above']:['legacy'];
 if(!Array.isArray(policies)||!policies.length||new Set(policies).size!==policies.length||policies.some(p=>!Object.hasOwn(feedingPolicies,p)))throw Error('Unknown or duplicate feeding policy');
 const selected=suites[suite].filter(s=>!cases.length||cases.includes(s.id));
 return policies.flatMap(feedingPolicy=>selected.flatMap(spec=>seeds.map(seed=>({spec,seed,feedingPolicy}))));
}

export function executeLevelTask(directory,task,timeoutMs){
 const result=spawnSync(process.execPath,['--input-type=module','-e',worker,JSON.stringify([resolve(directory),task.spec,task.seed,task.feedingPolicy])],
  {encoding:'utf8',timeout:timeoutMs,maxBuffer:4*1024*1024});
 if(result.error||result.status!==0)return {status:result.error?.code==='ETIMEDOUT'?'process-timeout':'error',exitCode:result.status,signal:result.signal,error:result.error?.message??(result.stderr?result.stderr.length>6000?result.stderr.slice(0,4000)+'\n...[truncated]...\n'+result.stderr.slice(-2000):result.stderr:'Worker failed')};
 try{
  const row=JSON.parse(result.stdout);
  if(row.case!==task.spec.id||row.seed!==task.seed||!['win','gameover','timeout','paused'].includes(row.outcome))throw Error('Unexpected worker result');
  return {status:'completed',result:row};
 }catch(e){return {status:'error',error:String(e)};}
}

// Exclusive create prevents accidental mixing or overwriting of evidence.
// Each record is newline-terminated and synced before the next case starts.
// A process timeout is not a gameplay timeout; an unmatched start remains
// explicitly incomplete if this parent itself is interrupted.
export function writeLevelJournal({directory,output,suite='breeder',cases=[],seeds=levelSeeds,policies,timeoutMs=120000},execute=executeLevelTask){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>2147483647)throw Error('Invalid per-case process timeout');
 const tasks=selectLevelTasks({suite,cases,seeds,policies});
 const fd=openSync(output,'wx');
 const append=row=>{writeFileSync(fd,JSON.stringify(row)+'\n');fsyncSync(fd);};
 const counts={completed:0,errors:0,processTimeouts:0};
 try{
  append({kind:'header',schema:1,suite,directory:resolve(directory),timeoutMs,tasks:tasks.map(({spec,seed,feedingPolicy})=>({case:spec.id,seed,feedingPolicy}))});
  for(const [index,task] of tasks.entries()){
   const key={index,case:task.spec.id,seed:task.seed,feedingPolicy:task.feedingPolicy};
   append({kind:'start',...key});
   let outcome;
   try{outcome=execute(directory,task,timeoutMs);}catch(e){outcome={status:'error',error:String(e)};}
   if(outcome.status==='completed')counts.completed++;
   else if(outcome.status==='process-timeout')counts.processTimeouts++;
   else counts.errors++;
   append({kind:'result',...key,...outcome});
  }
  const footer={kind:'footer',planned:tasks.length,...counts};
  append(footer);return footer;
 }finally{closeSync(fd);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
   suite:{type:'string',default:'breeder'},case:{type:'string',multiple:true},seed:{type:'string',multiple:true},
   policy:{type:'string',multiple:true},output:{type:'string'},'timeout-ms':{type:'string',default:'120000'}
  }});
  if(positionals.length!==1||!values.output)throw Error('Usage: node tools/level-case-journal.mjs <compiled-repo> --output <new.jsonl> [--suite breeder] [--case ID] [--seed N] [--policy legacy] [--timeout-ms N]');
  const uint=s=>{if(!/^\d+$/.test(s))throw Error('Expected decimal integer');return Number(s);};
  const footer=writeLevelJournal({directory:positionals[0],output:values.output,suite:values.suite,cases:values.case??[],seeds:values.seed?.map(uint)??levelSeeds,policies:values.policy,timeoutMs:uint(values['timeout-ms'])});
  console.log(JSON.stringify(footer));
  if(footer.errors||footer.processTimeouts)process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=2;}
}
