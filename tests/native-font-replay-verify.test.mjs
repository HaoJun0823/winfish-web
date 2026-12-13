// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyReplay} from '../tools/qa/native-font-shared-verify.mjs';
function fixture(){
 const frame=i=>({draw:i,updates:3,tick:3,paused:false,aliens:0,won:true,commands:1,fontCommands:1,packed:'a'.repeat(64),pixels:'b'.repeat(64)});
 const report={file:'trace.gz',format:'rgb565',mode:'all',seed:17,spec:{level:4},updates:3,draws:1,inputs:1,commands:1,
 selected:2,selectedCommands:2,selectedFontCommands:2,createdFontImages:2,sharedFonts:[],frames:[frame(1),frame(2)],fullSnapshots:[],final:{won:true}};
 const bytes=JSON.stringify(report),release={created:2,released:2,sharedEntries:0,retiredFontAtlases:0,
 reportSha256:createHash('sha256').update(bytes).digest('hex'),traceSha256:'c'.repeat(64),format:report.format,mode:'all'};
 return {report,bytes,release};
}
test('full replay verifier requires complete pixel/state match and bound teardown',()=>{
 const {report,bytes,release}=fixture();
 assert.equal(verifyReplay(bytes,bytes,release).packedFramesExact,2);
 assert.throws(()=>verifyReplay(bytes,bytes,{...release,released:0}),/not all/);
 assert.throws(()=>verifyReplay(bytes,bytes,{...release,sharedEntries:1}),/not empty/);
 assert.throws(()=>verifyReplay(bytes,bytes,{...release,reportSha256:'d'.repeat(64)}),/not for this report/);
 report.frames[1].pixels='c'.repeat(64);
 assert.throws(()=>verifyReplay(JSON.stringify(report),bytes,release),/Draw 2 mismatch/);
});
test('sampled or missing-frame replay and stale legacy completion are rejected',()=>{
 const {report,bytes,release}=fixture();
 report.mode='sample';assert.throws(()=>verifyReplay(JSON.stringify(report),bytes,release),/must rasterize all/);
 report.mode='all';report.frames.pop();assert.throws(()=>verifyReplay(JSON.stringify(report),bytes,release));
 const legacy={created:2,released:2,sharedEntries:0};
 assert.throws(()=>verifyReplay(bytes,bytes,legacy),/unbound legacy/);
 assert.equal(verifyReplay(bytes,bytes,legacy,{allowLegacyRelease:true}).releaseBoundToReport,false);
});
