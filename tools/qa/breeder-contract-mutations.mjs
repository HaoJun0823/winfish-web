// SPDX-License-Identifier: AGPL-3.0-only
// Negative controls: isolated compiled-output mutations, never production edits.
import {cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [arg,...extra]=process.argv.slice(2);
if(!arg||extra.length)throw Error('Usage: node tools/qa/breeder-contract-mutations.mjs <new-output-directory>');
const out=resolve(arg),repo=fileURLToPath(new URL('../..',import.meta.url));mkdirSync(out);
const sandbox=mkdtempSync(join(tmpdir(),'winfish-breeder-negative-'));
const cases=[
 {id:'legacy-hunger',file:'Tank1Model.js',from:'f.hunger = Math.max(300, f.hunger);',to:'f.hunger = f.hunger;',test:'Actual meal applies native hunger floor before growth, hunger fade, sound and removal',suite:'breeder-kernel-integration.test.mjs'},
 {id:'fractional-pursuit',file:'Tank1Model.js',from:'x: Math.trunc(p.x), y: Math.trunc(p.y),',to:'x: p.x, y: p.y,',test:'Adventure Breeder uses integer pursuit origins; ordinary Guppy retains its continuous adapter',suite:'native-breeder-pellet.test.mjs'},
 {id:'wrong-contact-center',file:'BreederKernel.js',from:'cy = trunc(s.mYD + 35);',to:'cy = trunc(s.mYD + 40);',test:'Adventure Breeder prepares outside the strict meal rectangle and eats inside it',suite:'native-breeder-pellet.test.mjs'},
 {id:'fractional-birth',file:'Tank1Model.js',from:'this.spawnOrdinaryGuppy(s.mX + 5, s.mY + 10)',to:'this.spawnOrdinaryGuppy(s.mXD + 5, s.mYD + 10)',test:'Adventure publishes the pre-integration integer newborn origin across a save boundary',suite:'native-breeder-pellet.test.mjs'}
];
const results=[];
function run(c,label){
 const pattern='^'+c.test.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$';
 const p=spawnSync(process.execPath,['--test','--test-name-pattern='+pattern,join('tests',c.suite)],{cwd:sandbox,encoding:'utf8'});
 const log=(p.stdout??'')+(p.stderr??'');writeFileSync(join(out,c.id+'-'+label+'.log'),log);
 return {code:p.status,signal:p.signal,exactPass:log.split('\n').some(l=>/^ok \d+ - /.test(l)&&l.endsWith(c.test)),exactFail:log.split('\n').some(l=>/^not ok \d+ - /.test(l)&&l.endsWith(c.test)),assertion:log.includes("code: 'ERR_ASSERTION'")};
}
try{
 cpSync(join(repo,'dist'),join(sandbox,'dist'),{recursive:true});cpSync(join(repo,'package.json'),join(sandbox,'package.json'));
 mkdirSync(join(sandbox,'tests'));for(const f of new Set(cases.map(c=>c.suite)))cpSync(join(repo,'tests',f),join(sandbox,'tests',f));
 symlinkSync(join(repo,'node_modules'),join(sandbox,'node_modules'),'junction');
 for(const c of cases){
  const file=join(sandbox,'dist','gameplay',c.file),original=readFileSync(file,'utf8');
  assert.equal(original.split(c.from).length,2,`non-unique mutation ${c.id}`);
  const baseline=run(c,'unmodified');assert.ok(baseline.code===0&&baseline.exactPass,`unmodified failed: ${c.id}`);
  let mutated;try{writeFileSync(file,original.replace(c.from,c.to));mutated=run(c,'mutated');}finally{writeFileSync(file,original);}
  const detected=mutated.code===1&&mutated.exactFail&&mutated.assertion;results.push({...c,baseline,mutated,detected});
 }
}finally{rmSync(sandbox,{recursive:true,force:true});}
const report={scope:'isolated compiled JS negative controls; no production file modified',results,detected:results.filter(r=>r.detected).length,total:cases.length};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
if(report.detected!==report.total)process.exitCode=1;
