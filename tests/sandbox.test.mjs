// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {ClassicGame,GameSelector,TankMenu,SandboxControls,Board,SandboxModel,SandboxUnlockSequence,
 sandboxUnlocked,sandboxKey,SANDBOX_FISH,SANDBOX_PETS,SANDBOX_ALIENS,PET_KEYS,
 makeRunRandom,Tank1Model,captureRun,newProfile,saveProfile,loadProfile,exportBackup,Coin,
 Sylv,Gus,Destructor,Ulysees,Psychosquid,Bilaterus} from '../dist/index.js';
import {ResourceManager,Font,Image} from 'poplib-web';
const keys=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
const model=()=>new SandboxModel(makeRunRandom(2026));
test('Six sequential bonus purchases are the Sandbox gate; sequence requires the complete order',()=>{
 const s=new SandboxUnlockSequence();assert.equal(sandboxUnlocked({bonusItemId:5}),false);assert.equal(sandboxUnlocked({bonusItemId:6}),true);
 for(const k of keys.slice(0,-1))assert.equal(s.push(k),false);assert.equal(s.push('x'),false);assert.equal(s.push('a'),false);
 for(const k of keys.slice(0,-1))assert.equal(s.push(k),false);assert.equal(s.push('A'),true);assert.equal(s.push('a'),false);
});
test('Classic keys address all 8 fish, 24 pets, 7 invaders and both backdrop directions',()=>{
 for(const [chars,kind,names] of [['12345678','fish',SANDBOX_FISH],['qwertyuiopasdfghjkl;ASFD','pet',SANDBOX_PETS],['zxcvbnm','alien',SANDBOX_ALIENS]]){
  assert.equal(chars.length,names.length);[...chars].forEach((key,id)=>assert.deepEqual(sandboxKey(key),{kind,id}));
 }
 assert.deepEqual(sandboxKey('+'),{kind:'background',delta:1});assert.deepEqual(sandboxKey('-'),{kind:'background',delta:-1});
 for(const key of ['','F11','ArrowUp','0','Z',' '])assert.equal(sandboxKey(key),undefined);
});
test('Free fish generation reuses all ordinary fish types and preserves sandbox cash',()=>{
 const m=model(),before=m.livestock.length;assert.equal(m.money,999999);
 for(let id=0;id<8;id++)assert.equal(m.act({kind:'fish',id}),true);
 assert.equal(m.livestock.length,before+8);assert.equal(m.money,999999);
 assert.ok(m.fish.some(f=>f.size===3));for(const a of [m.oscars,m.pentas,m.grubbers,m.gekkos,m.breeders,m.ultras])assert.equal(a.length,1);
 assert.equal(m.act({kind:'fish',id:8}),false);assert.equal(m.act({kind:'fish',id:NaN}),false);
});
test('All 24 pets can coexist; duplicate real pet slots are rejected, including morphed Presto',()=>{
 const m=model();
 for(let id=0;id<24;id++){assert.equal(m.act({kind:'pet',id}),true);assert.ok(m[PET_KEYS[id]]);assert.equal(m.act({kind:'pet',id}),false);}
 assert.equal(m.morphPresto(4),true);assert.equal(m.petCopies('zorf').length,2);assert.equal(m.act({kind:'pet',id:19}),false);
 for(let i=0;i<1000;i++){m.tick();m.drainEvents();}
 assert.equal(m.paused,false);assert.equal(m.won,false);
});
test('Each invader is spawned with its existing combat class, Gus mix guard and eight-invader limit',()=>{
 [Sylv,Sylv,Gus,Destructor,Ulysees,Psychosquid,Bilaterus].forEach((type,id)=>{
  const m=model();assert.equal(m.act({kind:'alien',id}),true);assert.ok(m.alien instanceof type);
  if(id===2)assert.equal(m.act({kind:'alien',id:0}),false);else assert.equal(m.act({kind:'alien',id:2}),false);
  for(let i=0;i<300;i++){m.tick();m.drainEvents();}assert.equal(m.won,false);
 });
 const m=model();for(let i=0;i<8;i++)assert.equal(m.act({kind:'alien',id:0}),true);assert.equal(m.act({kind:'alien',id:0}),false);
});
test('Backdrop cycling preserves Niko timer, relocated pearl and wraparound',()=>{
 const m=model();m.act({kind:'pet',id:1});m.niko.timer=1235;m.niko.age=55;
 const c=new Coin(m.niko.x+1,m.niko.y-2,'pearl');m.coins.push(c);
 assert.equal(m.act({kind:'background',delta:-1}),true);assert.equal(m.background,6);
 assert.deepEqual([m.niko.x,m.niko.y,m.niko.timer,m.niko.age],[160,176,1235,55]);assert.deepEqual([c.x,c.y],[161,174]);
 for(let i=0;i<6;i++)assert.equal(m.act({kind:'background',delta:1}),true);assert.equal(m.background,6);
});
test('No automatic wave, loan, gameover, egg win or persisted snapshot in a transient sandbox',()=>{
 const m=model();m.fish=[];m.money=0;
 for(let i=0;i<4000;i++)m.tick();
 assert.equal(m.tickCount,4000);assert.equal(m.aliens.length,0);assert.equal(m.paused,false);
 assert.equal(m.buyEgg(),false);assert.equal(m.won,false);assert.equal(m.act({kind:'fish',id:0}),true);assert.equal(m.money,0);
 assert.throws(()=>captureRun(m),/Sandbox runs cannot be saved/);
 assert.doesNotThrow(()=>captureRun(new Tank1Model(makeRunRandom(2))));
 m.setPaused(true);assert.equal(m.act({kind:'pet',id:0}),false);
});
function fixture(unlocked){
 const map=new Map(),s={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const p={...newProfile('SandboxQA'),tank:1,level:1,finishedGame:true,cyraxWins:1,bonusItemId:unlocked?6:5,unlockedPets:Array.from({length:24},(_,i)=>i),shells:321};
 if(!unlocked)p.unlockedPets=p.unlockedPets.slice(0,24);
 // Purchase stage 5 already includes all 24 pets. Seed a genuine adventure save.
 p.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(12),1,[],1,0,true,p.unlockedPets,4))};
 assert.ok(saveProfile(p,s));const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 for(const name of ['BLANK','OPTIONSBUTTON','OPTIONSBUTTOND','MENUBTNU','MENUBTNO','MENUBTND2','DIALOGBUTTON','DIALOG','BATTLETANKBUTTON','BATTLETANKBUTTOND','MIDDLEBUTTON','MIDDLEBUTTOND','MAINBUTTON','LEFTBUTTON','RIGHTBUTTON','CENTERBUTTON'])
  res.loaded.set('Image:IMAGE_'+name,new Image(330,29));
 for(const name of ['TINY','TINYBOLD','JUNGLEFEVER10OUTLINE','JUNGLEFEVER12OUTLINE','JUNGLEFEVER15OUTLINE','BLAMBOTPRO8','BLAMBOTPRO15'])
  res.loaded.set('Font:FONT_'+name,font);
 const game=new ClassicGame({width:640,height:480,render(){}},res,{playerName:p.name,storage:s,persistRuns:true});
 game.booted=true;game.showSelector();
 return {game,wm:game.mWidgetManager,map,s,before:JSON.stringify([...map]),backup:exportBackup(p.name,s)};
}
const click=(wm,x,y)=>{wm.MouseMove(x,y);wm.MouseDown(x,y,1);wm.MouseUp(x,y,1);};
test('Locked selector rejects the hidden key sequence and direct selection',()=>{
 const {game,before,map}=fixture(false);
 assert.ok(game.current instanceof GameSelector);assert.equal(game.current.buttons.has(10),false);
 keys.forEach(k=>assert.equal(game.HandleKey(k),false));game.select('sandbox');
 assert.ok(game.current instanceof GameSelector);assert.equal(JSON.stringify([...map]),before);
});
test('Unlocked selector enters by original key sequence, while pause and palette own input',()=>{
 const {game,wm,map,before}=fixture(true);assert.equal(game.current.buttons.has(10),true);
 keys.forEach(k=>game.HandleKey(k));assert.ok(game.board.model instanceof SandboxModel);assert.ok(game.current instanceof Board);
 const m=game.board.model;
 assert.equal(game.HandleKey('1'),true);assert.equal(m.fish.length,3);
 assert.equal(game.HandleKey(' '),true);assert.ok(game.modal instanceof TankMenu);assert.equal(m.paused,true);
 assert.equal(game.HandleKey('1'),false);assert.equal(game.HandleKey(' '),true);assert.equal(m.paused,false);
 click(wm,400,15);assert.ok(game.modal instanceof SandboxControls);assert.equal(m.paused,true);
 assert.equal(game.HandleKey('1'),false);click(wm,70,75);assert.equal(m.fish.length,4);assert.equal(m.paused,true);
 click(wm,500,392);assert.equal(game.modal,null);assert.equal(m.paused,false);
 assert.equal(JSON.stringify([...map]),before);
});
test('Touch entry, periodic checkpoint, terminal-event defense, restart and exit preserve exact save and scores',()=>{
 const {game,wm,map,before,s,backup}=fixture(true);
 click(wm,380,457);assert.ok(game.board.model.isSandbox);
 const first=game.board.model;first.tickCount=179;game.UpdateFrame();
 assert.equal(game.SaveCurrentCheckpoint(),true);game.SetBackgrounded(true);game.SetBackgrounded(false);
 for(const kind of ['won','gameover','times-up'])game.tankEvent({kind,score:999999});
 assert.equal(game.current,game.board);assert.equal(JSON.stringify([...map]),before);
 game.HandleKey(' ');click(wm,320,272);assert.notEqual(game.board.model,first);assert.ok(game.board.model.isSandbox);
 game.HandleKey(' ');click(wm,320,320);assert.ok(game.current instanceof GameSelector);assert.equal(game.board,null);
 assert.equal(JSON.stringify([...map]),before);assert.deepEqual(exportBackup('SandboxQA',s),backup);
});
