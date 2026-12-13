import {SecondaryInput} from '../examples/classic/secondary-input.mjs';
import {ButtonWidget,PixiInitializationCleanupError,RendererInitializationCleanupError,InputInitializationCleanupError} from 'poplib-web';
import {captureRecoveryReport,captureRecoveryJournal,recoveryExport} from '../examples/classic/storage-diagnostics.mjs';
import {SaveCoordinator,openClientStorage} from '../examples/classic/storage-coordination.mjs';
import {SessionRetirement} from '../examples/classic/session-retirement.mjs';
import * as displayHelpers from '../examples/classic/display.mjs';
import {readGameZip} from '../examples/classic/zip-assets.mjs';
import * as localAssets from '../examples/classic/local-assets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {DirectoryAssetSource} from 'poplib-web';
import {newProfile,saveProfile,loadProfile,exportBackup,parseBackup,importBackup,BackupPreviewChangedError,prepareBackupImport,assertBackupImportPreview,parseStoryText,parseFishBiographyCatalog,ProfileManager,StorageRollbackError,Localizer,browserLocale,resolveLocale,validLocale,defaultClassicSettings,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '../dist/index.js';
const script=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function fixture(seed=[]){
 const map=new Map(seed),elements=new Map(),download={};
 const storage={get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const element=id=>{
  if(!elements.has(id))elements.set(id,{id,handlers:{},value:id==='name'?'Player':'',files:[],disabled:true,textContent:'',
   addEventListener(event,fn){this.handlers[event]=fn;},setAttribute(k,v){this[k]=v;},replaceChildren(){this.children=[];},appendChild(v){(this.children??=[]).push(v);},open:false,showModal(){this.open=true;},close(){this.open=false;},focus(){},select(){},
   async dispatch(event){return this.handlers[event]?.({target:this,preventDefault(){}});}});
  return elements.get(id);
 };
 const document={handlers:{},fullscreenElement:null,getElementById:element,addEventListener(event,fn){this.handlers[event]=fn;},createElement:()=>({click(){download.name=this.download;download.url=this.href;}}),async exitFullscreen(){this.fullscreenElement=null;this.handlers.fullscreenchange?.();}};
 const context=vm.createContext({...localAssets,...displayHelpers,SecondaryInput,ButtonWidget,PixiInitializationCleanupError,RendererInitializationCleanupError,InputInitializationCleanupError,AbortController,readGameZip,DirectoryAssetSource,SessionRetirement,SaveCoordinator,openClientStorage,captureRecoveryReport,captureRecoveryJournal,recoveryExport,TextEncoder,queueMicrotask,PageAquarium:class{constructor(c,e,f,options){this.options=options;this.pending=false;this.blocked=false;}set(){} setSuspended(){} schedule(){} dispose(){} async load(){}},cleanDisplayName,PROJECT_VERSION,PROJECT_URL,document,
   window:{localStorage:storage,handlers:{},addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);},
    dispatchEvent(event){for(const fn of this.handlers[event.type]??[])fn(event);},confirm:()=>true},localStorage:storage,
   exportBackup,parseBackup,importBackup,BackupPreviewChangedError,prepareBackupImport,assertBackupImportPreview,parseStoryText,parseFishBiographyCatalog,ProfileManager,StorageRollbackError,Localizer,browserLocale,resolveLocale,validLocale,defaultClassicSettings,loadProfile,saveProfile,Blob,
   URLSearchParams,location:{search:''},
   URL:{createObjectURL(blob){download.blob=blob;return 'blob:fixture';},revokeObjectURL(){}},
   setTimeout(fn){fn();},console});
 vm.runInContext(script,context);
 return {element,storage:vm.runInContext('appStorage',context),rawStorage:storage,download,context,document};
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
 const f=fixture(),{element,context,storage}=f,exports=[];
 vm.runInContext('touchMode=true;syncTouchControls()',context);
 assert.equal(element('cursor-setting-row').hidden,true);assert.equal(element('touch-action').hidden,false);
 // Without a published session the control cannot arm a future game.
 await element('touch-action').dispatch('click');assert.equal(element('touch-action')['aria-pressed'],'false');
 secondaryHost(f);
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

test('Verified rollback keeps active game; uncertain rollback stops it and blocks subsequent writes',async()=>{
 const {element,storage,rawStorage,context}=fixture(),pm=new ProfileManager(storage);pm.create('Alice');
 const key='winfish-web:classic:v1:Alice',selected='winfish-web:selected-profile:v1';
 let saves=0,closes=0;
 context.stub={profile:loadProfile('Alice',storage),SaveCurrentCheckpoint(){saves++;return true;},Stop(){},
  CloseAsync:async cleanup=>{closes++;await cleanup();}};
 vm.runInContext("game=stub;name.value='Alice';refreshProfiles('Alice')",context);
 const set=rawStorage.setItem.bind(rawStorage),error=Error('selection denied');let uncertain=false,rollback=false;
 rawStorage.setItem=(k,v)=>{
  if(k===selected){rollback=true;throw error;}
  if(uncertain&&rollback&&k===key)throw Error('rollback denied');
  set(k,v);
 };
 element('profile-new-name').value='Bob';await element('profile-rename').dispatch('click');
 assert.equal(vm.runInContext('game===stub&&!storageFault',context),true);
 assert.equal(closes,0);assert.equal(pm.selected,'Alice');assert.match(element('profile-status').textContent,/selection denied/);
 assert.ok(storage.getItem(key));
 uncertain=true;rollback=false;await element('profile-rename').dispatch('click');
 await vm.runInContext('retirement.whenIdle()',context);
 assert.equal(vm.runInContext('game===undefined&&storageFault',context),true);
 assert.equal(closes,1);assert.equal(saves,2);assert.equal(storage.getItem(key),null);
 assert.match(element('storage-fault').textContent,/Storage recovery could not be verified/);
 assert.equal(element('boot').disabled,true);assert.equal(element('profile-create').disabled,true);
 // Even a synthetic click which bypasses disabled controls cannot write.
 rawStorage.setItem=set;element('profile-new-name').value='Carol';await element('profile-create').dispatch('click');
 await element('boot').dispatch('click');assert.equal(storage.getItem('winfish-web:classic:v1:Carol'),null);
 await element('export-save').dispatch('click');assert.match(element('data-status').textContent,/Player not found/);
});

test('Malformed selected profile remains listed and raw diagnostics can be exported without a checkpoint write',async()=>{
 const key='winfish-web:classic:v1:Alice',marker='winfish-web:save-recovery:v1',bad='broken profile\\n',raw='not JSON';
 const {element,storage,download,context}=fixture([[key,bad],[marker,raw],['winfish-web:selected-profile:v1','Alice']]);
 assert.equal(element('name').value,'Alice');assert.ok(element('profile-list').children.some(o=>o.value==='Alice'&&/unreadable save/.test(o.textContent)));
 let calls=0;context.stub={profile:{name:'Alice'},SaveCurrentCheckpoint(){calls++;throw Error('must not flush');}};
 vm.runInContext('game=stub',context);
 await element('inspect-saves').dispatch('click');assert.match(element('recovery-diagnostic-summary').textContent,/invalid/);
 await element('export-recovery-journal').dispatch('click');assert.equal(JSON.parse(await download.blob.text()).value,raw);
 await element('export-recovery-report').dispatch('click');
 const r=JSON.parse(await download.blob.text());assert.equal(r.entries.find(e=>e.key===key).value,bad);assert.equal(calls,0);
 assert.equal(storage.getItem(key),bad);assert.equal(storage.getItem(marker),raw);assert.equal(element('boot').disabled,true);
});
test('Native diagnostic export respects existing size cap and prevents overlapping chooser requests',async()=>{
 const marker='winfish-web:save-recovery:v1',small='bad';
 const {element,rawStorage,context}=fixture([[marker,small]]);
 const sent=[];context.bridge={saveBackup(name,json){sent.push({name,json});}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-recovery-journal').dispatch('click');
 assert.equal(sent.length,1);assert.equal(sent[0].name,'winfish-recovery-journal-save.json');assert.equal(JSON.parse(sent[0].json).value,small);
 await element('export-recovery-report').dispatch('click');assert.equal(sent.length,1);assert.match(element('recovery-export-status').textContent,/previous file export/);
 vm.runInContext("finishNativeExport('saved')",context);assert.match(element('recovery-export-status').textContent,/Recovery file exported/);
 rawStorage.setItem(marker,'中'.repeat(400000));
 await element('export-recovery-journal').dispatch('click');
 assert.equal(sent.length,1);assert.match(element('recovery-export-status').textContent,/exceeds 1 MiB/);
 assert.equal(rawStorage.getItem(marker).length,400000);
});
test('Recovery export failure leaves stored bytes and next export available',async()=>{
 const marker='winfish-web:save-recovery:v1',raw='broken';
 const {element,rawStorage,context,download}=fixture([[marker,raw]]);
 vm.runInContext("window.WinFishNative={saveBackup(){throw Error('chooser denied')}}",context);
 await element('export-recovery-journal').dispatch('click');assert.match(element('recovery-export-status').textContent,/chooser denied/);
 assert.equal(rawStorage.getItem(marker),raw);
 vm.runInContext('window.WinFishNative=undefined',context);
 await element('export-recovery-journal').dispatch('click');assert.equal(JSON.parse(await download.blob.text()).value,raw);
});

async function chooseBackup(element,text){
 const file=element('import-save');file.files=[{size:Buffer.byteLength(text),text:async()=>text}];await file.dispatch('change');
}
test('Import preview displays current destination and confirmation can cancel without saving',async()=>{
 const {element,storage,context}=fixture();
 saveProfile({...newProfile('Player'),shells:642},storage);
 const b=exportBackup('Player',storage);b.profile.shells=200;
 await chooseBackup(element,JSON.stringify(b));assert.match(element('save-preview').textContent,/Destination: existing Tank 1-1, 642 shells/);
 let calls=0;context.stub={profile:{name:'Player'},SaveCurrentCheckpoint(){calls++;return true;}};
 vm.runInContext('game=stub;window.confirm=()=>false',context);
 await element('apply-save').dispatch('click');
 assert.equal(loadProfile('Player',storage).shells,642);assert.equal(calls,0);
 assert.equal(element('apply-save').disabled,false);
});
test('A local update while the import preview is open invalidates it without overwriting',async()=>{
 const {element,storage}=fixture();saveProfile({...newProfile('Player'),shells:642},storage);
 const b=exportBackup('Player',storage);b.profile.shells=200;
 await chooseBackup(element,JSON.stringify(b));saveProfile({...newProfile('Player'),shells:900},storage);
 await element('apply-save').dispatch('click');
 assert.equal(loadProfile('Player',storage).shells,900);assert.equal(element('apply-save').disabled,true);
 assert.match(element('data-status').textContent,/Saved data changed after preview/);
});
test('Same-name game checkpoint is saved before replacement and any new progress requires new preview',async()=>{
 const {element,storage,context}=fixture();saveProfile({...newProfile('Player'),shells:642},storage);
 const b=exportBackup('Player',storage);b.profile.shells=200;await chooseBackup(element,JSON.stringify(b));
 let calls=0;context.stub={profile:{name:'Player'},SaveCurrentCheckpoint(){calls++;saveProfile({...newProfile('Player'),shells:777},storage);return true;}};
 vm.runInContext('game=stub',context);await element('apply-save').dispatch('click');
 assert.equal(calls,1);assert.equal(loadProfile('Player',storage).shells,777);
 assert.equal(vm.runInContext('game===stub',context),true);assert.equal(element('apply-save').disabled,true);
});
test('Same-name checkpoint failure keeps current game and preview',async()=>{
 const {element,storage,context}=fixture();saveProfile({...newProfile('Player'),shells:642},storage);
 const b=exportBackup('Player',storage);b.profile.shells=200;await chooseBackup(element,JSON.stringify(b));
 let calls=0;context.stub={profile:{name:'Player'},SaveCurrentCheckpoint(){calls++;return false;}};
 vm.runInContext('game=stub',context);await element('apply-save').dispatch('click');
 assert.equal(calls,1);assert.equal(loadProfile('Player',storage).shells,642);
 assert.equal(vm.runInContext('game===stub',context),true);assert.equal(element('apply-save').disabled,false);
 assert.match(element('data-status').textContent,/Could not save the running game/);
});
test('Changes during overwrite confirmation are checked again',async()=>{
 const {element,storage,context}=fixture();saveProfile({...newProfile('Player'),shells:642},storage);
 const b=exportBackup('Player',storage);b.profile.shells=200;await chooseBackup(element,JSON.stringify(b));
 context.changeDuringConfirm=()=>{saveProfile({...newProfile('Player'),shells:888},storage);return true;};
 vm.runInContext('window.confirm=changeDuringConfirm',context);await element('apply-save').dispatch('click');
 assert.equal(loadProfile('Player',storage).shells,888);assert.equal(element('apply-save').disabled,true);
});
test('New native recovery bridge accepts larger diagnostics and ignores stale completion IDs',async()=>{
 const marker='winfish-web:save-recovery:v1',value='中'.repeat(400000);
 const {element,context,rawStorage}=fixture([[marker,value]]);const sent=[];
 context.bridge={saveRecoveryData(id,name,text){sent.push({id,name,text});},saveBackup(){throw Error('legacy path');}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-recovery-journal').dispatch('click');
 assert.equal(sent.length,1);assert.ok(Buffer.byteLength(sent[0].text)>1024*1024);
 assert.equal(JSON.parse(sent[0].text).value,value);assert.match(sent[0].id,/^[A-Za-z0-9_-]{1,80}$/);
 context.id=sent[0].id;vm.runInContext("finishNativeExport('saved','stale-id');finishNativeExport('saved')",context);
 await element('export-recovery-journal').dispatch('click');assert.equal(sent.length,1);
 vm.runInContext("finishNativeExport('failed',id)",context);assert.match(element('recovery-export-status').textContent,/destination file may be incomplete/);
 await element('export-recovery-journal').dispatch('click');assert.equal(sent.length,2);assert.notEqual(sent[1].id,sent[0].id);
 assert.equal(rawStorage.getItem(marker),value);
});

test('Correlated ordinary backup ignores legacy, wrong channel and old request callbacks',async()=>{
 const {element,context,storage}=fixture(),sent=[];
 saveProfile({...newProfile('Player'),shells:642},storage);
 context.bridge={saveBackupRequest(id,name,text){sent.push({id,name,text});},saveBackup(){throw Error('legacy path');}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');
 assert.equal(sent.length,1);assert.equal(parseBackup(sent[0].text).profile.shells,642);
 const first=sent[0].id;
 context.window.dispatchEvent({type:'winfish-backup-saved'});
 context.window.dispatchEvent({type:'winfish-recovery-result',detail:{id:first,status:'saved'}});
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:'old-id',status:'saved'}});
 await element('export-save').dispatch('click');assert.equal(sent.length,1);
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:first,status:'cancelled'}});
 assert.match(element('data-status').textContent,/Backup export cancelled/);
 await element('export-save').dispatch('click');assert.equal(sent.length,2);assert.notEqual(sent[1].id,first);
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:first,status:'failed'}});
 assert.match(element('data-status').textContent,/Choose where/);
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:sent[1].id,status:'saved'}});
 assert.match(element('data-status').textContent,/Saved checkpoint exported/);
});
test('Synchronous native result is not overwritten by the chooser prompt',async()=>{
 const {element,context}=fixture();
 context.bridge={saveBackupRequest(id){context.window.dispatchEvent({type:'winfish-export-result',detail:{id,status:'cancelled'}});}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');
 assert.match(element('data-status').textContent,/Backup export cancelled/);
 assert.equal(vm.runInContext('nativeExportKind',context),null);
});
test('An overlapping native export is rejected before flushing the current game',async()=>{
 const {element,context}=fixture(),sent=[];
 let saves=0;context.stub={profile:newProfile('Player'),SaveCurrentCheckpoint(){saves++;return true;}};
 context.bridge={saveBackup(name,text){sent.push({name,text});}};
 vm.runInContext('game=stub;window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');assert.equal(saves,1);assert.equal(sent.length,1);
 await element('export-save').dispatch('click');assert.equal(saves,1);assert.equal(sent.length,1);
 assert.match(element('data-status').textContent,/Finish the previous file export/);
});
test('A terminal page ignores late export results and cannot start another export',async()=>{
 const {element,context}=fixture(),sent=[];
 context.bridge={saveBackupRequest(id){sent.push(id);}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');assert.equal(sent.length,1);
 context.window.dispatchEvent({type:'pagehide',persisted:false});
 const status=element('data-status').textContent;
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:sent[0],status:'saved'}});
 assert.equal(element('data-status').textContent,status);
 await element('export-save').dispatch('click');assert.equal(sent.length,1);
});
test('Persisted pagehide preserves pending export association',async()=>{
 const {element,context}=fixture(),sent=[];
 context.bridge={saveBackupRequest(id){sent.push(id);}};
 vm.runInContext('window.WinFishNative=bridge',context);
 await element('export-save').dispatch('click');
 context.window.dispatchEvent({type:'pagehide',persisted:true});
 context.window.dispatchEvent({type:'winfish-export-result',detail:{id:sent[0],status:'saved'}});
 assert.match(element('data-status').textContent,/Saved checkpoint exported/);
 await element('export-save').dispatch('click');assert.equal(sent.length,2);
});


// The actual main.mjs binding and UI boundary functions are exercised
// with a capture-phase DOM double and an explicitly fake game adapter.
// Actual browser pointer delivery is tested by a separate Chromium QA.
function secondaryHost(f){
 const listeners=new Map(),held=new Set(),actions=[];
 const canvas={style:{},getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),
  setPointerCapture:id=>held.add(id),hasPointerCapture:id=>held.has(id),releasePointerCapture:id=>held.delete(id),
  addEventListener(type,fn,opt){const list=listeners.get(type)??[];list.push({fn,capture:!!opt?.capture,signal:opt?.signal});listeners.set(type,list);}};
 const game={profile:newProfile('Player'),GetSettings:defaultClassicSettings,IsObserving:()=>false,mWidgetManager:{mNativeCapture:null},
  BindInput(c){for(const type of ['pointerdown','pointermove','pointerup'])c.addEventListener(type,e=>actions.push(['normal',type,e.pointerId]));},
  CancelInput(){actions.push(['cancel-primary']);},RightClick(...p){actions.push(['right',...p]);},SetBackgrounded(v){actions.push(['background',v]);},
  SetHostSettingsOpen(v){actions.push(['settings',v]);},SaveCurrentCheckpoint(){return true;},OpenSettings(){actions.push(['game-settings']);},
  Stop(){},async CloseAsync(clean){await clean?.();}};
 f.context.boundCanvas=canvas;f.context.boundGame=game;
 vm.runInContext('game=boundGame;renderer={canvas:boundCanvas,render(){}};touchMode=true;bindClassicInput(boundCanvas,boundGame)',f.context);
 const send=(type,pointerId=1,opts={})=>{
  let stopped=false;const e={type,pointerId,pointerType:'touch',clientX:100,clientY:120,...opts,
   preventDefault(){},stopImmediatePropagation(){stopped=true;}};
  for(const a of (listeners.get(type)??[]).slice().sort((a,b)=>+b.capture-+a.capture)){
   if(stopped)break;if(!a.signal?.aborted)a.fn(e);
  }
 };
 const arm=()=>vm.runInContext('armSecondary(true)',f.context);
 return {canvas,game,held,actions,send,arm,listeners};
}
test('Actual Classic display settings cancel armed and active secondary input',async()=>{
 const f=fixture(),h=secondaryHost(f);
 h.arm();await f.element('display-settings-button').dispatch('click');
 assert.equal(f.element('display-dialog').open,true);assert.equal(f.element('touch-action')['aria-pressed'],'false');
 await f.element('display-close').dispatch('click');h.arm();h.send('pointerdown',1);assert.deepEqual([...h.held],[1]);
 await f.element('display-settings-button').dispatch('click');assert.equal(h.held.size,0);
 await f.element('display-close').dispatch('click');h.send('pointerdown',2);h.send('pointerup',2);
 assert.deepEqual(h.actions.filter(r=>r[0]==='right'),[['right',100,120]]);
 assert.deepEqual(h.actions.filter(r=>r[0]==='normal'),[['normal','pointerdown',2],['normal','pointerup',2]]);
});
test('Actual Classic screen/name/settings boundaries disarm pending secondary action',async()=>{
 const f=fixture(),h=secondaryHost(f);h.arm();vm.runInContext("screenChanged('board')",f.context);
 assert.equal(f.element('touch-action')['aria-pressed'],'false');h.arm();h.send('pointerdown',1);
 vm.runInContext("requestFishName('Fish',()=>{})",f.context);assert.equal(h.held.size,0);
 await f.element('fish-name-cancel').dispatch('click');h.arm();await f.element('game-settings').dispatch('click');
 assert.equal(f.element('touch-action')['aria-pressed'],'false');assert.ok(h.actions.some(r=>r[0]==='game-settings'));
});
test('Actual Classic native background and persisted pagehide reset ownership and block rearming until resume',()=>{
 const f=fixture(),h=secondaryHost(f);h.arm();h.send('pointerdown',1);
 f.context.window.dispatchEvent({type:'winfish-native-background'});assert.equal(h.held.size,0);
 h.arm();assert.equal(f.element('touch-action')['aria-pressed'],'false');
 f.context.window.dispatchEvent({type:'winfish-native-foreground'});h.arm();h.send('pointerdown',2);
 assert.deepEqual([...h.held],[2]);f.context.window.dispatchEvent({type:'pagehide',persisted:true});
 assert.equal(h.held.size,0);h.arm();assert.equal(f.element('touch-action')['aria-pressed'],'false');
 f.context.window.dispatchEvent({type:'pageshow',persisted:true});h.arm();h.send('pointerdown',3);
 assert.deepEqual([...h.held],[3]);assert.equal(h.actions.filter(r=>r[0]==='right').length,3);
});
test('Old session input cleanup releases only its original canvas and stale host callbacks cannot reach new game',async()=>{
 const f=fixture(),old=secondaryHost(f);old.arm();old.send('pointerdown',1);
 const detach=vm.runInContext('hostInput',f.context),stale=old.listeners.get('pointerdown').find(x=>x.capture).fn;
 const next=secondaryHost(f);next.arm();next.send('pointerdown',1);
 detach();assert.equal(old.held.size,0);assert.deepEqual([...next.held],[1]);
 const count=next.actions.length;stale({pointerId:9,pointerType:'touch',clientX:100,clientY:120,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(next.actions.length,count);assert.deepEqual([...next.held],[1]);next.send('pointerup',1);
});
test('Deferred fullscreen settings request cannot open on a replacement session',async()=>{
 const f=fixture(),old=secondaryHost(f);old.arm();
 f.document.fullscreenElement=f.element('game-shell');
 let finish;f.document.exitFullscreen=()=>new Promise(resolve=>finish=resolve);
 await f.element('display-settings-button').dispatch('click');
 const next=secondaryHost(f);next.arm();finish();await Promise.resolve();await Promise.resolve();
 assert.equal(f.element('display-dialog').open,false);assert.ok(!next.actions.some(r=>r[0]==='settings'));
 assert.equal(f.element('touch-action')['aria-pressed'],'true');
});

// HTML dialog close events are queued by the browser, not part of
// the synchronous close() call. Explicitly deliver them out of order.
test('Delayed display close cannot resume a reopened settings dialog',async()=>{
 const f=fixture(),h=secondaryHost(f),d=f.element('display-dialog');
 await f.element('display-settings-button').dispatch('click');
 await f.element('display-close').dispatch('click');
 await f.element('display-settings-button').dispatch('click');
 assert.equal(d.open,true);await d.dispatch('close');
 assert.deepEqual(h.actions.filter(x=>x[0]==='settings'),[['settings',true],['settings',false],['settings',true]]);
 await f.element('display-close').dispatch('click');await d.dispatch('close');
 assert.deepEqual(h.actions.filter(x=>x[0]==='settings'),[['settings',true],['settings',false],['settings',true],['settings',false]]);
});
test('Delayed display close after replacement cannot resume the next session',async()=>{
 const f=fixture(),h=secondaryHost(f),d=f.element('display-dialog');
 await f.element('display-settings-button').dispatch('click');
 await f.element('display-close').dispatch('click');
 const next=secondaryHost(f);await f.element('display-settings-button').dispatch('click');await d.dispatch('close');
 assert.equal(d.open,true);
 assert.deepEqual(next.actions.filter(x=>x[0]==='settings'),[['settings',true]]);
});
test('Display showModal exception releases the host pause and allows retry',async()=>{
 const f=fixture(),h=secondaryHost(f),d=f.element('display-dialog');
 const show=d.showModal;d.showModal=()=>{throw Error('modal failed');};
 await assert.doesNotReject(f.element('display-settings-button').dispatch('click'));
 assert.equal(d.open,false);
 assert.deepEqual(h.actions.filter(x=>x[0]==='settings'),[['settings',true],['settings',false]]);
 d.showModal=show;await f.element('display-settings-button').dispatch('click');assert.equal(d.open,true);
 await f.element('display-close').dispatch('click');
});
test('Native name-dialog close completes cancellation once and allows another request',async()=>{
 const f=fixture(),values=[];f.context.record=v=>values.push(v);
 vm.runInContext("requestFishName('First',record)",f.context);
 const d=f.element('fish-name-dialog');d.close();await d.dispatch('close');await d.dispatch('close');
 assert.deepEqual(values,[null]);
 vm.runInContext("requestFishName('Second',record)",f.context);assert.equal(d.open,true);
 await d.dispatch('close');assert.equal(d.open,true);assert.deepEqual(values,[null]);
 f.element('fish-name-input').value='New';await f.element('fish-name-form').dispatch('submit');await d.dispatch('close');
 assert.deepEqual(values,[null,'New']);
});
test('Name dialog show failure cancels once without retaining request',()=>{
 const f=fixture(),values=[];f.context.record=v=>values.push(v);
 const d=f.element('fish-name-dialog'),show=d.showModal;d.showModal=()=>{throw Error('cannot open');};
 assert.doesNotThrow(()=>vm.runInContext("requestFishName('First',record)",f.context));
 assert.deepEqual(values,[null]);d.showModal=show;
 vm.runInContext("requestFishName('Second',record)",f.context);assert.equal(d.open,true);
});
test('Screen transition cancels old name request without submitting a name',async()=>{
 const f=fixture();secondaryHost(f);const values=[];f.context.record=v=>values.push(v);
 vm.runInContext("requestFishName('First',record);screenChanged('selector')",f.context);
 assert.equal(f.element('fish-name-dialog').open,false);assert.deepEqual(values,[null]);
 vm.runInContext("requestFishName('Second',record)",f.context);assert.equal(f.element('fish-name-dialog').open,true);
 await f.element('fish-name-dialog').dispatch('close');assert.deepEqual(values,[null]);
});
test('Deferred display request is invalidated by a suspend/resume roundtrip',async()=>{
 const f=fixture(),h=secondaryHost(f);f.document.fullscreenElement=f.element('game-shell');
 let finish;f.document.exitFullscreen=()=>new Promise(r=>finish=r);
 await f.element('display-settings-button').dispatch('click');
 f.context.window.dispatchEvent({type:'pagehide',persisted:true});
 f.context.window.dispatchEvent({type:'pageshow',persisted:true});
 finish();await new Promise(setImmediate);
 assert.equal(f.element('display-dialog').open,false);
 assert.ok(!h.actions.some(r=>r[0]==='settings'));
});
test('Closing a deferred display request prevents its late promise from opening',async()=>{
 const f=fixture(),h=secondaryHost(f);f.document.fullscreenElement=f.element('game-shell');
 let finish;f.document.exitFullscreen=()=>new Promise(r=>finish=r);
 await f.element('display-settings-button').dispatch('click');
 await f.element('display-close').dispatch('click');finish();await new Promise(setImmediate);
 assert.equal(f.element('display-dialog').open,false);
 assert.ok(!h.actions.some(r=>r[0]==='settings'));
});
test('Rejected fullscreen request cannot expand a replacement session',async()=>{
 const f=fixture();secondaryHost(f);let reject;
 f.element('game-shell').requestFullscreen=()=>new Promise((_,r)=>reject=r);
 await f.element('fullscreen-button').dispatch('click');
 secondaryHost(f);const before=f.element('status').textContent;
 reject(Error('old fullscreen failure'));await new Promise(setImmediate);
 assert.equal(vm.runInContext('expanded',f.context),false);assert.equal(f.element('status').textContent,before);
});
test('Rejected fullscreen request cannot expand after a suspend/resume roundtrip',async()=>{
 const f=fixture();secondaryHost(f);let reject;
 f.element('game-shell').requestFullscreen=()=>new Promise((_,r)=>reject=r);
 await f.element('fullscreen-button').dispatch('click');
 f.context.window.dispatchEvent({type:'pagehide',persisted:true});f.context.window.dispatchEvent({type:'pageshow',persisted:true});
 reject(Error('old fullscreen failure'));await new Promise(setImmediate);
 assert.equal(vm.runInContext('expanded',f.context),false);
});
test('Persisted pagehide still backgrounds game and aquarium when checkpoint throws',()=>{
 const f=fixture(),h=secondaryHost(f);h.arm();h.send('pointerdown',1);
 h.game.SaveCurrentCheckpoint=()=>{throw Error('checkpoint failed');};
 const suspended=[];f.context.suspended=suspended;vm.runInContext('pageAquarium.setSuspended=v=>suspended.push(v)',f.context);
 assert.doesNotThrow(()=>f.context.window.dispatchEvent({type:'pagehide',persisted:true}));
 assert.equal(h.held.size,0);assert.equal(h.actions.at(-1)[0],'background');assert.equal(h.actions.at(-1)[1],true);
 assert.deepEqual(suspended,[true]);f.context.window.dispatchEvent({type:'pageshow',persisted:true});assert.equal(suspended.at(-1),false);
});

test('Native display close without host button releases one pause lease',async()=>{
 const f=fixture(),h=secondaryHost(f),d=f.element('display-dialog');
 await f.element('display-settings-button').dispatch('click');d.close();await d.dispatch('close');await d.dispatch('close');
 assert.deepEqual(h.actions.filter(x=>x[0]==='settings'),[['settings',true],['settings',false]]);
});
test('Current fullscreen denial still enables the intended expanded fallback',async()=>{
 const f=fixture();secondaryHost(f);
 f.element('game-shell').requestFullscreen=()=>Promise.reject(Error('denied'));
 await f.element('fullscreen-button').dispatch('click');await new Promise(setImmediate);
 assert.equal(vm.runInContext('expanded',f.context),true);
 await f.element('fullscreen-button').dispatch('click');
 assert.equal(vm.runInContext('expanded',f.context),false);
});
test('Reentrant screen transition during settings pause does not publish a stale dialog',async()=>{
 const f=fixture(),h=secondaryHost(f);
 h.game.SetHostSettingsOpen=v=>{h.actions.push(['settings',v]);if(v)vm.runInContext("screenChanged('selector')",f.context);};
 await f.element('display-settings-button').dispatch('click');
 assert.equal(f.element('display-dialog').open,false);
 assert.deepEqual(h.actions.filter(x=>x[0]==='settings'),[['settings',true],['settings',false]]);
});
test('Persisted suspension attempts aquarium even if background callback throws',()=>{
 const f=fixture(),h=secondaryHost(f),suspended=[];
 h.game.SetBackgrounded=()=>{throw Error('background callback failed');};
 f.context.suspended=suspended;vm.runInContext('pageAquarium.setSuspended=v=>suspended.push(v)',f.context);
 assert.doesNotThrow(()=>f.context.window.dispatchEvent({type:'pagehide',persisted:true}));
 assert.deepEqual(suspended,[true]);
});

// Deferred native operations deliberately complete in reverse order.
// These exercise the actual main.mjs handlers, with isolated browser
// promise/permission doubles rather than physical directory choosers.
function deferredRead(){
 let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};
}
function observationHost(f){
 const calls=[],h={active:false,SetBackgrounded(){},SaveCurrentCheckpoint(){return true;},Stop(){},async CloseAsync(clean){await clean?.();},BeginObservation(){
  calls.push('begin');this.active=true;vm.runInContext("screenChanged('virtual-observe')",f.context);return true;
 },EndObservation(){
  calls.push('end');this.active=false;vm.runInContext("screenChanged('virtual-tank')",f.context);return true;
 },IsObserving(){return this.active;}};
 f.context.stub=h;vm.runInContext("game=stub;screenChanged('virtual-tank')",f.context);return {h,calls};
}
test('Late observation fullscreen rejection cannot overwrite the status after observation exit',async()=>{
 const f=fixture(),{h}=observationHost(f),pending=deferredRead();
 f.element('game-shell').requestFullscreen=()=>pending.promise;
 await f.element('observe-start').dispatch('click');await f.element('observe-stop').dispatch('click');
 f.element('status').textContent='Current aquarium';pending.reject(Error('old denial'));await new Promise(setImmediate);
 assert.equal(h.active,false);assert.equal(f.element('status').textContent,'Current aquarium');
});
test('Late observation fullscreen success is retired before accepting another fullscreen request',async()=>{
 const f=fixture(),{h}=observationHost(f),pending=deferredRead();let requests=0,exits=0;
 const shell=f.element('game-shell');
 shell.requestFullscreen=()=>{requests++;return pending.promise;};
 f.document.exitFullscreen=async()=>{exits++;f.document.fullscreenElement=null;f.document.handlers.fullscreenchange();};
 await f.element('observe-start').dispatch('click');await f.element('observe-stop').dispatch('click');
 await f.element('observe-start').dispatch('click');
 assert.equal(h.active,false);assert.equal(requests,1);
 f.document.fullscreenElement=shell;f.document.handlers.fullscreenchange();pending.resolve();await new Promise(setImmediate);
 assert.equal(f.document.fullscreenElement,null);assert.equal(exits,1);
});
test('Unrelated fullscreenchange after observation denial does not end page-mode observation',async()=>{
 const f=fixture(),{h}=observationHost(f);
 f.element('game-shell').requestFullscreen=()=>Promise.reject(Error('denied'));
 await f.element('observe-start').dispatch('click');await new Promise(setImmediate);
 f.document.handlers.fullscreenchange();
 assert.equal(h.active,true);assert.match(f.element('status').textContent,/Fullscreen unavailable/);
});
test('Stopping observation preserves an already existing game fullscreen',async()=>{
 const f=fixture(),{h}=observationHost(f),shell=f.element('game-shell');let requests=0,exits=0;
 f.document.fullscreenElement=shell;shell.requestFullscreen=async()=>requests++;
 f.document.exitFullscreen=async()=>{exits++;f.document.fullscreenElement=null;};
 await f.element('observe-start').dispatch('click');await f.element('observe-stop').dispatch('click');
 assert.equal(h.active,false);assert.equal(requests,0);assert.equal(exits,0);assert.equal(f.document.fullscreenElement,shell);
});
test('Observation rejection after persisted suspension cannot publish stale status',async()=>{
 const f=fixture(),{h}=observationHost(f),pending=deferredRead();
 f.element('game-shell').requestFullscreen=()=>pending.promise;
 await f.element('observe-start').dispatch('click');
 f.context.window.dispatchEvent({type:'pagehide',persisted:true});f.context.window.dispatchEvent({type:'pageshow',persisted:true});
 f.element('status').textContent='Resumed';pending.reject(Error('old denial'));await new Promise(setImmediate);
 assert.equal(h.active,true);assert.equal(f.element('status').textContent,'Resumed');
});
const selectedFiles=label=>[{name:'resources.xml',webkitRelativePath:label+'/properties/resources.xml'}];
const selectedChoice=label=>({label,files:selectedFiles(label),handle:null});
test('Pending directory picker disables boot and stale handle never requests permission',async()=>{
 const f=fixture(),pending=deferredRead(),reads=[];
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 f.context.window.showDirectoryPicker=()=>pending.promise;
 f.context.readAuthorizedDirectory=async h=>{reads.push(h.name);return selectedChoice(h.name);};
 const old=f.element('pick-folder').dispatch('click');
 assert.equal(f.element('boot').disabled,true);
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 pending.resolve({kind:'directory',name:'Obsolete'});await old;
 assert.deepEqual(reads,[]);assert.equal(f.element('boot').disabled,false);
 assert.match(f.element('folder-status').textContent,/New/);
});
test('Stale empty directory result cannot overwrite the newer choice message',async()=>{
 const f=fixture(),pending=deferredRead();f.context.window.showDirectoryPicker=()=>pending.promise;
 const old=f.element('pick-folder').dispatch('click');
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 f.element('status').textContent='New selection ready';pending.resolve(null);await old;
 assert.equal(f.element('status').textContent,'New selection ready');
});
test('Directory enumeration result is ignored across persisted suspend and resume',async()=>{
 const f=fixture(),pending=deferredRead();f.context.window.showDirectoryPicker=async()=>({kind:'directory',name:'Obsolete'});
 f.context.readAuthorizedDirectory=()=>pending.promise;
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 const read=f.element('pick-folder').dispatch('click');await new Promise(setImmediate);
 f.context.window.dispatchEvent({type:'pagehide',persisted:true});f.context.window.dispatchEvent({type:'pageshow',persisted:true});
 pending.resolve(selectedChoice('Obsolete'));await read;
 assert.match(f.element('folder-status').textContent,/Existing/);
});
test('New folder can replace a pending ZIP without waiting for obsolete read',async()=>{
 const f=fixture(),pending=deferredRead();f.context.readGameZip=()=>pending.promise;
 f.element('zip-file').files=[{name:'old.zip'}];const read=f.element('zip-file').dispatch('change');
 assert.equal(f.element('boot').disabled,true);
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 assert.equal(f.element('boot').disabled,false);
 f.element('status').textContent='New folder';pending.reject(Error('old ZIP error'));await read;
 assert.equal(f.element('status').textContent,'New folder');
});
test('Obsolete ZIP finally cannot clear a replacement request',async()=>{
 const f=fixture(),a=deferredRead(),b=deferredRead();let calls=0;
 f.context.readGameZip=()=>++calls===1?a.promise:b.promise;
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 f.element('zip-file').files=[{name:'a.zip'}];const old=f.element('zip-file').dispatch('change');
 f.element('zip-file').files=[{name:'b.zip'}];const next=f.element('zip-file').dispatch('change');
 a.resolve(selectedChoice('A'));await old;
 assert.equal(calls,2);assert.equal(f.element('boot').disabled,true);
 b.resolve(selectedChoice('B'));await next;
 assert.equal(f.element('boot').disabled,false);assert.match(f.element('folder-status').textContent,/B/);
});
test('Retired session cannot publish pending directory or ZIP results',async()=>{
 for(const kind of ['directory','zip']){
  const f=fixture(),pending=deferredRead();f.context.window.showDirectoryPicker=()=>pending.promise;
  f.context.readGameZip=()=>pending.promise;f.context.readAuthorizedDirectory=async h=>selectedChoice(h.name);
  f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
  f.element('zip-file').files=[{name:'old.zip'}];
  const read=f.element(kind==='zip'?'zip-file':'pick-folder').dispatch(kind==='zip'?'change':'click');
  vm.runInContext('dispose(false)',f.context);
  pending.resolve(kind==='zip'?selectedChoice('Obsolete'):{name:'Obsolete',kind:'directory'});await read;
  assert.match(f.element('folder-status').textContent,/Existing/);
 }
});
const storyPack=label=>JSON.stringify({format:'winfish-story-text',version:1,language:'en',stories:Array.from({length:33},(_,i)=>label+' '+i)});
const biosPack=label=>JSON.stringify({format:'winfish-fish-bios',version:1,hometowns:Array.from({length:375},(_,i)=>label+' '+i),likes:Array.from({length:331},(_,i)=>'Interest '+i)});
test('Reverse-order story reads preserve the latest explicitly selected pack',async()=>{
 const f=fixture(),a=deferredRead(),file=f.element('story-file');
 file.files=[{size:100,text:()=>a.promise}];const old=file.dispatch('change');
 file.files=[{size:100,text:async()=>storyPack('New')}];await file.dispatch('change');a.resolve(storyPack('Old'));await old;
 assert.equal(vm.runInContext('storyText[0]',f.context),'New 0');
});
test('Retirement prevents late biography reads from applying to a replacement game',async()=>{
 const f=fixture(),pending=deferredRead(),file=f.element('fish-bios-file'),applied=[];
 file.files=[{size:100,text:()=>pending.promise}];const read=file.dispatch('change');
 vm.runInContext('dispose(false)',f.context);
 f.context.next={SetFishBiographyCatalog:p=>applied.push(p)};vm.runInContext('game=next',f.context);
 pending.resolve(biosPack('Obsolete'));await read;
 assert.deepEqual(applied,[]);assert.equal(vm.runInContext('fishBios',f.context),undefined);
});

test('Observation fullscreen cleanup serializes a pending exit and later entry',async()=>{
 const f=fixture(),{h}=observationHost(f),shell=f.element('game-shell'),exit=deferredRead();let entries=0;
 shell.requestFullscreen=async()=>{entries++;f.document.fullscreenElement=shell;};
 f.document.exitFullscreen=()=>exit.promise;
 await f.element('observe-start').dispatch('click');await new Promise(setImmediate);
 await f.element('observe-stop').dispatch('click');
 await f.element('observe-start').dispatch('click');assert.equal(entries,1);assert.equal(h.active,false);
 f.document.fullscreenElement=null;f.document.handlers.fullscreenchange();exit.resolve();await new Promise(setImmediate);
 await f.element('observe-start').dispatch('click');assert.equal(entries,2);assert.equal(h.active,true);
});
test('Observation late successful entry after session replacement cleans up without ending the replacement',async()=>{
 const f=fixture(),old=observationHost(f),pending=deferredRead(),shell=f.element('game-shell');let exits=0;
 shell.requestFullscreen=()=>pending.promise;
 f.document.exitFullscreen=async()=>{exits++;f.document.fullscreenElement=null;f.document.handlers.fullscreenchange();};
 await f.element('observe-start').dispatch('click');
 vm.runInContext('dispose(false)',f.context);const next=observationHost(f);
 f.document.fullscreenElement=shell;pending.resolve();await new Promise(setImmediate);
 assert.equal(exits,1);assert.equal(f.document.fullscreenElement,null);
 assert.deepEqual(next.calls,[]);assert.equal(next.h.active,false);
});
test('Failed current directory selection preserves the last committed resource choice',async()=>{
 const f=fixture();
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 f.context.window.showDirectoryPicker=()=>Promise.reject(Error('permission denied'));
 await f.element('pick-folder').dispatch('click');
 assert.match(f.element('folder-status').textContent,/Existing/);assert.equal(f.element('boot').disabled,false);
 assert.match(f.element('status').textContent,/permission denied/);
});
test('Pending directory read observes abort when superseded by another selection',async()=>{
 const f=fixture(),pending=deferredRead();let signal;
 f.context.window.showDirectoryPicker=async()=>({kind:'directory',name:'Old'});
 f.context.readAuthorizedDirectory=(h,s)=>{signal=s;return pending.promise;};
 const read=f.element('pick-folder').dispatch('click');await new Promise(setImmediate);
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 assert.equal(signal?.aborted,true);pending.resolve(selectedChoice('Old'));await read;
 assert.match(f.element('folder-status').textContent,/New/);
});

function bootHost(f,{waitSongs=false,waitCursors=false,waitMemory=false,waitTitle=false}={}){
 const songs=deferredRead(),cursors=deferredRead(),memory=deferredRead(),title=deferredRead();
 const state={audio:[],renderers:[],games:[],presenters:[],songReads:0,cursorReads:0,memoryWrites:0};
 const adapter=()=>({Unlock(){},SetPaused(){},Dispose(){},LoadSound(){return 0;},has(){return false;},Play(){},PlaySample(){},StopGroup(){},StopAll(){}});
 class Audio{
  constructor(source,options){this.sounds=adapter();this.music=adapter();this.options=options;this.disposed=0;state.audio.push(this);}
  Unlock(){}
  Dispose(){this.disposed++;}
 }
 class Renderer{
  constructor(){this.canvas={style:{},addEventListener(){},removeEventListener(){}};this.destroyed=0;this.draws=0;state.renderers.push(this);}
  render(){this.draws++;}
  destroy(){this.destroyed++;}
 }
 class Presenter{
  constructor(canvas,parent,fail){this.fail=fail;this.disposed=0;state.presenters.push(this);}
  set(){}draw(){}showSource(){}dispose(){this.disposed++;}
 }
 class Game{
  constructor(renderer,resources,options){
   this.renderer=renderer;this.resources=resources;this.options=options;this.profile=loadProfile(options.playerName,options.storage);
   this.mWidgetManager={};this.started=0;this.closed=0;state.games.push(this);
  }
  BindInput(){}CancelInput(){}SetBackgrounded(){}Stop(){}IsObserving(){return false;}SaveCurrentCheckpoint(){return true;}
  async Boot(onTitle){if(waitTitle)await title.promise;onTitle();}
  Start(){this.started++;}
  async CloseAsync(clean){this.closed++;await this.resources?.DisposeAsync();await clean?.();this.renderer?.destroy();}
 }
 Object.assign(f.context,{
  ClassicAudioSession:Audio,OpenmptMusicPlayer:class{},CLASSIC_MUSIC_NAMES:['tank4'],
  openmptMusicCue:()=>({file:'music/tank4.mo3'}),classicMusicCue:()=>({file:'music/tank4.ogg'}),
  loadFishSongs:()=>{state.songReads++;return waitSongs?songs.promise:Promise.resolve({size:0});},
  CanvasReferenceRenderer:Renderer,FramePresenter:Presenter,createBrowserImageLoader:()=>()=>{},
  ResourceManager:class{constructor(loader){this.imageLoader=loader;}SetFontDecorator(){}async DisposeAsync(){}},BrowserGlyphCache:class{Dispose(){}},
  ImageLoader:class{},Image:class{},ClassicGame:Game,
  originalCursors:()=>{state.cursorReads++;return waitCursors?cursors.promise:Promise.resolve({});},
  rememberDirectory:()=>{state.memoryWrites++;return waitMemory?memory.promise:Promise.resolve();},
  __WINFISH_PORTABLE_AUDIO__:true
 });
 f.element('folder').files=selectedFiles('Fixture');f.element('name').value='Player';
 return {state,songs,cursors,memory,title,allocateRenderer:()=>new Renderer(),async begin(){await f.element('folder').dispatch('change');return {reading:f.element('boot').dispatch('click')};}};
}
test('Retired startup cannot publish a renderer after late fish-song read',async()=>{
 const f=fixture(),h=bootHost(f,{waitSongs:true}),{reading}=await h.begin();
 assert.equal(h.state.songReads,1);vm.runInContext('dispose(false)',f.context);await new Promise(setImmediate);
 f.element('status').textContent='Retired';h.songs.resolve({size:0});await reading;
 assert.equal(h.state.renderers.length,0);assert.equal(h.state.games.length,0);
 assert.equal(h.state.audio[0].disposed,1);assert.equal(f.element('status').textContent,'Retired');
});
test('Late cursor read after startup retirement cannot construct a game',async()=>{
 const f=fixture(),h=bootHost(f,{waitCursors:true}),{reading}=await h.begin();
 await new Promise(setImmediate);assert.equal(h.state.cursorReads,1);assert.equal(h.state.renderers.length,1);
 vm.runInContext('dispose(false)',f.context);await new Promise(setImmediate);
 h.cursors.resolve({pointer:'obsolete'});await reading;
 assert.equal(h.state.games.length,0);assert.equal(h.state.renderers[0].destroyed,1);
 assert.equal(vm.runInContext('cursors.pointer',f.context),undefined);
});
test('Retired title completion cannot restart a stopped game',async()=>{
 const f=fixture(),h=bootHost(f,{waitTitle:true}),{reading}=await h.begin();
 await new Promise(setImmediate);const app=h.state.games[0];assert.ok(app);
 vm.runInContext('dispose(false)',f.context);await new Promise(setImmediate);
 h.title.resolve();await reading;
 assert.equal(app.started,0);assert.equal(app.closed,1);assert.equal(h.state.memoryWrites,0);
});
test('Retired folder-memory completion cannot hide the replacement setup',async()=>{
 const f=fixture(),h=bootHost(f,{waitMemory:true}),{reading}=await h.begin();
 await new Promise(setImmediate);assert.equal(h.state.memoryWrites,1);
 vm.runInContext('dispose(false)',f.context);await new Promise(setImmediate);
 h.memory.resolve();await reading;assert.equal(f.element('setup').hidden,false);
});
test('Late callbacks from retired audio, presenter and game cannot mutate current host UI',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const app=h.state.games[0],audio=h.state.audio[0],effect=h.state.presenters[0];assert.ok(app&&audio&&effect);
 vm.runInContext('dispose(false)',f.context);await new Promise(setImmediate);
 f.element('status').textContent='Current';f.element('audio-status').textContent='Current audio';
 audio.options.onError(Error('late audio'));
 effect.fail(Error('late presenter'));
 app.options.onStatus('late game');app.options.onScreen('virtual-observe');app.options.onSettings({...defaultClassicSettings(),musicVolume:0});
 app.options.requestFishName('Obsolete',()=>{throw Error('retired callback must not run');});
 assert.equal(f.element('status').textContent,'Current');assert.equal(f.element('audio-status').textContent,'Current audio');
 assert.equal(f.element('fish-name-dialog').open,false);assert.equal(f.element('observation-tools').hidden,true);
 assert.notEqual(vm.runInContext('settings?.musicVolume',f.context),0);
});
test('Backup read finishing after terminal pagehide cannot publish or apply preview',async()=>{
 const f=fixture(),pending=deferredRead(),file=f.element('import-save');
 const b=exportBackup('Player',f.storage);b.profile.shells=999;
 file.files=[{size:100,text:()=>pending.promise}];const read=file.dispatch('change');
 f.context.window.dispatchEvent({type:'pagehide',persisted:false});
 pending.resolve(JSON.stringify(b));await read;
 assert.equal(f.element('apply-save').disabled,true);assert.equal(vm.runInContext('pendingSave',f.context),null);
});
test('Backup read across persisted suspension does not publish stale preview',async()=>{
 const f=fixture(),pending=deferredRead(),file=f.element('import-save');
 const b=exportBackup('Player',f.storage);b.profile.shells=999;
 file.files=[{size:100,text:()=>pending.promise}];const read=file.dispatch('change');
 f.context.window.dispatchEvent({type:'pagehide',persisted:true});f.context.window.dispatchEvent({type:'pageshow',persisted:true});
 pending.resolve(JSON.stringify(b));await read;
 assert.equal(f.element('apply-save').disabled,true);assert.equal(vm.runInContext('pendingSave',f.context),null);
});
test('Retiring the current host invalidates a previously validated backup preview',async()=>{
 const f=fixture(),file=f.element('import-save'),b=exportBackup('Player',f.storage);b.profile.shells=999;
 file.files=[{size:100,text:async()=>JSON.stringify(b)}];await file.dispatch('change');
 assert.equal(f.element('apply-save').disabled,false);
 vm.runInContext('dispose(false)',f.context);
 assert.equal(f.element('apply-save').disabled,true);assert.equal(vm.runInContext('pendingSave',f.context),null);
 await f.element('apply-save').dispatch('click');assert.equal(loadProfile('Player',f.storage).shells,200);
});
test('Backup confirmation cannot apply a preview cancelled during confirmation',async()=>{
 const f=fixture(),file=f.element('import-save'),b=exportBackup('Player',f.storage);b.profile.shells=999;
 file.files=[{size:100,text:async()=>JSON.stringify(b)}];await file.dispatch('change');
 f.context.window.confirm=()=>{vm.runInContext('clearPending()',f.context);return true;};
 await f.element('apply-save').dispatch('click');assert.equal(loadProfile('Player',f.storage).shells,200);
});

test('Current startup publishes title and callbacks, then closes its own adapters once',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const app=h.state.games[0],audio=h.state.audio[0],r=h.state.renderers[0];
 assert.equal(app.started,1);assert.equal(h.state.memoryWrites,1);assert.equal(f.element('setup').hidden,true);
 app.options.onStatus('Current title');assert.equal(f.element('status').textContent,'Current title');
 app.options.onSettings({...defaultClassicSettings(),musicVolume:.25});
 assert.equal(audio.music.volume,.25);
 await vm.runInContext('dispose(false)',f.context);
 assert.equal(app.closed,1);assert.equal(r.destroyed,1);assert.equal(audio.disposed,1);
});
test('Late asynchronous renderer allocation is destroyed before publication',async()=>{
 const f=fixture(),h=bootHost(f),pending=deferredRead();let creates=0;
 f.context.__WINFISH_PORTABLE_AUDIO__=false;
 f.context.loadPixiModule=async()=>({fixture:true});
 f.context.PixiRenderer={create:()=>{creates++;return pending.promise;}};
 const {reading}=await h.begin();await new Promise(setImmediate);
 assert.equal(creates,1);assert.equal(h.state.renderers.length,0);
 await vm.runInContext('dispose(false)',f.context);
 const late=h.allocateRenderer();pending.resolve(late);await reading;
 assert.equal(late.destroyed,1);assert.equal(h.state.games.length,0);
 assert.equal(vm.runInContext('renderer',f.context),undefined);
 assert.equal(h.state.audio[0].disposed,1);assert.equal(f.element('boot').disabled,false);
});

test('Native Back cancels pending startup without waiting for a read-only song result',async()=>{
 const f=fixture(),h=bootHost(f,{waitSongs:true}),{reading}=await h.begin();
 assert.equal(h.state.songReads,1);assert.equal(f.context.window.__winfishHandleBack(),true);
 await new Promise(setImmediate);await new Promise(setImmediate);
 // The old read is deliberately unresolved. It must not own the busy gate.
 assert.equal(vm.runInContext('busy',f.context),false);
 assert.equal(h.state.audio[0].disposed,1);assert.equal(f.element('boot').disabled,false);
 assert.equal(h.state.games.length,0);
 // A second boot succeeds before the abandoned first read settles.
 f.context.loadFishSongs=async()=>({size:0});
 await f.element('boot').dispatch('click');const next=h.state.games[0];assert.equal(next.started,1);
 f.element('status').textContent='New session';
 h.songs.reject(Error('obsolete song read'));await reading;await new Promise(setImmediate);
 assert.equal(f.element('status').textContent,'New session');assert.equal(next.closed,0);
 await vm.runInContext('dispose(false)',f.context);
});
test('Back to setup cancels pending cursor loading and retires the allocated renderer',async()=>{
 const f=fixture(),h=bootHost(f,{waitCursors:true}),{reading}=await h.begin();
 await new Promise(setImmediate);assert.equal(h.state.cursorReads,1);
 await f.element('back-setup').dispatch('click');await new Promise(setImmediate);await new Promise(setImmediate);
 assert.equal(h.state.renderers[0].destroyed,1);assert.equal(h.state.audio[0].disposed,1);
 assert.equal(vm.runInContext('busy',f.context),false);assert.equal(f.element('boot').disabled,false);
 h.cursors.resolve({pointer:'old'});await reading;
 assert.equal(h.state.games.length,0);assert.equal(vm.runInContext('cursors.pointer',f.context),undefined);
});
test('Cancel during title loading detaches immediately but keeps the boot gate until owning work drains',async()=>{
 const f=fixture(),h=bootHost(f,{waitTitle:true}),{reading}=await h.begin();
 await new Promise(setImmediate);const app=h.state.games[0];assert.ok(app);
 let saves=0;app.SaveCurrentCheckpoint=()=>{saves++;return true;};
 assert.equal(f.context.window.__winfishHandleBack(),true);await new Promise(setImmediate);
 assert.equal(app.closed,1);assert.equal(vm.runInContext('game',f.context),undefined);
 assert.equal(f.element('setup').hidden,false);assert.equal(f.element('boot').disabled,true);
 assert.equal(vm.runInContext('busy',f.context),true);assert.equal(saves,0);
 h.title.resolve();await reading;
 assert.equal(app.started,0);assert.equal(h.state.memoryWrites,0);assert.equal(f.element('boot').disabled,false);
});
test('Cancellation never unlocks a late renderer allocation before its cleanup',async()=>{
 const f=fixture(),h=bootHost(f),pending=deferredRead(),cleanup=deferredRead();let creates=0;
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 f.context.PixiRenderer={create:()=>{creates++;return pending.promise;}};
 const {reading}=await h.begin();await new Promise(setImmediate);assert.equal(creates,1);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 assert.equal(f.element('boot').disabled,true);assert.equal(h.state.audio[0].disposed,1);
 const late=h.allocateRenderer();late.destroy=()=>{late.destroyed++;return cleanup.promise;};
 pending.resolve(late);await new Promise(setImmediate);
 assert.equal(late.destroyed,1);assert.equal(vm.runInContext('renderer',f.context),undefined);
 assert.equal(f.element('boot').disabled,true);
 cleanup.resolve();await reading;assert.equal(f.element('boot').disabled,false);
 assert.equal(h.state.games.length,0);
});

test('Slow startup status and cancel button use separate timers, stale timer cannot alter current session',async()=>{
 const f=fixture(),h=bootHost(f,{waitTitle:true}),timers=[];
 f.context.setTimeout=(fn,ms)=>{if(ms===10000){timers.push(fn);return timers.length;}fn();};
 f.context.clearTimeout=()=>{};
 const {reading}=await h.begin();await new Promise(setImmediate);
 assert.equal(f.element('cancel-load').hidden,false);assert.equal(f.element('cancel-load').disabled,false);
 const slowLoad=timers[0];slowLoad();
 assert.match(f.element('session-status').textContent,/Loading is taking longer/);
 await f.element('cancel-load').dispatch('click');await new Promise(setImmediate);
 assert.equal(f.element('cancel-load').disabled,true);
 assert.match(f.element('session-status').textContent,/Cancelling startup/);
 slowLoad();assert.match(f.element('session-status').textContent,/Cancelling startup/);
 // The cancellation timer is distinct from the retired-session timer.
 timers[1]();assert.match(f.element('session-status').textContent,/Cancellation is taking longer/);
 h.title.resolve();await reading;await new Promise(setImmediate);
 assert.equal(f.element('cancel-load').hidden,true);assert.equal(f.element('session-status').textContent,'');
 timers.forEach(fn=>fn());assert.equal(f.element('session-status').textContent,'');
});
test('External save conflict cancels read-only startup but never reopens the save writer gate',async()=>{
 const f=fixture(),h=bootHost(f,{waitSongs:true}),{reading}=await h.begin();
 const key='winfish-web:classic:v1:Player';
 const external=JSON.stringify({...loadProfile('Player',f.storage),shells:777});
 f.rawStorage.setItem(key,external);
 f.context.window.dispatchEvent({type:'storage',key,storageArea:f.rawStorage});
 await new Promise(setImmediate);await new Promise(setImmediate);
 assert.equal(vm.runInContext('busy',f.context),false);
 assert.equal(vm.runInContext('saveBlocked()',f.context),true);
 assert.equal(f.element('boot').disabled,true);assert.equal(h.state.audio[0].disposed,1);
 h.songs.resolve({size:0});await reading;
 assert.equal(f.rawStorage.getItem(key),external);assert.equal(h.state.games.length,0);
});

test('Cancelling a pending shared Pixi module import permits retry without constructing a stale renderer',async()=>{
 const f=fixture(),h=bootHost(f),pending=deferredRead();let imports=0,creates=0;
 f.context.__WINFISH_PORTABLE_AUDIO__=false;
 f.context.loadPixiModule=()=>{imports++;return pending.promise;};
 f.context.PixiRenderer={create:async()=>{creates++;return h.allocateRenderer();}};
 const {reading}=await h.begin();await new Promise(setImmediate);assert.equal(imports,1);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 const before=vm.runInContext('busy',f.context);
 // Resolve even on the negative control so this test never strands a runner.
 pending.resolve({fixture:true});await reading;await new Promise(setImmediate);
 assert.equal(before,false);assert.equal(creates,0);assert.equal(h.state.audio[0].disposed,1);
 f.context.loadPixiModule=async()=>({fixture:true});await f.element('boot').dispatch('click');
 assert.equal(creates,1);assert.equal(h.state.games[0].started,1);
 await vm.runInContext('dispose(false)',f.context);
});
test('Cancelling a shared OpenMPT Prepare wait still awaits the owning audio context close',async()=>{
 const f=fixture(),h=bootHost(f),prepare=deferredRead(),close=deferredRead();let prepares=0,disposed=0;
 class Music{Prepare(){prepares++;return prepare.promise;}SetPaused(){}Play(){}Dispose(){disposed++;}}
 const Base=f.context.ClassicAudioSession;
 f.context.OpenmptMusicPlayer=Music;
 f.context.ClassicAudioSession=class extends Base{
  constructor(...args){super(...args);this.music=new Music();}
  Dispose(){this.music.Dispose();super.Dispose();return close.promise;}
 };
 const {reading}=await h.begin();await new Promise(setImmediate);assert.equal(prepares,1);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 assert.equal(f.element('boot').disabled,true);assert.equal(disposed,1);
 close.resolve();await new Promise(setImmediate);await new Promise(setImmediate);
 const busyBeforePrepare=vm.runInContext('busy',f.context),disabled=f.element('boot').disabled;
 prepare.reject(Error('obsolete shared runtime failure'));await reading;
 assert.equal(busyBeforePrepare,false);assert.equal(disabled,false);assert.equal(h.state.renderers.length,0);
});
test('Startup passes its cancellation signal to directory memory and waits for the transaction outcome',async()=>{
 const f=fixture(),h=bootHost(f),gate=deferredRead();let signal;
 f.context.rememberDirectory=(handle,s)=>{signal=s;return gate.promise;};
 const {reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 assert.equal(f.element('boot').disabled,true);
 const aborted=signal?.aborted;
 gate.resolve();await reading;
 assert.equal(aborted,true);assert.equal(f.element('boot').disabled,false);assert.equal(f.element('setup').hidden,false);
});
test('Superseding stored directory lookup aborts its reader before stale permission work',async()=>{
 const f=fixture(),pending=deferredRead();let signal,permissions=0;
 f.context.storedDirectory=s=>{signal=s;return pending.promise;};
 f.context.readAuthorizedDirectory=async()=>{permissions++;return selectedChoice('Old');};
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 const read=f.element('reuse-folder').dispatch('click');await new Promise(setImmediate);
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 pending.resolve({name:'Old',kind:'directory'});await read;
 assert.equal(signal?.aborted,true);assert.equal(permissions,0);assert.match(f.element('folder-status').textContent,/New/);
});

test('A rejected audio close prevents restart even if the user selects resources again',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 h.state.audio[0].Dispose=()=>Promise.reject(Error('fixture close rejected'));
 await vm.runInContext('dispose(false)',f.context);
 const disabled=f.element('boot').disabled;
 f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 const afterSelection=f.element('boot').disabled;
 await f.element('boot').dispatch('click');
 assert.equal(disabled,true);assert.equal(afterSelection,true);assert.equal(h.state.games.length,1);
 assert.match(f.element('session-status').textContent,/Reload.*loading another game/i);
 // A cleanup fault is not a storage corruption verdict; export still works.
 assert.equal(vm.runInContext('saveBlocked()',f.context),false);
 await f.element('export-save').dispatch('click');assert.ok(f.download.blob);
});
test('An unpublished late renderer whose destroy rejects also prevents retry',async()=>{
 const f=fixture(),h=bootHost(f),pending=deferredRead();
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 f.context.PixiRenderer={create:()=>pending.promise};
 const {reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 const late=h.allocateRenderer();late.destroy=()=>{late.destroyed++;return Promise.reject(Error('late destroy failed'));};
 pending.resolve(late);await reading;
 assert.equal(late.destroyed,1);assert.equal(f.element('boot').disabled,true);
 assert.match(f.element('session-status').textContent,/Reload.*loading another game/i);
});
test('An ordinary frame clear failure does not impose a restart quarantine',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 h.state.renderers[0].render=()=>{throw Error('lost blank frame');};
 await vm.runInContext('dispose(false)',f.context);
 assert.equal(f.element('boot').disabled,false);assert.match(f.element('session-status').textContent,/Some cleanup operations failed/);
});
test('Remembered directory can be checked without a last-loaded label',async()=>{
 const f=fixture();
 assert.equal(f.element('reuse-folder').disabled,false);
 f.context.storedDirectory=async()=>({name:'Saved',kind:'directory'});
 f.context.readAuthorizedDirectory=async h=>selectedChoice(h.name);
 await f.element('reuse-folder').dispatch('click');
 assert.match(f.element('folder-status').textContent,/Saved/);
});
test('Missing remembered directory is distinct from last-loaded label',async()=>{
 const f=fixture([['winfish-web:last-folder-name:v1','Prior']]);
 f.context.storedDirectory=async()=>null;
 await f.element('reuse-folder').dispatch('click');
 assert.match(f.element('folder-status').textContent,/Prior/);
 assert.match(f.element('folder-memory-status').textContent,/No remembered folder/);
 assert.equal(f.rawStorage.getItem('winfish-web:last-folder-name:v1'),'Prior');
});
test('Successful boot does not hide a directory permission memory failure or prevent play',async()=>{
 const f=fixture(),h=bootHost(f);f.context.rememberDirectory=async()=>{throw Error('fixture IDB write failed');};
 const {reading}=await h.begin();await reading;
 assert.equal(h.state.games[0].started,1);assert.equal(f.element('setup').hidden,true);
 assert.match(f.element('folder-memory-status').textContent,/Could not update remembered folder/);
 await vm.runInContext('dispose(false)',f.context);
 assert.match(f.element('folder-memory-status').textContent,/Could not update remembered folder/);
 assert.equal(f.element('boot').disabled,false);
});
test('A successful directory memory update replaces a prior lookup failure notice',async()=>{
 const f=fixture(),h=bootHost(f);f.context.storedDirectory=async()=>{throw Error('fixture blocked IDB');};
 await f.element('reuse-folder').dispatch('click');
 const failed=f.element('folder-memory-status').textContent;
 const {reading}=await h.begin();await reading;
 assert.match(failed,/Could not read remembered folder/);
 assert.match(f.element('folder-memory-status').textContent,/No folder handle was remembered/);
});
test('Last-loaded label write failure is reported independently of permission memory success',async()=>{
 const f=fixture(),h=bootHost(f),original=f.rawStorage.setItem;
 f.rawStorage.setItem=(k,v)=>{if(k==='winfish-web:last-folder-name:v1')throw Error('fixture label quota');original(k,v);};
 const {reading}=await h.begin();await reading;
 assert.equal(h.state.games[0].started,1);
 assert.match(f.element('folder-label-status').textContent,/Could not save the last-loaded folder name/);
 assert.match(f.element('folder-memory-status').textContent,/No folder handle was remembered/);
});
test('Cancelled folder memory update does not claim a successful remembered handle',async()=>{
 const f=fixture(),h=bootHost(f,{waitMemory:true}),{reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 h.memory.resolve();await reading;
 assert.match(f.element('folder-memory-status').textContent,/Folder memory was not verified/);
 assert.equal(f.element('boot').disabled,false);
});

test('A successful remembered handle access reports the actual reopened directory rather than the label',async()=>{
 const f=fixture([['winfish-web:last-folder-name:v1','Last loaded']]);
 f.context.storedDirectory=async()=>({kind:'directory',name:'Remembered'});
 f.context.readAuthorizedDirectory=async h=>selectedChoice(h.name);
 await f.element('reuse-folder').dispatch('click');
 assert.match(f.element('folder-memory-status').textContent,/Remembered folder opened: Remembered/);
 assert.equal(f.rawStorage.getItem('winfish-web:last-folder-name:v1'),'Last loaded');
});
test('A remembered handle permission failure retains the last selected resources and does not imply access',async()=>{
 const f=fixture();f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 f.context.storedDirectory=async()=>({kind:'directory',name:'Remembered'});
 f.context.readAuthorizedDirectory=async()=>{throw Error('permission denied');};
 await f.element('reuse-folder').dispatch('click');
 assert.match(f.element('folder-status').textContent,/Existing/);
 assert.match(f.element('folder-memory-status').textContent,/Could not read remembered folder or obtain access/);
 assert.equal(f.element('boot').disabled,false);
});
test('Optional last-loaded name read failure does not block selection or persist after recovery',async()=>{
 const f=fixture(),read=f.rawStorage.getItem;let broken=true;
 f.rawStorage.getItem=k=>{if(broken&&k==='winfish-web:last-folder-name:v1')throw Error('fixture optional name read');return read(k);};
 f.element('folder').files=selectedFiles('Existing');await f.element('folder').dispatch('change');
 assert.match(f.element('folder-label-status').textContent,/Could not read the last-loaded folder name/);
 assert.equal(f.element('boot').disabled,false);
 broken=false;f.element('folder').files=selectedFiles('New');await f.element('folder').dispatch('change');
 assert.equal(f.element('folder-label-status').textContent,'');
});

test('Unpublished renderer prefers async destruction and holds busy until it settles',async()=>{
 const f=fixture(),h=bootHost(f),pending=deferredRead(),cleanup=deferredRead();
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 f.context.PixiRenderer={create:()=>pending.promise};
 const {reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 const late=h.allocateRenderer();let asyncCalls=0;
 late.destroyAsync=()=>{asyncCalls++;return cleanup.promise;};
 pending.resolve(late);await new Promise(setImmediate);
 const early={calls:asyncCalls,destroyed:late.destroyed,disabled:f.element('boot').disabled};
 cleanup.resolve();await reading;
 assert.deepEqual(early,{calls:1,destroyed:0,disabled:true});
 assert.equal(f.element('boot').disabled,false);
});

test('Pixi initialization cleanup fault prevents Canvas fallback and future boot',async()=>{
 const f=fixture(),h=bootHost(f);let creates=0;
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 const failure=new f.context.PixiInitializationCleanupError(Error('init failed'),[Error('cleanup failed')]);
 f.context.PixiRenderer={create:async()=>{creates++;throw failure;}};
 const {reading}=await h.begin();await reading;await new Promise(setImmediate);
 assert.equal(creates,1);assert.equal(h.state.renderers.length,0);assert.equal(h.state.games.length,0);
 assert.equal(h.state.audio[0].disposed,1);assert.equal(f.element('boot').disabled,true);
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);
 await f.element('boot').dispatch('click');assert.equal(creates,1);
});
test('Retired Pixi initialization cleanup fault is recorded after cancellation',async()=>{
 const f=fixture(),h=bootHost(f),gate=deferredRead();
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 f.context.PixiRenderer={create:()=>gate.promise};
 const {reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 gate.reject(new f.context.PixiInitializationCleanupError(Error('init failed'),[Error('cleanup failed')]));
 await reading;await new Promise(setImmediate);
 assert.equal(h.state.renderers.length,0);assert.equal(h.state.games.length,0);
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);assert.equal(f.element('boot').disabled,true);
});
test('Ordinary Pixi initialization failure still permits Canvas fallback',async()=>{
 const f=fixture(),h=bootHost(f);
 f.context.__WINFISH_PORTABLE_AUDIO__=false;f.context.loadPixiModule=async()=>({});
 f.context.PixiRenderer={create:async()=>{throw Error('init failed but cleanup completed');}};
 const {reading}=await h.begin();await reading;
 assert.equal(h.state.games[0].started,1);assert.equal(h.state.renderers.length,1);
 assert.equal(vm.runInContext('retirement.blocked',f.context),false);
 await vm.runInContext('dispose(false)',f.context);
});

test('Startup waits for audio constructor rollback before renderer allocation',async()=>{
 const f=fixture(),h=bootHost(f),gate=deferredRead(),Base=f.context.ClassicAudioSession;
 f.context.ClassicAudioSession=class extends Base{
  constructor(...args){super(...args);this.initialization=gate.promise;}
 };
 const {reading}=await h.begin();await new Promise(setImmediate);
 const early={renderers:h.state.renderers.length,songs:h.state.songReads,busy:vm.runInContext('busy',f.context)};
 gate.resolve();await reading;
 assert.deepEqual(early,{renderers:0,songs:0,busy:true});
 assert.equal(h.state.games[0].started,1);
 await vm.runInContext('dispose(false)',f.context);
});
test('Cancelled startup retains its pending audio rollback gate and late cleanup failure',async()=>{
 const f=fixture(),h=bootHost(f),gate=deferredRead(),Base=f.context.ClassicAudioSession,error=Error('orphan context failed');
 const pending=gate.promise;void pending.catch(()=>{});
 f.context.ClassicAudioSession=class extends Base{
  constructor(...args){super(...args);this.closeErrors=[];this.initialization=pending.catch(e=>{this.closeErrors.push(e);throw e;});void this.initialization.catch(()=>{});}
  async Dispose(){this.disposed++;await this.initialization.catch(()=>{});}
 };
 const {reading}=await h.begin();await new Promise(setImmediate);
 f.context.window.__winfishHandleBack();await new Promise(setImmediate);
 const early={busy:vm.runInContext('busy',f.context),disabled:f.element('boot').disabled,renderers:h.state.renderers.length};
 gate.reject(error);await reading;await new Promise(setImmediate);
 assert.deepEqual(early,{busy:true,disabled:true,renderers:0});
 assert.equal(h.state.games.length,0);
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);
 assert.equal(f.element('boot').disabled,true);
});

test('Preview retirement gates game startup until all old preview resources settle',async()=>{
 const f=fixture(),h=bootHost(f);
 await f.element('folder').dispatch('change');
 vm.runInContext('pageAquarium.pending=true;pageAquarium.options?.onChange()',f.context);
 const early=f.element('boot').disabled;
 await f.element('boot').dispatch('click');
 const count=h.state.audio.length;
 vm.runInContext('pageAquarium.pending=false;pageAquarium.options?.onChange()',f.context);
 await f.element('boot').dispatch('click');
 assert.equal(early,true);assert.equal(count,0);
 assert.equal(h.state.games[0].started,1);await vm.runInContext('dispose(false)',f.context);
});
test('Preview cleanup failure enters page-wide protection and retires the captured active game',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const game=h.state.games[0];assert.equal(game.started,1);
 vm.runInContext("pageAquarium.options?.onCleanupFailure('preview-renderer',Error('preview destroy uncertain'))",f.context);
 await new Promise(setImmediate);
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);
 assert.equal(game.closed,1);assert.equal(f.element('boot').disabled,true);
 assert.match(f.element('session-status').textContent,/Reload the page before loading another game/);
});

test('Live image release fault immediately fences startup, then retires exact captured game without checkpoint',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const app=h.state.games[0];let saved=0;app.SaveCurrentCheckpoint=()=>{saved++;return true;};
 f.context.error=Error('runtime image release uncertain');
 vm.runInContext("resources.loader?.onReleaseFailure?.(error)",f.context);
 // Use the real binding installed on the renderer-owned loader fixture.
 vm.runInContext("resources.imageLoader?.onReleaseFailure?.(error)",f.context);
 const blocked=vm.runInContext('retirement.blocked',f.context);
 await new Promise(setImmediate);assert.equal(blocked,true);assert.equal(app.closed,1);
 assert.equal(saved,0);assert.equal(f.element('boot').disabled,true);
});

test('Runtime audio release fault protects current session and export does not checkpoint before retirement',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const app=h.state.games[0],audio=h.state.audio[0];let saved=0;app.SaveCurrentCheckpoint=()=>{saved++;return true;};
 audio.options.onReleaseFailure?.('sound',Error('private /home/player/secret.wav'));
 const blocked=vm.runInContext('retirement.blocked',f.context);
 const before=f.rawStorage.getItem('winfish-web:classic:v1:Player');
 assert.throws(()=>app.options.storage.setItem('winfish-web:classic:v1:Player','interrupted'),/owner retired or blocked/);
 assert.equal(f.rawStorage.getItem('winfish-web:classic:v1:Player'),before);
 await f.element('export-save').dispatch('click');
 await new Promise(setImmediate);
 assert.equal(blocked,true);assert.equal(app.closed,1);assert.equal(saved,0);
 assert.equal(f.element('boot').disabled,true);assert.equal(f.download.name,'winfish-Player-save.json');
});
test('Runtime audio playback errors remain recoverable and stale release notices cannot retire another game',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const old=h.state.audio[0];old.options.onError(Error('autoplay denied'));
 assert.equal(vm.runInContext('retirement.blocked',f.context),false);
 await vm.runInContext('dispose(false)',f.context);
 await f.element('boot').dispatch('click');assert.equal(h.state.games.length,2);
 old.options.onReleaseFailure?.('music',Error('retired adapter'));
 await new Promise(setImmediate);
 assert.equal(h.state.games[1].closed,0);assert.equal(vm.runInContext('retirement.blocked',f.context),false);
 await vm.runInContext('dispose(false)',f.context);
});
test('Session diagnostic is bounded, correlated and contains no player data, paths, error message or stack',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const secret=Error('PRIVATE /home/player/secret.wav');f.context.secret=secret;
 vm.runInContext("retirement.recordFailure('runtime-images',secret);retirement.recordFailure('renderer',secret);retirement.recordFailure('private-path',Error('PRIVATE USER'))",f.context);
 await f.element('export-session-diagnostic').dispatch('click');
 assert.equal(f.download.name,'winfish-session-diagnostic-save.json');
 const raw=await f.download.blob.text(),r=JSON.parse(raw);
 assert.equal(r.format,'winfish-web-session-diagnostic');assert.equal(r.version,1);
 assert.equal(r.status.blocked,true);assert.equal(r.status.gameActive,true);
 assert.equal(r.failures.length,3);assert.equal(r.failures[0].causeId,r.failures[1].causeId);
 assert.equal(r.failures[2].phase,'other');assert.doesNotMatch(raw,/PRIVATE|secret\.wav|home\/player|private-path|stack|Player/);
 assert.equal(f.element('export-session-diagnostic').hidden,false);
 await vm.runInContext('dispose(false)',f.context);
});
test('Native session diagnostic uses correlated export and ignores unrelated completion IDs',async()=>{
 const f=fixture(),requests=[];
 f.context.window.WinFishNative={saveBackupRequest:(id,name,text)=>requests.push({id,name,text})};
 vm.runInContext("retirement.recordFailure('runtime-audio-sound',Error('private'))",f.context);
 await f.element('export-session-diagnostic').dispatch('click');
 assert.equal(requests.length,1);assert.equal(requests[0].name,'winfish-session-diagnostic-save.json');
 assert.equal(JSON.parse(requests[0].text).format,'winfish-web-session-diagnostic');
 f.context.window.dispatchEvent({type:'winfish-export-result',detail:{id:'wrong',status:'saved'}});
 assert.match(f.element('session-diagnostic-status').textContent,/Choose/);
 f.context.window.dispatchEvent({type:'winfish-export-result',detail:{id:requests[0].id,status:'saved'}});
 assert.match(f.element('session-diagnostic-status').textContent,/exported/i);
});

test('A retired ClassicGame storage owner cannot write a late checkpoint into its replacement session',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const old=h.state.games[0];await vm.runInContext('dispose(false)',f.context);
 await f.element('boot').dispatch('click');assert.equal(h.state.games.length,2);
 const key='winfish-web:classic:v1:Player',before=f.rawStorage.getItem(key);
 assert.throws(()=>old.options.storage.setItem(key,'stale'),/owner retired or blocked/);
 assert.equal(f.rawStorage.getItem(key),before);await vm.runInContext('dispose(false)',f.context);
});

test('Unpublished CPU renderer rollback uncertainty blocks another boot',async()=>{
 const f=fixture(),h=bootHost(f);
 const ErrorType=f.context.RendererInitializationCleanupError??class extends AggregateError{};
 f.context.CanvasReferenceRenderer=class{constructor(){const e=new ErrorType(Error('context failed'),[Error('cleanup failed')]);e.name='RendererInitializationCleanupError';throw e;}};
 const {reading}=await h.begin();await reading;
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);
 assert.equal(f.element('boot').disabled,true);assert.equal(h.state.games.length,0);
});
test('Presenter release notification retires the exact owning game without checkpoint',async()=>{
 const f=fixture(),h=bootHost(f),{reading}=await h.begin();await reading;
 const app=h.state.games[0],effect=h.state.presenters[0];let saves=0;app.SaveCurrentCheckpoint=()=>{saves++;return true;};
 effect.onReleaseFailure?.(Error('effect cleanup'));
 await new Promise(setImmediate);
 assert.equal(vm.runInContext('retirement.blocked',f.context),true);assert.equal(app.closed,1);assert.equal(saves,0);
});
test('Host input retirement still disposes auxiliary ownership if AbortController.abort throws',async()=>{
 const f=fixture(),h=secondaryHost(f),error=Error('abort failure');
 f.context.abortError=error;
 const old=vm.runInContext('secondaryInput',f.context);
 let calls=0;const dispose=old.dispose.bind(old);old.dispose=()=>{calls++;dispose();};
 // Capture the exact controller at construction in a second binding.
 const Real=AbortController;let controller;
 f.context.AbortController=class extends Real{constructor(){super();controller=this;}};
 vm.runInContext('hostInput();bindClassicInput(boundCanvas,boundGame)',f.context);
 const current=vm.runInContext('secondaryInput',f.context),release=current.dispose.bind(current);calls=0;
 current.dispose=()=>{calls++;release();};
 controller.abort=()=>{throw error;};
 assert.throws(()=>vm.runInContext('hostInput()',f.context),/host input|abort failure/i);
 assert.equal(calls,1);assert.equal(current.closed,true);
 vm.runInContext('hostInput()',f.context);
 assert.equal(calls,1);
});
