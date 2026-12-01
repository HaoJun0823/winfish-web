import * as localAssets from '../examples/classic/local-assets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newProfile,saveProfile,loadProfile,exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,defaultClassicSettings,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '../dist/index.js';
const script=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function fixture(){
 const map=new Map(),elements=new Map(),download={};
 const storage={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const element=id=>{
  if(!elements.has(id))elements.set(id,{id,handlers:{},value:id==='name'?'Player':'',files:[],disabled:true,textContent:'',
   addEventListener(event,fn){this.handlers[event]=fn;},replaceChildren(){this.children=[];},appendChild(v){(this.children??=[]).push(v);},open:false,showModal(){this.open=true;},close(){this.open=false;},focus(){},select(){},
   async dispatch(event){return this.handlers[event]?.({target:this,preventDefault(){}});}});
  return elements.get(id);
 };
 const document={handlers:{},fullscreenElement:null,getElementById:element,addEventListener(event,fn){this.handlers[event]=fn;},createElement:()=>({click(){download.name=this.download;download.url=this.href;}}),async exitFullscreen(){this.fullscreenElement=null;this.handlers.fullscreenchange?.();}};
 const context=vm.createContext({...localAssets,cleanDisplayName,PROJECT_VERSION,PROJECT_URL,document,
   window:{localStorage:storage,addEventListener(){},confirm:()=>true},localStorage:storage,
   exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,defaultClassicSettings,loadProfile,saveProfile,Blob,
   URL:{createObjectURL(blob){download.blob=blob;return 'blob:fixture';},revokeObjectURL(){}},
   setTimeout(fn){fn();},console});
 vm.runInContext(script,context);
 return {element,storage,download,context,document};
}
test('Save UI previews and cancels before writes, confirms a valid backup and exports restored JSON',async()=>{
 const {element,storage,download}=fixture();
 saveProfile({...newProfile('Player'),shells:200},storage);
 const b=exportBackup('Player',storage);b.profile.shells=1234;
 const select=async text=>{element('import-save').files=[{size:Buffer.byteLength(text),text:async()=>text}];await element('import-save').dispatch('change');};
 await select(JSON.stringify(b));
 assert.match(element('save-preview').textContent,/Shells: 1234/);
 assert.equal(element('apply-save').disabled,false);assert.equal(loadProfile('Player',storage).shells,200);
 await element('cancel-save').dispatch('click');assert.equal(element('apply-save').disabled,true);
 assert.equal(loadProfile('Player',storage).shells,200);
 await select(JSON.stringify({...b,profile:{...b.profile,shells:-1}}));
 assert.match(element('data-status').textContent,/Import rejected/);assert.equal(element('apply-save').disabled,true);
 await select(JSON.stringify(b));await element('apply-save').dispatch('click');
 assert.equal(loadProfile('Player',storage).shells,1234);assert.equal(element('apply-save').disabled,true);
 await element('export-save').dispatch('click');
 assert.equal(download.name,'winfish-Player-save.json');
 assert.deepEqual(parseBackup(await download.blob.text()),b);
});
test('Save UI ignores stale asynchronous reads after a newer selection',async()=>{
 const {element,storage}=fixture(),file=element('import-save'),b=exportBackup('Player',storage);
 let resolve;file.files=[{size:100,text:()=>new Promise(r=>{resolve=r;})}];const old=file.dispatch('change');
 file.files=[{size:100,text:async()=>JSON.stringify({...b,profile:{...b.profile,shells:444}})}];await file.dispatch('change');
 resolve(JSON.stringify({...b,profile:{...b.profile,shells:111}}));await old;
 assert.match(element('save-preview').textContent,/Shells: 444/);
 await element('apply-save').dispatch('click');assert.equal(loadProfile('Player',storage).shells,444);
});

test('Fish name dialog submits valid Latin text and cancellation changes no name',async()=>{
 const {element,context}=fixture(),results=[];
 context.recordName=value=>results.push(value);
 vm.runInContext("requestFishName('Guppy', recordName)",context);
 assert.equal(element('fish-name-dialog').open,true);
 element('fish-name-input').value='  Goldie  ';
 await element('fish-name-form').dispatch('submit');
 assert.deepEqual(results,['Goldie']);assert.equal(element('fish-name-dialog').open,false);
 vm.runInContext("requestFishName('Goldie', recordName)",context);
 await element('fish-name-cancel').dispatch('click');assert.deepEqual(results,['Goldie',null]);
});

test('Local biography UI validates data and ignores stale reads',async()=>{
 const {element,context}=fixture(),file=element('fish-bios-file');
 const data={format:'winfish-fish-bios',version:1,hometowns:Array.from({length:375},(_,i)=>'Town '+i),likes:Array.from({length:331},(_,i)=>'Interest '+i)};
 let resolve;file.files=[{size:50,text:()=>new Promise(r=>resolve=r)}];const old=file.dispatch('change');
 file.files=[{size:100,text:async()=>JSON.stringify(data)}];await file.dispatch('change');resolve('invalid');await old;
 assert.match(element('data-status').textContent,/375 original hometowns/);
 assert.equal(vm.runInContext('fishBios.hometowns[2]',context),'Town 2');
 file.files=[{size:100,text:async()=>JSON.stringify({...data,likes:['bad']})}];await file.dispatch('change');assert.match(element('data-status').textContent,/rejected/);
 assert.equal(vm.runInContext('fishBios.hometowns[2]',context),'Town 2');
});
test('Observation browser controls enter, request fullscreen and exit without a real game mutation',async()=>{
 const {element,context,document}=fixture(),calls=[];
 context.stub={BeginObservation(o){calls.push(['begin',o]);this.active=true;vm.runInContext("screenChanged('virtual-observe')",context);return true;},EndObservation(){calls.push(['end']);this.active=false;vm.runInContext("screenChanged('virtual-tank')",context);return true;},IsObserving(){return this.active;}};
 vm.runInContext("game=stub;screenChanged('virtual-tank')",context);
 element('observe-rotate').checked=true;element('observe-dim').checked=true;element('observe-shells').checked=false;element('observe-sound').checked=false;
 element('game').requestFullscreen=async()=>{calls.push(['fullscreen']);document.fullscreenElement=element('game');};
 await element('observe-start').dispatch('click');assert.equal(calls[0][0],'begin');assert.equal(calls[0][1].sound,false);assert.equal(calls[1][0],'fullscreen');
 assert.equal(element('observe-start').disabled,true);assert.equal(element('observe-stop').disabled,false);
 document.fullscreenElement=null;document.handlers.fullscreenchange();assert.equal(calls.at(-1)[0],'end');
 assert.equal(element('observe-start').disabled,false);
});

test('Player UI creates, selects, renames, deletes with confirmation and preserves another player',async()=>{
 const {element,storage,context}=fixture();
 const input=element('profile-new-name'),list=element('profile-list');
 input.value='Alice';await element('profile-create').dispatch('click');assert.equal(element('name').value,'Alice');
 assert.equal(loadProfile('Alice',storage).shells,200);
 saveProfile({...newProfile('Alice'),shells:500},storage);
 input.value='Bob';await element('profile-create').dispatch('click');assert.equal(element('name').value,'Bob');
 list.value='Alice';await list.dispatch('change');assert.equal(element('name').value,'Alice');
 input.value='Carol';await element('profile-rename').dispatch('click');assert.equal(element('name').value,'Carol');
 assert.equal(loadProfile('Carol',storage).shells,500);assert.deepEqual(new ProfileManager(storage).names(),['Bob','Carol']);
 vm.runInContext('window.confirm=()=>false',context);await element('profile-delete').dispatch('click');assert.ok(new ProfileManager(storage).names().includes('Carol'));
 vm.runInContext('window.confirm=()=>true',context);await element('profile-delete').dispatch('click');assert.deepEqual(new ProfileManager(storage).names(),['Bob']);assert.equal(element('name').value,'Bob');
});
test('Switching players flushes active game first; failed flush blocks all destructive actions',async()=>{
 const {element,storage,context}=fixture();const pm=new ProfileManager(storage);pm.create('Alice');pm.create('Bob');pm.select('Alice');
 context.stub={profile:loadProfile('Alice',storage),SaveCurrentCheckpoint(){return false;}};
 vm.runInContext("game=stub;name.value='Alice';refreshProfiles('Alice')",context);
 element('profile-list').value='Bob';await element('profile-list').dispatch('change');
 assert.equal(pm.selected,'Alice');assert.match(element('profile-status').textContent,/Could not save/);
 element('profile-new-name').value='New';await element('profile-create').dispatch('click');assert.deepEqual(pm.names(),['Alice','Bob']);
});

test('Language selector saves preference per player and exports it without changing profile identity',async()=>{
 const {element,storage,context,download}=fixture();
 element('profile-new-name').value='Alice';await element('profile-create').dispatch('click');
 element('language').value='zh-CN';await element('language').dispatch('change');
 assert.equal(loadProfile('Alice',storage).settings.language,'zh-CN');
 assert.match(element('status').textContent,/语言已更改/);
 await element('export-save').dispatch('click');
 assert.equal(parseBackup(await download.blob.text()).profile.settings.language,'zh-CN');
 element('profile-new-name').value='Bob';await element('profile-create').dispatch('click');
 element('language').value='zh-TW';await element('language').dispatch('change');
 assert.equal(loadProfile('Bob',storage).settings.language,'zh-TW');
 element('profile-list').value='Alice';await element('profile-list').dispatch('change');
 assert.equal(element('language').value,'zh-CN');
 context.stub={profile:loadProfile('Alice',storage),SaveCurrentCheckpoint(){return false;}};
 vm.runInContext('game=stub',context);
 element('language').value='en';await element('language').dispatch('change');
 assert.equal(element('language').value,'zh-CN');assert.equal(loadProfile('Alice',storage).settings.language,'zh-CN');
});

test('Shell-transfer UI identifies source, confirms and conserves wallets; cancel leaves both unchanged',async()=>{
 const {element,storage,context}=fixture();
 const pm=new ProfileManager(storage);pm.create('Alice');pm.create('Bob');
 saveProfile({...newProfile('Alice'),tank:2,level:1,unlockedPets:[0,1,2,3,4],shells:1500},storage);
 pm.select('Alice');vm.runInContext("name.value='Alice';refreshProfiles('Alice')",context);
 assert.match(element('transfer-source').textContent,/Alice/);
 element('transfer-to').value='Bob';element('transfer-amount').value='250';
 vm.runInContext('window.confirm=()=>false',context);
 await element('transfer-confirm').dispatch('click');assert.equal(loadProfile('Alice',storage).shells,1500);
 vm.runInContext('window.confirm=()=>true',context);
 await element('transfer-confirm').dispatch('click');assert.equal(loadProfile('Alice',storage).shells,1250);assert.equal(loadProfile('Bob',storage).shells,450);
 assert.match(element('transfer-status').textContent,/Transferred 250 shells to Bob/);
});

test('Fish name dialog accepts Chinese and rejects control characters without closing',async()=>{
 const {element,context}=fixture(),results=[];context.recordName=v=>results.push(v);
 vm.runInContext("requestFishName('Guppy',recordName)",context);
 element('fish-name-input').value='坏\n名字';await element('fish-name-form').dispatch('submit');
 assert.equal(element('fish-name-dialog').open,true);assert.equal(results.length,0);
 element('fish-name-input').value='小金魚';await element('fish-name-form').dispatch('submit');
 assert.deepEqual(results,['小金魚']);assert.equal(element('fish-name-dialog').open,false);
});
