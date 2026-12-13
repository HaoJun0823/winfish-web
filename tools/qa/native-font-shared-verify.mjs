// SPDX-License-Identifier: AGPL-3.0-only
// Usage: node native-font-shared-verify.mjs <actual-prefix> <reference.json>
// For a verified fresh run of the older harness only, add --legacy-release.
// Never equate the archived reference's teardown with its pixel evidence.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=v=>createHash('sha256').update(v).digest('hex');

export function verifyReplay(actualBytes,referenceBytes,release,{allowLegacyRelease=false}={}){
 const a=JSON.parse(actualBytes),r=JSON.parse(referenceBytes);
 assert.equal(a.mode,'all','actual replay must rasterize all frames');
 assert.equal(r.mode,'all','reference must contain every frame');
 for(const k of ['file','format','seed','spec','updates','draws','inputs','commands','selected','selectedCommands','selectedFontCommands','createdFontImages','sharedFonts'])
  assert.deepEqual(a[k],r[k],`report mismatch: ${k}`);
 assert.ok(Number.isSafeInteger(a.draws)&&a.draws>=1,'invalid recorded draw count');
 assert.equal(a.selected,a.draws+1,'must include all recorded Draws and final Draw');
 assert.equal(a.frames.length,a.selected);assert.equal(r.frames.length,a.selected);
 const fields=['draw','updates','tick','paused','aliens','won','commands','fontCommands','packed','pixels'];
 for(let i=0;i<a.frames.length;i++){
  const f=a.frames[i],g=r.frames[i];assert.equal(f.draw,i+1,`nonconsecutive Draw ${i+1}`);
  for(const k of fields)assert.deepEqual(f[k],g[k],`Draw ${i+1} mismatch: ${k}`);
  for(const k of ['packed','pixels'])assert.match(f[k],/^[0-9a-f]{64}$/);
 }
 assert.deepEqual(a.fullSnapshots,r.fullSnapshots,'checkpoint mismatch');
 assert.deepEqual(a.final,r.final,'terminal state mismatch');
 assert.ok(Number.isSafeInteger(release.created)&&release.created>=0);
 assert.equal(release.created,a.createdFontImages,'release/creation mismatch');
 assert.equal(release.released,release.created,'not all owned font images released');
 assert.equal(release.sharedEntries,0,'shared cache is not empty');
 const reportSha256=sha(actualBytes);
 const bound=typeof release.reportSha256==='string';
 if(bound){
  assert.equal(release.reportSha256,reportSha256,'release marker is not for this report');
  assert.match(release.traceSha256,/^[0-9a-f]{64}$/);
  assert.equal(release.mode,a.mode);assert.equal(release.format,a.format);
  assert.equal(release.retiredFontAtlases,0);
 }else{
  assert.ok(allowLegacyRelease,'unbound legacy release marker: require explicitly verified fresh run');
 }
 return {scope:'full Web software replay compared to archived Web pixels; actual teardown separately verified',
  file:a.file,format:a.format,updates:a.updates,draws:a.draws,inputs:a.inputs,
  packedFramesExact:a.frames.length,rgbaFramesExact:a.frames.length,checkpointsExact:a.fullSnapshots.length,
  finalExact:true,won:a.final.won,release:{created:release.created,released:release.released,sharedEntries:release.sharedEntries},
  actualReportSha256:reportSha256,referenceReportSha256:sha(referenceBytes),
  releaseBoundToReport:bound,traceSha256:release.traceSha256??null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [prefix,reference,...flags]=process.argv.slice(2);
 assert.ok(prefix&&reference,'actual-prefix and reference.json are required');
 assert.ok(flags.every(f=>f==='--legacy-release'),'unexpected argument');
 const result=verifyReplay(readFileSync(prefix+'.json'),readFileSync(reference),JSON.parse(readFileSync(prefix+'.release.json')),
  {allowLegacyRelease:flags.includes('--legacy-release')});
 console.log(JSON.stringify(result,null,2));
}
