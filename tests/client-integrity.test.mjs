// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {stageClient} from '../scripts/stage-client.mjs';
import {verifyClientTree} from '../scripts/client-integrity.mjs';
const targets=['packaging/windows/web','packaging/android/app/src/main/assets/web','release/static-site'];
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'winfish-integrity-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const files={'package.json':'{"version":"0.25.43"}','LICENSE':'AGPL','poplib-web/LICENSE':'AGPL','poplib-web/LICENSE.popcap':'notice',
 'dist/index.js':'export {}','poplib-web/dist/index.js':'export {}',
 'poplib-web/dist/assets/libopenmpt/libopenmpt.js':'loader','poplib-web/dist/assets/libopenmpt/libopenmpt.wasm':'wasm',
 'examples/classic/index.html':'<html><head></head><body></body></html>','examples/classic/main.mjs':'export {}',
 'examples/resources/index.html':'<html/>','node_modules/pixi.js/dist/pixi.mjs':'// SYNTHETIC QA INPUT ONLY\nexport {}',
 'node_modules/pixi.js/LICENSE':'synthetic test notice'};
 for(const [name,text] of Object.entries(files)){const dest=join(root,name);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,text);}
 return {root,out:join(root,targets[0])};
}
test('All three staging targets contain identical complete v2 manifests',async t=>{
 const {root}=await fixture(t),raws=[];
 for(const target of targets){
  const out=join(root,target),m=await stageClient(root,out),raw=await readFile(join(out,'bundle-info.json'));
  const hash=createHash('sha256').update(raw).digest('hex'),v=await verifyClientTree(out,{version:'0.25.43',manifestSha256:hash});
  assert.equal(m.manifestVersion,2);assert.equal(m.files,m.entries.length);assert.equal(v.files,m.files);
  assert.equal(v.identityBound,true);assert.equal(v.manifestSha256,hash);
  assert.deepEqual(m.entries.map(e=>e.path),m.entries.map(e=>e.path).sort());raws.push(raw);
 }
 assert.deepEqual(raws[0],raws[1]);assert.deepEqual(raws[0],raws[2]);
});
test('Staging failure after copy begins retains the previous verified tree',async t=>{
 const {root,out}=await fixture(t);await stageClient(root,out);
 const before=await readFile(join(out,'bundle-info.json'));
 await rm(join(root,'node_modules/pixi.js/LICENSE'));
 await assert.rejects(stageClient(root,out),/Missing license/);
 assert.deepEqual(await readFile(join(out,'bundle-info.json')),before);
 await verifyClientTree(out);assert.deepEqual(await readdir(dirname(out)),['web']);
});
test('Successful replacement removes stale output without leaking a temporary directory',async t=>{
 const {root,out}=await fixture(t);await stageClient(root,out);
 await writeFile(join(out,'dist/stale.js'),'stale');
 await writeFile(join(root,'dist/index.js'),'export const updated=true;');
 await stageClient(root,out);assert.equal(await readFile(join(out,'dist/index.js'),'utf8'),'export const updated=true;');
 await assert.rejects(readFile(join(out,'dist/stale.js')));await verifyClientTree(out);
 assert.deepEqual(await readdir(dirname(out)),['web']);
});
test('Symlinked destination ancestor is refused without deleting external sentinel',async t=>{
 const {root,out}=await fixture(t),external=await mkdtemp(join(tmpdir(),'winfish-stage-sentinel-'));
 t.after(()=>rm(external,{recursive:true,force:true}));
 await mkdir(join(external,'web'));await writeFile(join(external,'web/sentinel.txt'),'keep');
 await mkdir(join(root,'packaging'),{recursive:true});
 try{await symlink(external,join(root,'packaging/windows'),'junction');}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code)){t.skip('symlinks unavailable');return;}throw e;}
 await assert.rejects(stageClient(root,out),/Unsafe staging directory/);
 assert.equal(await readFile(join(external,'web/sentinel.txt'),'utf8'),'keep');
});
test('A symlink at the destination itself is rejected',async t=>{
 const {root,out}=await fixture(t);const external=join(root,'sentinel');await mkdir(external);await writeFile(join(external,'keep.txt'),'keep');
 await mkdir(dirname(out),{recursive:true});
 try{await symlink(external,out,'junction');}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code)){t.skip('symlinks unavailable');return;}throw e;}
 await assert.rejects(stageClient(root,out),/Unsafe staging directory/);
 assert.equal(await readFile(join(external,'keep.txt'),'utf8'),'keep');
});
test('Missing, modified and extra staged files are rejected',async t=>{
 const {root,out}=await fixture(t);await stageClient(root,out);
 const path=join(out,'dist/index.js'),before=await readFile(path);
 await writeFile(path,Buffer.alloc(before.length,0x58));
 await assert.rejects(verifyClientTree(out),/integrity mismatch/);
 await rm(path);await assert.rejects(verifyClientTree(out),/Missing client file/);
 await writeFile(path,before);await writeFile(join(out,'dist/extra.js'),'extra');
 await assert.rejects(verifyClientTree(out),/inventory mismatch/);
 await rm(join(out,'dist/extra.js'));await verifyClientTree(out);
});
test('Expected version and external manifest SHA are independently checked',async t=>{
 const {root,out}=await fixture(t);await stageClient(root,out);
 await assert.rejects(verifyClientTree(out,{version:'0.25.44'}),/version/);
 const path=join(out,'bundle-info.json'),raw=await readFile(path),pin=createHash('sha256').update(raw).digest('hex');
 await writeFile(path,Buffer.concat([raw,Buffer.from(' ')]));
 await verifyClientTree(out);await assert.rejects(verifyClientTree(out,{manifestSha256:pin}),/SHA256 mismatch/);
});
test('Forged manifest entry and inconsistent WASM identity are rejected',async t=>{
 const {root,out}=await fixture(t);await stageClient(root,out);
 const path=join(out,'bundle-info.json'),m=JSON.parse(await readFile(path,'utf8'));
 await writeFile(path,JSON.stringify({...m,sha256Wasm:'0'.repeat(64)}));
 await assert.rejects(verifyClientTree(out),/WASM identity/);
 await writeFile(path,JSON.stringify({...m,entries:[...m.entries,{...m.entries[0],path:'../escape.js'}],files:m.files+1}));
 await assert.rejects(verifyClientTree(out),/manifest entry/);
});
test('Missing required license and invalid CSP input cannot install a partial bundle',async t=>{
 const {root,out}=await fixture(t);
 await rm(join(root,'poplib-web/LICENSE.popcap'));
 await assert.rejects(stageClient(root,out),/Missing license/);await assert.rejects(readFile(join(out,'bundle-info.json')));
 await writeFile(join(root,'poplib-web/LICENSE.popcap'),'notice');
 await writeFile(join(root,'examples/classic/index.html'),'<html><body></body></html>');
 await assert.rejects(stageClient(root,out),/Cannot inject client CSP/);
 await assert.rejects(readFile(join(out,'bundle-info.json')));
});
test('Staging denies case collisions, source links and forbidden paths before install',async t=>{
 const {root,out}=await fixture(t);
 // Case-insensitive filesystems cannot create the distinct pair; the
 // traversal and link checks still exercise the same staging boundary.
 await writeFile(join(root,'dist/INDEX.js'),'different');
 const caseNames=await readdir(join(root,'dist'));
 if(caseNames.includes('index.js')&&caseNames.includes('INDEX.js')){
  await assert.rejects(stageClient(root,out),/collision/);await rm(join(root,'dist/INDEX.js'));
 }else await writeFile(join(root,'dist/index.js'),'export {}');
 await writeFile(join(root,'dist/unsafe name.js'),'reserved');
 await assert.rejects(stageClient(root,out),/Unexpected client path/);
 await rm(join(root,'dist/unsafe name.js'));
 try{await symlink(join(root,'dist/index.js'),join(root,'dist/link.js'));}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return;throw e;}
 await assert.rejects(stageClient(root,out),/symlink/);
 await assert.rejects(readFile(join(out,'bundle-info.json')));
});
