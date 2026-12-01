import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('Shared desktop wrapper preserves v0.24 app identity and adds distinct Linux/macOS artifacts',()=>{
 const game=JSON.parse(read('package.json')),desktop=JSON.parse(read('packaging/windows/package.json')),b=desktop.build;
 assert.equal(desktop.version,game.version);assert.equal(b.appId,'io.github.haojun0823.winfishweb');
 assert.deepEqual(b.win.target[0].arch,['x64']);assert.deepEqual(b.linux.target,['AppImage','tar.gz']);assert.deepEqual(b.mac.target,['dmg','zip']);
 assert.equal(b.mac.notarize,false);assert.equal(b.mac.identity,'-');
 for(const icon of [b.win.icon,b.linux.icon,b.mac.icon])assert.ok(existsSync(new URL('../packaging/windows/'+icon,import.meta.url)));
 const main=read('packaging/windows/main.cjs');
 assert.match(main,/winfish:\/\/app/);assert.match(main,/nodeIntegration:false/);assert.match(main,/sandbox:true/);assert.match(main,/process.platform!=='darwin'/);
});
test('One release workflow gates each artifact independently and hashes HTML and desktop archives',()=>{
 const ci=read('.github/workflows/client-build.yml');
 for(const id of ['verify','windows','android','linux-x64','linux-arm64','macos-x64','macos-arm64','web'])assert.ok(ci.includes('needs.'+id+'.result == \'success\''),id);
 assert.match(ci,/files=\(\*\.exe \*\.apk \*\.zip \*\.AppImage \*\.tar\.gz \*\.dmg \*\.html\)/);
 assert.match(ci,/docs\/release-notes\.md/);assert.match(read('docs/release-notes.md'),/store\.steampowered\.com\/app\/3320/);
 assert.match(read('.github/workflows/desktop-unix-build.yml'),/workflow_call:/);
});
