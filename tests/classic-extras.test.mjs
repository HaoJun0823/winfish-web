// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSIC_CODES,ClassicCodeInput,EXTRA,validClassicExtras,toggleClassicCode,setClassicExtras,classicExtras,classicBirthSound,requestClassicBubbles,manualBubbles,showClassicExtraNotice,classicExtraNotice,
 ClassicGame,Board,TankMenu,Tank1Model,VirtualTankModel,VirtualTankScreen,BonusRoundScreen,makeRunRandom,captureRun,
 defaultClassicSettings,validateClassicSettings,newProfile,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {drawClassicBackdrop,drawZombieFish,drawClassicManualBubbles} from '../dist/screens/ClassicExtrasDrawing.js';
import {Graphics,ResourceManager,Font,Image,Color} from 'poplib-web';
const type=(input,code)=>{let result;for(const ch of code)result=input.push(ch)??result;return result;};
test('All eight original words activate case-insensitively; broken sequences do not',()=>{
 const input=new ClassicCodeInput();
 for(const code of CLASSIC_CODES)assert.equal(type(input,code.toUpperCase()),code);
 assert.equal(type(input,'wav'),undefined);input.push('ArrowUp');assert.equal(type(input,'y'),undefined);
 assert.equal(type(input,'welovebetatester'),undefined);input.reset();assert.equal(type(input,'s'),undefined);
 assert.equal(type(input,'wowwavy'), 'wavy');assert.equal(type(input,'y'),undefined);
});
test('Void and space are mutually exclusive and all other flags remain independent',()=>{
 let f=0;for(const code of CLASSIC_CODES)f=toggleClassicCode(f,code);
 assert.equal(f,251);assert.ok(validClassicExtras(f));
 f=toggleClassicCode(f,'void');assert.equal(f&12,4);
 f=toggleClassicCode(f,'void');assert.equal(f&12,0);
 for(const v of [-1,256,1.5,12,255,'8',null])assert.equal(validClassicExtras(v),false);
});
test('Optional preferences preserve old JSON and validate backup imports',()=>{
 const settings=defaultClassicSettings();assert.deepEqual(validateClassicSettings(settings),settings);
 assert.deepEqual(validateClassicSettings({...settings,classicExtras:0}),settings);
 assert.throws(()=>validateClassicSettings({...settings,classicExtras:12}),/Invalid classic settings/);
 const a=storage(),b=storage(),p=newProfile('QA');p.settings={...settings,classicExtras:EXTRA.space|EXTRA.zombie};
 saveProfile(p,a);const backup=exportBackup('QA',a);
 importBackup(JSON.stringify(backup),b);assert.deepEqual(loadProfile('QA',b).settings,p.settings);
});
test('Manual bursts and notices are per-board, bounded, expiring and never serialized',()=>{
 const a=new Tank1Model(makeRunRandom(7)),b=new Tank1Model(makeRunRandom(7));
 const before=captureRun(a);for(let i=0;i<100;i++)requestClassicBubbles(a,0);
 assert.equal(manualBubbles(a,0).length,50);assert.equal(manualBubbles(b,0).length,0);
 showClassicExtraNotice(a,0,'test');assert.equal(classicExtraNotice(a,149),'test');assert.equal(classicExtraNotice(a,150),undefined);
 setClassicExtras(a,EXTRA.wavy|EXTRA.zombie);assert.deepEqual(captureRun(a),before);
 assert.deepEqual(manualBubbles(a,220),[]);
 requestClassicBubbles(a,221,[480,320]);assert.ok(manualBubbles(a,221).every(v=>v.x>=480&&v.x<502&&v.y>=320&&v.y<326));
 for(let i=0;i<800;i++){a.tick();b.tick();a.drainEvents();b.drainEvents();}
 assert.deepEqual(captureRun(a),captureRun(b));
});
test('Backdrop drawing preserves default command stream, emits wavy slices and distinct void/space draws',()=>{
 const m={},image=new Image(640,480),g=new Graphics(640,480);
 assert.equal(drawClassicBackdrop(g,m,image,100),true);assert.equal(g.commands.length,1);
 setClassicExtras(m,EXTRA.wavy);const wave=new Graphics(640,480);
 assert.equal(drawClassicBackdrop(wave,m,image,100),true);
 assert.equal(wave.commands.filter(c=>c.kind==='image').length,21);
 setClassicExtras(m,EXTRA.void);const v=new Graphics(640,480);
 assert.equal(drawClassicBackdrop(v,m,image,100),false);assert.equal(v.commands.length,1);assert.equal(v.commands[0].color.rgb,0xffffff);
 setClassicExtras(m,EXTRA.space);const a=new Graphics(640,480),b=new Graphics(640,480);
 assert.equal(drawClassicBackdrop(a,m,image,100),false);drawClassicBackdrop(b,m,image,104);
 assert.equal(a.commands.length,181);assert.equal(a.commands[0].color.rgb,0);assert.notDeepEqual(a.commands,b.commands);
});
test('Zombie uses original corpse atlas cells for all seven ordinary species',()=>{
 const m={};setClassicExtras(m,EXTRA.zombie);
 const calls=[],images=new Map(),res={GetImageThrow(id){calls.push(id);if(!images.has(id))images.set(id,new Image(1600,960));return images.get(id);}};
 const f={x:100,y:120,size:2,mirror:true,hungryVisible:false};
 for(const [species,art,x,y,cell] of [['guppy','SMALLDIE',720,160,80],['oscar','SMALLDIE',720,320,80],['breeder','HUNGRYBREEDER',720,640,80],['ultra','ULTRA',1440,480,160],['penta','STARCATCHER',720,160,80],['grubber','GRUBBER',720,240,80],['gekko','GEKKO',720,400,80]]){
  const g=new Graphics(640,480);assert.equal(drawZombieFish(g,res,m,species,f),true);
  assert.equal(calls.at(-1),'IMAGE_'+art);assert.deepEqual([g.commands[0].src.mX,g.commands[0].src.mY,g.commands[0].src.mWidth],[x,y,cell]);
 }
 setClassicExtras(m,0);assert.equal(drawZombieFish(new Graphics(640,480),res,m,'guppy',f),false);
});
test('Birth switches are independent and supermega takes precedence; default audio stays unchanged',()=>{
 const m={};assert.equal(classicBirthSound(m,'prego'),'BABY');
 setClassicExtras(m,EXTRA.prego);assert.equal(classicBirthSound(m,'prego'),'FART');assert.equal(classicBirthSound(m,'breeder'),'BABY');
 setClassicExtras(m,EXTRA.breeder);assert.equal(classicBirthSound(m,'prego'),'BABY');assert.equal(classicBirthSound(m,'breeder'),'FART');
 setClassicExtras(m,EXTRA.ultra|EXTRA.breeder);for(const k of ['prego','breeder'])assert.equal(classicBirthSound(m,k),'FART2');
});
test('Actual Prego and breeder births only change sound events, not live model snapshots or RNG',()=>{
 for(const kind of ['prego','breeder']){
  const make=()=>{const m=new Tank1Model(makeRunRandom(17),3,kind==='prego'?[3]:[],4,0,false,Array.from({length:24},(_,i)=>i));
   m.alienTimer=100000;
   if(kind==='prego'){m.prego.birthTicks=m.prego.birthInterval-1;}
   else{const f=m.breeders[0];Object.assign(f,{size:2,hunger:800,birthTicks:f.birthInterval-1});}
   return m;};
  const a=make(),b=make();setClassicExtras(b,kind==='prego'?EXTRA.prego:EXTRA.breeder);
  const sounds=[[],[]];
  for(let i=0;i<80;i++)for(const [index,m] of [a,b].entries()){m.tick();sounds[index].push(...m.drainEvents().filter(e=>e.kind==='sound').map(e=>e.name));}
  assert.ok(sounds[0].includes('BABY'),kind);assert.ok(sounds[1].includes('FART'),kind);
  assert.deepEqual(sounds[0].map(s=>s==='BABY'?'FART':s),sounds[1]);assert.deepEqual(captureRun(a),captureRun(b));
 }
});
function storage(){const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
function fixture(){
 const s=storage();saveProfile(newProfile('QA'),s);const res=new ResourceManager(null),font=new Font();
 font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 const images=new Map();res.GetImageThrow=id=>{if(!images.has(id))images.set(id,new Image(id==='IMAGE_DIALOGBUTTON'?330:640,id==='IMAGE_DIALOGBUTTON'?29:480));return images.get(id);};
 res.GetFontThrow=()=>font;res.GetSound=()=>-1;
 const game=new ClassicGame({width:640,height:480,render(){}},res,{playerName:'QA',storage:s,persistRuns:true,random:makeRunRandom(17)});
 game.booted=true;game.showSelector();game.startTank();
 return {game,s,res};
}
test('Actual host commands persist settings only, not live run fields; sequence reset on pause and screen change',()=>{
 const {game,s}=fixture(),m=game.board.model,snap=captureRun(m);
 const prior=exportBackup('QA',s),send=code=>{for(const k of code)game.HandleKey(k);};
 send('wav');game.HandleKey(' ');assert.ok(game.modal instanceof TankMenu);send('y');game.HandleKey(' ');send('y');
 assert.equal(classicExtras(m),0);
 // Pause saves the actual snapshot; subsequent cosmetic toggles preserve it.
 const before=exportBackup('QA',s);send('wavy');send('space');send('zombie');
 assert.equal(classicExtras(m),EXTRA.wavy|EXTRA.space|EXTRA.zombie);
 assert.equal(loadProfile('QA',s).settings.classicExtras,classicExtras(m));
 assert.deepEqual(captureRun(m),snap);
 const after=exportBackup('QA',s);delete after.profile.settings;delete before.profile.settings;assert.deepEqual(after,before);
 game.showSelector();game.startTank();assert.equal(classicExtras(game.board.model),EXTRA.wavy|EXTRA.space|EXTRA.zombie);
});
test('B works in regular and bonus boards and VT without changing an existing backup',()=>{
 const {game,s}=fixture(),m=game.board.model,before=exportBackup('QA',s);
 assert.equal(game.HandleKey('B'),true);assert.ok(manualBubbles(m,m.tickCount).length>=2);
 assert.deepEqual(exportBackup('QA',s),before);
 game.showSelector();game.enterVirtual();if(game.modal)game.closeModal();const vt=game.virtual;
 const saved=exportBackup('QA',s);assert.equal(game.HandleKey('b'),true);assert.ok(manualBubbles(vt,vt.data.tick).length>=2);
 assert.deepEqual(exportBackup('QA',s),saved);
 const bonus=new BonusRoundScreen(game.resources,()=>{},()=>{},makeRunRandom(5),1);
 game.board=null;game.setScreen(bonus);assert.equal(game.HandleKey('B'),true);assert.ok(manualBubbles(bonus.model,bonus.model.tickCount).length>=2);
});
