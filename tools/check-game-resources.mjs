// SPDX-License-Identifier: AGPL-3.0-only
// CPU smoke test over decoded files produced from the caller's own game ZIP.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ResourceManager,ResourceManifest,ImageLoader,Image,RecordingRenderer,auToWav} from 'poplib-web';
import {ClassicGame,TitleScreen,GameSelector,NoticeDialog,Board,TankMenu,HatchScreen,loadProfile} from '../dist/index.js';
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
 let seed=2026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const checkpoints=new Map(),storage={getItem:k=>checkpoints.get(k)??null,setItem:(k,v)=>checkpoints.set(k,v)};
 const game=new ClassicGame(renderer,manager,{random,storage});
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
 wm.MouseDown(320,330);wm.MouseUp(320,330);
 assert.equal(wm.mWidgets.length,1);
 wm.MouseDown(465,80);wm.MouseUp(465,80);game.Step(28);
 const board=wm.mWidgets[0];assert.ok(board instanceof Board);
 assert.equal(board.model.money,200);assert.equal(board.model.fish.length,2);
 assert.equal(renderer.commands[0].image,manager.GetImage('IMAGE_AQUARIUM1'));
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&['SMALLSWIM','SMALLTURN','SMALLEAT'].some(name=>c.image===manager.GetImage('IMAGE_'+name))));
 const boardCommands=renderer.commands.length;
 wm.MouseDown(300,180);wm.MouseUp(300,180);game.Step(28);
 assert.equal(board.model.food.length,1);assert.equal(board.model.money,195);
 wm.MouseDown(575,16);wm.MouseUp(575,16);assert.ok(wm.mWidgets.at(-1) instanceof TankMenu);
 const tick=board.model.tickCount;game.Step(28);assert.equal(board.model.tickCount,tick);
 wm.MouseDown(320,225);wm.MouseUp(320,225);game.Step(28);assert.equal(board.model.tickCount,tick+1);

 // Exercise actual Board, original resource-backed draw commands, and WidgetManager
 // input through a complete normal-action round. No forced money or growth state.
 const click=(x,y)=>{wm.MouseDown(x,y);wm.MouseUp(x,y);};
 for(let i=0;i<24000&&!board.model.won;i++){
  if(board.model.paused){if(wm.mWidgets.at(-1) instanceof NoticeDialog)click(320,330);else throw new Error('Unexpected pause');}
  for(const c of [...board.model.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
  if(board.model.eggUnlocked&&board.model.money>=150&&!board.model.paused)click(465,32);
  if(!board.model.food.length&&!board.model.paused){
   const target=[...board.model.fish].sort((a,b)=>a.hunger-b.hunger)[0];
   if(target&&target.hunger<480)click(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
  }
  game.Step(28);
 }
 assert.ok(board.model.won,`Full widget-input run failed: money=${board.model.money}, eggs=${board.model.eggPieces}`);
 const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);
 assert.equal(hatch.petId,0);assert.equal(game.profile.level,2);
 assert.deepEqual(loadProfile('Player',storage).unlockedPets,[0]);
 const victoryTicks=board.model.tickCount;
 game.Step(28);
 assert.equal(renderer.commands[0].image,manager.GetImage('IMAGE_HATCHSCREEN'));
 click(320,458);assert.equal(wm.mWidgets[0],hatch); // not ready yet
 for(let i=0;i<175;i++)game.Step(28);
 assert.equal(hatch.continueButton.mMouseVisible,true);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_STINKY')));
 click(320,458);game.Step(28);
 const second=wm.mWidgets[0];assert.ok(second instanceof Board);assert.equal(second.model.level,2);
 assert.ok(second.model.stinky);assert.equal(second.model.money,200);
 let alienCount=0,shotCount=0,previousAlien=null,renderedAlien=false;
 for(let i=0;i<48000&&!second.model.won;i++){
  if(second.model.paused){
    if(wm.mWidgets.at(-1) instanceof NoticeDialog){
      if(second.model.fish.length===0)throw Error('Tank 1-2 fish died');
      click(320,330);
    }else throw Error('Unexpected level-two pause');
  }
  const m=second.model;
  if(m.alien){
    if(m.alien!==previousAlien){alienCount++;previousAlien=m.alien;}
    renderedAlien||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SYLV'));
    if(!m.alien.hitFlash){
      const a=m.alien,health=a.health;click(a.x+80,a.y+80);if(a.health<health)shotCount++;
    }
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
  if(!m.paused){
   if(m.foodQualityUnlocked&&m.foodType===0&&m.money>=205)click(115,32);
   if(m.foodQuantityUnlocked&&m.foodLimit===1&&m.money>=305)click(170,32);
   if(m.eggUnlocked&&m.money>=510)click(465,32);
   if(!m.alien&&m.food.length<m.foodLimit&&!m.won){
    const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
    if(target&&target.hunger<490)click(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
   }
  }
  game.Step(28);
 }
 assert.ok(second.model.won,`Tank 1-2 widget-input run failed: money=${second.model.money}, eggs=${second.model.eggPieces}, fish=${second.model.fish.length}`);
 const niko=wm.mWidgets[0];assert.ok(niko instanceof HatchScreen);assert.equal(niko.petId,1);
 for(let i=0;i<175;i++)game.Step(28);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_NIKO')));
 assert.deepEqual(loadProfile('Player',storage).unlockedPets,[0,1]);assert.equal(loadProfile('Player',storage).level,3);
 assert.ok(alienCount>0&&shotCount>0&&renderedAlien);
 click(320,458);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog); // level 3 explicitly pending
 const level2Ticks=second.model.tickCount;
 let auFiles=0;
 for(const [path,spec] of Object.entries(files)){
  if(path.endsWith('.au')&&spec.audio){
   const raw=await readFile(join(root,spec.audio));
   const wav=new DataView(auToWav(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)));
   assert.equal(wav.getUint32(0),0x52494646);auFiles++;
  }
 }
 console.log(JSON.stringify({classicBoot:'passed',titleCommands,selectorCommands,lockedModeDialog:'passed',tank1:'passed',boardCommands,pauseResume:'passed',victory:'passed',victoryTicks,stinkyHatch:'passed',level2:'passed',level2Ticks,alienCount,shotCount,nikoHatch:'passed',checkpoint:'passed',auFilesDecoded:auFiles}));
 manager.Dispose();
}

