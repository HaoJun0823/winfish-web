import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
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
 for(const id of ['verify','windows','android','linux-x64','linux-arm64','macos-x64','macos-arm64','web','portable'])assert.ok(ci.includes('needs.'+id+'.result == \'success\''),id);
 assert.match(ci,/files=\(\*\.exe \*\.apk \*\.zip \*\.AppImage \*\.tar\.gz \*\.dmg \*\.html\)/);
 assert.match(ci,/docs\/release-notes\.md/);assert.match(read('docs/release-notes.md'),/store\.steampowered\.com\/app\/3320/);
 assert.match(read('.github/workflows/desktop-unix-build.yml'),/workflow_call:/);
});

test('desktop and mobile original-game links are fixed to the official Steam product URL',()=>{
 const html=read('examples/classic/index.html'),url='https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/';
 assert.ok(html.includes('id="purchase-game" href="'+url+'"'));
 for(const lang of ['en','zh-CN','zh-TW']){
  const d=JSON.parse(read('locales/'+lang+'.json'));
  assert.ok(d['The original game is required.']);assert.ok(d['Get Insaniquarium Deluxe on Steam']);
 }
 const opened=[],require=createRequire(import.meta.url);
 const mock={app:{requestSingleInstanceLock:()=>false,quit(){}},protocol:{registerSchemesAsPrivileged(){}},shell:{openExternal:url=>opened.push(url)}};
 const context=vm.createContext({require:name=>name==='electron'?mock:require(name)});
 vm.runInContext(read('packaging/windows/main.cjs')+'\nglobalThis.openTest=openAllowedLink;',context);
 for(const u of [url,url.slice(0,-1),'https://github.com/HaoJun0823/winfish-web','https://example.com/','https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/?unexpected=1','file:///etc/passwd'])context.openTest(u);
 assert.deepEqual(opened,[url,url,'https://github.com/HaoJun0823/winfish-web']);
 const java=read('packaging/android/app/src/main/java/io/github/haojun0823/winfishweb/MainActivity.java');
 assert.ok(java.includes('GAME_STORE="'+url+'"'));assert.match(java,/@JavascriptInterface public void openGameStore\(\)/);
 assert.ok(!java.includes('@JavascriptInterface public void openUrl('));
});

test('Portable HTML and static site have independent CI results and transfer scopes',()=>{
 const ci=read('.github/workflows/client-build.yml'),portable=ci.split('\n  portable:\n')[1].split('\n  release:\n')[0],web=ci.split('\n  web:\n')[1].split('\n  portable:\n')[0];
 assert.match(portable,/--target portable/);assert.match(portable,/verify-reproducible-build\.py/);
 assert.doesNotMatch(portable,/stage:client|npm ci|--npm-cache|static-provenance/);
 assert.match(web,/--target web/);assert.match(web,/static-provenance\.json/);
 assert.match(ci,/needs: \[verify, windows, android, linux-x64, linux-arm64, macos-x64, macos-arm64, web, portable\]/);
 assert.match(ci,/path: \$\{\{ runner.temp \}\}\/winfish-incoming\/portable/);
});

test('Common release verification runs complete first and repeat campaigns before packaging',()=>{
 const ci=read('.github/workflows/client-build.yml'),verify=ci.split('\n  verify:\n')[1].split('\n  windows:\n')[0];
 assert.match(verify,/node tools\/check-bonus-adventure\.mjs --fresh >/);
 assert.match(verify,/node tools\/check-bonus-adventure\.mjs --fresh --resume >/);
 assert.match(verify,/node tools\/check-bonus-adventure\.mjs >/);
 assert.match(verify,/node tools\/check-bonus-adventure\.mjs --resume >/);
 assert.match(verify,/verify-web-campaign-continuity\.mjs/);
 assert.ok(verify.indexOf('verify-web-campaign-continuity.mjs')<verify.indexOf('Seal source transfer'));
 assert.match(verify,/name: winfish-campaign-verification/);
});
