// SPDX-License-Identifier: AGPL-3.0-only
// Verify a completed sampled replay against a complete archived Web replay.
// No claim that unsampled pixel frames were rasterized in this invocation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [prefix,reference,trace]=process.argv.slice(2);
assert.ok(prefix&&reference&&trace,'Usage: node native-font-shared-sample-verify.mjs <sample-prefix> <full-report.json> <input.json.gz>');
const digest=b=>createHash('sha256').update(b).digest('hex');
const bytes=readFileSync(prefix+'.json'),refBytes=readFileSync(reference);
const a=JSON.parse(bytes),b=JSON.parse(refBytes),release=JSON.parse(readFileSync(prefix+'.release.json'));
assert.equal(a.mode,'sample');assert.equal(b.mode,'all');
assert.equal(release.mode,'sample');assert.equal(release.format,a.format);
assert.equal(release.reportSha256,digest(bytes));assert.equal(release.traceSha256,digest(readFileSync(trace)));
assert.equal(release.created,a.createdFontImages);assert.equal(release.created,release.released);
assert.equal(release.sharedEntries,0);assert.equal(release.retiredFontAtlases,0);
for(const k of ['file','format','seed','spec','updates','draws','inputs','commands','fullSnapshots','final'])
 assert.deepEqual(a[k],b[k],k);
assert.equal(b.frames.length,b.draws+1);assert.equal(b.selected,b.frames.length);
assert.equal(a.frames.length,a.selected);assert.ok(a.final.won);
const map=new Map(b.frames.map(f=>[f.draw,f]));assert.equal(map.size,b.frames.length);
const seen=new Set();let prev=0;
for(const f of a.frames){
 assert.ok(Number.isSafeInteger(f.draw)&&f.draw>prev);prev=f.draw;seen.add(f.draw);
 const ref=map.get(f.draw);assert.ok(ref,'missing reference Draw');
 for(const k of ['draw','updates','tick','paused','aliens','won','commands','fontCommands','pixels','packed'])
  assert.deepEqual(f[k],ref[k],`Draw ${f.draw} ${k}`);
}
for(const d of [1,2,3,a.draws+1])assert.ok(seen.has(d),`missing required sample ${d}`);
for(let d=1800;d<=a.draws;d+=1800)assert.ok(seen.has(d),`missing periodic sample ${d}`);
console.log(JSON.stringify({scope:'Complete input/Update/Draw replay, selected software pixel frames only',
 updates:a.updates,draws:a.draws,inputs:a.inputs,checkpointsExact:a.fullSnapshots.length,
 sampledPackedFramesExact:a.frames.length,sampledRgbaFramesExact:a.frames.length,
 totalPossibleFrames:b.frames.length,finalExact:true,won:a.final.won,
 release:{created:release.created,released:release.released,sharedEntries:release.sharedEntries},
 reportSha256:digest(bytes),referenceSha256:digest(refBytes),traceSha256:release.traceSha256},null,2));
