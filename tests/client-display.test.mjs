import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deflateRawSync} from 'node:zlib';
import {normalizeDisplay,readDisplay,writeDisplay,DISPLAY_KEY,FILTERS,filterSize,scale2xPixel,logicalPoint,fullscreenShortcut,isTouchPointer,FramePresenter} from '../examples/classic/display.mjs';
import {crc32,readGameZip} from '../examples/classic/zip-assets.mjs';
import {DirectoryAssetSource,RecordingRenderer,Image} from 'poplib-web';
import {PageAquarium} from '../examples/classic/page-aquarium.mjs';
import {stageClient} from '../scripts/stage-client.mjs';
import {Localizer,LOCALES} from '../dist/index.js';
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
test('Display preferences have safe defaults, reduced-motion choice and bounded sharpening',()=>{
 const s=storage();assert.deepEqual(readDisplay(s),{filter:'smooth',strength:.55,background:true,backgroundMotion:true});
 assert.deepEqual(readDisplay(s,{reducedMotion:true}),{filter:'smooth',strength:.55,background:false,backgroundMotion:false});
 assert.equal(normalizeDisplay({filter:'xBRZ',strength:9}).filter,'smooth');assert.equal(normalizeDisplay({strength:9}).strength,1);
 writeDisplay(s,{filter:'sharp',strength:.7,background:false,backgroundMotion:false});
 assert.deepEqual(readDisplay(s),{filter:'sharp',strength:.7,background:false,backgroundMotion:false});
 s.setItem(DISPLAY_KEY,'broken');assert.equal(readDisplay(s).filter,'smooth');
});
test('Scale2x reference neighborhood handles edges and flat areas without inventing colors',()=>{
 assert.deepEqual(scale2xPixel(1,1,3,2,2),[1,3,3,2]);
 assert.deepEqual(scale2xPixel(2,1,3,2,1),[3,2,1,3]);
 assert.deepEqual(scale2xPixel(1,2,3,4,1),[3,3,3,3]);
 assert.deepEqual(scale2xPixel(1,2,3,2,4),[3,3,3,3]);
 assert.deepEqual(scale2xPixel(3,3,3,3,3),[3,3,3,3]);
 assert.deepEqual(filterSize('scale2x',640,480,390,292.5,3),[1280,960]);
 assert.deepEqual(filterSize('sharp',640,480,5000,3750,3),[1920,1440]);
 assert.deepEqual(filterSize('sharp',640,480,320,240,1),[640,480]);
});
test('Presentation fallback preserves source visibility and nearest-neighbor CSS even without WebGL2',()=>{
 const prior=globalThis.document,failures=[];
 const source={classList:{add(){}},style:{}},parent={appendChild(){throw Error('unexpected');}};
 globalThis.document={createElement(){return {className:'',setAttribute(){},getContext:()=>null};}};
 try{
  const p=new FramePresenter(source,parent,e=>failures.push(e.message));
  p.set({filter:'nearest',strength:.5});assert.equal(source.style.imageRendering,'pixelated');
  p.set({filter:'sharp',strength:.5});assert.equal(source.style.opacity,'1');assert.deepEqual(failures,['WebGL2 unavailable']);
  p.set({filter:'scale2x',strength:.5});assert.equal(failures.length,1);p.draw();p.dispose();
 }finally{globalThis.document=prior;}
});
test('Logical touch mapping remains 640x480 in portrait, landscape and scaled canvas',()=>{
 for(const [left,top,width,height] of [[10,80,360,270],[150,12,960,720],[0,0,1280,960]]){
  const canvas={getBoundingClientRect:()=>({left,top,width,height})};
  assert.deepEqual(logicalPoint(canvas,left+width/2,top+height/2),[320,240]);
  assert.deepEqual(logicalPoint(canvas,left+width/4,top+height/4),[160,120]);
  assert.equal(logicalPoint(canvas,left-1,top),null);
 }
 assert.ok(isTouchPointer({pointerType:'touch'}));assert.ok(isTouchPointer({pointerType:'pen'}));assert.ok(!isTouchPointer({pointerType:'mouse'}));
});
test('F11 and Alt+Enter shortcuts avoid inputs, composition and repeat',()=>{
 assert.ok(fullscreenShortcut({key:'F11'}));assert.ok(fullscreenShortcut({key:'Enter',altKey:true}));
 assert.ok(!fullscreenShortcut({key:'Enter'}));assert.ok(!fullscreenShortcut({key:'F11',repeat:true}));
 assert.ok(!fullscreenShortcut({key:'F11',target:{tagName:'INPUT'}}));
 assert.ok(!fullscreenShortcut({key:'Enter',altKey:true,isComposing:true}));
 assert.ok(!fullscreenShortcut({key:'Enter',altKey:true,ctrlKey:true}));
});
// Minimal ZIP generator for fixtures. No proprietary resources in tests.
function zip(entries){
 const chunks=[],centrals=[];let pos=0;
 for(const [path,text,method=8] of entries){
  const name=Buffer.from(path),data=Buffer.from(text),packed=method===8?deflateRawSync(data):data,crc=crc32(data);
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(0x800,6);l.writeUInt16LE(method,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(name.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(pos,42);
  chunks.push(l,name,packed);centrals.push(c,name);pos+=l.length+name.length+packed.length;
 }
 const cd=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(pos,16);
 return new File([...chunks,cd,end],'fixture.zip');
}
test('ZIP import handles root and nested paths, stored and deflated data, ignores EXE and unrelated files',async()=>{
 for(const prefix of ['', 'Game/']){
  const a=await readGameZip(zip([[prefix+'properties/resources.xml','<ResourceManifest/>',0],[prefix+'images/a.gif','gif'],[prefix+'music/a.mo3','mo3'],[prefix+'game.exe','not executed'],[prefix+'readme.html','ignored']]));
  assert.equal(a.files.length,3);const source=new DirectoryAssetSource(a.files,a.paths);
  assert.equal(await source.readText('properties/resources.xml'),'<ResourceManifest/>');
  assert.equal(await source.getFile('music/a.mo3').text(),'mo3');assert.equal(source.getFile('game.exe'),null);assert.equal(source.getFile('readme.html'),null);
 }
});
test('ZIP import rejects traversal, duplicate case-insensitive assets, multiple manifests, corruption, and missing roots',async()=>{
 const base=['properties/resources.xml','<ResourceManifest/>',0];
 for(const entries of [
  [base,['../images/a.gif','x']], [base,['images/A.gif','x'],['images/a.GIF','y']],
  [base,['Other/properties/resources.xml','x']], [['images/a.gif','x']],
  [base,['images/a.gif','x',99]]
 ])await assert.rejects(readGameZip(zip(entries)));
 const valid=zip([base]),bytes=new Uint8Array(await valid.arrayBuffer());bytes[30+'properties/resources.xml'.length]^=1;
 await assert.rejects(readGameZip(new File([bytes],'corrupt.zip')),/Invalid/);
 const truncated=bytes.slice(0,bytes.length-4);await assert.rejects(readGameZip(new File([truncated],'broken.zip')));
});
test('All new controls have three locale keys, no old slogans, and one matching DOM ID',()=>{
 const html=readFileSync(new URL('../examples/classic/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);
 for(const locale of LOCALES){const t=new Localizer(locale);for(const k of ['Scaling filter','Adaptive sharpening','Aquarium page background','Pet ability','Start game','Or import a local game ZIP'])assert.ok(t.t(k).length>0);
  if(locale!=='en')assert.match(t.t('Adaptive sharpening'),/[\u3400-\u9fff]/);
 }
 assert.ok(!html.includes('Your aquarium awaits'));assert.ok(!html.includes('lovingly preserved'));
});
test('Stage client copies local web app, WASM and licenses, excludes user assets and refuses arbitrary destination',async()=>{
 const root=await mkdtemp(join(tmpdir(),'winfish-stage-test-'));
 try{
  const files={'package.json':'{"version":"0.24.0"}','LICENSE':'AGPL','LICENSES/UPSTREAM.md':'notice','poplib-web/LICENSE':'AGPL','poplib-web/LICENSE.popcap':'PopCap notice','poplib-web/LICENSES/libopenmpt/license.txt':'BSD',
   'dist/index.js':'export {}','poplib-web/dist/index.js':'export {}','poplib-web/dist/assets/libopenmpt/libopenmpt.js':'wasm loader','poplib-web/dist/assets/libopenmpt/libopenmpt.wasm':'wasm bytes',
   'examples/classic/index.html':'<html><head></head><body></body></html>','examples/classic/main.mjs':'export {}','examples/classic/fish-mark.svg':'<svg/>','examples/resources/index.html':'<html/>',
   'node_modules/pixi.js/dist/pixi.mjs':'export {}','node_modules/pixi.js/LICENSE':'MIT',
   'examples/classic/original.gif':'private','examples/classic/Player-save.json':'private','dist/hidden.mo3':'private'};
  for(const [name,text] of Object.entries(files)){const dest=join(root,name);await mkdir(join(dest,'..'),{recursive:true});await writeFile(dest,text);}
  const out=join(root,'packaging/windows/web'),r=await stageClient(root,out);assert.equal(r.originalAssets,false);assert.equal(r.version,'0.24.0');
  assert.match(await readFile(join(out,'index.html'),'utf8'),/Content-Security-Policy/);
  assert.equal(await readFile(join(out,'framework/assets/libopenmpt/libopenmpt.wasm'),'utf8'),'wasm bytes');
  assert.equal(await readFile(join(out,'licenses/PixiJS-LICENSE.txt'),'utf8'),'MIT');
  for(const name of ['examples/classic/original.gif','examples/classic/Player-save.json','dist/hidden.mo3'])await assert.rejects(readFile(join(out,name)));
  const staticSite=join(root,'release/static-site'),staticManifest=await stageClient(root,staticSite);
  assert.equal(staticManifest.originalAssets,false);assert.equal(await readFile(join(staticSite,'framework/assets/libopenmpt/libopenmpt.wasm'),'utf8'),'wasm bytes');
  await assert.rejects(stageClient(root,root),/Unsupported staging/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('Page aquarium draws independent animated local art, supports static and disabled backgrounds, releases resources',async()=>{
 const previous={document:globalThis.document,raf:globalThis.requestAnimationFrame,caf:globalThis.cancelAnimationFrame};
 let next=0,frames=new Map(),disposed=0,destroyed=0;
 globalThis.document={hidden:false};globalThis.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};globalThis.cancelAnimationFrame=n=>frames.delete(n);
 const container={hidden:true,replaceChildren(...children){this.children=children;}},images=new Map();
 for(const [id,w,h,cols] of [['AQUARIUM1',640,480,1],['BUBBLES',100,20,5],['SIMSWIM1',800,240,1],['SIMSWIM2',800,240,1],['SIMSWIM3',800,240,1]]){
  const im=new Image(w,h);im.mNumCols=cols;im.mFilePath=id;images.set('IMAGE_'+id,im);
 }
 const renderer=new RecordingRenderer(640,480);renderer.canvas={};renderer.destroy=()=>{destroyed++;};
 const manager={ParseResourcesFile:async()=>true,LoadImage:async id=>images.get(id),GetImageThrow:id=>images.get(id),Dispose:()=>disposed++};
 try{
  const page=new PageAquarium(container,e=>{throw e;},()=>({renderer,manager}));
  await page.load({});assert.equal(container.hidden,false);
  const fish=()=>renderer.commands.filter(c=>c.kind==='image'&&c.image.mFilePath==='SIMSWIM1').map(c=>[c.dest.mX,c.dest.mY]);
  const before=fish();assert.equal(before.length,3);
  const step=t=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn(t));};
  step(0);step(80);assert.notDeepEqual(fish(),before);
  page.set({background:true,backgroundMotion:false});assert.equal(fish().length,0);assert.equal(frames.size,0);
  page.set({background:false,backgroundMotion:true});assert.equal(container.hidden,true);assert.equal(frames.size,0);
  page.set({background:true,backgroundMotion:true});page.setSuspended(true);assert.equal(frames.size,0);
  page.dispose();assert.equal(disposed,1);assert.equal(destroyed,1);assert.equal(container.hidden,true);
 }finally{globalThis.document=previous.document;globalThis.requestAnimationFrame=previous.raf;globalThis.cancelAnimationFrame=previous.caf;}
});

import {directoryEntries,readAuthorizedDirectory} from '../examples/classic/local-assets.mjs';

test('Obsolete directory permission query does not open another permission prompt',async()=>{
 const c=new AbortController();let resolve,requests=0,enumerations=0;
 const h={kind:'directory',name:'Game',queryPermission:()=>new Promise(r=>resolve=r),
  requestPermission:async()=>{requests++;return 'granted';},
  async *entries(){enumerations++;}};
 const reading=readAuthorizedDirectory(h,c.signal);
 c.abort();resolve('prompt');
 await assert.rejects(reading,e=>e.name==='AbortError');
 assert.equal(requests,0);assert.equal(enumerations,0);
});
test('Cancelled directory read stops before the next file and closes the iterator',async()=>{
 const c=new AbortController();let resolve,second=0,closed=0;
 const handle={kind:'directory',name:'Game',async *entries(){
  try{yield ['first.xml',{kind:'file',getFile:()=>new Promise(r=>resolve=r)}];
   yield ['second.xml',{kind:'file',getFile:async()=>{second++;return new File(['two'],'second.xml');}}];}
  finally{closed++;}
 }};
 const reading=directoryEntries(handle,c.signal);
 await new Promise(setImmediate);c.abort();resolve(new File(['one'],'first.xml'));
 await assert.rejects(reading,e=>e.name==='AbortError');
 assert.equal(second,0);assert.equal(closed,1);
});
test('Already cancelled ZIP and directory operations perform no I/O',async()=>{
 const c=new AbortController();c.abort();let io=0;
 await assert.rejects(readGameZip({size:24,slice(){io++;throw Error('unexpected read');}},c.signal),e=>e.name==='AbortError');
 await assert.rejects(readAuthorizedDirectory({kind:'directory',queryPermission(){io++;throw Error('unexpected query');}},c.signal),e=>e.name==='AbortError');
 assert.equal(io,0);
});
test('Aborted ZIP read stops after the pending Blob read and fresh read still works',async()=>{
 const source=zip([['properties/resources.xml','<ResourceManifest/>',0],['images/a.gif','gif']]);
 let release,reads=0;
 const c=new AbortController(),delayed={size:source.size,name:source.name,slice(...args){
  const blob=source.slice(...args);reads++;
  if(reads===1)return {arrayBuffer:()=>new Promise(r=>release=async()=>r(await blob.arrayBuffer()))};
  return blob;
 }};
 const reading=readGameZip(delayed,c.signal);
 c.abort();await release();
 await assert.rejects(reading,e=>e.name==='AbortError');assert.equal(reads,1);
 const next=await readGameZip(source,new AbortController().signal);
 assert.equal(next.files.length,2);
 assert.equal(await new DirectoryAssetSource(next.files,next.paths).readText('properties/resources.xml'),'<ResourceManifest/>');
});

test('Cancelled cursor reader stops before the next cursor and never converts the late image to a URL',async()=>{
 const {originalCursors}=await import('../examples/classic/local-assets.mjs');
 const c=new AbortController(),reads=[];let finish,converted=0;
 class Loader{load(path){reads.push(path);return reads.length===1?new Promise(r=>finish=r):Promise.resolve({mWidth:4,mHeight:4,source:{toDataURL(){converted++;return 'data:';}}});}}
 const pending=originalCursors({},Loader,class{},c.signal);
 assert.deepEqual(reads,['images/cursor_pointer']);c.abort();
 finish({mWidth:4,mHeight:4,source:{toDataURL(){converted++;return 'data:';}}});
 await assert.rejects(pending,e=>e.name==='AbortError');
 assert.deepEqual(reads,['images/cursor_pointer']);assert.equal(converted,0);
});
