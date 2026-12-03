import * as displayHelpers from '../examples/classic/display.mjs';
import {readGameZip} from '../examples/classic/zip-assets.mjs';
import * as localAssets from '../examples/classic/local-assets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {DirectoryAssetSource} from 'poplib-web';
import {newProfile,saveProfile,loadProfile,exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,defaultClassicSettings,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '../dist/index.js';
const script=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function fixture(){
 const map=new Map(),elements=new Map(),download={};
 const storage={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const element=id=>{
  if(!elements.has(id))elements.set(id,{id,handlers:{},value:id==='name'?'Player':'',files:[],disabled:true,textContent:'',
   addEventListener(event,fn){this.handlers[event]=fn;},setAttribute(k,v){this[k]=v;},replaceChildren(){this.children=[];},appendChild(v){(this.children??=[]).push(v);},open:false,showModal(){this.open=true;},close(){this.open=false;},focus(){},select(){},
   async dispatch(event){return this.handlers[event]?.({target:this,preventDefault(){}});}});
  return elements.get(id);
 };
 const document={handlers:{},fullscreenElement:null,getElementById:element,addEventListener(event,fn){this.handlers[event]=fn;},createElement:()=>({click(){download.name=this.download;download.url=this.href;}}),async exitFullscreen(){this.fullscreenElement=null;this.handlers.fullscreenchange?.();}};
 const context=vm.createContext({...localAssets,...displayHelpers,readGameZip,DirectoryAssetSource,PageAquarium:class{set(){} setSuspended(){} schedule(){} dispose(){} async load(){}},cleanDisplayName,PROJECT_VERSION,PROJECT_URL,document,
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
 element('game-shell').requestFullscreen=async()=>{calls.push(['fullscreen']);document.fullscreenElement=element('game-shell');};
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

test('Display controls persist per device, restore sliders, and leave player checkpoint untouched',async()=>{
 const {element,storage,context}=fixture();
 const p={...newProfile('Player'),shells:425};saveProfile(p,storage);
 const before=storage.getItem('winfish-web:classic:v1:Player');
 await element('settings-toggle').dispatch('click');assert.equal(element('display-dialog').open,true);
 element('display-filter').value='scale2x';await element('display-filter').dispatch('change');
 assert.equal(displayHelpers.readDisplay(storage).filter,'scale2x');assert.equal(element('display-sharpness').disabled,true);
 element('display-filter').value='sharp';await element('display-filter').dispatch('change');
 element('display-sharpness').value='75';await element('display-sharpness').dispatch('change');
 assert.equal(displayHelpers.readDisplay(storage).strength,.75);
 element('page-background').checked=false;await element('page-background').dispatch('change');
 assert.equal(displayHelpers.readDisplay(storage).background,false);assert.equal(element('page-motion').disabled,true);
 assert.equal(storage.getItem('winfish-web:classic:v1:Player'),before);
 await element('display-close').dispatch('click');assert.equal(element('display-dialog').open,false);
});
test('Host settings pause and resume the current game without overwriting its mode; Alt+Enter targets the game shell',async()=>{
 const {element,context,document}=fixture(),calls=[];
 context.stub={profile:newProfile('Player'),GetSettings:defaultClassicSettings,IsObserving:()=>false,SetHostSettingsOpen(v){calls.push(['modal',v]);}};
 vm.runInContext('game=stub',context);
 await element('display-settings-button').dispatch('click');assert.deepEqual(calls,[['modal',true]]);
 await element('display-close').dispatch('click');assert.deepEqual(calls,[['modal',true],['modal',false]]);
 element('game-shell').requestFullscreen=async()=>{document.fullscreenElement=element('game-shell');calls.push(['fullscreen']);};
 let prevented=false;document.handlers.keydown({key:'Enter',altKey:true,preventDefault(){prevented=true;}});
 assert.equal(prevented,true);assert.equal(document.fullscreenElement,element('game-shell'));
 document.handlers.keydown({key:'F11',target:{tagName:'INPUT'},preventDefault(){throw Error('input captured');}});
 assert.equal(document.fullscreenElement,element('game-shell'));
 await element('fullscreen-button').dispatch('click');assert.equal(document.fullscreenElement,null);
});
test('Touch secondary mode and Android native export use explicit user actions',async()=>{
 const {element,context,storage}=fixture(),exports=[];
 vm.runInContext('touchMode=true;syncTouchControls()',context);
 assert.equal(element('cursor-setting-row').hidden,true);assert.equal(element('touch-action').hidden,false);
 await element('touch-action').dispatch('click');assert.equal(element('touch-action')['aria-pressed'],'true');
 await element('touch-action').dispatch('click');assert.equal(element('touch-action')['aria-pressed'],'false');
 saveProfile(newProfile('Player'),storage);
 context.bridge={saveBackup(name,json){exports.push({name,json});}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');
 assert.equal(exports.length,1);assert.equal(exports[0].name,'winfish-Player-save.json');
 assert.equal(parseBackup(exports[0].json).profile.name,'Player');
 assert.match(element('data-status').textContent,/Choose where to save/);
});

test('profile purchase link opens only the fixed Steam page or the Android fixed bridge',async()=>{
 const {element,context}=fixture(),opened=[];
 context.window.open=(...args)=>opened.push(args);
 await element('purchase-game').dispatch('click');
 assert.deepEqual(opened[0],['https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/','_blank','noopener,noreferrer']);
 let native=0;context.window.WinFishNative={openGameStore:()=>native++};
 await element('purchase-game').dispatch('click');
 assert.equal(native,1);assert.equal(opened.length,1);
});

test('Selecting an invalid game directory never creates a profile or replaces the running game',async()=>{
 const {element,storage,context}=fixture(),pm=new ProfileManager(storage);
 const last=localAssets.FOLDER_LABEL_KEY;storage.setItem(last,'known-good');
 element('name').value='New';
 element('folder').files=[{name:'readme.txt',webkitRelativePath:'wrong/readme.txt'}];
 await element('folder').dispatch('change');
 await element('boot').dispatch('click');
 assert.deepEqual(pm.names(),[]);
 assert.equal(storage.getItem(last),'known-good');
 assert.match(element('status').textContent,/Startup failed: Select the game root/);
 assert.equal(element('boot').disabled,false);assert.equal(element('name').disabled,false);
 assert.equal(vm.runInContext('busy',context),false);
 const p=pm.create('Alice');
 let flushes=0,stops=0;
 context.stub={profile:p,SaveCurrentCheckpoint(){flushes++;return true;},Stop(){stops++;}};
 vm.runInContext('game=stub;name.value="Alice"',context);
 await element('boot').dispatch('click');
 assert.equal(vm.runInContext('game===stub',context),true);
 assert.equal(flushes,0);assert.equal(stops,0);
 assert.deepEqual(pm.names(),['Alice']);
});
test('Startup preflight profile-list error unlocks controls and allows the next attempt',async()=>{
 const {element,storage,context}=fixture(),pm=new ProfileManager(storage);
 element('folder').files=[{name:'resources.xml',webkitRelativePath:'good/properties/resources.xml'}];
 await element('folder').dispatch('change');
 vm.runInContext(`const realEntries=profiles.entries.bind(profiles);let failed=false;
 profiles.entries=()=>{if(!failed){failed=true;throw Error('Temporary storage failure');}return realEntries();}`,context);
 await element('boot').dispatch('click');
 assert.match(element('status').textContent,/Startup failed: Temporary storage failure/);
 assert.equal(vm.runInContext('busy',context),false);
 for(const id of ['boot','folder','name','language','zip-file'])assert.equal(element(id).disabled,false,id);
 assert.deepEqual(pm.names(),[]);
 // The next load reaches the guarded save boundary, not the stale busy flag.
 let flushes=0;context.stub={profile:pm.create('Alice'),SaveCurrentCheckpoint(){flushes++;return false;}};
 vm.runInContext('game=stub',context);
 await element('boot').dispatch('click');
 assert.equal(flushes,1);assert.equal(vm.runInContext('game===stub&&!busy',context),true);
 assert.match(element('status').textContent,/Could not switch game/);
});
