import {Sylv} from '../dist/gameplay/Level2Entities.js';
import {interceptBallPosition} from '../dist/gameplay/StanleyMotion.js';
import {newAlienMotion} from '../dist/gameplay/AlienMotion.js';
import {spawnProjectileTrail,spawnProjectileBurst} from '../dist/gameplay/VirtualCombatEffects.js';
import {spawnVirtualDeath,spawnEscapeFlash} from '../dist/gameplay/VirtualCombatEffects.js';
import {drawVirtualCombatEffects} from '../dist/screens/VirtualCombatEffectsDrawing.js';
import {newLeader} from '../dist/gameplay/VirtualBilaterusMotion.js';
import {virtualFishPrice} from '../dist/gameplay/VirtualTank.js';
import {drawVirtualAlien} from '../dist/screens/VirtualAlienDrawing.js';
import {drawVirtualPrey} from '../dist/screens/VirtualPreyDrawing.js';
import {VT_ALIENS} from '../dist/gameplay/VirtualCombat.js';
import {drawVirtualPet} from '../dist/screens/VirtualPetDrawing.js';
import {VirtualTankModel} from '../dist/gameplay/VirtualTank.js';
import {newVirtualPetRuntime} from '../dist/gameplay/VirtualPetState.js';
import {spawnVirtualAlien} from '../dist/gameplay/VirtualCombat.js';
import {drawHelpArt} from '../dist/screens/HelpArt.js';
// SPDX-License-Identifier: AGPL-3.0-only
// CPU smoke test over decoded files produced from the caller's own game ZIP.
import {readFile} from 'node:fs/promises';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {CampaignRandomTrace,nextAuditState,assertAuditState} from './campaign-random-trace.mjs';
import {playPostgameEntry} from './bonus-adventure-replay.mjs';
import {join} from 'node:path';
import {ResourceManager,ResourceManifest,ImageLoader,Image,RecordingRenderer,Graphics,auToWav,UnicodeFallbackFont} from 'poplib-web';
import {ClassicGame,TitleScreen,GameSelector,NoticeDialog,Board,TankMenu,HatchScreen,PetsScreen,BonusRoundScreen,loadProfile,Gus,Destructor,Psychosquid,Ulysees,EnergyBall,Bilaterus,Cyrax,MiniSylv,InterludeScreen,BonusResultsScreen,PrestoDialog,TankScreen,HighScoreScreen,loadTrialRecords,loadChallengeRecords,StoryScreen,exportBackup,parseBackup,importBackup,parseStoryText,VirtualTankScreen,VirtualStoreScreen,VirtualFishScreen,VirtualOptionsScreen,STORE_RECTS,VT_ALIEN_ART,virtualDay,parseFishBiographyCatalog,fishBiography,OptionsDialog,loadFishSongs,toneEvents,classicMusicCue,ProfileManager,profileKey,newProfile,saveProfile,makeRunRandom,captureRun,restoreRun,BonusRound,Tank1Model,bindLocale,Localizer,lt,localizer,HelpScreen,HELP_TOPICS,earnedTrophy,trophyPreview,loadAdventureRecords,recordAdventureResult,defaultAdventureRecords,unlockChallengeStory,PROJECT_VERSION,storeDescription} from '../dist/index.js';
import assert from 'node:assert/strict';
import {trialPlayer} from '../tests/helpers/time-trial-player.mjs';
import {challengePlayer} from '../tests/helpers/challenge-player.mjs';
const root=process.argv[2], files=JSON.parse(await readFile(join(root,'index.json'),'utf8'));
const source={
 paths:Object.keys(files),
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
const maskPairs=[['TITLEPAGEMASK','TITLEPAGE',384,388],...Array.from({length:6},(_,i)=>['TANKMASK'+(i+1),'AQUARIUM'+(i+1),0,365])];
const imageSpecs=new Map(manifest.resources.filter(r=>r.kind==='Image').map(r=>[r.id,r]));
const pixelPaths=new Set(maskPairs.flatMap(([mask,bg])=>[mask,bg]).map(id=>imageSpecs.get('IMAGE_'+id)?.path));
let nextSound=0;
const makeManager=()=>new ResourceManager(new ImageLoader(source,(p,path)=>new Image(p.width,p.height,pixelPaths.has(path)?p:undefined)),async r=>{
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
 const tracePath=process.env.WINFISH_CAMPAIGN_TRACE;
 const replayPath=process.env.WINFISH_BONUS_REPLAY;
 const feedingPolicy=process.env.WINFISH_FEEDING_POLICY??'legacy';
 if(!replayPath&&feedingPolicy!=='legacy')throw Error('Alternate feeding requires diagnostic replay');
 const replay=replayPath?JSON.parse(readFileSync(replayPath,'utf8')):null;
 if(replay&&(!replay.bonusEntry||replay.schema!==1))throw Error('Replay requires a captured campaign bonus entry');
 const trace=tracePath||replay?new CampaignRandomTrace(2026):null;
 const evidence={schema:1,kind:replay?'bonus-replay':'campaign',records:trace?.records??[]};
 let seed=2026;const random=()=>{const before=seed;seed=nextAuditState(seed);trace?.record(before,seed);return seed/4294967296;};
 const checkpoints=new Map(replay?.bonusEntry.storage??[]),storage={getItem:k=>checkpoints.get(k)??null,setItem:(k,v)=>checkpoints.set(k,v)};
 const flushTrace=()=>{if(tracePath){const tmp=tracePath+'.tmp';writeFileSync(tmp,JSON.stringify(evidence,null,2)+'\n');renameSync(tmp,tracePath);}};
 const mark=(label,details={})=>{if(trace){trace.mark(label,seed,details);flushTrace();}};
 const storyText=process.argv[3]?parseStoryText(await readFile(process.argv[3],'utf8')):undefined;
 let virtualNow=new Date(2026,0,15,12).getTime(),nextFishName=null;
 const game=new ClassicGame(renderer,manager,{random,storage,storyText,now:()=>virtualNow,requestFishName:(initial,done)=>{done(nextFishName??initial);nextFishName=null;}});

 await game.Boot();
 if(replay){
  // Diagnostic-only path: rebuild a selector from the captured profile,
  // then replay the exact postgame UI prefix. Restore the recorded seed
  // after constructing the selector (the selector can consume draws).
  game.showSelector();
  seed=assertAuditState(replay.bonusEntry.selectorSeed);
  const wm=game.mWidgetManager,click=(x,y)=>{wm.MouseDown(x,y);wm.MouseUp(x,y);};
  const result=playPostgameEntry({game,manager,renderer,Board,PetsScreen,PrestoDialog,captureRun,click,mark,diagnostic:true,feedingPolicy,observeFeeding:true,
   beforeStart:()=>{seed=assertAuditState(process.env.WINFISH_BONUS_SEED===undefined?replay.bonusEntry.boardSeed:Number(process.env.WINFISH_BONUS_SEED));}});
  evidence.replay={source:replayPath,boardSeed:assertAuditState(process.env.WINFISH_BONUS_SEED===undefined?replay.bonusEntry.boardSeed:Number(process.env.WINFISH_BONUS_SEED)),outcome:result.outcome,ticks:result.m.tickCount,drops:result.secondDrops,feedingPolicy};
  evidence.feeding=result.feeding;
  flushTrace();console.log(JSON.stringify(evidence));
  process.exit(0); // Diagnostic outcomes are reported, not a full audit pass.
 }
 mark('boot');
 const maskResults=[];
 for(const [maskId,bgId,x,y] of maskPairs){
  const mask=manager.GetImageThrow('IMAGE_'+maskId).source,bg=manager.GetImageThrow('IMAGE_'+bgId).source;
  const decoded=await manager.imageLoader.resolvePixels(imageSpecs.get('IMAGE_'+maskId).path);
  assert.deepEqual([mask.width,mask.height],[Math.min(decoded.width,bg.width-x),Math.min(decoded.height,bg.height-y)]);
  for(let row=0;row<mask.height;row++)for(let col=0;col<mask.width;col++){
   const i=(row*mask.width+col)*4,b=((y+row)*bg.width+x+col)*4,a=(row*decoded.width+col)*4;
   assert.ok(mask.data[i]===bg.data[b]&&mask.data[i+1]===bg.data[b+1]&&mask.data[i+2]===bg.data[b+2]&&mask.data[i+3]===decoded.data[a+3],`${maskId} at ${col},${row}`);
  }
  maskResults.push({id:maskId,width:mask.width,height:mask.height,pixels:mask.width*mask.height});
 }
 let helpFrames=0;
 for(let page=0;page<8;page++)for(let row=0;row<4;row++)for(const tick of [0,19,20,53,54,149]){
  const gfx=new Graphics(640,480);drawHelpArt(gfx,manager,page,row,tick,88,130);
  assert.ok(gfx.commands.some(c=>c.kind==='image'),`Empty help art ${page}/${row}/${tick}`);
  for(const c of gfx.commands.filter(c=>c.kind==='image'))assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight);
  helpFrames++;
 }
 const petFixture={...newProfile('PetAtlasProbe'),unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6};
 const petModel=new VirtualTankModel(petFixture,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 petModel.data.attractor=true;petModel.data.attractorOn=true;
 petModel.data.petRuntime=Array.from({length:24},newVirtualPetRuntime);
 let petFrames=0;
 for(let id=0;id<24;id++){
  petModel.setPets([id]);const state=petModel.data.petRuntime[id];
  for(const phase of ['idle','turn','action','battle']){
   const d=petModel.data;d.tick=123;d.petTimers[id]=phase==='action'?(id===1?1234:id===3?735:id===8?1302:id===11?1200:id===16?3000:40):0;
   d.combat.alien=phase==='battle'?spawnVirtualAlien('sylv',1):null;
   Object.assign(state,{turn:phase==='turn'?12:0,hide:phase==='battle'?9:0,spit:phase==='action'?7:0,gashBite:phase==='action'?8:0,walterTicks:phase==='action'?25:0,ampClicks:phase==='action'?1:0,brinkRest:phase==='action'?80:0,nikoCollected:phase==='action'});
   d.food=phase==='action'&&id===9?[{x:200,y:200,diet:'guppy',age:100,sheltered:true}]:[];
   const gfx=new Graphics(640,480);drawVirtualPet(gfx,manager,petModel,id);
   for(const c of gfx.commands.filter(c=>c.kind==='image'))assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight,`Pet ${id} ${phase}: ${c.image.mFilePath}`);
   assert.ok(gfx.commands.some(c=>c.kind==='image'));assert.equal(gfx.GetDrawMode(),Graphics.DRAWMODE_NORMAL);
   petFrames++;
  }
 }
 let alienFrames=0,preyFrames=0;
 const probe=(gfx)=>{
  assert.ok(gfx.commands.some(c=>c.kind==='image'));
  for(const c of gfx.commands.filter(c=>c.kind==='image'))assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight,`Combat art: ${c.image.mFilePath} ${JSON.stringify(c.src)}`);
  assert.equal(gfx.GetDrawMode(),Graphics.DRAWMODE_NORMAL);assert.equal(gfx.GetColorizeImages(),false);
 };
 for(const kind of VT_ALIENS)for(const age of [10,15,150,1001]){
  const a=spawnVirtualAlien(kind,1);a.age=age;a.hit=age===150?6:0;
  if(kind==='psychosquid')a.healing=age===1001;
  if(kind==='ulysees')a.launchFlash=age===150?25:0;
  if(a.body){a.body.bones.forEach((b,i)=>{b.x=a.x+(i+1)*18;b.y=a.y;});a.body.passive.x=a.x+136;}
  const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,true);probe(gfx);alienFrames++;
 }
 for(const diet of ['guppy','oscar','ultra'])for(const hunger of [200,550])for(const phase of ['swim','turn','eat']){
  const gfx=new Graphics(640,480);drawVirtualPrey(gfx,manager,{x:250,y:250,diet,age:50,prey:{vx:1,vy:0,hunger,delay:0,entry:0,turn:phase==='turn'?12:0,eat:phase==='eat'?8:0}});
  probe(gfx);preyFrames++;
 }
 let storeCareFrames=0;
 const careProfile={...newProfile('StoreCareAtlasProbe'),shells:100000,unlockedPets:[13]};
 const careModel=new VirtualTankModel(careProfile,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 for(const variant of [0,1]){
  careModel.data.offers[5]={kind:'fish',species:'bi',color:'normal',tint:0xffffff,price:10000,biVariant:variant};
  careModel.data.bought[5]=false;
  const storeScreen=new VirtualStoreScreen(manager,careModel,()=>{},()=>{},()=>{}),gfx=new Graphics(640,480);
  storeScreen.Draw(gfx);probe(gfx);
  assert.ok(gfx.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BILATERUS')&&c.src.mY===(variant===0?400:160)));
  storeCareFrames++;
  assert.ok(careModel.purchase(5,'Bi '+variant));
 }
 assert.ok(careModel.purchase(0,'Guppy'));
 careModel.setPets([13]);
 const careFish=careModel.data.fish.at(-1);careFish.fedToday=3;careFish.hunger=200;
 const tankScreen=new VirtualTankScreen(manager,careModel,()=>{},()=>{});
 let gfx=new Graphics(640,480);tankScreen.Draw(gfx);probe(gfx);
 assert.ok(!gfx.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_HUNGRYSWIM')));
 storeCareFrames++;
 const optionsScreen=new VirtualOptionsScreen(manager,careModel,()=>{},()=>{},()=>{});
 optionsScreen.ButtonDepress(6);assert.equal(careModel.data.alwaysShowHungry,true);
 gfx=new Graphics(640,480);tankScreen.Draw(gfx);probe(gfx);
 assert.ok(gfx.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_HUNGRYSWIM')));
 storeCareFrames++;
 let ownedFishFrames=0,bonusFeedbackFrames=0;
 const poseProfile={...newProfile('OwnedPoseProbe'),shells:900000};
 const poseModel=new VirtualTankModel(poseProfile,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 const poseScreen=new VirtualTankScreen(manager,poseModel,()=>{},()=>{});
 for(const species of ['guppy','oscar','penta','grubber','gekko','breeder','ultra','bi','ball','sylvester']){
  poseModel.data.offers[5]={kind:'fish',species,color:'normal',tint:0xffffff,price:virtualFishPrice(species,'normal')};
  poseModel.data.bought[5]=false;poseModel.data.fish=[];
  assert.ok(poseModel.purchase(5,'Pose '+species));const f=poseModel.data.fish[0];
  f.size=['breeder','guppy','ball','sylvester'].includes(species)?2:0;
  for(const hungry of [false,true])for(const phase of ['swim','turn','eat','growth']){
   f.x=180;f.y=180;f.frame=4;f.fedToday=0;f.hunger=hungry?200:550;
   f.animation={turn:phase==='turn'&&!['penta','grubber'].includes(species)?6:0,eat:phase==='eat'?8:0,grow:phase==='growth'?10:0,swim:8,right:true,biFlip:false,hungerFade:0,hungerShowing:false};
   const gfx=new Graphics(640,480);poseScreen.Draw(gfx);probe(gfx);ownedFishFrames++;
   const art=species==='guppy'||species==='oscar'?(hungry?'HUNGRY':'SMALL')+(phase==='turn'?'TURN':phase==='eat'?'EAT':'SWIM'):
    species==='breeder'?hungry?'HUNGRYBREEDER':'BREEDER':
    ({penta:'STARCATCHER',grubber:'GRUBBER',gekko:'GEKKO',ultra:'ULTRA',bi:'BILATERUS',ball:'BALLS',sylvester:'SYLV'})[species];
   const cmd=gfx.commands.find(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+art));
   assert.ok(cmd,`Permanent fish ${species} ${phase} ${hungry}`);
   if(species==='breeder'&&phase==='eat')assert.equal(cmd.src.mY,hungry?880:640);
   if(species==='gekko'&&phase==='eat')assert.equal(cmd.src.mY,hungry?480:160);
   if(species==='grubber'&&phase==='eat')assert.equal(cmd.src.mY,hungry?320:80);
   if(species==='ball'&&phase==='swim')assert.equal(cmd.dest.mWidth,50);
  }
  if(species==='guppy'||species==='oscar'){
   f.color='colored';f.palette=species==='guppy'?[0xff6600,0x33ff33]:[0x33ff33,0x3366ff,0xff5500];
   f.hunger=550;
   for(const phase of ['turn','eat']){
    f.animation.turn=phase==='turn'?10:0;f.animation.eat=phase==='eat'?8:0;f.animation.grow=0;
    const gfx=new Graphics(640,480);poseScreen.Draw(gfx);probe(gfx);ownedFishFrames++;
    const commands=gfx.commands.filter(c=>c.kind==='image');
    if(species==='guppy')for(const id of [1,2,3])assert.ok(commands.some(c=>c.image===manager.GetImage('IMAGE_SIM'+phase.toUpperCase()+id)));
    else assert.ok(commands.some(c=>c.image===manager.GetImage('IMAGE_SIMCARNIVORE')&&c.src.mY===(phase==='turn'?560:880)&&c.mode===Graphics.DRAWMODE_NORMAL));
   }
  }
 }
 const bonusScreen=new BonusRoundScreen(manager,()=>{},()=>{},()=>.5);
 bonusScreen.model.start();bonusScreen.model.notes=[{x:250,y:210,kind:2,age:8,multiplier:2},{x:320,y:220,kind:4,age:12,multiplier:25}];
 const bonusGfx=new Graphics(640,480);bonusScreen.Draw(bonusGfx);probe(bonusGfx);bonusFeedbackFrames++;
 assert.ok(bonusGfx.commands.length>8);
 let combatPetFrames=0;
 for(const [id,fields,expectedRow,battle] of [
  [2,{turn:8},3,true],[7,{vx:0},1,true],[7,{vx:2},0,true],
  [9,{guarding:true,guardTicks:115},2,true],[9,{guarding:true,guardTicks:60},2,true],
  [9,{guarding:false,guardTicks:28},2,false],[14,{skillPose:12},1,false],
  [17,{gashBite:6},2,true],[22,{guardTicks:4},5,true],[22,{guardTicks:10,skillPose:7},4,true],
  [22,{guardTicks:10,turn:6},3,true],[22,{guardTicks:5},5,false]
 ]){
  petModel.setPets([id]);const d=petModel.data;d.combat.alien=battle?spawnVirtualAlien('sylv',1):null;
  const state=d.petRuntime[id]=newVirtualPetRuntime();Object.assign(state,fields);
  const gfx=new Graphics(640,480);drawVirtualPet(gfx,manager,petModel,id);probe(gfx);
  const c=gfx.commands.find(c=>c.kind==='image');
  assert.equal(c.src.mY,expectedRow*80,`Combat pet pose ${id}`);
  combatPetFrames++;
 }
 petModel.setPets([22]);petModel.data.combat.alien=spawnVirtualAlien('destructor',1);
 petModel.data.combat.projectiles=[{kind:'missile',x:410,y:200,vx:0,vy:0,age:30,reflected:false,targetId:1,intercept:{x:150,y:140,age:5,duration:20,variant:2}}];
 petModel.data.food=[{x:520,y:180,diet:'guppy',age:100,preyId:1}];
 petModel.data.combat.stanleyBall={x:200,y:200,vx:1,vy:1,age:5,variant:1};
 const combatPetGfx=new Graphics(640,480);
 new VirtualTankScreen(manager,petModel,()=>{},()=>{}).Draw(combatPetGfx);probe(combatPetGfx);
 assert.equal(combatPetGfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BALLS')).length,2);
 combatPetFrames++;
 let setupFrames=0,prestoMorphFrames=0;
 const setupProfile={...newProfile('SetupProbe'),shells:900000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6};
 const setupModel=new VirtualTankModel(setupProfile,()=>{},()=>.5,()=>new Date(2026,0,15,12).getTime());
 assert.ok(setupModel.purchase(2));
 const setupScreen=new VirtualOptionsScreen(manager,setupModel,()=>{},()=>{},()=>{});
 const setupTank=new VirtualTankScreen(manager,setupModel,()=>{},()=>{});
 for(const enabled of [true,false]){
  assert.equal(setupModel.bubbulatorVisible,enabled);
  let gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
  assert.equal(gfx.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BUBBULATOR')),enabled);setupFrames++;
  gfx=new Graphics(640,480);setupScreen.Draw(gfx);probe(gfx);setupFrames++;
  setupScreen.ButtonDepress(7);
 }
 setupScreen.ButtonDepress(8);assert.equal(setupModel.shellDropsAllowed,false);
 assert.equal(setupModel.capacity,20);
 assert.ok(setupModel.setPets([19]));assert.ok(setupModel.morphPresto(6));
 for(const ticks of [20,10,1]){
  setupModel.petRuntime(19).morph.ticks=ticks;
  const gfx=new Graphics(640,480);drawVirtualPet(gfx,manager,setupModel,19);probe(gfx);
  const glow=gfx.commands.find(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_PRESTO'));
  assert.ok(glow);assert.equal(glow.src.mY,160);assert.equal(glow.src.mX,Math.floor((20-ticks)/2)*80);
  assert.equal(glow.mode,Graphics.DRAWMODE_ADDITIVE);prestoMorphFrames++;
 }
 let combatMotionFrames=0;
 for(const head of [0,1])for(const turn of [12,-12]){
  const a=spawnVirtualAlien('bilaterus',1);a.age=200;a.head=head;a.body.leader={...newLeader(1),turn};
  const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,false);probe(gfx);
  const last=gfx.commands.filter(c=>c.kind==='image').at(-1);
  assert.equal(last.src.mY,head===0?320:80);combatMotionFrames++;
 }
 for(const headCount of [2,1]){
  const owner={},a=spawnVirtualAlien('bilaterus',1);a.age=200;a.heads=headCount;a.head=headCount===2?0:1;
  if(headCount===1)a.body.passive=null;
  spawnVirtualDeath(owner,100,a);
  const gfx=new Graphics(640,480);drawVirtualCombatEffects(gfx,manager,owner,105);probe(gfx);
  const c=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BILATERUS'));
  assert.equal(c.length,headCount===2?1:7);
  assert.equal(c[0].src.mY,headCount===2?320:80);combatMotionFrames++;
 }
 {
  const owner={},a=spawnVirtualAlien('gus',1);spawnVirtualDeath(owner,100,a);
  const gfx=new Graphics(640,480);drawVirtualCombatEffects(gfx,manager,owner,106);probe(gfx);
  assert.ok(gfx.commands.some(c=>c.kind==='image'&&['IMAGE_SMOKETINY','IMAGE_SMOKESMALL'].some(id=>c.image===manager.GetImage(id))));
  combatMotionFrames++;
 }
 for(const age of [1,8,14]){
  const owner={},a=spawnVirtualAlien('bilaterus',1);spawnEscapeFlash(owner,100,a);
  const gfx=new Graphics(640,480);drawVirtualCombatEffects(gfx,manager,owner,100+age);probe(gfx);
  const c=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_LASERS'));
  assert.equal(c.length,9);assert.equal(c[0].src.mX,Math.min(9,age-1)*80);
  combatMotionFrames++;
 }
 {
  setupModel.data.combat.alien=null;setupModel.data.combat.stanleyBall={x:220,y:200,vx:-1,vy:2,age:12,variant:3,bounced:true,spin:16};
  const gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
  const c=gfx.commands.find(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BALLS'));
  assert.ok(c);assert.equal(c.src.mX,400);assert.equal(c.src.mY,150);combatMotionFrames++;
 }
 let ordinaryMotionFrames=0,projectileEffectFrames=0;
 for(const kind of ['sylv','balrog','gus','destructor','ulysees','psychosquid']){
  const a=spawnVirtualAlien(kind,1);a.age=100;a.motion=newAlienMotion(a);
  for(const turn of [kind==='ulysees'?12:6,kind==='ulysees'?-12:-6]){
   a.motion.turn=turn;a.motion.frame=3;
   const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,false);probe(gfx);
   assert.equal(gfx.commands[0].src.mY,160);ordinaryMotionFrames++;
  }
  a.age=10;a.motion.turn=0;
  const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,false);probe(gfx);
  assert.equal(gfx.commands[0].dest.mWidth,80);ordinaryMotionFrames++;
 }
 for(const [transition,healing,turn,row] of [[9,true,0,4],[0,true,0,2],[0,true,6,3],[9,false,0,4]]){
  const a=spawnVirtualAlien('psychosquid',1);a.age=100;a.healing=healing;a.hit=healing?8:0;
  a.motion={...newAlienMotion(a),transition,turn,frame:3};
  const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,false);probe(gfx);
  assert.equal(gfx.commands[0].src.mY,row*160);assert.equal(gfx.commands.filter(c=>c.kind==='image').length,1);ordinaryMotionFrames++;
 }
 {
  const a=spawnVirtualAlien('gus',1);a.age=100;a.hit=10;a.motion=newAlienMotion(a);
  const gfx=new Graphics(640,480);drawVirtualAlien(gfx,manager,a,false);probe(gfx);
  assert.equal(gfx.commands[0].src.mY,320);assert.equal(gfx.commands[0].src.mX,1440);assert.equal(gfx.commands.filter(c=>c.kind==='image').length,1);
  ordinaryMotionFrames++;
 }
 for(const reflected of [false,true]){
  setupModel.data.combat.alien=spawnVirtualAlien('ulysees',1);setupModel.data.combat.alien.age=100;
  setupModel.data.combat.stanleyBall=undefined;
  setupModel.data.combat.projectiles=[{kind:'energy',x:300,y:220,vx:1,vy:1,age:20,reflected}];
  const gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
  const c=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_ENERGYBALL'));
  assert.equal(c.length,2);assert.equal(c[1].src.mX,400);assert.ok(c.every(c=>c.mode===Graphics.DRAWMODE_ADDITIVE));projectileEffectFrames++;
 }
 {
  const owner={},p={kind:'missile',x:300,y:220,vx:1,vy:1,age:20,reflected:false};
  for(let t=1;t<=20;t++)spawnProjectileTrail(owner,t,p);
  spawnProjectileBurst(owner,20,p);
  const gfx=new Graphics(640,480);drawVirtualCombatEffects(gfx,manager,owner,25);probe(gfx);
  assert.ok(gfx.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SMOKEMISSILE')));
  assert.ok(gfx.commands.some(c=>c.kind==='image'&&['IMAGE_EXPLOSION','IMAGE_EXPLOSIONSMALL','IMAGE_EXPLOSIONTINY'].some(id=>c.image===manager.GetImage(id))));
  projectileEffectFrames++;
 }
 let combatIndicatorFrames=0,sharedAlienFrames=0;
 {
  const d=setupModel.data,cross=manager.GetImage('IMAGE_CROSSHAIR'),misc=manager.GetImage('IMAGE_MISCITEMS');
  setupModel.setPets([]);d.combat.alien=spawnVirtualAlien('ulysees',1);d.combat.alien.age=100;
  d.food=[
   {x:180,y:230,diet:'guppy',age:100,preyId:1,prey:{vx:0,vy:0,hunger:200,entry:0,delay:0}},
   {x:440,y:250,diet:'ultra',age:100,preyId:2,prey:{vx:0,vy:0,hunger:200,entry:0,delay:0}}
  ];
  d.combat.projectiles=[
   {kind:'missile',x:300,y:210,vx:1,vy:0,age:9,reflected:false,targetId:1},
   {kind:'energy',x:320,y:260,vx:1,vy:1,age:17,reflected:true,targetId:2}
  ];
  for(const pets of [[],[13],[19]]){
   assert.ok(setupModel.setPets(pets));if(pets[0]===19)assert.ok(setupModel.morphPresto(13));
   const gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
   const marks=gfx.commands.filter(c=>c.kind==='image'&&c.image===cross);
   assert.equal(marks.length,2);assert.ok(marks.every(c=>c.mode===Graphics.DRAWMODE_ADDITIVE));
   assert.deepEqual(marks.map(c=>[c.dest.mX,c.dest.mY,c.src.mX]),[[140,190,160],[400,210,320]]);
   const hunger=gfx.commands.filter(c=>c.kind==='image'&&c.image===misc&&c.src.mX===144);
   assert.equal(hunger.length,pets.length?2:0);
   combatIndicatorFrames++;
  }
  d.food[0].sheltered=true;
  const gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
  assert.equal(gfx.commands.filter(c=>c.kind==='image'&&c.image===cross).length,1);combatIndicatorFrames++;
 }
 for(const mode of ['adventure','challenge','time-trial']){
  const board=new Board(manager,()=>{},()=>{},makeRunRandom(2026),5,[13],4,0,false,Array.from({length:24},(_,i)=>i),3,undefined,mode);
  const m=board.model,cross=manager.GetImage('IMAGE_CROSSHAIR');
  m.nextInvader='destructor-ulysees';m.alienSpawnX=160;m.alienSpawnY=120;m.alienSpawnX2=420;m.alienSpawnY2=180;m.alienTimer=225;
  const before=captureRun(m),gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
  assert.deepEqual(captureRun(m),before);
  const marks=gfx.commands.filter(c=>c.kind==='image'&&c.image===cross);
  assert.equal(marks.length,2);assert.deepEqual(marks.map(c=>[c.dest.mX,c.dest.mY,c.src.mX]),[[200,320,0],[460,320,160]]);
  combatIndicatorFrames++;
  m.alienTimer=226;
  const hidden=new Graphics(640,480);board.Draw(hidden);probe(hidden);
  assert.equal(hidden.commands.filter(c=>c.kind==='image'&&c.image===cross).length,0);combatIndicatorFrames++;
 }
 {
  const board=new Board(manager,()=>{},()=>{},makeRunRandom(2026),5,[],4);
  const m=board.model,f=m.livestock[0],a=new Ulysees(300,1);
  a.spawn=0;m.aliens=[a];const p=new EnergyBall(280,180,f);p.reflected=true;p.age=12;m.missiles=[p];
  const gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
  const marks=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_CROSSHAIR'));
  assert.equal(marks.length,1);assert.equal(marks[0].src.mX,240);assert.equal(marks[0].mode,Graphics.DRAWMODE_ADDITIVE);combatIndicatorFrames++;
 }
 {
  const board=new Board(manager,()=>{},()=>{},makeRunRandom(2026),5,[13],4);
  const m=board.model;
  for(const [kind,a,spawn,hit,healing,row,draws] of [
   ['GUS',new Gus(200,150,1),0,10,false,2,1],
   ['PSYCHOSQUID',new Psychosquid(200,150,1,()=>0),0,8,true,2,1],
   ['DESTRUCTOR',new Destructor(200,1),0,8,false,0,2],
   ['DESTRUCTOR',new Destructor(200,1),5,0,false,0,1],
   ['DESTRUCTOR',new Destructor(200,1),15,0,false,0,0]
  ]){
   a.spawn=spawn;a.hitFlash=hit;if(healing)a.healing=true;
   m.aliens=[a];const gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
   const cells=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+kind));
   assert.equal(cells.length,draws);if(draws)assert.equal(cells[0].src.mY,row*160);
   const tubes=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_HEALTHBARTUBE'));
   assert.equal(tubes.length,spawn?0:1);sharedAlienFrames++;
  }
 }
 let stanleyCrossModeFrames=0;
 {
  const art=manager.GetImage('IMAGE_BALLS');
  for(const mode of ['adventure','time-trial','challenge']){
   const board=new Board(manager,()=>{},()=>{},makeRunRandom(2026),5,[],3,0,false,Array.from({length:24},(_,i)=>i),3,undefined,mode);
   const m=board.model;
   m.stanleyBalls.push({x:220,y:180,vx:-1,vy:2,age:12,variant:3,bounced:true,spin:16});
   let before=captureRun(m),gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
   let cell=gfx.commands.find(c=>c.kind==='image'&&c.image===art);
   assert.ok(cell);assert.deepEqual([cell.src.mX,cell.src.mY,cell.dest.mX,cell.dest.mY],[400,150,220,180]);
   assert.deepEqual(captureRun(m),before);stanleyCrossModeFrames++;
   const target=m.fish[0],a=new Destructor(300,1);a.spawn=0;m.aliens=[a];
   const missile=new EnergyBall(320,180,target);m.missiles=[missile];
   m.stanleyBalls.length=0;m.stanleyBalls.push({x:100,y:120,age:5,variant:1,intercept:missile,duration:10});
   before=captureRun(m);gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
   cell=gfx.commands.find(c=>c.kind==='image'&&c.image===art);
   const q=interceptBallPosition({x:125,y:145,age:5,duration:10,variant:1},360,220);
   assert.ok(cell);assert.deepEqual([cell.src.mX,cell.src.mY,cell.dest.mX,cell.dest.mY],[250,50,Math.trunc(q.x)-25,Math.trunc(q.y)-25]);
   assert.deepEqual(captureRun(m),before);stanleyCrossModeFrames++;
  }
 }
 let migratedPoseFrames=0,missileOnlyFrames=0;
 {
  const board=new Board(manager,()=>{},()=>{},makeRunRandom(2026),5,[],3);
  const m=board.model;
  for(const [a,id] of [[new Sylv(240,180,1,true),'SYLV'],[new Sylv(240,180,1,true,true),'BALROG'],
    [new Gus(240,180,1),'GUS'],[new Psychosquid(240,180,1,()=>50),'PSYCHOSQUID']]){
   Object.assign(a,{spawn:0,age:200,vx:-2,vy:0,prev:1,swim:0});m.aliens=[a];
   a.tick([]);assert.equal(a.turn,9);assert.equal(a.frame,0);
   const before=captureRun(m),gfx=new Graphics(640,480);board.Draw(gfx);probe(gfx);
   const cells=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+id));
   assert.equal(cells.length,1);assert.equal(cells[0].src.mY,160);assert.equal(cells[0].src.mX,0);
   assert.deepEqual(captureRun(m),before);migratedPoseFrames++;
  }
 }
 {
  const d=setupModel.data;
  setupModel.setPets([]);d.attractor=true;d.attractorOn=true;d.combat.alien=null;
  d.combat.timer=275;delete d.combat.stanleyBall;
  d.food=[{x:470,y:220,diet:'guppy',age:100,preyId:1,prey:{vx:0,vy:0,hunger:700,entry:0,delay:0}}];
  for(const kind of ['missile','energy']){
   d.combat.projectiles=[{x:300,y:220,kind,vx:1,vy:0,age:20,reflected:false,targetId:1}];
   const before=JSON.stringify(d.combat),gfx=new Graphics(640,480);setupTank.Draw(gfx);probe(gfx);
   const locks=gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_CROSSHAIR'));
   assert.equal(locks.length,1);assert.deepEqual([locks[0].dest.mX,locks[0].dest.mY],[430,180]);
   assert.equal(gfx.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+(kind==='energy'?'ENERGYBALL':'MISSILE'))).length,kind==='energy'?2:1);
   assert.equal(JSON.stringify(d.combat),before);missileOnlyFrames++;
  }
 }
 const visualFeedback={maskResults,maskPixels:maskResults.reduce((sum,m)=>sum+m.pixels,0),helpFrames,petFrames,alienFrames,preyFrames,storeCareFrames,ownedFishFrames,bonusFeedbackFrames,combatPetFrames,setupFrames,prestoMorphFrames,combatMotionFrames,ordinaryMotionFrames,projectileEffectFrames,combatIndicatorFrames,sharedAlienFrames,stanleyCrossModeFrames,migratedPoseFrames,missileOnlyFrames};
 console.log('Visual feedback audit:',JSON.stringify(visualFeedback));
 const runProbes={count:0,kinds:{},maxBytes:0,entityTags:[]},probeTags=new Set();
 const baseStep=game.Step.bind(game);let previousModel=null,previousTick=-1;
 game.Step=delta=>{
   const count=baseStep(delta),screen=game.mWidgetManager.mWidgets[0],m=screen instanceof Board||screen instanceof BonusRoundScreen?screen.model:null;
   if(m&&!(m instanceof Tank1Model&&(m.won||m.waiting==='gameover'))&&!(m instanceof BonusRound&&m.finished)&&
     (m!==previousModel||m.tickCount%600===0&&m.tickCount!==previousTick)){
     try{
      const snap=captureRun(m),back=captureRun(restoreRun(snap,()=>0));
      assert.deepEqual(back,snap);
      runProbes.count++;const k=snap.kind==='bonus'?'bonus':m.mode;runProbes.kinds[k]=(runProbes.kinds[k]??0)+1;
      runProbes.maxBytes=Math.max(runProbes.maxBytes,JSON.stringify(snap).length);
      for(const e of snap.entities)probeTags.add(e.tag);
     }catch(e){throw Error(`Live snapshot probe ${m.mode??'bonus'} ${m.tank}-${m.level} tick ${m.tickCount}: ${e.message}`);}
     previousModel=m;previousTick=m.tickCount;
   }
   return count;
 };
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
 mark('board.entry:1-1',{tank:1,level:1,tick:board.model.tickCount,mode:board.model.mode});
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
 mark('board.entry:1-2',{tank:1,level:2,tick:second.model.tickCount,mode:second.model.mode});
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

 const level2Ticks=second.model.tickCount;
 click(320,458);game.Step(28);
 const third=wm.mWidgets[0];assert.ok(third instanceof Board);assert.equal(third.model.level,3);
 const m=third.model;
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
 assert.ok(m.niko&&m.stinky);assert.equal(m.eggPrice,2000);
 let thirdBattles=0,pearls=0,oscarBought=false,upgrade=false,renderedOscar=false,renderedPearl=false;
 for(let i=0;i<80000&&!m.won;i++){
  if(m.paused)throw Error('Unexpected level-three pause');
  if(m.alien&&!m.alien.hitFlash){
    const a=m.alien;click(a.x+80,a.y+80);if(!m.alien)thirdBattles++;
  }
  for(const c of [...m.coins])if(!c.collected&&!c.removed){
    click(c.x+36,c.y+36);if(c.kind==='pearl'&&c.collected)pearls++;
  }
  if(m.oscarUnlocked&&!oscarBought&&m.money>=1150){click(245,32);oscarBought=m.oscars.length>0;}
  if(m.weaponUnlocked&&!upgrade&&m.money>=1100){click(390,32);upgrade=m.weaponLevel>2;}
  if(m.foodQualityUnlocked&&m.foodType===0&&m.money>=300)click(115,32);
  if(m.foodQuantityUnlocked&&m.foodLimit===1&&m.money>=400)click(170,32);
  if(m.guppyUnlocked&&m.money>=200&&m.oscars.length&&!m.fish.some(f=>f.size===0))click(45,32);
  if(m.eggUnlocked&&m.money>=2100)click(465,32);
  if(!m.alien&&!m.won&&m.food.length<m.foodLimit){
    const target=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
    if(target&&target.hunger<490)click(Math.max(31,Math.min(586,target.x+25)),Math.max(61,Math.min(399,target.y+18)));
  }
  game.Step(28);
  renderedOscar||=renderer.commands.some(c=>c.kind==='image'&&c.src.mY===320&&['SMALLSWIM','SMALLTURN','SMALLEAT','HUNGRYSWIM','HUNGRYTURN','HUNGRYEAT'].some(name=>c.image===manager.GetImage('IMAGE_'+name)));
  renderedPearl||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_PEARL'));
 }
 assert.ok(m.won,`Tank 1-3 widget-input run failed: money=${m.money}, eggs=${m.eggPieces}, fish=${m.fish.length}, oscar=${m.oscars.length}, ticks=${m.tickCount}`);
 assert.ok(oscarBought&&upgrade&&thirdBattles>0&&pearls>0&&renderedOscar&&renderedPearl);
 const itchy=wm.mWidgets[0];assert.ok(itchy instanceof HatchScreen);assert.equal(itchy.petId,2);
 for(let i=0;i<175;i++)game.Step(28);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_ITCHY')));
 assert.deepEqual(loadProfile('Player',storage).unlockedPets,[0,1,2]);assert.equal(loadProfile('Player',storage).level,4);

 const level3Ticks=m.tickCount;
 click(320,458);game.Step(28);
 const fourth=wm.mWidgets[0];assert.ok(fourth instanceof Board);assert.equal(fourth.model.level,4);
 assert.ok(fourth.model.itchy);
 const playLate=(board)=>{
  const m=board.model;
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
  let kills=0,births=0,lastCount=m.aliens.length,dual=false,balrog=false,prego=false,itchy=false;
  let peakFish=m.fish.length;
  for(let i=0;i<180000&&!m.won;i++){
   if(m.paused)throw Error(`Unexpected pause at Tank 1-${m.level}, tick ${m.tickCount}, fish=${m.fish.length}, oscars=${m.oscars.length}`);
   dual||=m.aliens.length>1;
   if(m.aliens.length<lastCount)kills+=lastCount-m.aliens.length;
   lastCount=m.aliens.length;
   for(const a of [...m.aliens])if(!a.hitFlash&&m.aliens.includes(a)){
    const f=[...m.fish,...m.oscars].sort((f,g)=>((f.x+40-a.x-80)**2+(f.y+40-a.y-80)**2)-((g.x+40-a.x-80)**2+(g.y+40-a.y-80)**2))[0];
    click(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+80);
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
   if(m.oscarUnlocked&&!m.oscars.length&&m.money>=1150)click(245,32);
   if(m.weaponUnlocked&&m.weaponLevel<6&&m.money>=1400)click(390,32);
   if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=300)click(115,32);
   if(m.foodQuantityUnlocked&&m.foodLimit<3&&m.money>=400)click(170,32);
   if(m.guppyUnlocked&&m.money>=200&&m.fish.length<3)click(45,32);
   if(m.eggUnlocked&&m.money>=m.eggPrice+300)click(465,32);
   if(!m.alien&&!m.won&&m.food.length<m.foodLimit){
    const f=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
   }
   game.Step(28);
   peakFish=Math.max(peakFish,m.fish.length);
   for(const c of renderer.commands)if(c.kind==='image'){
    balrog||=c.image===manager.GetImage('IMAGE_BALROG');
    prego||=c.image===manager.GetImage('IMAGE_PREGO');
    itchy||=c.image===manager.GetImage('IMAGE_ITCHY');
   }
  }
  assert.ok(m.won,`Tank 1-${m.level} failed: ${m.money}, eggs=${m.eggPieces}, ticks=${m.tickCount}`);
  assert.ok(balrog&&kills>0&&m.weaponLevel>2);
  return {ticks:m.tickCount,kills,dual,balrog,prego,itchy,peakFish};
 };
 const fourthResult=playLate(fourth);assert.ok(fourthResult.itchy);
 const prego=wm.mWidgets[0];assert.ok(prego instanceof HatchScreen);assert.equal(prego.petId,3);
 for(let i=0;i<175;i++)game.Step(28);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_PREGO')));
 assert.equal(loadProfile('Player',storage).level,5);
 click(320,458);game.Step(28);
 const pets=wm.mWidgets[0];assert.ok(pets instanceof PetsScreen);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SCL_PREGO')));
 // Check native under-three confirmation can be cancelled without losing selection.
 click(70,80);click(318,264);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
 click(390,330);assert.equal(wm.mWidgets.length,1);assert.deepEqual([...pets.selection],[0]);
 click(70,163);click(70,329); // Niko and Prego
 click(70,246); // Itchy: no fourth slot
 assert.deepEqual([...pets.selection],[0,1,3]);
 click(318,264);game.Step(28);
 const fifth=wm.mWidgets[0];assert.ok(fifth instanceof Board);assert.equal(fifth.model.level,5);
 assert.deepEqual(fifth.model.selectedPets,[0,1,3]);assert.ok(fifth.model.prego);
 const fifthResult=playLate(fifth);assert.ok(fifthResult.prego);
 const zorf=wm.mWidgets[0];assert.ok(zorf instanceof HatchScreen);assert.equal(zorf.petId,4);
 for(let i=0;i<175;i++)game.Step(28);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_ZORF')));
 assert.equal(loadProfile('Player',storage).level,6);
 click(320,458);game.Step(28);
 const bonus=wm.mWidgets[0];assert.ok(bonus instanceof BonusRoundScreen);
 click(320,210);
 let shellDrawn=false;
 for(let i=0;i<1400&&!bonus.model.finished;i++){
  game.Step(28);
  shellDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SHELLS'));
  // use only actual hit tests, prefer same kind to build a combo.
  const choices=bonus.model.shells.filter(s=>!s.collected&&!s.removed);
  const target=choices.find(s=>s.kind===bonus.model.lastKind)??choices[0];
  if(target)click(target.x+36,target.y+36);
 }
 assert.ok(bonus.model.finished&&shellDrawn&&bonus.model.reward>0);
 const saved=loadProfile('Player',storage);
 assert.equal(saved.tank,2);assert.equal(saved.level,1);assert.equal(saved.shells,200+bonus.model.reward);
 assert.deepEqual(saved.unlockedPets,[0,1,2,3,4]);
 assert.ok(wm.mWidgets[0] instanceof BonusResultsScreen);for(let i=0;i<30;i++)game.Step(28);click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);

 click(465,80);game.Step(28);
 const bonusResult={ticks:bonus.model.tickCount,reward:bonus.model.reward,shells:saved.shells};
 const tank2Results=[],retries=[];
 for(let level=1;level<=5;level++){
  let success=false;
  for(let attempt=1;attempt<=4&&!success;attempt++){
  const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
  // choose Stinky, Niko, Itchy on 2-1/2-2; use Vert on 2-3.
  click(70,80);click(70,163);if(level>=3)click(164,80+83*(level-2));else click(70,246);
  click(318,264);game.Step(28);
  const board=wm.mWidgets[0];assert.ok(board instanceof Board);
  const m=board.model;assert.equal(m.tank,2);assert.equal(m.level,level);
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
  assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM2')));
  let star=false,penta=false,diamond=false,gusFood=0,gusDrawn=false,pentaDrawn=false,defeated=false,missileDrawn=false,destructorDrawn=false,missilesShot=0;
  for(let i=0;i<160000&&!m.won;i++){
   if(m.paused){
    if(m.fish.length===0&&m.pentas.length===0){defeated=true;break;}
    if(wm.mWidgets.at(-1) instanceof NoticeDialog)click(320,330);else throw Error('Unexpected pause');
   }
   if(level>=4){
    missileDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_MISSILE'));
    destructorDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_DESTRUCTOR'));
    if(!(m.alien instanceof Gus))for(const r of [...m.missiles])if(!r.shield&&!r.removed){
      click(r.x+40,r.y+40);if(r.removed)missilesShot++;
    }
   }
   if(m.alien instanceof Gus){
    gusDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_GUS'));
    const a=m.alien;
    if(m.food.length<m.foodLimit){const n=m.food.length;click(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>n)gusFood++;}
   }else for(const a of [...m.aliens])if(!a.hitFlash){
    const f=[...m.fish,...m.pentas].sort((f,g)=>((f.x+40-a.x-80)**2+(f.y+40-a.y-80)**2)-((g.x+40-a.x-80)**2+(g.y+40-a.y-80)**2))[0];
    click(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+(f&&f.y+40<a.y+80?30:125));
   }
   for(const c of [...m.coins])if(!c.collected&&!c.removed){
    if(c.kind==='star'&&m.pentas.length)continue;
    if(c.kind==='penta-diamond')diamond=true;
    click(c.x+36,c.y+36);
   }
   star||=m.fish.some(f=>f.size===3);
   if(star&&(level===1||diamond)&&m.foodQualityUnlocked&&m.foodType<2&&m.money>=300)click(115,32);
   if(star&&m.foodQuantityUnlocked&&m.foodLimit<(level>=4?6:4)&&m.money>=400)click(170,32);
   if(m.guppyUnlocked&&m.money>=250&&m.fish.length<(star?5:2))click(45,32);
   if(level>1&&m.pentaUnlocked&&!m.pentas.length&&m.money>=900){click(318,32);penta||=m.pentas.length>0;}
   if(m.weaponUnlocked&&m.weaponLevel<(level>=4?7:6)&&m.money>=1400)click(390,32);
   const large=m.fish.find(f=>f.size===2&&f.hunger<500&&f.y<340&&m.fish.every(g=>g===f||g.size>=2||Math.hypot(g.x-f.x,g.y-f.y)>100));
   if((!star||level>1&&!diamond&&!m.fish.some(f=>f.size===3))&&large&&m.potionUnlocked&&(m.potionArmed||m.money>=400)&&!m.alien&&!m.missiles.length&&!m.food.length){
    if(!m.potionArmed)click(245,32);
    if(m.potionArmed)click(Math.max(31,Math.min(586,large.x+30)),Math.max(61,Math.min(399,large.y+45)));
   }
   if(m.eggUnlocked&&m.money>=m.eggPrice+300&&(level===1||penta&&diamond)&&star)click(465,32);
   if(!m.alien&&!m.missiles.length&&!m.won&&!m.potionArmed&&m.food.length<m.foodLimit){
    const f=[...m.fish].sort((a,b)=>a.hunger-b.hunger)[0];
    if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
   }
   game.Step(28);
   pentaDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_STARCATCHER'));
  }
  if(defeated){
    retries.push({level,attempt,ticks:m.tickCount});click(320,330);click(465,80);game.Step(28);continue;
  }
  assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,star,penta,diamond,gusFood,fish:m.fish.length,eggs:m.eggPieces}));
  assert.ok(star);if(level>1)assert.ok(penta&&diamond&&pentaDrawn);if(level===3)assert.ok(gusFood&&gusDrawn);if(level===4)assert.ok(destructorDrawn&&missileDrawn&&missilesShot);
  const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);assert.equal(hatch.petId,level+4);
  for(let i=0;i<175;i++)game.Step(28);
  assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+['CLYDE','VERT','RUFUS','MERYL','WADSWORTH'][level-1])));
  const check=loadProfile('Player',storage);assert.equal(check.tank,2);assert.equal(check.level,level+1);
  assert.equal(check.unlockedPets.length,5+level);
  tank2Results.push({level,attempt,ticks:m.tickCount,star,penta,diamond,gusFood,destructorDrawn,missileDrawn,missilesShot});
  click(320,458);game.Step(28);success=true;
  }
  assert.ok(success,`Tank 2-${level} not completed after four normal-action attempts`);
 }

 const bonus2=wm.mWidgets[0];assert.ok(bonus2 instanceof BonusRoundScreen);
 assert.equal(bonus2.model.seconds,20);assert.equal(bonus2.model.tank,2);
 click(320,210);
 let bonus2Drawn=false;
 for(let i=0;i<1600&&!bonus2.model.finished;i++){
  game.Step(28);bonus2Drawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SHELLS'));
  const choices=bonus2.model.shells.filter(s=>!s.collected&&!s.removed);
  const target=choices.find(s=>s.kind===bonus2.model.lastKind)??choices[0];
  if(target)click(target.x+36,target.y+36);
 }
 assert.ok(bonus2.model.finished&&bonus2Drawn&&bonus2.model.reward>0);
 const saved2=loadProfile('Player',storage);
 assert.equal(saved2.tank,3);assert.equal(saved2.level,1);
 assert.equal(saved2.shells,saved.shells+bonus2.model.reward);
 assert.equal(saved2.unlockedPets.length,10);
 assert.ok(wm.mWidgets[0] instanceof BonusResultsScreen);for(let i=0;i<30;i++)game.Step(28);click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);

 click(465,80);game.Step(28);
 const bonus2Result={ticks:bonus2.model.tickCount,reward:bonus2.model.reward,shells:saved2.shells};
 const tank3Results=[],tank3Retries=[];
 for(let level=1;level<=5;level++){
  let success=false;
  for(let attempt=1;attempt<=5&&!success;attempt++){
   const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
   click(70,163);click(70,329);
   // Select Wadsworth, Seymour, and (first attempt of 3-3) Shrapnel.
   if(level===2)click(470,80);else if(level===3&&attempt===1)click(470,163);else if(level===4)click(470,246);else if(level===5)click(470,329);else click(164,412);
   click(318,264);game.Step(28);
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);
   const m=board.model;assert.equal(m.tank,3);assert.equal(m.level,level);
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM4')));
   let grubber=false,gekko=false,larvaSold=false,pearl=false,larvaEaten=0,healingSeen=false,kills=0,intercepted=0,defeated=false;
   let grubberDrawn=false,gekkoDrawn=false,psychoDrawn=false,petDrawn=false,bombDrawn=false,larvaDrawn=false;
   let ulyseesDrawn=false,energyDrawn=false,lightDrawn=false,healthDrawn=false,hungerDrawn=false,reflections=0,reflectedHits=0;
   for(let i=0;i<240000&&!m.won;i++){
    if(m.paused){
      if(!m.livestock.length){defeated=true;break;}
      throw Error('Unexpected Tank 3 pause');
    }
    if(m.alien instanceof Gus){
     const a=m.alien;
     if(m.food.length<m.foodLimit)click(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));
    }else{
     for(const r of [...m.missiles])if(!r.shield&&!r.removed){
       if(r instanceof EnergyBall){
         if(r.reflected)continue;
         const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
         const dx=a?a.x+80-r.x-40:0,dy=a?a.y+80-r.y-40:1,len=Math.hypot(dx,dy)||1;
         click(r.x+40-dx/len*25,r.y+40-dy/len*25);if(r.reflected)reflections++;
       }else{click(r.x+40,r.y+40);if(r.removed)intercepted++;}
     }
     for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing){healingSeen=true;continue;}
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+40-a.x-80,f.y+40-a.y-80)-Math.hypot(g.x+40-a.x-80,g.y+40-a.y-80))[0];
      click(a.x+(a.x<120||a.x>410||!f?80:f.x+40<a.x+80?35:125),a.y+(f&&f.y+40<a.y+80?30:125));
      if(a.health<=0)kills++;
     }
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){
     if(c.kind==='larva'&&m.gekkos.length)continue;
     click(c.x+36,c.y+36);
     if(c.kind==='larva'&&c.collected)larvaSold=true;
     if(c.kind==='gekko-pearl'&&c.collected)pearl=true;
    }
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)click(115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<5&&m.money>=550)click(170,32);
    if(m.guppyUnlocked&&m.money>=250&&(m.fish.length<3||m.grubbers.length&&m.fish.length<6&&m.fish.filter(f=>f.size===0).length<2))click(45,32);
    if(m.grubberUnlocked&&!m.grubbers.length&&m.money>=1000){click(245,32);grubber||=m.grubbers.length>0;}
    if(level>1&&m.gekkoUnlocked&&!m.gekkos.length&&m.money>=2300&&m.grubbers.length){click(318,32);gekko||=m.gekkos.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<7&&m.money>=2500)click(390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+500&&grubber&&larvaSold&&(level===1||gekko&&pearl&&larvaEaten))click(465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
     const f=[...m.fish].filter(f=>f.size>0||!m.grubbers.length||m.fish.length<=2).sort((a,b)=>a.hunger-b.hunger)[0];
     if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
    }
    const liveLarvae=m.coins.filter(c=>c.kind==='larva'&&!c.collected&&!c.removed&&c.y>65);
    const hp=m.aliens.map(a=>[a,a.health]);
    game.Step(28);larvaEaten+=liveLarvae.filter(c=>c.removed).length;
    reflectedHits+=hp.filter(([a,h])=>h-a.health===30).length;
    for(const c of renderer.commands)if(c.kind==='image'){
      grubberDrawn||=c.image===manager.GetImage('IMAGE_GRUBBER');
      gekkoDrawn||=c.image===manager.GetImage('IMAGE_GEKKO');
      psychoDrawn||=c.image===manager.GetImage('IMAGE_PSYCHOSQUID');
      petDrawn||=c.image===manager.GetImage('IMAGE_'+(level===2?'SEYMOUR':level===3&&attempt===1?'SHRAPNEL':level===4?'GUMBO':level===5?'BLIP':'WADSWORTH'));
      bombDrawn||=c.image===manager.GetImage('IMAGE_SPARKS');
      ulyseesDrawn||=c.image===manager.GetImage('IMAGE_ULYSSES');
      energyDrawn||=c.image===manager.GetImage('IMAGE_ENERGYBALL');
      lightDrawn||=c.image===manager.GetImage('IMAGE_GUMBOLIGHT');
      healthDrawn||=c.image===manager.GetImage('IMAGE_HEALTHBAR');
      hungerDrawn||=c.image===manager.GetImage('IMAGE_MISCITEMS')&&c.src.mX===144;
      larvaDrawn||=c.image===manager.GetImage('IMAGE_MONEY')&&c.src.mY===360;
    }
   }
   if(defeated){tank3Retries.push({level,attempt,ticks:m.tickCount});click(320,330);click(465,80);game.Step(28);continue;}
   assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,grubber,gekko,larvaSold,pearl,larvaEaten,fish:m.fish.length}));
   assert.ok(grubber&&larvaSold&&grubberDrawn&&petDrawn);
   if(level>1)assert.ok(gekko&&pearl&&larvaEaten&&gekkoDrawn);
   if(level===3)assert.ok(psychoDrawn&&healingSeen);
   if(level>=4)assert.ok(ulyseesDrawn&&energyDrawn&&reflections>0&&reflectedHits>0);
   if(level===4)assert.ok(lightDrawn);
   if(level===5)assert.ok(healthDrawn&&hungerDrawn&&m.blip.revealed);
   const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);assert.equal(hatch.petId,level+9);
   for(let i=0;i<175;i++)game.Step(28);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+['SEYMOUR','SHRAPNEL','GUMBO','BLIP','RHUBARB'][level-1])));
   const check=loadProfile('Player',storage);
   assert.equal(check.tank,3);assert.equal(check.level,level+1);assert.equal(check.unlockedPets.length,10+level);
   tank3Results.push({level,attempt,ticks:m.tickCount,larvaSold,pearl,larvaEaten,healingSeen,intercepted,bombDrawn,larvaDrawn,ulyseesDrawn,energyDrawn,lightDrawn,healthDrawn,hungerDrawn,reflections,reflectedHits});
   click(320,458);game.Step(28);success=true;
  }
  assert.ok(success,`Tank 3-${level} not completed after five attempts`);
 }

 const bonus3=wm.mWidgets[0];assert.ok(bonus3 instanceof BonusRoundScreen);
 assert.equal(bonus3.model.seconds,25);assert.equal(bonus3.model.tank,3);
 click(320,210);let bonus3Drawn=false;
 for(let i=0;i<1800&&!bonus3.model.finished;i++){
  game.Step(28);bonus3Drawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SHELLS'));
  const choices=bonus3.model.shells.filter(s=>!s.collected&&!s.removed);
  const target=choices.find(s=>s.kind===bonus3.model.lastKind)??choices[0];if(target)click(target.x+36,target.y+36);
 }
 assert.ok(bonus3.model.finished&&bonus3Drawn&&bonus3.model.reward>0);
 const saved3=loadProfile('Player',storage);
 assert.equal(saved3.tank,4);assert.equal(saved3.level,1);assert.equal(saved3.shells,saved2.shells+bonus3.model.reward);
 assert.equal(saved3.unlockedPets.length,15);
 assert.ok(wm.mWidgets[0] instanceof BonusResultsScreen);for(let i=0;i<30;i++)game.Step(28);click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);

 click(465,80);game.Step(28);
 const bonus3Result={ticks:bonus3.model.tickCount,reward:bonus3.model.reward,shells:saved3.shells};
 const tank4Results=[],tank4Retries=[];
 for(let level=1;level<=2;level++){
  let success=false;
  for(let attempt=1;attempt<=5&&!success;attempt++){
   const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
   click(70,329); // Prego
   if(level===1){click(70,163);click(470,412);} // Niko + Rhubarb
   else{click(470,329);click(564,80);} // Blip + Nimbus
   click(318,264);game.Step(28);
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);
   const m=board.model;assert.equal(m.tank,4);assert.equal(m.level,level);
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   assert.equal(m.breeders.length,1);assert.equal(m.fish.length,0);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM5')));
   let oscarBought=false,ultraBought=false,treasures=0,heads=0,bred=false,defeated=false;
   let breederDrawn=false,ultraDrawn=false,bilaterusDrawn=false,petDrawn=false,treasureDrawn=false,bounceSeen=false;
   for(let i=0;i<350000&&!m.won;i++){
    if(m.paused){if(!m.livestock.length){defeated=true;break;}throw Error('Unexpected Tank 4 pause');}
    for(const a of [...m.aliens])if(!a.hitFlash){
     const half=a instanceof Bilaterus?40:80;
     const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
     const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6);
     const y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
     const was=a instanceof Bilaterus&&a.firstHeadDefeated;
     click(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){
     bounceSeen||=c.bounced;click(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;
    }
    if(m.breederUnlocked&&m.breeders.length<(level===1?3:6)&&m.money>=350)click(45,32);
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)click(115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<(level===1?4:8)&&m.money>=600)click(170,32);
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<(level===1?1:m.ultras.length*2+2)&&m.fish.filter(f=>f.size===0).length>=2){click(245,32);oscarBought||=m.oscars.length>0;}
    if(level===2&&m.ultraUnlocked&&m.money>=12500&&m.ultras.length<3&&m.oscars.length>=2){click(318,32);ultraBought||=m.ultras.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<8&&m.money>=6500)click(390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&(level===1||ultraBought&&treasures))click(465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
      const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
      const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
      if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
    }
    game.Step(28);
    bred||=m.breeders.some(f=>f.size>=1)&&m.fish.length>0;
    bounceSeen||=m.food.some(f=>f.bounced)||m.coins.some(c=>c.bounced);
    for(const c of renderer.commands)if(c.kind==='image'){
      breederDrawn||=c.image===manager.GetImage('IMAGE_BREEDER');
      ultraDrawn||=c.image===manager.GetImage('IMAGE_ULTRA');
      bilaterusDrawn||=c.image===manager.GetImage('IMAGE_BILATERUS');
      treasureDrawn||=c.image===manager.GetImage('IMAGE_MONEY')&&c.src.mY===4*72;
      petDrawn||=c.image===manager.GetImage('IMAGE_'+(level===1?'RHUBARB':'NIMBUS'));
    }
   }
   if(defeated){tank4Retries.push({level,attempt,ticks:m.tickCount});click(320,330);click(465,80);game.Step(28);continue;}
   assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,oscarBought,ultraBought,treasures,heads,bred,breeders:m.breeders.length,fish:m.fish.length,oscars:m.oscars.length,ultras:m.ultras.length}));
   assert.ok(bred&&oscarBought&&breederDrawn&&petDrawn,JSON.stringify({level,attempt,ticks:m.tickCount,bred,oscarBought,breederDrawn,petDrawn,won:m.won,money:m.money,fish:m.fish.length,breeders:m.breeders.length}));
   if(level===2)assert.ok(ultraBought&&treasures&&heads&&ultraDrawn&&bilaterusDrawn&&treasureDrawn);
   const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);assert.equal(hatch.petId,level+14);
   for(let i=0;i<175;i++)game.Step(28);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+['NIMBUS','AMP'][level-1])));
   const check=loadProfile('Player',storage);assert.equal(check.tank,4);assert.equal(check.level,level+1);assert.equal(check.unlockedPets.length,15+level);
   tank4Results.push({level,attempt,ticks:m.tickCount,treasures,heads,bred,breederDrawn,ultraDrawn,bilaterusDrawn,treasureDrawn,bounceSeen});
   click(320,458);game.Step(28);success=true;
  }
  assert.ok(success,`Tank 4-${level} not completed after five attempts`);
 }

 const tank4FinalResults=[],tank4FinalRetries=[];
 for(let level=3;level<=5;level++){
  let success=false;
  for(let attempt=1;attempt<=5&&!success;attempt++){
   const picker=wm.mWidgets[0];assert.ok(picker instanceof PetsScreen);
   click(70,329);click(470,329);click(564,163+(level-3)*83);
   click(318,264);game.Step(28);
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);const m=board.model;
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   assert.equal(m.tank,4);assert.equal(m.level,level);
   assert.ok(level===3?m.amp:level===4?m.gash:m.angie);
   let oscarBought=false,ultraBought=false,treasures=0,heads=0,discharges=0,gashDamage=0,revivals=0,reflections=0,gusFood=0,dual=0,defeated=false;
   let petDrawn=false,abilityDrawn=false,dualDrawn=false,energyDrawn=false;
   const seen=new Set();
   console.error(`Tank 4-${level}: attempt ${attempt}`);
   for(let i=0;i<180000&&!m.won;i++){
    if(process.env.WINFISH_AUDIT_VERBOSE&&i%10000===0)console.error(JSON.stringify({level,attempt,tick:m.tickCount,money:m.money,egg:m.eggPieces,fish:m.fish.length,breeders:m.breeders.length,oscars:m.oscars.length,ultras:m.ultras.length,discharges,treasures,foodType:m.foodType,foodLimit:m.foodLimit,alien:m.alien?.constructor.name}));
    if(m.paused){if(!m.livestock.length){defeated=true;break;}throw Error('Unexpected Tank 4 pause');}
    for(const a of m.aliens)seen.add(a instanceof Ulysees?'ulysees':a instanceof Destructor?'destructor':a instanceof Bilaterus?'bilaterus':a instanceof Gus?'gus':a instanceof Psychosquid?'psychosquid':a.balrog?'balrog':'sylv');
    if(m.aliens.length>1)dual++;
    if(m.amp?.ready&&!m.alien&&m.fish.length>=12&&m.breeders.length>=5&&m.foodType===2&&m.oscars.length>=2&&m.ultras.length>=1&&discharges<1){
     const p=m.amp;
     for(let j=0;j<3;j++)click(p.x+60,p.y+30);
     if(!p.ready)discharges++;
    }
    if(m.alien instanceof Gus){
     const a=m.alien;if(m.food.length<m.foodLimit){const before=m.food.length;click(Math.max(31,Math.min(586,a.x+80)),Math.max(61,Math.min(379,a.y+55)));if(m.food.length>before)gusFood++;}
    }else{
     for(const b of [...m.missiles])if(!b.shield&&!b.removed){
      if(b instanceof EnergyBall){
       if(b.reflected)continue;
       const a=m.aliens.find(a=>!(a instanceof Psychosquid&&a.healing));
       const half=a instanceof Bilaterus?40:80,dx=a?a.x+half-b.x-40:0,dy=a?a.y+half-b.y-40:1,len=Math.hypot(dx,dy)||1;
       click(b.x+40-dx/len*25,b.y+40-dy/len*25);if(b.reflected)reflections++;
      }else click(b.x+40,b.y+40);
     }
     for(const a of [...m.aliens])if(!a.hitFlash){
      if(a instanceof Psychosquid&&a.healing)continue;
      const half=a instanceof Bilaterus?40:80;
      const f=m.alienTargets.sort((f,g)=>Math.hypot(f.x+f.halfSize-a.x-half,f.y+f.halfSize-a.y-half)-Math.hypot(g.x+g.halfSize-a.x-half,g.y+g.halfSize-a.y-half))[0];
      const x=a.x+(a.x<100||a.x>440||!f?half:f.x+f.halfSize<a.x+half?half*.4:half*1.6),y=a.y+(f&&f.y+f.halfSize<a.y+half?half*.4:half*1.6);
      const was=a instanceof Bilaterus&&a.firstHeadDefeated;
      click(x,y);if(a instanceof Bilaterus&&!was&&a.firstHeadDefeated)heads++;
     }
    }
    for(const c of [...m.coins])if(!c.collected&&!c.removed){click(c.x+36,c.y+36);if(c.kind==='treasure'&&c.collected)treasures++;}
    if(m.breederUnlocked&&m.breeders.length<7&&m.money>=350)click(45,32);
    if(m.foodQualityUnlocked&&m.foodType<2&&m.money>=400)click(115,32);
    if(m.foodQuantityUnlocked&&m.foodLimit<9&&m.money>=600)click(170,32);
    if(m.oscarUnlocked&&m.money>=1600&&m.oscars.length<m.ultras.length*2+2&&m.fish.filter(f=>f.size===0).length>=2){click(245,32);oscarBought||=m.oscars.length>0;}
    if(m.ultraUnlocked&&m.money>=12500&&m.ultras.length<4&&m.oscars.length>=2){click(318,32);ultraBought||=m.ultras.length>0;}
    if(m.weaponUnlocked&&m.weaponLevel<10&&m.money>=6500)click(390,32);
    if(m.eggUnlocked&&m.money>=m.eggPrice+1000&&oscarBought&&ultraBought&&treasures&&(level!==3||discharges))click(465,32);
    if(!m.alien&&!m.missiles.length&&!m.won&&m.food.length<m.foodLimit){
     const bs=m.breeders.filter(f=>f.hunger<490),gs=m.fish.filter(f=>f.hunger<490&&(f.size>0||m.fish.filter(g=>g.size>=1).length<Math.min(5,m.breeders.length+1)||m.fish.filter(g=>g.size===0).length>8));
     const f=[...bs,...gs].sort((a,b)=>a.hunger-b.hunger)[0];
     if(f&&f.hunger<490)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
    }
    const hp=m.aliens.map(a=>[a,a.health]);const readyCorpses=m.deadFish.filter(d=>d.reviveTicks===1);
    game.Step(28);
    if(m.gash)gashDamage+=hp.filter(([a,h])=>h-a.health===3||h-a.health===.5).length;
    revivals+=readyCorpses.filter(d=>d.remaining===0).length;
    const drawn=renderer.commands.filter(c=>c.kind==='image').map(c=>c.image);
    petDrawn||=drawn.includes(manager.GetImage('IMAGE_'+['AMP','GASH','ANGIE'][level-3]));
    abilityDrawn||=level===3?drawn.includes(manager.GetImage('IMAGE_AMPCHARGE')):level===4?!!m.gash?.eatTicks:drawn.includes(manager.GetImage('IMAGE_HALO'));
    dualDrawn||=drawn.includes(manager.GetImage('IMAGE_PSYCHOSQUID'))&&drawn.includes(manager.GetImage('IMAGE_BALROG'))||drawn.includes(manager.GetImage('IMAGE_DESTRUCTOR'))&&drawn.includes(manager.GetImage('IMAGE_ULYSSES'));
    energyDrawn||=drawn.includes(manager.GetImage('IMAGE_ENERGYBALL'));
   }
   if(defeated){tank4FinalRetries.push({level,attempt,ticks:m.tickCount,discharges,treasures});click(320,330);click(465,80);game.Step(28);continue;}
   assert.ok(m.won,JSON.stringify({level,ticks:m.tickCount,money:m.money,eggs:m.eggPieces,oscarBought,ultraBought,treasures,heads,discharges,gashDamage,revivals,seen:[...seen]}));
   assert.ok(oscarBought&&ultraBought&&treasures&&petDrawn&&abilityDrawn);
   if(level===3)assert.ok(discharges&&gusFood);
   if(level===4)assert.ok(gashDamage&&dualDrawn&&energyDrawn);
   if(level===5)assert.ok(dual&&dualDrawn&&revivals);
   const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);assert.equal(hatch.petId,level===5?999:level+14);
   for(let i=0;i<175;i++)game.Step(28);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+['GASH','ANGIE','BOSS'][level-3])));
   const check=loadProfile('Player',storage);assert.equal(check.tank,level===5?5:4);assert.equal(check.level,level===5?1:level+1);assert.equal(check.unlockedPets.length,Math.min(19,15+level));assert.equal(check.finishedGame,false);
   tank4FinalResults.push({level,attempt,ticks:m.tickCount,treasures,heads,discharges,gashDamage,revivals,reflections,gusFood,dual,seen:[...seen],dualDrawn,energyDrawn});
   click(320,458);game.Step(28);success=true;
  }
  assert.ok(success,`Tank 4-${level} not completed after five attempts`);
 }

 const bossRetries=[];let bossResult=null;
 for(let attempt=1;attempt<=5&&!bossResult;attempt++){
   const board=wm.mWidgets[0];assert.ok(board instanceof Board);const m=board.model;
   mark(`board.entry:${m.tank}-${m.level}`,{tank:m.tank,level:m.level,tick:m.tickCount,mode:m.mode});
   assert.equal(m.tank,5);assert.equal(m.level,1);assert.equal(m.survivingPets.length,18);assert.equal(m.angie,null);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM6')));
   const before=loadProfile('Player',storage),seen=new Set();
   let miniDrawn=false,bossDrawn=false,barDrawn=false,eggDrawn=false,miniShots=0,bossShots=0,missileShots=0,defeated=false;
   for(let i=0;i<18000&&!m.won;i++){
     if(m.paused){defeated=true;break;}
     if(m.boss){
       for(const a of [...m.miniAliens])if(m.boss&&!a.hitFlash){click(a.x+40,a.y+40);miniShots++;}
       for(const b of [...m.missiles])if(m.boss&&!b.shield&&!b.removed){
         if(b instanceof EnergyBall){if(b.reflected)continue;const a=m.boss,dx=a.x+80-b.x-40,dy=a.y+80-b.y-40,len=Math.hypot(dx,dy)||1;click(b.x+40-dx/len*25,b.y+40-dy/len*25);}
         else click(b.x+40,b.y+40);missileShots++;
       }
       for(const a of [...m.aliens]){
         seen.add(a.constructor.name);
         if(m.boss&&!a.hitFlash&&!(a instanceof Psychosquid&&a.healing)){const h=a instanceof Bilaterus?40:80;click(a.x+h,a.y+h);}
       }
       if(m.boss&&!m.boss.hitFlash){click(m.boss.x+80,m.boss.y+80);bossShots++;}
     }else if(m.eggUnlocked){
       assert.ok(m.bossDefeated&&m.eggPrice===0&&m.eggPieces===2&&m.miniAliens.length===0&&m.aliens.length===0&&m.missiles.length===0);
       eggDrawn||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_EGGPIECES'));
       if(eggDrawn)click(465,32);
     }
     game.Step(28);
     for(const c of renderer.commands)if(c.kind==='image'){
       bossDrawn||=c.image===manager.GetImage('IMAGE_BOSS');
       miniDrawn||=c.image===manager.GetImage('IMAGE_MINISYLV');
       barDrawn||=c.image===manager.GetImage('IMAGE_HEALTHBAR');
     }
   }
   if(defeated){bossRetries.push({attempt,ticks:m.tickCount,damage:m.boss?m.boss.maxHealth-m.boss.health:0});click(320,330);click(465,80);game.Step(28);continue;}
   assert.ok(m.won&&bossDrawn&&miniDrawn&&barDrawn&&eggDrawn&&miniShots&&bossShots&&seen.size);
   const hatch=wm.mWidgets[0];assert.ok(hatch instanceof HatchScreen);assert.equal(hatch.petId,19);
   for(let i=0;i<175;i++)game.Step(28);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_PRESTO')));
   const saved=loadProfile('Player',storage);
   assert.equal(saved.tank,5);assert.equal(saved.level,2);assert.equal(saved.finishedGame,true);assert.equal(saved.shells,before.shells+5000);assert.equal(saved.unlockedPets.length,20);assert.deepEqual(saved.bossCasualties,m.lostPets);
   click(320,458);game.Step(28);
   const ending=wm.mWidgets[0];assert.ok(ending instanceof InterludeScreen);assert.deepEqual(ending.casualties,m.lostPets);
   const endingArt=new Set();
   // Run the complete rolling interlude, not just its initial frame.
   for(let i=0;i<=ending.end;i++){
      game.Step(28);
      for(const c of renderer.commands)if(c.kind==='image'){
        for(const id of ['ANGIE','PRESTO','BOSS','EGGBRINKLEY','EGGWALTER'])
          if(c.image===manager.GetImage('IMAGE_'+id))endingArt.add(id);
      }
   }
   assert.equal(ending.scroll,ending.end);assert.deepEqual([...endingArt].sort(),['ANGIE','BOSS','EGGBRINKLEY','EGGWALTER','PRESTO']);
   click(550,460);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   // Actual Challenge chooser and unlock checks follow after all previous audit stages.
   assert.ok(game.profile.finishedGame);
   bossResult={attempt,ticks:m.tickCount,bossShots,miniShots,missileShots,seen:[...seen],survivors:m.survivingPets.length,casualties:m.lostPets,shells:saved.shells,finishedGame:saved.finishedGame,endingFrames:ending.scroll,endingArt:[...endingArt]};
 }
 assert.ok(bossResult,'Final boss not completed after five attempts');
 let postgameResult,purchases;
 {
  const postgameBefore=loadProfile('Player',storage);
  if(trace){evidence.bonusEntry={selectorSeed:seed,storage:[...checkpoints.entries()]};flushTrace();}
  const {m,secondDrops}=playPostgameEntry({game,manager,renderer,Board,PetsScreen,PrestoDialog,captureRun,click,mark:trace?mark:undefined,
   beforeStart:()=>{if(trace){evidence.bonusEntry.boardSeed=seed;flushTrace();}}});
 const secondBonus=wm.mWidgets[0];assert.ok(secondBonus instanceof BonusRoundScreen);assert.equal(secondBonus.model.seconds,10);
 assert.equal(loadProfile('Player',storage).pendingBonus,true);
 click(320,240);
 for(let i=0;i<1400&&!secondBonus.model.finished;i++){
   for(const c of [...secondBonus.model.shells])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
   game.Step(28);
 }
 assert.ok(secondBonus.model.finished&&secondBonus.model.reward>0);
 const result=wm.mWidgets[0];assert.ok(result instanceof BonusResultsScreen);
 const postgameAfter=loadProfile('Player',storage);
 assert.equal(postgameAfter.tank,1);assert.equal(postgameAfter.level,2);assert.equal(postgameAfter.finishedGame,true);
 assert.equal(postgameAfter.shells,postgameBefore.shells+secondBonus.model.reward);
 assert.equal(postgameAfter.pendingBonus,undefined);assert.equal(postgameAfter.unlockedPets.length,20);
 for(let i=0;i<30;i++)game.Step(28);
 click(315,220);game.Step(28);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);click(320,330);game.Step(28);
 assert.equal(game.profile.shells,postgameAfter.shells);assert.equal(game.profile.bonusItemId,undefined);
 postgameResult={ticks:m.tickCount,drops:secondDrops,prestoForm:m.prestoId,bonusSeconds:secondBonus.model.seconds,bonusReward:secondBonus.model.reward,shells:postgameAfter.shells,insufficientFunds:'passed'};
 // Separate UI fixture with explicitly funded profile; do not award shells to the actual cumulative player.
 const fundedProfile={...postgameAfter,unlockedPets:[...postgameAfter.unlockedPets],shells:195000};
 const fixtureStore=new Map(),fixtureStorage={getItem:k=>fixtureStore.get(k)??null,setItem:(k,v)=>fixtureStore.set(k,v)};
 fixtureStorage.setItem('winfish-web:classic:v1:Player',JSON.stringify({version:1,...fundedProfile}));
 const shopGame=new ClassicGame(new RecordingRenderer(640,480),manager,{random:()=>.5,storage:fixtureStorage});
 // Existing manager already holds resources; initialize the isolated fixture's results screen directly.
 const shopWM=shopGame.mWidgetManager,shopClick=(x,y)=>{shopWM.MouseDown(x,y);shopWM.MouseUp(x,y);};
 purchases=[];
 for(let i=0;i<6;i++){
   shopGame.showBonusResults(0);
   const screen=shopWM.mWidgets[0];assert.ok(screen instanceof BonusResultsScreen);assert.equal(screen.itemIndex,i);
   for(let j=0;j<30;j++)shopGame.Step(28);
   shopClick(315,220);shopGame.Step(28);assert.ok(shopWM.mWidgets.at(-1) instanceof NoticeDialog);
   shopClick(390,330);assert.equal(shopGame.profile.bonusItemId??0,i); // cancel
   shopClick(315,220);shopGame.Step(28);shopClick(245,330);shopGame.Step(28);
   const savedShop=loadProfile('Player',fixtureStorage);
   assert.equal(savedShop.bonusItemId,i+1);assert.equal(savedShop.unlockedPets.length,20+Math.min(4,i+1));
   for(let j=0;j<175;j++)shopGame.Step(28);
   purchases.push({item:i,balance:savedShop.shells,unlocked:savedShop.unlockedPets.length});
 }
 assert.equal(shopGame.profile.shells,0);
 }
 const trialResults=[],trialRetries=[];
 {
   // The same actual completed profile continues from the previous bonus-results screen.
   click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   const original=loadProfile('Player',storage);
   for(let tank=1;tank<=4;tank++){
     let completed=false;
     for(let attempt=1;attempt<=5&&!completed;attempt++){
       // Independent deterministic starting stream for each new scenario; no state overrides.
       seed=2025+attempt;
       click(465,165);game.Step(28);
       const chooser=wm.mWidgets[0];assert.ok(chooser instanceof TankScreen);
       assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_TANKBACKDROP'+[1,2,4,5][tank-1])));
       click(180+280*((tank-1)%2),tank<3?218:411);game.Step(28);
       assert.ok(wm.mWidgets[0] instanceof PetsScreen);
       click(70,163);click(70,329);click(470,329);click(318,264);game.Step(28); // Niko, Prego, Blip
       const trialBoard=wm.mWidgets[0];assert.ok(trialBoard instanceof Board);
       const m=trialBoard.model;assert.ok(m.timeTrial&&m.tank===tank&&m.level===5);
       assert.deepEqual([...m.selectedPets].sort((a,b)=>a-b),[1,3,13]);
       assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AQUARIUM'+[1,2,4,5][tank-1])));
       const before=loadProfile('Player',storage);
       // Pause via the actual menu; the active-time clock must not advance.
       click(575,16);const ticks=m.tickCount;for(let i=0;i<60;i++)game.Step(28);assert.equal(m.tickCount,ticks);
       click(320,225);game.Step(28);assert.equal(m.tickCount,ticks+1);
       const player=trialPlayer(m,{click,buy(id){const x=m.config.slotX[id];if(x!==undefined)click(x+29,32);}});
       let eggDrawn=false;
       for(let i=0;i<22000&&!m.won&&!m.paused;i++){
         player.step();game.Step(28);
         eggDrawn||=m.eggUnlocked&&renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_EGGPIECES'));
       }
       if(!m.trialFinished){
         assert.ok(m.paused&&wm.mWidgets.at(-1) instanceof NoticeDialog);
         const loss=loadProfile('Player',storage);assert.deepEqual(loss,before);
         trialRetries.push({tank,attempt,ticks:m.tickCount});click(320,330);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);continue;
       }
       assert.ok(eggDrawn&&m.trialPurchasedPets.length>0);assert.equal(m.tickCount,Math.ceil((m.trialDuration+1)*1000/28));
       const reward=Math.floor(m.money*5/100),saved=loadProfile('Player',storage);
       assert.equal(saved.shells,before.shells+reward);assert.equal(saved.timeTrialScores[tank-1],m.money);
       assert.deepEqual([saved.tank,saved.level,saved.finishedGame,saved.unlockedPets],[original.tank,original.level,original.finishedGame,original.unlockedPets]);
       assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
       click(320,330);game.Step(28);
       const results=wm.mWidgets[0];assert.ok(results instanceof BonusResultsScreen);
       assert.deepEqual(results.trial,{tank,score:m.money,best:m.money,reward});
       for(let i=0;i<100;i++)game.Step(28);
       assert.equal(loadProfile('Player',storage).shells,saved.shells);
       const records=loadTrialRecords(storage);assert.ok(records[tank-1].some(r=>r.name==='Player'&&r.score===m.money)||m.money<=records[tank-1].at(-1).score);
       click(320,458);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
       trialResults.push({tank,attempt,...player.stats(),reward,shells:saved.shells,personalBest:saved.timeTrialScores[tank-1]});
       completed=true;
     }
     assert.ok(completed,`Time Trial Tank ${tank} did not finish`);
   }
   click(465,393);game.Step(28);const hall=wm.mWidgets[0];assert.ok(hall instanceof HighScoreScreen);
   assert.equal(hall.page,'time-trial');assert.deepEqual(hall.records,loadTrialRecords(storage));
   click(550,456);game.Step(28);assert.equal(hall.page,'personal');
   assert.deepEqual(hall.profile.timeTrialScores,trialResults.map(t=>t.score));
   click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
 }











 const challengeResults=[],challengeRetries=[];
 let backupResult,challengePurchase;
 {
   const original=loadProfile('Player',storage);
   for(let tank=1;tank<=4;tank++){
     let completed=false;
     for(let attempt=1;attempt<=4&&!completed;attempt++){
       seed=2025+attempt;
       click(465,237);game.Step(28);
       const chooser=wm.mWidgets[0];assert.ok(chooser instanceof TankScreen&&chooser.mode==='challenge');
       if(tank<4){
         const locked=tank+1,lower=locked>2;
         click(180+280*((locked-1)%2),lower?(game.profile.stories?.length?431:411):218);game.Step(28);
         assert.equal(wm.mWidgets[0],chooser);
       }
       click(180+280*((tank-1)%2),tank<3?218:431);game.Step(28);
       assert.ok(wm.mWidgets[0] instanceof PetsScreen);
       click(70,163);click(70,329);click(470,329);click(318,264);game.Step(28);
       const cb=wm.mWidgets[0];assert.ok(cb instanceof Board);const m=cb.model;
       assert.ok(m.challenge&&m.tank===tank&&m.level===5);
       assert.deepEqual([...m.selectedPets].sort((a,b)=>a-b),[1,3,13]);
       assert.equal(m.eggPrice,[5000,5000,10000,25000][tank-1]);
       const before=loadProfile('Player',storage);
       click(575,16);const ticks=m.tickCount;for(let i=0;i<60;i++)game.Step(28);assert.equal(m.tickCount,ticks);
       click(320,225);game.Step(28);assert.equal(m.tickCount,ticks+1);
       const player=challengePlayer(m,{click,buy(id){const x=m.config.slotX[id];if(x!==undefined)click(x+29,32);}});
       let inflation=false,reset=false,previousEgg=m.eggPieces;
       for(let i=0;i<180000&&!m.won&&!m.paused;i++){
         player.step();game.Step(28);
         inflation||=m.eggPrice>[5000,5000,10000,25000][tank-1];
         if(m.eggPieces>previousEgg){reset||=m.challengePriceGrace>0;previousEgg=m.eggPieces;}
       }
       if(!m.won){
         assert.ok(m.paused&&wm.mWidgets.at(-1) instanceof NoticeDialog);
         assert.deepEqual(loadProfile('Player',storage),before);
         challengeRetries.push({tank,attempt,ticks:m.tickCount,egg:m.eggPieces});click(320,330);game.Step(28);continue;
       }
       assert.ok(inflation&&reset);assert.equal(m.eggPieces,3);
       const reward=[2000,5000,10000,20000][tank-1],saved=loadProfile('Player',storage);
       assert.equal(saved.shells,before.shells+reward);assert.equal(saved.challengeScores[tank-1],m.elapsedSeconds);
       assert.equal(saved.pendingChallengeStory,tank);
       assert.equal(saved.challengeCleared[tank-1],true);
       assert.deepEqual([saved.tank,saved.level,saved.finishedGame,saved.unlockedPets],[original.tank,original.level,original.finishedGame,original.unlockedPets]);
       const results=wm.mWidgets[0];assert.ok(results instanceof BonusResultsScreen);
       assert.deepEqual(results.challenge,{tank,seconds:m.elapsedSeconds,best:m.elapsedSeconds,reward});
       for(let i=0;i<100;i++)game.Step(28);
       assert.equal(loadProfile('Player',storage).shells,saved.shells);
       // Purchase from real cumulative earnings only after the final challenge.
       if(tank===4){
         assert.ok(saved.shells>=20000);
         click(315,220);game.Step(28);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
         click(245,330);game.Step(28);const bought=loadProfile('Player',storage);
         assert.equal(bought.shells,saved.shells-20000);assert.equal(bought.bonusItemId,1);assert.ok(bought.unlockedPets.includes(20));
         for(let i=0;i<175;i++)game.Step(28);
         assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BRINKLEY')));
         challengePurchase={item:'Brinkley',price:20000,balance:bought.shells};
       }
       click(320,458);game.Step(28);
       const story=wm.mWidgets[0];assert.ok(story instanceof StoryScreen);const storyId=[0,5,10,15][tank-1];assert.equal(story.storyId,storyId);
       assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+['STINKY','CLYDE','SEYMOUR','NIMBUS'][tank-1])));
       const after=loadProfile('Player',storage);assert.ok(after.stories.includes(storyId));assert.equal(after.pendingChallengeStory,undefined);
       const leaderboard=loadChallengeRecords(storage);assert.ok(leaderboard[tank-1].some(r=>r.name==='Player'&&r.score===m.elapsedSeconds)||m.elapsedSeconds>=leaderboard[tank-1].at(-1).score);
       click(550,458);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
       challengeResults.push({tank,attempt,...player.stats(),seconds:m.elapsedSeconds,reward,storyId,shells:after.shells});
       completed=true;
     }
     assert.ok(completed,`Challenge Tank ${tank} did not finish`);
   }
   click(465,237);game.Step(28);assert.ok(wm.mWidgets[0] instanceof TankScreen);
   click(320,260);game.Step(28);const stories=wm.mWidgets[0];assert.ok(stories instanceof StoryScreen);
   assert.deepEqual(stories.ids,[0,5,10,15]);click(440,20);game.Step(28);assert.equal(stories.storyId,5);
   click(180,20);game.Step(28);assert.equal(stories.storyId,0);click(550,458);game.Step(28);
   click(465,393);game.Step(28);const hall=wm.mWidgets[0];assert.ok(hall instanceof HighScoreScreen);
   click(400,456);game.Step(28);assert.equal(hall.page,'challenge');assert.deepEqual(hall.challengeRecords,loadChallengeRecords(storage));
   click(550,456);game.Step(28);assert.equal(hall.page,'personal');assert.deepEqual(hall.profile.challengeScores,challengeResults.map(x=>x.seconds));
   click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   const exported=exportBackup('Player',storage),json=JSON.stringify(exported);
   const dest=new Map(),destination={getItem:k=>dest.get(k)??null,setItem:(k,v)=>dest.set(k,v),removeItem:k=>dest.delete(k)};
   assert.deepEqual(parseBackup(json),exported);
   importBackup(json,destination);assert.deepEqual(exportBackup('Player',destination),exported);
   const old=[...dest];assert.throws(()=>importBackup(JSON.stringify({...exported,profile:{...exported.profile,shells:-1}}),destination));assert.deepEqual([...dest],old);
   backupResult={bytes:Buffer.byteLength(json),profile:exported.profile.name,shells:exported.profile.shells,pets:exported.profile.unlockedPets.length,stories:exported.profile.stories.length,challengeScores:exported.profile.challengeScores,trialScores:exported.profile.timeTrialScores,reload:'passed',rejectInvalid:'passed',storyText:storyText?'original-local':'synopses'};
 }

 let virtualResult;
 {
   // Use the actual cumulative player's balance after Challenge, not a funded
   // fixture. Buy a guppy/carnivore, name them, care for them, expand capacity.
   const initial=loadProfile('Player',storage),balance=initial.shells;
   seed=2026;
   click(465,320);game.Step(28);
   assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
   click(320,330);game.Step(28);
   let tank=wm.mWidgets[0],m=tank.model;
   assert.equal(m.capacity,10);assert.equal(m.data.fish.length,0);assert.equal(game.profile.shells,balance);
   click(99,32);game.Step(28);assert.ok(wm.mWidgets[0] instanceof VirtualStoreScreen);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_STORESCREEN')));
   const shop=(slot)=>{const [x,y,w,h]=STORE_RECTS[slot];click(x+w/2,y+h/2);game.Step(28);};
   nextFishName='Nemo';shop(0);assert.equal(m.data.fish[0].name,'Nemo');assert.equal(game.profile.shells,balance-25);
   nextFishName='Chomper';shop(1);assert.equal(m.data.fish[1].name,'Chomper');assert.equal(game.profile.shells,balance-125);
   shop(0);assert.equal(m.data.fish.length,2);assert.equal(game.profile.shells,balance-125);
   shop(2);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);click(390,330);game.Step(28);
   assert.equal(m.capacity,10);assert.equal(game.profile.shells,balance-125);
   shop(2);click(245,330);game.Step(28);assert.equal(m.capacity,20);assert.equal(game.profile.shells,balance-20125);
   click(65,457);game.Step(28);tank=wm.mWidgets[0];assert.ok(tank instanceof VirtualTankScreen);
   assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_BUBBULATOR')));
   // Select persistent pets via the existing native-style picker.
   click(245,32);game.Step(28);assert.ok(wm.mWidgets[0] instanceof PetsScreen);
   click(164,163);click(70,163);click(70,412);click(318,264);game.Step(28);assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);
   assert.deepEqual([...m.data.pets].sort((a,b)=>a-b),[1,4,6]);
   // Run active ticks with normal feeding clicks. Owned carnivore gets special
   // temporary prey, not the purchased guppy. Manual shell collection pays.
   let drops=0,special=0,earned=0,foodArt=false,shellArt=false;
   for(let i=0;i<6500;i++){
     const d=m.data,guppy=d.fish.find(f=>f.species==='guppy'),oscar=d.fish.find(f=>f.species==='oscar');
     if(guppy.hunger<420&&!d.food.some(f=>f.diet==='pellet')){const count=d.food.length;click(Math.min(600,guppy.x+68),Math.min(395,guppy.y+48));if(d.food.length>count)drops++;}
     if(oscar.hunger<420&&!d.food.some(f=>f.diet==='guppy')){const count=d.food.length;click(318,32);if(d.food.length>count)special++;}
     for(const c of [...d.shells])if(!c.pickedUp)click(c.x,c.y);
     const old=game.profile.shells;game.Step(28);earned+=game.profile.shells-old;
     foodArt||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_FOOD'));
     shellArt||=renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SHELLS'));
   }
   for(let i=0;i<40&&m.data.shells.some(c=>c.pickedUp);i++){const old=game.profile.shells;game.Step(28);earned+=game.profile.shells-old;}
   assert.ok(drops>0&&special>0&&earned>0&&foodArt&&shellArt);
   assert.equal(m.data.fish.length,2);assert.equal(m.data.fish[0].fedToday,3);
   assert.equal(game.profile.shells,balance-20125+earned);
   click(173,32);game.Step(28);let fishScreen=wm.mWidgets[0];assert.ok(fishScreen instanceof VirtualFishScreen);
   const ticks=m.data.tick;for(let i=0;i<100;i++)game.Step(28);assert.equal(m.data.tick,ticks);
   nextFishName='Goldie';click(421,412);game.Step(28);assert.equal(m.data.fish[0].name,'Goldie');
   // Sell the second fish for the full same-day purchase price.
   click(130,80);game.Step(28);assert.equal(fishScreen.selected,1);
   click(545,412);game.Step(28);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);click(245,330);game.Step(28);
   assert.equal(m.data.fish.length,1);assert.equal(m.data.fish[0].name,'Goldie');
   assert.equal(game.profile.shells,balance-20025+earned);
   click(565,20);game.Step(28);assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);
   click(393,32);game.Step(28);assert.ok(wm.mWidgets[0] instanceof VirtualOptionsScreen);
   click(320,378);game.Step(28);assert.equal(m.data.showNames,false);click(565,20);game.Step(28);
   assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);
   game.SaveVirtualCheckpoint();
   const backed=exportBackup('Player',storage),json=JSON.stringify(backed),dest=new Map(),dst={getItem:k=>dest.get(k)??null,setItem:(k,v)=>dest.set(k,v),removeItem:k=>dest.delete(k)};
   importBackup(json,dst);assert.deepEqual(exportBackup('Player',dst),backed);
   const bad=structuredClone(backed);bad.profile.virtualTank.fish[0].id=999;
   assert.throws(()=>importBackup(JSON.stringify(bad),dst));assert.deepEqual(exportBackup('Player',dst),backed);
   click(467,32);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   const saved=loadProfile('Player',storage);assert.equal(saved.virtualTank.fish[0].name,'Goldie');assert.equal(saved.virtualTank.bubbulator,true);
   assert.deepEqual([saved.tank,saved.level,saved.finishedGame,saved.unlockedPets,saved.challengeScores,saved.timeTrialScores],[initial.tank,initial.level,initial.finishedGame,initial.unlockedPets,initial.challengeScores,initial.timeTrialScores]);
   // Next-day stock refresh and persistence on re-entering the aquarium.
   virtualNow+=86400000;
   click(465,320);game.Step(28);assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);
   m=wm.mWidgets[0].model;assert.equal(m.data.fish[0].name,'Goldie');assert.equal(m.data.bought[0],false);
   assert.equal(m.data.offers[2].kind,'attractor');assert.equal(m.data.fish[0].fedToday,0);
   assert.deepEqual([...m.data.pets].sort((a,b)=>a-b),[1,4,6]);
   click(467,32);game.Step(28);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   virtualResult={fish:1,name:'Goldie',capacity:20,pets:[1,4,6],drops,special,earned,initialShells:balance,finalShells:saved.shells,careTicks:ticks,backupBytes:Buffer.byteLength(json),nextDay:'passed',roundTrip:'passed',invalidRejected:'passed'};
 }

 let virtualCombatResult;
 {
   const funded={...loadProfile('Player',storage),name:'CombatFixture',shells:100000};
   delete funded.virtualTank;
   const store=new Map(),local={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
   local.setItem('winfish-web:classic:v1:CombatFixture',JSON.stringify({version:1,...funded}));
   let day=new Date(2026,0,15,12).getTime(),name='Keeper';
   const rr=new RecordingRenderer(640,480),vg=new ClassicGame(rr,manager,{playerName:'CombatFixture',storage:local,random:()=>.5,now:()=>day,requestFishName:(_,done)=>done(name)});
   const vw=vg.mWidgetManager,vc=(x,y)=>{vw.MouseDown(x,y);vw.MouseUp(x,y);},step=()=>vg.Step(28);
   vg.enterVirtual();vc(320,330);step();
   let tank=vw.mWidgets[0],m=tank.model;assert.ok(tank instanceof VirtualTankScreen);
   const shop=id=>{const [x,y,w,h]=STORE_RECTS[id];vc(x+w/2,y+h/2);step();};
   vc(99,32);step();shop(0);name='Hunter';shop(1);shop(2);vc(245,330);step();
   assert.equal(m.capacity,20);assert.equal(vg.profile.shells,79875);
   day+=86400000;shop(2);assert.ok(vw.mWidgets.at(-1) instanceof NoticeDialog);vc(245,330);step();assert.equal(m.data.attractor,true);assert.equal(vg.profile.shells,29875);
   vc(65,457);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   vc(245,32);step();assert.ok(vw.mWidgets[0] instanceof PetsScreen);
   vc(564,412);vc(470,329);vc(70,163);vc(318,264);step();
   tank=vw.mWidgets[0];assert.ok(tank instanceof VirtualTankScreen);assert.deepEqual([...m.data.pets].sort((a,b)=>a-b),[1,13,19]);
   const [px,py]=tank.petPosition(19);vg.RightClick(px+30,py+30);assert.ok(vw.mWidgets.at(-1) instanceof PrestoDialog);
   const pausedTick=m.data.tick;for(let i=0;i<60;i++)step();assert.equal(m.data.tick,pausedTick);
   vc(35,445);step();assert.equal(m.data.prestoForm,6);assert.ok(m.petForms.includes(6));
   assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_VERT')));
   let warning=false,art=false,projectiles=false,shots=0,earned=0;
   // Actual timer path and normal special-food clicks. No forced spawn or HP.
   for(let i=0;i<3400&&!m.data.combat.alien;i++){
     step();warning||=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_CROSSHAIR'));
   }
   assert.ok(warning);assert.ok(m.data.combat.alien);const kind=m.data.combat.alien.kind;assert.equal(kind,'destructor');
   art=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+VT_ALIEN_ART[kind]));
   let selectorUsed=false;
   for(let i=0;i<250;i++){
     if(!m.data.food.some(f=>f.diet==='guppy')){
       vc(318,32);
       const selector=vw.mWidgets[0].mWidgets.find(w=>Array.isArray(w.diets));
       assert.ok(selector,'Native multi-food selector must open for an active non-Gus alien');
       const index=selector.diets.indexOf('guppy');
       assert.ok(index>=0);
       const x=300-selector.diets.length*28+index*56+25;
       const before=m.data.food.length;
       vc(x,65+27);assert.equal(m.data.food.length,before+1);assert.ok(m.data.food.some(f=>f.diet==='guppy'));
       vc(580,90);assert.ok(!vw.mWidgets[0].mWidgets.includes(selector));selectorUsed=true;
     }
     step();art||=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_'+VT_ALIEN_ART[kind]));
      projectiles||=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_MISSILE'));
   }
   assert.ok(selectorUsed);
   assert.ok(art&&projectiles);
   // Persist a genuinely active encounter, including its missiles and morph.
   vg.SaveVirtualCheckpoint();const backed=exportBackup('CombatFixture',local),copy=new Map(),dest={getItem:k=>copy.get(k)??null,setItem:(k,v)=>copy.set(k,v),removeItem:k=>copy.delete(k)};
   importBackup(JSON.stringify(backed),dest);assert.deepEqual(exportBackup('CombatFixture',dest),backed);
   const active=loadProfile('CombatFixture',dest).virtualTank;assert.equal(active.combat.alien.kind,kind);assert.equal(active.prestoForm,6);
   const before=vg.profile.shells;
   for(let i=0;i<1800&&m.data.combat.alien;i++){
     const a=m.data.combat.alien;
     for(const q of [...m.data.combat.projectiles])if(q.age>=15)vc(q.x,q.y);
     if(!a.hit){vc(a.x+80,a.y+80);shots++;}
     step();
   }
   assert.equal(m.data.combat.wins,1);assert.equal(m.data.fish.length,2);
   for(const c of [...m.data.shells])if(!c.pickedUp)vc(c.x,c.y);
    for(let i=0;i<40&&m.data.shells.some(c=>c.pickedUp);i++)step();
    earned=vg.profile.shells-before;
   assert.ok(earned>=5);assert.equal(vg.profile.shells,before+earned);
   vg.SaveVirtualCheckpoint();const saved=loadProfile('CombatFixture',local);
   assert.equal(saved.virtualTank.combat.wins,1);assert.equal(saved.virtualTank.fish.length,2);assert.equal(saved.virtualTank.prestoForm,6);
   virtualCombatResult={fixture:'separate funded 100000-shell profile',kind,shots,warning,projectiles,selectorUsed,earned,fish:saved.virtualTank.fish.length,prestoForm:saved.virtualTank.prestoForm,activeBackup:'passed',wins:1};
 }

 let virtualRareResult;
 {
   // Separate funded fixture: special items cost more than the cumulative
   // player's real wallet. No shells are injected into the cumulative run.
   const funded={...loadProfile('Player',storage),name:'RareFixture',shells:400000};
   delete funded.virtualTank;
   const map=new Map(),local={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
   local.setItem('winfish-web:classic:v1:RareFixture',JSON.stringify({version:1,...funded}));
   let day=new Date(2026,0,15,12).getTime(),name='Santa',seed=2026;
   const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   const rr=new RecordingRenderer(640,480),vg=new ClassicGame(rr,manager,{playerName:'RareFixture',storage:local,random:rnd,now:()=>day,requestFishName:(initial,done)=>done(name??initial)});
   const vw=vg.mWidgetManager,vc=(x,y)=>{vw.MouseDown(x,y);vw.MouseUp(x,y);},step=()=>vg.Step(28);
   vg.enterVirtual();vc(320,330);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   let m=vw.mWidgets[0].model;
   vc(99,32);step();assert.ok(vw.mWidgets[0] instanceof VirtualStoreScreen);
   const shop=id=>{const [x,y,w,h]=STORE_RECTS[id];vc(x+w/2,y+h/2);step();};
   const advance=()=>{day+=86400000;for(let i=0;i<150;i++)step();};
   const masks=()=>{
     const commands=rr.commands.filter(c=>c.kind==='image');
     const guppy=['SIMSWIM1','SIMSWIM2','SIMSWIM3'].map(id=>commands.filter(c=>c.image===manager.GetImage('IMAGE_'+id)));
     const oscar=commands.filter(c=>c.image===manager.GetImage('IMAGE_SIMCARNIVORE'));
     assert.ok(guppy.every(a=>a.length>0));assert.ok(guppy[0].some(c=>c.mode===0)&&guppy[1].some(c=>c.mode===1)&&guppy[2].some(c=>c.mode===1));
     assert.ok(oscar.some(c=>c.src.mY===240&&c.mode===0));
     for(const y of [0,80,160])assert.ok(oscar.some(c=>c.src.mY===y&&c.mode===1));
     for(const c of [...guppy.flat(),...oscar])assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight);
     return true;
   };
   assert.ok(masks());
   shop(0);assert.equal(m.data.fish[0].specialId,'santa');assert.equal(m.data.fish[0].price,25);
   name='Chromatic';const coloredPrice=m.data.offers[4].price;shop(4);
   assert.equal(m.data.fish[1].name,'Chromatic');assert.equal(m.data.fish[1].palette.length,3);
   shop(2);vc(245,330);step();advance();shop(2);vc(245,330);step();advance();shop(2);vc(245,330);step();advance();
   assert.equal(m.data.offers[2].specialId,'cookie');name='Chef';shop(2);assert.equal(m.data.fish[2].diet,'pellet');
   const rareDays=[];
   for(const id of ['rocky','ludwig']){
     let days=0;
     while(m.data.offers[6].specialId!==id&&days<500){advance();days++;}
     assert.equal(m.data.offers[6].specialId,id);
     name=id==='rocky'?'Blue Rock':'Musician';shop(6);
     assert.equal(m.data.fish.at(-1).specialId,id);assert.equal(m.data.fish.at(-1).price,50000);
     rareDays.push({id,day:virtualDay(day),days});
   }
   const paid=25+coloredPrice+20000+50000+20000+3*50000;
   assert.equal(vg.profile.shells,400000-paid);
   vc(65,457);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   vc(393,32);step();assert.ok(vw.mWidgets[0] instanceof VirtualOptionsScreen);
   vc(320,425);step();assert.equal(m.data.attractorOn,false);vc(565,20);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   let food=false,fullMasks=false,drops=0;
   for(let i=0;i<2300;i++){
     const santa=m.data.fish[0];
     if(santa.hunger<420&&!m.data.food.some(p=>p.diet==='pellet')){
       const count=m.data.food.length;vc(Math.min(600,santa.x+40),Math.min(405,santa.y+40));if(m.data.food.length>count)drops++;
     }
     step();food||=m.data.food.some(p=>p.diet==='ultra'||p.diet==='guppy');
     const cmds=rr.commands.filter(c=>c.kind==='image');
     fullMasks||=cmds.some(c=>c.image===manager.GetImage('IMAGE_SIMSWIM2')&&c.mode===1)&&cmds.some(c=>c.image===manager.GetImage('IMAGE_SIMCARNIVORE')&&c.mode===1);
     if(santa.size>=2&&food&&fullMasks)break;
   }
   assert.ok(food&&fullMasks&&drops>0);assert.equal(m.data.fish[0].size,2);
   assert.equal(m.data.fish.length,5);
   // Rename the rare fish via the management UI without changing its ID.
   vc(173,32);step();assert.ok(vw.mWidgets[0] instanceof VirtualFishScreen);
   vc(18+3*78+30,80);step();assert.equal(vw.mWidgets[0].selected,3);
   name='Rocky Renamed';vc(421,412);step();assert.equal(m.data.fish[3].name,'Rocky Renamed');assert.equal(m.data.fish[3].specialId,'rocky');
   vg.SaveVirtualCheckpoint();
   const backup=exportBackup('RareFixture',local),dstMap=new Map(),dst={getItem:k=>dstMap.get(k)??null,setItem:(k,v)=>dstMap.set(k,v),removeItem:k=>dstMap.delete(k)};
   importBackup(JSON.stringify(backup),dst);assert.deepEqual(exportBackup('RareFixture',dst),backup);
   const bad=structuredClone(backup);bad.profile.virtualTank.fish[3].palette=[-1,0];
   assert.throws(()=>importBackup(JSON.stringify(bad),dst));assert.deepEqual(exportBackup('RareFixture',dst),backup);
   virtualRareResult={fixture:'separate funded 400000-shell profile',paid,shells:vg.profile.shells,fish:backup.profile.virtualTank.fish.map(f=>({name:f.name,specialId:f.specialId??null,species:f.species,diet:f.diet})),rareDays,maskLayers:'passed',santaSize:m.data.fish[0].size,cookieFood:food,normalDrops:drops,backup:'passed'};
 }

 let virtualManagementResult;
 {
   const funded={...loadProfile('Player',storage),name:'ManageFixture',shells:200000,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6};
   delete funded.virtualTank;
   const map=new Map(),local={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
   local.setItem('winfish-web:classic:v1:ManageFixture',JSON.stringify({version:1,...funded}));
   const catalog=process.argv[4]?parseFishBiographyCatalog(await readFile(process.argv[4],'utf8')):parseFishBiographyCatalog(JSON.stringify({format:'winfish-fish-bios',version:1,hometowns:Array.from({length:375},(_,i)=>'Town '+i),likes:Array.from({length:331},(_,i)=>'Interest '+i)}));
   let name='Nemo',seed=2026;
   const rr=new RecordingRenderer(640,480),vg=new ClassicGame(rr,manager,{playerName:'ManageFixture',storage:local,fishBios:catalog,random:()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},now:()=>new Date(2026,0,15,12).getTime(),requestFishName:(_,done)=>done(name)});
   const vw=vg.mWidgetManager,vc=(x,y)=>{vw.MouseDown(x,y);vw.MouseUp(x,y);},step=()=>vg.Step(28);
   vg.enterVirtual();vc(320,330);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);let m=vw.mWidgets[0].model;
   vc(99,32);step();assert.ok(vw.mWidgets[0] instanceof VirtualStoreScreen);
   const shop=id=>{const [x,y,w,h]=STORE_RECTS[id];vc(x+w/2,y+h/2);step();};
   shop(0);name='Hunter';shop(1);shop(7);vc(245,330);step();assert.equal(m.data.backgrounds.length,2);
   vc(65,457);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   vc(173,32);step();assert.ok(vw.mWidgets[0] instanceof VirtualFishScreen);
   vc(483,377);step();assert.equal(vw.mWidgets[0].bioMode,true);
   assert.equal(fishBiography(m.data.fish[0],catalog).town,catalog.hometowns[m.data.fish[0].bio.town]);
   vc(421,451);step();assert.ok(m.data.fish[0].hidden);assert.equal(m.activeFish.length,1);
   vc(545,451);step();assert.equal(m.activeFish.length,0);assert.equal(m.data.fish.length,2);
   vc(545,451);step();assert.equal(m.activeFish.length,2);
   vc(421,451);step();assert.equal(m.activeFish.length,1);
   vc(565,20);step();assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   const hidden=structuredClone(m.data.fish[0]);
   // Actual pet picker input, including bonus pets.
   vc(245,32);step();assert.ok(vw.mWidgets[0] instanceof PetsScreen);
   vc(564,163);vc(271,415);vc(368,415);vc(318,264);step();
   assert.ok(vw.mWidgets[0] instanceof VirtualTankScreen);
   assert.deepEqual([...m.data.pets].sort((a,b)=>a-b),[16,21,23]);
   let ampArt=false,snotArt=false,snotCount=0,ampRewards=0;
   for(let i=0;i<3000;i++){
    const old=vg.profile.shells;step();snotCount+=vg.profile.shells-old;
    ampArt||=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_AMPCHARGE'));
    const snot=m.data.food.find(f=>f.diet==='snot'&&!f.pickedUp);
    if(snot){snotArt||=rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_FOOD')&&c.src.mY===160);vc(snot.x,snot.y);}
    if(m.data.petTimers[16]>=3000&&ampArt&&snotCount>=2)break;
   }
   assert.ok(ampArt&&snotArt&&snotCount>=2);assert.deepEqual(m.data.fish[0],hidden);
   vc(318,32); // normal special feed button
   assert.ok(m.data.food.some(f=>f.diet==='guppy'));
   const [x,y]=vw.mWidgets[0].petPosition(16);
   vc(x+8,y+8);vc(x+8,y+8);vc(x+8,y+8);step();
   assert.equal(m.petRuntime(16).ampCool,19);assert.equal(m.data.food.some(f=>f.diet==='guppy'),false);assert.equal(m.data.fish.length,2);
   const beforeReward=vg.profile.shells;
   assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_SMALLDIE')));
   for(const c of [...m.data.shells])if(!c.pickedUp)vc(c.x,c.y);
   assert.equal(vg.profile.shells,beforeReward);
   for(let i=0;i<40&&m.data.shells.some(c=>c.pickedUp);i++)step();
   ampRewards=vg.profile.shells-beforeReward;assert.equal(ampRewards,5);
   vg.SaveVirtualCheckpoint();const original=exportBackup('ManageFixture',local);
   const originalState=JSON.stringify(vg.profile),originalTick=m.data.tick;
   assert.ok(vg.BeginObservation({rotateBackdrops:true,periodicDim:true,showShells:true,sound:false}));
   const preview=vw.mWidgets[0],bg=preview.model.data.background;assert.ok(preview instanceof VirtualTankScreen);assert.notEqual(preview.model,m);
   assert.equal(preview.mWidgets?.length??0,0);
   let dim=false;
   for(let i=0;i<10800;i++){step();dim||=rr.commands.some(c=>c.kind==='rect'&&c.rect.mY===60&&c.rect.mHeight===385&&c.color.mAlpha>0&&c.color.mAlpha<255);}
   assert.ok(dim);assert.notEqual(preview.model.data.background,bg);assert.equal(preview.model.data.tick,originalTick+10800);
   assert.equal(m.data.tick,originalTick);assert.equal(JSON.stringify(vg.profile),originalState);
   assert.ok(vg.IsObserving());assert.equal(vg.BeginObservation(),false);
   vg.SaveVirtualCheckpoint();assert.deepEqual(exportBackup('ManageFixture',local),original);
   vc(320,230);assert.equal(vg.IsObserving(),false);assert.equal(vw.mWidgets[0].model,m);assert.equal(m.data.tick,originalTick);
   const dstMap=new Map(),dst={getItem:k=>dstMap.get(k)??null,setItem:(k,v)=>dstMap.set(k,v),removeItem:k=>dstMap.delete(k)};
   importBackup(JSON.stringify(original),dst);assert.deepEqual(exportBackup('ManageFixture',dst),original);
   const bad=structuredClone(original);bad.profile.virtualTank.petRuntime[16].ampClicks=3;
   assert.throws(()=>importBackup(JSON.stringify(bad),dst));assert.deepEqual(exportBackup('ManageFixture',dst),original);
   virtualManagementResult={fixture:'separate funded 200000-shell profile with all pet unlocks',fish:m.data.fish.length,hidden:m.data.fish.filter(f=>f.hidden).length,bioCatalog:process.argv[4]?'original-local':'test-fixture',pets:m.data.pets,ampArt,snotArt,snotCount,ampRewards,observationTicks:10800,dim,rotation:'passed',isolation:'passed',backup:'passed'};
 }

 let audioSettingsResult;
 {
   const songErrors=[],library=await loadFishSongs(source,e=>songErrors.push(String(e)));
   assert.deepEqual(songErrors,[]);
   let notes=0,duration=0,scheduled=0;
   for(const song of library.songs.values()){
     notes+=song.lines.flat().length;duration=Math.max(duration,song.duration);
     const expected=song.lines.flat().filter(n=>n.pitch!==null).length;let count=0;
     for(let time=0;time<=song.duration;time+=28)count+=toneEvents(song,time,time+28).length;
     assert.equal(count,expected);scheduled+=count;
   }
   const audioManager=makeManager(),rr=new RecordingRenderer(640,480),map=new Map(),local={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
   const cues=[],musicPauses=[],audioPauses=[],settingsEvents=[],samples=[],groups=[];
   const ag=new ClassicGame(rr,audioManager,{playerName:'AudioFixture',storage:local,fishSongs:library,random:()=>.5,now:()=>new Date(2026,0,15,12).getTime(),requestFishName:(_,done)=>done('1SingingFish'),onMusic:c=>cues.push(c),onMusicPause:p=>musicPauses.push(p),onAudioPause:p=>audioPauses.push(p),onSettings:s=>settingsEvents.push(s),playSample:(id,options)=>{if(options)samples.push({id,...options});},stopSampleGroup:g=>groups.push(g)});
   await ag.Boot();
   const aw=ag.mWidgetManager,ac=(x,y)=>{aw.MouseDown(x,y);aw.MouseUp(x,y);},step=()=>ag.Step(28);
   for(let i=0;i<110;i++)step();assert.equal(cues[0],'tank4');
   ac(200,430);step();assert.ok(aw.mWidgets[0] instanceof GameSelector);assert.equal(cues.at(-1),'menu');
   ac(370,431);step();assert.ok(aw.mWidgets.at(-1) instanceof OptionsDialog);
   assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===audioManager.GetImage('IMAGE_SLIDERTRACK')));
   aw.MouseDown(464,189);aw.MouseMove(347,189);aw.MouseUp(347,189);ac(386,231);ac(200,264);step();
   assert.equal(ag.GetSettings().musicVolume,.25);assert.equal(ag.GetSettings().sfxVolume,.5);assert.equal(ag.GetSettings().customCursors,false);
   ac(320,369);step();assert.equal(aw.mWidgets.length,1);
   ac(465,80);step();assert.ok(aw.mWidgets[0] instanceof Board);assert.equal(cues.at(-1),'tank1');
   const board=aw.mWidgets[0];ac(575,16);step();assert.ok(aw.mWidgets.at(-1) instanceof TankMenu);assert.equal(musicPauses.at(-1),false);
   ac(320,369);step();assert.ok(aw.mWidgets.at(-1) instanceof OptionsDialog);assert.equal(musicPauses.at(-1),false);
   ac(320,369);step();assert.ok(aw.mWidgets.at(-1) instanceof TankMenu);assert.equal(musicPauses.at(-1),false);
   ac(320,225);step();assert.equal(board.model.paused,false);assert.equal(musicPauses.at(-1),false);
   const tick=board.model.tickCount;ag.SetBackgrounded(true);for(let i=0;i<20;i++)step();assert.equal(board.model.tickCount,tick);assert.equal(audioPauses.at(-1),true);
   ag.SetBackgrounded(false);step();assert.equal(board.model.tickCount,tick+1);assert.equal(audioPauses.at(-1),false);
   ac(575,16);ac(320,321);step();assert.ok(aw.mWidgets[0] instanceof GameSelector);assert.equal(cues.at(-1),'menu');
   ac(465,320);step();assert.ok(aw.mWidgets[0] instanceof VirtualTankScreen);ac(320,330);step();assert.equal(cues.at(-1),null);
   ac(99,32);step();assert.equal(cues.at(-1),'menu');assert.ok(aw.mWidgets[0] instanceof VirtualStoreScreen);
   const [x,y,w,h]=STORE_RECTS[0];ac(x+w/2,y+h/2);step();ac(65,457);step();
   const tank=aw.mWidgets[0],m=tank.model;assert.ok(tank instanceof VirtualTankScreen);assert.equal(m.data.fish[0].name,'1SingingFish');
   let started=false;
   if(library.size){
    // Ordinary pellet drops trigger the purchased singer's real source score.
    for(let i=0;i<1800&&!started;i++){
     const f=m.data.fish[0];if(f.hunger<420&&!m.data.food.some(p=>p.diet==='pellet'))ac(Math.min(600,f.x+40),Math.min(405,f.y+40));
     step();started=!!f.songFile;
    }
    assert.ok(started);const f=m.data.fish[0];
    for(let i=0;i<20;i++)step();assert.ok(samples.length>0);assert.ok(samples.every(s=>Number.isFinite(s.semitones)&&s.delayMs>=0&&s.delayMs<28));
    const pos=f.songElapsed,sampleCount=samples.length;assert.ok(ag.OpenSettings());for(let i=0;i<20;i++)step();assert.equal(f.songElapsed,pos);assert.equal(samples.length,sampleCount);
    ac(320,369);step();assert.equal(f.songElapsed,pos+1);
    ag.SaveVirtualCheckpoint();const b=exportBackup('AudioFixture',local);assert.equal(b.profile.virtualTank.fish[0].songFile,f.songFile);
    const copy=new Map(),dest={getItem:k=>copy.get(k)??null,setItem:(k,v)=>copy.set(k,v),removeItem:k=>copy.delete(k)};
    importBackup(JSON.stringify(b),dest);assert.deepEqual(exportBackup('AudioFixture',dest),b);
    ac(173,32);step();assert.ok(aw.mWidgets[0] instanceof VirtualFishScreen);ac(421,451);step();assert.equal(f.songFile,undefined);assert.ok(groups.includes('fish-0'));
   }
   assert.equal(loadProfile('AudioFixture',local).settings.musicVolume,.25);
   audioSettingsResult={originalSongs:library.size,noteRecords:notes,scheduledNotes:scheduled,longestMs:duration,realSongStarted:started,scheduledSampleEvents:samples.length,settings:ag.GetSettings(),cueTransitions:cues,backgroundPause:'passed',optionsUI:'passed',songPauseBackup:'passed'};
   audioManager.Dispose();
 }

 let liveRunResult;
 {
   // Separate profile storage. The already-loaded original ResourceManager is
   // shared across fresh ClassicGame controllers, as if the host had reloaded
   // local textures. No assets or funded balance enter the cumulative Player.
   const localMap=new Map(),local={get length(){return localMap.size;},key:i=>[...localMap.keys()][i]??null,getItem:k=>localMap.get(k)??null,setItem:(k,v)=>localMap.set(k,v),removeItem:k=>localMap.delete(k)};
   const profiles=new ProfileManager(local),fresh=profiles.create('FreshSaver');
   const funded={...profiles.create('LiveSaver'),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),challengeCleared:[true,true,true,true]};
   saveProfile(funded,local);profiles.select('FreshSaver');
   const logs=[],rr=new RecordingRenderer(640,480);
   let g,wm;
   const open=name=>{
     g=new ClassicGame(rr,manager,{playerName:name,storage:local,persistRuns:true,random:makeRunRandom(2026),onStatus:s=>logs.push(s)});
     g.booted=true;g.showSelector();wm=g.mWidgetManager;
     assert.ok(wm.mWidgets[0] instanceof GameSelector);return g;
   };
   const click=(x,y)=>{wm.MouseDown(x,y);wm.MouseUp(x,y);};
   const step=(n=1)=>{for(let i=0;i<n;i++)g.Step(28);};
   const pick=()=>{assert.ok(wm.mWidgets[0] instanceof PetsScreen);for(const p of [[70,163],[70,329],[470,329],[164,163]])click(...p);click(318,264);assert.ok(wm.mWidgets[0] instanceof Board);};
   const ordinaryFeed=m=>{
     for(const c of [...m.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
     const f=m.livestock.find(f=>f.hunger<500&&!f.dead);
     if(f&&m.food.length<m.foodLimit)click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));
   };
   const menuExit=()=>{click(575,16);assert.ok(wm.mWidgets.at(-1) instanceof TankMenu);click(320,321);assert.ok(wm.mWidgets[0] instanceof GameSelector);};
   const resume=(x,y,saved)=>{
     click(x,y);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
     click(245,330);assert.deepEqual(captureRun(wm.mWidgets[0].model),saved);
   };
   open('FreshSaver');click(465,80);assert.ok(wm.mWidgets[0] instanceof Board);
   for(let i=0;i<250;i++){ordinaryFeed(wm.mWidgets[0].model);step();}
   const first=wm.mWidgets[0].model;
   assert.equal(loadProfile('FreshSaver',local).liveRuns.adventure.state.tickCount,180);
   assert.ok(g.SaveCurrentCheckpoint());const firstSave=loadProfile('FreshSaver',local).liveRuns.adventure;
   assert.equal(firstSave.state.tickCount,250);assert.deepEqual(firstSave,captureRun(first));
   // A fresh controller reloads the precise model before the next tick.
   open('FreshSaver');resume(465,80,firstSave);
   const restored=wm.mWidgets[0].model;step();first.tick();first.drainEvents();assert.deepEqual(captureRun(restored),captureRun(first));
   // Exit via pause menu and confirm saved progress.
   menuExit();const savedFresh=loadProfile('FreshSaver',local);assert.equal(savedFresh.liveRuns.adventure.state.tickCount,251);
   // Other player starts separate mode slots; no shell or progress leakage.
   profiles.select('LiveSaver');open('LiveSaver');click(465,80);pick();
   for(let i=0;i<400;i++){ordinaryFeed(wm.mWidgets[0].model);step();}
   menuExit();const adventure=loadProfile('LiveSaver',local).liveRuns.adventure;
   assert.equal(adventure.state.mode,'adventure');assert.equal(adventure.state.bonusAdventure,true);
   click(465,165);assert.ok(wm.mWidgets[0] instanceof TankScreen);click(180,218);pick();
   for(let i=0;i<260;i++){ordinaryFeed(wm.mWidgets[0].model);step();}
   menuExit();const trial=loadProfile('LiveSaver',local).liveRuns['time-trial'];
   click(465,237);assert.ok(wm.mWidgets[0] instanceof TankScreen);click(180,218);pick();
   for(let i=0;i<260;i++){ordinaryFeed(wm.mWidgets[0].model);step();}
   menuExit();const challenge=loadProfile('LiveSaver',local).liveRuns.challenge;
   const all=exportBackup('LiveSaver',local);
   assert.deepEqual(Object.keys(all.profile.liveRuns).sort(),['adventure','challenge','time-trial']);
   const copyMap=new Map(),copy={getItem:k=>copyMap.get(k)??null,setItem:(k,v)=>copyMap.set(k,v),removeItem:k=>copyMap.delete(k)};
   importBackup(JSON.stringify(all),copy);assert.deepEqual(exportBackup('LiveSaver',copy),all);
   // Restore all three via real selector dialogs and then continue at least
   // one tick. No unselected mode is overwritten by another.
   open('LiveSaver');resume(465,237,challenge);step();menuExit();
   resume(465,165,trial);step();menuExit();
   resume(465,80,adventure);step();menuExit();
   assert.deepEqual(loadProfile('FreshSaver',local),savedFresh);
   // Target the terminal boundary to prove result credit and slot invalidation.
   const before=loadProfile('LiveSaver',local),trialBefore=before.liveRuns['time-trial'];
   resume(465,165,trialBefore);
   const t=wm.mWidgets[0].model;t.tickCount=Math.ceil((t.trialDuration+1)*1000/28)-1;
   step();assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
   assert.equal(loadProfile('LiveSaver',local).liveRuns['time-trial'],undefined);
   const rewarded=loadProfile('LiveSaver',local).shells;
   assert.ok(g.SaveCurrentCheckpoint());assert.equal(loadProfile('LiveSaver',local).shells,rewarded);
   click(320,330);step(35);assert.ok(wm.mWidgets[0] instanceof BonusResultsScreen);
   click(320,458);assert.ok(wm.mWidgets[0] instanceof GameSelector);
   // Resume Adventure and decline the stored run, then play a new run.
   click(465,80);assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);click(390,330);pick();
   assert.equal(wm.mWidgets[0].model.tickCount,0);
   assert.equal(loadProfile('LiveSaver',local).liveRuns.adventure.state.tickCount,0);
   // Target the completed nonterminal board boundary to enter a real Bonus
   // Adventure shell round, then save & restore while a shell is in flight.
   const a=wm.mWidgets[0].model;
   a.eggUnlocked=true;a.eggPieces=2;a.money=a.eggPrice+100;
   a.buyEgg();step();assert.ok(wm.mWidgets[0] instanceof BonusRoundScreen);
   click(320,240);step(70);
   const b=wm.mWidgets[0].model;assert.ok(b.shells.length);
   const shell=b.shells.find(s=>!s.collected&&!s.removed);
   click(shell.x+30,shell.y+30);step(2);
   assert.ok(g.SaveCurrentCheckpoint());const bonus=loadProfile('LiveSaver',local).liveRuns.adventure;
   assert.equal(bonus.kind,'bonus');assert.ok(bonus.entities.some(n=>n.tag==='BonusShell'&&n.state.collected));
   open('LiveSaver');resume(465,80,bonus);step(30);
   // Save state of current bonus then rename the profile; the graph remains intact.
   assert.ok(g.SaveCurrentCheckpoint());const preRename=loadProfile('LiveSaver',local);
   const renamed=profiles.rename('LiveSaver','RenamedSaver');
   assert.deepEqual(renamed.liveRuns,preRename.liveRuns);assert.equal(local.getItem(profileKey('LiveSaver')),null);
   open('RenamedSaver');resume(465,80,renamed.liveRuns.adventure);
   assert.deepEqual(loadProfile('FreshSaver',local),savedFresh);
   // A complete bonus run is resolved once, clearing its slot.
   const br=wm.mWidgets[0].model;br.tickCount=br.startedAt+Math.ceil((br.seconds+1)*1000/28);br.shells=[];br.emptyTicks=100;
   const shellsBefore=g.profile.shells,bonusReward=br.reward;step();
   assert.ok(wm.mWidgets[0] instanceof BonusResultsScreen);
   assert.equal(loadProfile('RenamedSaver',local).liveRuns?.adventure,undefined);
   assert.equal(loadProfile('RenamedSaver',local).shells,shellsBefore+bonusReward);
   assert.ok(g.SaveCurrentCheckpoint());assert.equal(loadProfile('RenamedSaver',local).shells,shellsBefore+bonusReward);
   assert.ok(!logs.some(s=>s.includes('checkpoint failed')),logs.join('\n'));
   liveRunResult={fixture:'separate completed-profile fixture plus fresh player; terminal boundaries accelerated',freshTick:firstSave.state.tickCount,autosaveTick:180,modeSlots:Object.keys(all.profile.liveRuns).sort(),modeTicks:{adventure:adventure.state.tickCount,trial:trial.state.tickCount,challenge:challenge.state.tickCount},backupBytes:JSON.stringify(all).length,profileIsolation:'passed',rename:'passed',resume:'passed',discard:'passed',terminalClearing:'passed',bonusResume:'passed',bonusReward};
 }

 let localizationResult=[];
 for(const locale of ['zh-CN','zh-TW']){
  const glyphs=new Map(),strings=[],fontMetrics=[];
  const originalDraw=UnicodeFallbackFont.prototype.DrawString;
  UnicodeFallbackFont.prototype.DrawString=function(g,x,y,text,color,clip){strings.push({text,x,y,width:this.StringWidth(text)});originalDraw.call(this,g,x,y,text,color,clip);};
  manager.SetFontDecorator((id,font)=>{
    const provider={glyph(ch,size,outline){
      const k=`${ch}/${size}/${outline}`;let im=glyphs.get(k);
      if(!im){im=new Image(size+4,size+6);im.mFilePath='glyph:'+ch;glyphs.set(k,im);}
      return {image:im,advance:size,offsetX:-2,offsetY:-size-1};
    }};
    const f=new UnicodeFallbackFont(font,provider,id.includes('OUTLINE'));
    fontMetrics.push({id,ascent:f.GetAscent(),height:f.GetHeight()});return f;
  });
  const localMap=new Map(),local={getItem:k=>localMap.get(k)??null,setItem:(k,v)=>localMap.set(k,v),removeItem:k=>localMap.delete(k)};
  const rr=new RecordingRenderer(640,480),l=new Localizer(locale),profile={...newProfile('Menu'),shells:100000,tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),challengeCleared:[true,true,true,true],stories:[0,1,2,3],settings:{musicVolume:1,sfxVolume:.85,customCursors:true,pauseOnBlur:true,language:locale}};
  saveProfile(profile,local);
  const g=new ClassicGame(rr,manager,{playerName:'Menu',storage:local,random:makeRunRandom(2026),language:locale});
  g.booted=true;g.showSelector();
  const wm=g.mWidgetManager,click=(x,y)=>{wm.MouseDown(x,y);wm.MouseUp(x,y);},step=()=>g.Step(28);
  const expect=text=>assert.ok(strings.some(s=>s.text===text||s.text.includes(text)),`${locale} missing ${text}`);
  step();expect(l.t('Bonus Adventure'));expect(l.t('Time Trial'));expect(l.t('Welcome, {0}!','Menu'));
  click(370,431);step();assert.ok(wm.mWidgets.at(-1) instanceof OptionsDialog);expect(l.t('Options'));expect(l.t('Sound FX'));
  click(320,369);step();
  click(465,80);step();assert.ok(wm.mWidgets[0] instanceof PetsScreen);expect(l.t('Choose Your Pets'));
  wm.MouseMove(70,80);step();expect(l.t('Stinky'));
  for(const p of [[70,163],[70,329],[470,329],[164,163]])click(...p);click(318,264);step();
  assert.ok(wm.mWidgets[0] instanceof Board);expect(l.t('Tank {0}-{1}',1,1));expect(l.t('Welcome to the Bonus Adventure!'));
  click(575,16);step();expect(l.t('Game Paused'));click(320,321);step();
  click(465,165);step();expect(l.t('Time Trial'));expect(l.t('Tank {0}',1));
  click(565,20);step();click(465,237);step();expect(l.t('Challenge'));
  click(320,260);step();assert.ok(wm.mWidgets[0] instanceof StoryScreen);expect(l.t('The Story Of'));expect(l.t('STINKY the Snail'));
  click(550,458);step();click(465,393);step();expect(l.t('Hall of Fame'));click(550,456);step();expect(l.t('Personal Records'));
  click(80,456);step();assert.equal(wm.mWidgets[0].page,'adventure');expect(l.t('Tank 5 (Surviving Pets)'));
  click(565,20);step();click(465,431);step();assert.ok(wm.mWidgets[0] instanceof HelpScreen);
  click(90,444);step();expect(l.t('Instructions'));const helpTopics=[];
  for(let page=0;page<=8;page++){
    assert.equal(wm.mWidgets[0].page,page);expect(l.t(HELP_TOPICS[page].title));helpTopics.push(page);
    if(page<8){click(390,444);step();}
  }
  click(565,20);step();click(465,320);step();expect(l.t('WELCOME TO VIRTUAL TANK!'));click(320,330);step();expect(l.t('Virtual Tank'));
  click(99,32);step();assert.ok(wm.mWidgets[0] instanceof VirtualStoreScreen);expect(l.t('Fish Emporium'));const [sx,sy,sw,sh]=STORE_RECTS[0];click(sx+sw/2,sy+sh/2);step();click(65,457);step();
  click(173,32);step();expect(l.t('Your Fish'));click(565,20);step();click(390,32);step();expect(l.t('Tank Options'));
  // Language must survive portable JSON and not mutate the profile name.
  g.SaveCurrentCheckpoint();const backup=exportBackup('Menu',local);
  assert.equal(backup.profile.settings.language,locale);assert.equal(backup.profile.name,'Menu');
  assert.ok(glyphs.size>50);
  localizationResult.push({locale,strings:strings.length,uniqueGlyphs:glyphs.size,fontCount:fontMetrics.length,settingsBackup:'passed',helpTopics,screens:'selector, options, pets, board, pause, tank-select, story, hall-of-fame, adventure records, help, virtual-tank, store, fish, virtual-options'});
  UnicodeFallbackFont.prototype.DrawString=originalDraw;manager.SetFontDecorator(undefined);bindLocale(manager,'en');
 }

 const allAdv=loadProfile('Player',storage).adventureScores;
 const advRecords=loadAdventureRecords(storage);
 assert.ok(allAdv&&allAdv.length===21&&allAdv.every(n=>n>=0),JSON.stringify(allAdv));
 assert.equal(advRecords.length,21);
 assert.ok(advRecords.every((list,i)=>list.length>0&&list[0].score>=0&&list.length<=(i===20?3:1)));
 const goldMap=new Map(),goldStore={getItem:k=>goldMap.get(k)??null,setItem:(k,v)=>goldMap.set(k,v),removeItem:k=>goldMap.delete(k)};
 const trophyProfile={...newProfile('Collector'),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),challengeCleared:[true,true,true,true],stories:Array.from({length:32},(_,i)=>i)};
 saveProfile(trophyProfile,goldStore);
 const trophyRenderer=new RecordingRenderer(640,480),collector=new ClassicGame(trophyRenderer,manager,{playerName:'Collector',storage:goldStore,random:makeRunRandom(12)});
 collector.booted=true;collector.showSelector();collector.Step(28);
 assert.equal(earnedTrophy(collector.profile),'silver');assert.equal(trophyPreview(collector.profile),'gold');
 assert.ok(trophyRenderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_BONUSAWARD')));
 assert.equal(unlockChallengeStory(collector.profile,1,()=>0),32);
 collector.saveCheckpoint();collector.Step(28);
 assert.equal(earnedTrophy(loadProfile('Collector',goldStore)),'gold');
 assert.ok(trophyRenderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_BONUSAWARD2')));
 const adventureRecordResult={personalRecords:allAdv,globalRecordCounts:advRecords.map(a=>a.length),silverTrophy:'passed',goldPreview:'passed',goldTrophy:'passed',finalStory:32,profileBackup:'passed'};

 let feedbackResult;
 {
  const localMap=new Map(),local={getItem:k=>localMap.get(k)??null,setItem:(k,v)=>localMap.set(k,v)};
  const player={...newProfile('QAFeedback'),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:6,unlockedPets:Array.from({length:24},(_,i)=>i),shells:100000,challengeCleared:[true,true,true,true]};
  saveProfile(player,local);
  const rr=new RecordingRenderer(640,480),pauses=[],links=[];
  const g=new ClassicGame(rr,manager,{playerName:player.name,storage:local,random:makeRunRandom(17),onMusicPause:v=>pauses.push(v),openProject:()=>links.push('project')});
  g.booted=true;g.showSelector();const wm=g.mWidgetManager,click=(x,y)=>{wm.MouseDown(x,y);wm.MouseUp(x,y);},step=(n=1)=>{for(let i=0;i<n;i++)g.Step(28);};
  step();click(555,425);assert.deepEqual(links,['project']);
  click(465,393);step();assert.ok(wm.mWidgets[0] instanceof HighScoreScreen);
  const sprites=()=>rr.commands.filter(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_SIMSWIM1')).map(c=>[c.dest.mX,c.dest.mY]);
  const before=sprites();assert.ok(before.length);step(30);assert.notDeepEqual(sprites(),before);
  click(565,20);step();click(465,320);step();click(320,330);step();
  assert.ok(wm.mWidgets[0] instanceof VirtualTankScreen);
  assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_TROPHYBAR')&&c.dest.mX===0&&c.dest.mY===0));
  assert.ok(!rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_MENUBAR')));
  assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_TROPHYBUTTONS')&&c.dest.mX===75&&c.dest.mY===3));
  click(99,32);step();assert.ok(wm.mWidgets[0] instanceof VirtualStoreScreen);
  wm.MouseMove(55,55);step();assert.ok(rr.commands.some(c=>c.kind==='image'&&c.image===manager.GetImageThrow('IMAGE_SPEECHBUBBLE')));
  click(65,457);step();click(465,32);step();click(465,80);step();
  assert.ok(wm.mWidgets[0] instanceof PetsScreen);
  for(const p of [[70,163],[70,329],[470,329],[164,163]])click(...p);click(318,264);step();
  const b=wm.mWidgets[0];assert.ok(b instanceof Board);
  click(575,16);step();assert.ok(b.model.paused);assert.equal(pauses.at(-1),false);
  click(320,225);step();assert.ok(!b.model.paused);
  const tick=b.model.tickCount;g.SetBackgrounded(true);step(30);assert.equal(b.model.tickCount,tick);assert.equal(pauses.at(-1),true);
  g.SetBackgrounded(false);step();assert.equal(b.model.tickCount,tick+1);assert.equal(pauses.at(-1),false);
  feedbackResult={virtualToolbar:'native resource and exact slot origin',animatedHall:'passed',projectLink:'passed',pauseMusic:'continues',focusPause:'passed',storeBubble:'passed'};
 }
 let auFiles=0;
 for(const [path,spec] of Object.entries(files)){
  if(path.endsWith('.au')&&spec.audio){
   const raw=await readFile(join(root,spec.audio));
   const wav=new DataView(auToWav(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)));
   assert.equal(wav.getUint32(0),0x52494646);auFiles++;
  }
 }
 runProbes.entityTags=[...probeTags].sort();
 console.log(JSON.stringify({classicBoot:'passed',visualFeedback,runProbes,titleCommands,selectorCommands,lockedModeDialog:'passed',tank1:'passed',boardCommands,pauseResume:'passed',victory:'passed',victoryTicks,stinkyHatch:'passed',level2:'passed',level2Ticks,alienCount,shotCount,nikoHatch:'passed',level3:'passed',level3Ticks,thirdBattles,pearls,itchyHatch:'passed',level4:fourthResult,pregoHatch:'passed',petSelection:'passed',level5:fifthResult,zorfHatch:'passed',bonus:bonusResult,tank2Results,retries,bonus2:bonus2Result,tank3Results,tank3Retries,bonus3:bonus3Result,tank4Results,tank4Retries,tank4FinalResults,tank4FinalRetries,bossResult,bossRetries,postgameResult,purchases,trialResults,trialRetries,hallOfFame:'passed',challengeResults,challengeRetries,challengePurchase,backupResult,virtualResult,virtualCombatResult,virtualRareResult,virtualManagementResult,audioSettingsResult,liveRunResult,localizationResult,adventureRecordResult,feedbackResult,checkpoint:'passed',auFilesDecoded:auFiles}));
 manager.Dispose();
}

