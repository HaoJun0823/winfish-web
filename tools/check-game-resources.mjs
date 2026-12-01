// SPDX-License-Identifier: AGPL-3.0-only
// CPU smoke test over decoded files produced from the caller's own game ZIP.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ResourceManager,ResourceManifest,ImageLoader,Image,RecordingRenderer,auToWav} from 'poplib-web';
import {ClassicGame,TitleScreen,GameSelector,NoticeDialog} from '../dist/index.js';
import assert from 'node:assert/strict';
const root=process.argv[2], files=JSON.parse(await readFile(join(root,'index.json'),'utf8'));
const source={
 async readText(path){
  const f=files[path.toLowerCase()];if(!f?.text)return null;
  const b=await readFile(join(root,f.text));
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b);}
  catch{return new TextDecoder('windows-1252').decode(b);}
 },
 async readPixels(path){
  const f=files[path.toLowerCase()];if(!f?.pixels)return null;
  const b=await readFile(join(root,f.pixels));
  return {width:b.readUInt32LE(0),height:b.readUInt32LE(4),data:new Uint8ClampedArray(b.subarray(8))};
 }
};
const xml=await source.readText('properties/resources.xml');
const manifest=ResourceManifest.parse(xml);
let nextSound=0;
const makeManager=()=>new ResourceManager(new ImageLoader(source,(p)=>new Image(p.width,p.height)),async r=>{
 const path=r.path.toLowerCase();
 if(!['','.ogg','.au','.wav'].some(ext=>files[path+ext]?.sound))throw new Error('Sound file not found: '+r.path);
 return nextSound++;
});
const rm=makeManager();
if(!rm.ParseResources(xml))throw new Error(rm.GetErrorText());
let ok=0,program=0,errors=[];
console.log('Groups:',[...manifest.groups].map(([id,rs])=>`${id} (${rs.length})`).join(', '));
for(const r of manifest.resources){
 if(r.path==='!program'){program++;continue;}
 let value=r.kind==='Image'?await rm.LoadImage(r.id):r.kind==='Font'?await rm.LoadFont(r.id):await rm.LoadSound(r.id);
 if(value===null||value===-1)errors.push(rm.GetErrorText());else ok++;
}
console.log(JSON.stringify({definitions:manifest.resources.length,loaded:ok,program,errors},null,2));
rm.Dispose();

if(errors.length)process.exitCode=1;
else{
 const manager=makeManager(),renderer=new RecordingRenderer(640,480);
 const game=new ClassicGame(renderer,manager,{random:()=>0.5});
 await game.Boot();
 const wm=game.mWidgetManager,title=wm.mWidgets[0];
 assert.ok(title instanceof TitleScreen);
 for(let i=0;i<110;i++)game.Step(28);
 assert.equal(title.ready,true);
 assert.equal(renderer.commands[0].image,manager.GetImage('IMAGE_TITLEPAGE'));
 const titleCommands=renderer.commands.length;
 wm.MouseDown(200,430);wm.MouseUp(200,430);game.Step(28);
 assert.ok(wm.mWidgets[0] instanceof GameSelector);
 assert.equal(renderer.commands[0].image,manager.GetImage('IMAGE_SELECTORSCREEN'));
 const selectorCommands=renderer.commands.length;
 wm.MouseDown(400,160);wm.MouseUp(400,160);game.Step(28);
 assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
 let auFiles=0;
 for(const [path,spec] of Object.entries(files)){
  if(path.endsWith('.au')&&spec.audio){
   const raw=await readFile(join(root,spec.audio));
   const wav=new DataView(auToWav(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)));
   assert.equal(wav.getUint32(0),0x52494646);auFiles++;
  }
 }
 console.log(JSON.stringify({classicBoot:'passed',titleCommands,selectorCommands,lockedModeDialog:'passed',auFilesDecoded:auFiles}));
 manager.Dispose();
}

