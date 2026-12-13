// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {ClassicGame,GameSelector,NoticeDialog,ProfileManager,canTransferShells,newProfile,saveProfile,
 loadProfile,profileKey,captureRun,Tank1Model,makeRunRandom,exportBackup,StorageRollbackError} from '../dist/index.js';
import {ResourceManager,Image,Font} from 'poplib-web';
import {SaveCoordinator,RECOVERY_KEY} from '../examples/classic/storage-coordination.mjs';
const storage=()=>{const map=new Map(),writes=[];return {map,writes,get length(){return map.size;},
 key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem(k,v){writes.push(['set',k,v]);map.set(k,v);},
 removeItem(k){writes.push(['remove',k]);map.delete(k);}};};
function setup(eligible=true){
 const raw=storage(),pm=new ProfileManager(raw);pm.create('Alice');pm.create('Bob');pm.select('Alice');
 const a={...newProfile('Alice'),...(eligible?{tank:2,level:1,unlockedPets:[0,1,2,3,4]}:{}),shells:1200};
 a.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(21),1,[],a.tank,0,false,a.unlockedPets))};
 const b=newProfile('Bob');b.liveRuns={adventure:captureRun(new Tank1Model(makeRunRandom(43)))};
 saveProfile(a,raw);saveProfile(b,raw);return raw;
}
function selector(eligible=true,callback=true){
 const raw=setup(eligible),s=new SaveCoordinator(raw),res=new ResourceManager(null),font=new Font();
 font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 const images=new Map();res.GetImageThrow=id=>{if(!images.has(id))images.set(id,new Image(330,29));return images.get(id);};
 res.GetFontThrow=()=>font;res.GetSound=()=>-1;let calls=0;
 const game=new ClassicGame({width:640,height:480,render(){}},res,{storage:s.storage,playerName:'Alice',
  persistRuns:true,...(callback?{requestShellTransfer:()=>calls++}:{})});
 game.booted=true;game.showSelector();const send=word=>[...word].map(c=>game.HandleKey(c));
 return {game,s,raw,send,calls:()=>calls};
}
test('Give matches case-insensitively on selector, without requiring Sandbox unlock',()=>{
 const {game,send,calls,raw}=selector(),before=[...raw.map];
 assert.equal(canTransferShells(game.profile),true);assert.ok(game.current instanceof GameSelector);
 assert.deepEqual(send('GiVe'),[false,false,false,true]);assert.equal(calls(),1);
 assert.deepEqual([...raw.map],before);assert.equal(game.modal,null);
 send('giv');game.SetHostSettingsOpen(true);game.SetHostSettingsOpen(false);send('e');assert.equal(calls(),1);
 send('giv');game.SetBackgrounded(true);game.SetBackgrounded(false);send('e');assert.equal(calls(),1);
 send('giv');game.HandleKey('ArrowUp');send('e');assert.equal(calls(),1);
 send('giv');game.showSelector();send('e');assert.equal(calls(),1);
 send('give');assert.equal(calls(),2);
});
test('Locked, absent callback, in-game board and modal input never invoke transfer host',()=>{
 const locked=selector(false);assert.equal(canTransferShells(locked.game.profile),false);
 assert.equal(locked.send('give').at(-1),true);assert.equal(locked.calls(),0);
 assert.ok(locked.game.modal instanceof NoticeDialog);locked.send('give');assert.equal(locked.calls(),0);
 const noHost=selector(true,false);assert.equal(noHost.send('give').at(-1),true);assert.ok(noHost.game.modal instanceof NoticeDialog);
 const ready=selector();ready.game.startTank();ready.send('give');assert.equal(ready.calls(),0);
});
test('Journaled transfer conserves shells and preserves both live runs, selected player and all records',()=>{
 const raw=setup(),s=new SaveCoordinator(raw),pm=new ProfileManager(s.storage),beforeA=exportBackup('Alice',raw),beforeB=exportBackup('Bob',raw);
 raw.writes.length=0;const result=pm.transferShells('Alice','Bob',350);
 assert.deepEqual([result.source.shells,result.target.shells],[850,550]);assert.equal(pm.selected,'Alice');
 const a=exportBackup('Alice',raw),b=exportBackup('Bob',raw);
 assert.equal(a.profile.shells+b.profile.shells,beforeA.profile.shells+beforeB.profile.shells);
 beforeA.profile.shells=850;beforeB.profile.shells=550;
 assert.deepEqual(a,beforeA);assert.deepEqual(b,beforeB);
 assert.equal(raw.writes[0][1],RECOVERY_KEY);assert.deepEqual(raw.writes.at(-1),['remove',RECOVERY_KEY]);
 assert.deepEqual(JSON.parse(raw.writes[0][2]).entries.map(e=>e[0]),[profileKey('Alice'),profileKey('Bob')]);
 assert.equal(raw.getItem(RECOVERY_KEY),null);assert.equal(s.writable,true);
});
test('Invalid amount, sender, recipient, self-transfer, overflow and locked source are side-effect free',()=>{
 for(const eligible of [true,false]){
  const raw=setup(eligible),s=new SaveCoordinator(raw),pm=new ProfileManager(s.storage);
  const before=[...raw.map];raw.writes.length=0;
  for(const [from,to,amount] of [['Alice','Bob',0],['Alice','Bob',-1],['Alice','Bob',1.5],['Alice','Bob',1201],['Alice','Alice',1],['Alice','Ghost',1],['Ghost','Bob',1],['Bob','Alice',1]])assert.throws(()=>pm.transferShells(from,to,amount));
  if(!eligible)assert.throws(()=>pm.transferShells('Alice','Bob',1),/first tank/);
  assert.deepEqual([...raw.map],before);assert.equal(raw.writes.length,0);
 }
 const raw=setup(),p=loadProfile('Bob',raw);p.shells=9999990;saveProfile(p,raw);const before=[...raw.map];
 const s=new SaveCoordinator(raw);assert.throws(()=>new ProfileManager(s.storage).transferShells('Alice','Bob',10),/limit/);
 assert.deepEqual([...raw.map],before);
});
test('Write-then-throw on recipient is fully rolled back and journal cleared',()=>{
 const raw=setup(),s=new SaveCoordinator(raw),pm=new ProfileManager(s.storage),before=[...raw.map],set=raw.setItem.bind(raw);let once=true;
 raw.setItem=(k,v)=>{set(k,v);if(k===profileKey('Bob')&&once){once=false;throw Error('recipient write fault');}};
 assert.throws(()=>pm.transferShells('Alice','Bob',350),/recipient write fault/);
 assert.deepEqual([...raw.map],before);assert.equal(s.writable,true);assert.equal(raw.getItem(RECOVERY_KEY),null);
});
test('Uncertain donor rollback retains durable journal; new coordinator restores both exact preimages',()=>{
 const raw=setup(),s=new SaveCoordinator(raw),pm=new ProfileManager(s.storage),before=[...raw.map],set=raw.setItem.bind(raw);
 let failed=false;raw.setItem=(k,v)=>{
  if(k===profileKey('Bob')&&!failed){failed=true;throw Error('recipient denied');}
  if(k===profileKey('Alice')&&failed)throw Error('donor restore denied');
  set(k,v);
 };
 assert.throws(()=>pm.transferShells('Alice','Bob',350),StorageRollbackError);
 assert.equal(s.writable,false);assert.ok(raw.getItem(RECOVERY_KEY));assert.equal(s.canRecover,true);
 raw.setItem=set;const fresh=new SaveCoordinator(raw);
 assert.throws(()=>fresh.recover('keep'),/Incomplete/);fresh.recover('restore');
 assert.deepEqual([...raw.map],before);assert.equal(fresh.writable,true);
});
test('A stale page cannot overwrite a recipient changed by another owner',()=>{
 const raw=setup(),s=new SaveCoordinator(raw),pm=new ProfileManager(s.storage),b=loadProfile('Bob',raw);
 b.shells=900;saveProfile(b,raw);const before=[...raw.map];
 assert.throws(()=>pm.transferShells('Alice','Bob',350),/Another page/);
 assert.deepEqual([...raw.map],before);assert.equal(s.writable,false);
});
