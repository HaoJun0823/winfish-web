import {normalizeDisplay,readDisplay,writeDisplay,FramePresenter,isTouchPointer,fullscreenShortcut,logicalPoint} from './display.mjs';
import {PageAquarium} from './page-aquarium.mjs';
import {SecondaryInput} from './secondary-input.mjs';
import {ClassicAudioSession} from './audio-session.mjs';
import {SessionRetirement} from './session-retirement.mjs';
import {SaveCoordinator,openClientStorage} from './storage-coordination.mjs';
import {captureRecoveryReport,captureRecoveryJournal,recoveryExport} from './storage-diagnostics.mjs';
import {readGameZip} from './zip-assets.mjs';
import {FOLDER_LABEL_KEY,folderLabel,isBackgrounded,readAuthorizedDirectory,storedDirectory,rememberDirectory,cursorKind,originalCursors} from './local-assets.mjs';
import {PixiRenderer,PixiInitializationCleanupError,RendererInitializationCleanupError,InputInitializationCleanupError,CanvasReferenceRenderer,NativePixelReferenceRenderer,NativeSoftwareReferenceRenderer,native64TextureCaps,native64PaletteTextureCaps,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,OpenmptMusicPlayer,ButtonWidget,BrowserGlyphCache,UnicodeFallbackFont,ImageLoader,Image} from 'poplib-web';
import {ClassicGame,StorageRollbackError,BackupPreviewChangedError,prepareBackupImport,assertBackupImportPreview,exportBackup,importBackup,parseStoryText,parseFishBiographyCatalog,loadFishSongs,CLASSIC_MUSIC_NAMES,classicMusicCue,openmptMusicCue,defaultClassicSettings,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,loadProfile,saveProfile,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let pageExiting=false,pageSuspended=false,storageFault=false;
// Lifetime extends through successful startup, until synchronous unpublish.
let clientSession=null,bootAttempt=null;
function waitBootDependency(task,signal){
 // Always observe late rejection. Only abandon the wait for local
 // readers or page-owned shared dependencies, never session-owned
 // allocations or writes whose terminal outcome is still unknown.
 let abort;
 const pending=new Promise((resolve,reject)=>{
  abort=()=>reject(signal.reason);
  Promise.resolve(task).then(resolve,reject);
  if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 });
 return pending.finally(()=>signal.removeEventListener('abort',abort));
}

function loadPixiModule(){return import('pixi.js');}
function currentSession(session){return !!session&&clientSession===session&&!pageExiting&&!saveBlocked()&&!retirement.blocked;}
function requireSession(session){if(!currentSession(session))throw Error('Client session retired or saved game writes are blocked');}
function ownedCallback(session,callback){return (...args)=>{if(currentSession(session))return callback(...args);};}
function liveReleaseFailure(session,phase,error){
 if(clientSession!==session||pageExiting)return;
 retirement.recordFailure(phase,error);
 if(session.releaseRetirementQueued)return;
 session.releaseRetirementQueued=true;
 queueMicrotask(()=>{
  if(clientSession!==session||pageExiting)return;
  // Do not checkpoint a possibly interrupted widget/resource transition.
  // Previously committed saves remain exportable.
  try{dispose(false);}catch(e){retirement.recordFailure('runtime-fault-detach',e);}
 });
}

let renderer,game,resources,audioSession,sounds,music,hostInput,settings,fishSongs,glyphCache,presenter,cursors={},dragging=false,folderChoice=null,folderGeneration=0,previewGeneration=-1,touchMode=false,nativeBackgrounded=false,expanded=false,secondaryArmed=false,secondaryInput=null,busy=false,pendingSave=null,storyText,storyTextLocale="en",fishBios,saveReadVersion=0,bioReadVersion=0,storyReadVersion=0,assetRequest=null;
// Some file:// browsers disable persistent storage. Keep the same save API
// for the session and explicitly tell the player to export before closing.
const retirement=new SessionRetirement({
 onChange:()=>{syncSessionStatus();syncSaveCoordination();if(pageExiting)boot.disabled=true;else syncFolderControls();},
 onDiagnostic:(phase,error)=>console.warn('Session cleanup ('+phase+'):',error)
});
const {storage:rawStorage,transient:transientStorage}=openClientStorage(()=>window.localStorage);
const saves=new SaveCoordinator(rawStorage,{locks:globalThis.navigator?.locks,transient:transientStorage,
 onChange:saveCoordinationChanged,onConflict:()=>queueMicrotask(()=>{
  if(pageExiting)return;
  try{dispose(false);}catch(error){console.warn('Storage conflict shutdown:',error);}
  saveCoordinationChanged();
 })});
const appStorage=saves.storage;
const saveBlocked=()=>storageFault||!saves.writable;
let priorWriterState=saves.state;
const profiles=new ProfileManager(appStorage),profileList=$('profile-list'),profileInput=$('profile-new-name'),profileStatus=$('profile-status');
const audioStatus=$('audio-status'),setup=$('setup'),folderStatus=$('folder-status'),reuseFolder=$('reuse-folder'),pickFolder=$('pick-folder'),zipInput=$('zip-file');
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
let display=readDisplay(appStorage,{reducedMotion});
const pageAquarium=new PageAquarium($('page-aquarium'),e=>console.warn('Page aquarium:',e),undefined,{
 onChange:()=>{syncSessionStatus();syncFolderControls();},
 onCleanupFailure:(phase,error)=>{
  retirement.recordFailure(phase,error);
  const captured=clientSession;
  // A late optional preview failure can arrive while a game is live.
  // Retire only that captured game, after a best-effort safe checkpoint.
  if(captured)queueMicrotask(()=>{
   if(clientSession!==captured||pageExiting)return;
   if(!busy&&!saveBlocked())try{flushSession();}catch(e){blockStorageWrites(e);console.warn('Preview fault checkpoint:',e);}
   try{dispose(false);}catch(e){retirement.recordFailure('preview-fault-detach',e);}
  });
 }
});
pageAquarium.set(display);
const gameShell=$('game-shell'),displayDialog=$('display-dialog'),giveDialog=$('give-dialog');
touchMode=globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches??false;

$('project-version').textContent='v'+PROJECT_VERSION;
let folderMemoryNotice=['Folder memory was not verified. Choose the folder again if needed.'],folderLabelNotice='';
function setFolderMemoryNotice(key,...args){folderMemoryNotice=[key,...args];showFolderStatus();}
function folderAvailable(){return !!(folderChoice?.files.length||folder.files.length);}
function showFolderStatus(){
 let last=null,readFailed=false;
 try{last=appStorage.getItem(FOLDER_LABEL_KEY);}
 catch(error){console.warn('Folder name read:',error);readFailed=true;}
 $('folder-memory-status').textContent=ui.t(...folderMemoryNotice);
 $('folder-label-status').textContent=ui.t(readFailed?'Could not read the last-loaded folder name.':folderLabelNotice);
 folderStatus.textContent=folderChoice?ui.t('Game folder ready: {0}',folderChoice.label):folder.files.length?ui.t('Game folder ready: {0}',folderLabel(folder.files)):last?ui.t('Last loaded folder: {0}',last):ui.t('Select the folder containing properties/resources.xml.');
}
function syncSessionStatus(){
 const attempt=bootAttempt;
 const text=retirement.blocked
  ?(retirement.pending||busy||pageAquarium.pending
    ?'Resource cleanup could not be verified. Cleanup is still pending. Loading is disabled; you can export a diagnostic.'
    :'Resource cleanup could not be verified. Reload the page before loading another game. You can still export saved data.')
  :attempt?.controller.signal.aborted
  ?attempt.slow?'Cancellation is taking longer than expected. Reload if cleanup does not finish.':'Cancelling startup. Waiting for owned resources to finish…'
  :attempt?.slow?'Loading is taking longer than expected. You can cancel loading.'
  :retirement.pending
  ?retirement.slow?'Closing is taking longer than expected. Loading remains disabled until cleanup finishes.':'Closing the previous game…'
  :pageAquarium.pending?'Closing the previous background preview…'
  :retirement.lastErrors.length?'Some cleanup operations failed. Reload the page if the next game cannot start.':'';
 $('session-status').textContent=ui.text(text);
 const button=$('cancel-load');
 button.hidden=!attempt||pageExiting;
 button.disabled=!attempt||attempt.controller.signal.aborted||pageExiting;
 const diagnostic=$('export-session-diagnostic');
 diagnostic.hidden=pageExiting||!(retirement.blocked||retirement.lastErrors.length);
 diagnostic.disabled=diagnostic.hidden;
}
function syncSaveCoordination(){
 const locked=saveBlocked()||busy||pageExiting,recovery=saves.canRecover&&!busy&&!retirement.pending&&!game&&!pageExiting;
 let message='';
 if(saves.conflicted)message='Another page changed saved game data. This page is read-only. Export backups or reload.';
 else if(saves.state==='waiting')message='Another page may be using saved games. Waiting for the save writer lock…';
 else if(saves.state==='unavailable')message='Save writer lock unavailable. Reload the page before changing saved games.';
 else if(saves.recoveryError)message='Recovery journal is unreadable. Export readable backups before resetting storage.';
 else if(saves.recoveryRaw!==null&&!saves.activeJournal)message='An interrupted save transaction was found. Review your backups, then restore previous data or keep a complete transaction.';
 else if(saves.state==='fallback'&&!transientStorage)message='This browser has no shared save writer lock. Use only one game page at a time.';
 $('save-coordination-status').textContent=ui.t(message);
 $('recovery-actions').hidden=!(saves.recoveryRaw!==null&&!saves.activeJournal||saves.recoveryError);
 $('recovery-restore').disabled=$('recovery-keep').disabled=!recovery;
 if(locked){
  for(const id of ['profile-list','profile-create','profile-rename','profile-delete','transfer-confirm','apply-save','save-now','language','display-language','settings-music','settings-sfx','settings-cursor','settings-pause'])$(id).disabled=true;
 }else{
  language.disabled=busy;$('display-language').disabled=busy;
  $('save-now').disabled=retirement.blocked;$('apply-save').disabled=pageSuspended||retirement.pending||!pendingSave;
 }
}
function saveCoordinationChanged(){
 const granted=priorWriterState==='waiting'&&saves.state==='owned';
 priorWriterState=saves.state;
 if(granted&&!pageExiting&&!busy){
  try{const selected=profiles.selected;if(selected){name.value=selected;try{setPlayerLanguage(loadProfile(selected,appStorage));}catch{translatePage(preferred);}}refreshProfiles(selected??playerName());}catch(error){profileMessage(String(error));}
 }
 syncSaveCoordination();syncFolderControls();
}
function blockStorageWrites(error){
 if(!(error instanceof StorageRollbackError))return;
 // The previous data cannot be confirmed. Do not let a stale game
 // checkpoint overwrite any of the possibly changed storage keys.
 storageFault=true;saves.quarantine();
 $('storage-fault').textContent=ui.t('Storage recovery could not be verified. Game stopped. Export readable backups and reload before making more changes.');
 try{dispose(false);}catch(cleanup){console.warn('Storage fault shutdown:',cleanup);}
 boot.disabled=true;
 for(const id of ['profile-list','profile-create','profile-rename','profile-delete','transfer-confirm','apply-save','save-now','language','display-language','settings-music','settings-sfx','settings-cursor','settings-pause'])$(id).disabled=true;
}
function showSetup(open=true){setup.hidden=!open;}
$('settings-toggle').addEventListener('click',()=>openDisplaySettings());

const language=$('language'),LANGUAGE_KEY='winfish-web:language:v1';
let preferred=browserLocale(globalThis.navigator?.language??'en');
try{preferred=resolveLocale(appStorage.getItem(LANGUAGE_KEY),preferred);}catch{}
let ui=new Localizer(preferred);
if(transientStorage)$('storage-notice').hidden=false;
function translatePage(locale){
 ui=new Localizer(locale);language.value=locale;$('display-language').value=locale;
 if(document.documentElement)document.documentElement.lang=locale;
 showFolderStatus();syncSessionStatus();syncSaveCoordination();
 for(const node of document.querySelectorAll?.('[data-i18n]')??[])node.textContent=ui.t(node.dataset.i18n);
 for(const attr of ['placeholder','aria-label'])for(const node of document.querySelectorAll?.(`[data-i18n-${attr}]`)??[])node.setAttribute(attr,ui.t(node.getAttribute('data-i18n-'+attr)));
}
function setPlayerLanguage(profile){
 translatePage(resolveLocale(profile?.settings?.language,preferred));
}
function rememberLanguage(locale){
 if(saveBlocked()||!validLocale(locale))return;
 const active=game?.profile.name??profiles.selected;
 flushSession();
 if(active){const p=loadProfile(active,appStorage);p.settings={...(p.settings??defaultClassicSettings()),language:locale};saveProfile(p,appStorage);}
 try{appStorage.setItem(LANGUAGE_KEY,locale);}catch(e){console.warn('Language preference:',e);}preferred=locale;dispose(false);translatePage(locale);refreshProfiles(active??'');
 message(ui.t('Language changed. Load the game again to continue in the selected language.'));
}
language.addEventListener('change',()=>{
 if(busy||saveBlocked()){language.value=ui.locale;return;}
 try{rememberLanguage(language.value);}catch(e){language.value=ui.locale;profileMessage(ui.t('Language preference could not be saved: {0}',String(e)));}
});


function syncDisplayControls(){
 $('display-filter').value=display.filter;$('display-sharpness').value=String(Math.round(display.strength*100));
 $('sharpness-value').textContent=$('display-sharpness').value+'%';$('display-sharpness').disabled=display.filter!=='sharp';
 $('page-background').checked=display.background;$('page-motion').checked=display.backgroundMotion;$('page-motion').disabled=!display.background;
}
function applyDisplay(patch,persist=true){
 const next=normalizeDisplay({...display,...patch},{reducedMotion});
 if(persist)try{writeDisplay(appStorage,next);}catch(e){$('display-status').textContent=ui.t('Display settings could not be saved: {0}',e.message??String(e));}
 display=next;syncDisplayControls();pageAquarium.set(display);presenter?.set(display);
}
function syncPlayerSettingsControls(value=settings??defaultClassicSettings()){
 $('settings-music').value=String(Math.round(value.musicVolume*100));$('settings-music-value').textContent=$('settings-music').value+'%';
 $('settings-sfx').value=String(Math.round(value.sfxVolume*100));$('settings-sfx-value').textContent=$('settings-sfx').value+'%';
 $('settings-cursor').checked=value.customCursors;$('settings-pause').checked=value.pauseOnBlur;
 const disabled=saveBlocked()||!game&&!profiles.selected;
 for(const id of ['settings-music','settings-sfx','settings-cursor','settings-pause'])$(id).disabled=disabled;
}
function setPlayerSettings(patch){
 if(saveBlocked())return;
 try{
  if(game)game.ApplySettings(patch);
  else if(profiles.selected){const p=loadProfile(profiles.selected,appStorage);p.settings={...(p.settings??defaultClassicSettings()),...patch};saveProfile(p,appStorage);applySettings(p.settings);}
 }catch(e){$('display-status').textContent=ui.t('Save failed: {0}',e.message??String(e));}
}
function syncTouchControls(){
 $('touch-action').hidden=!touchMode;$('touch-hint').hidden=!touchMode;$('cursor-setting-row').hidden=touchMode;
 if(!touchMode)resetSecondary();
}
function showSecondaryArmed(value){
 secondaryArmed=value;$('touch-action').setAttribute?.('aria-pressed',String(value));
 $('touch-action').textContent=ui.t(value?'Tap a pet to use ability':'Pet ability');
}
function armSecondary(value){if(secondaryInput)secondaryInput.arm(value);else showSecondaryArmed(false);}
function resetSecondary(){secondaryInput?.reset();showSecondaryArmed(false);}
// Pending asynchronous requests are distinct from the owner of an open
// modal. A queued DOM close event has no session identity of its own.
let displayRequest=null,displayLease=null,fullscreenRequest=null,giveLease=null,hostRequestEpoch=0;
function hostRequest(){return {game,input:secondaryInput,epoch:hostRequestEpoch};}
function currentHost(request){return request.game===game&&request.input===secondaryInput;}
function invalidateHostRequests(){hostRequestEpoch++;displayRequest=fullscreenRequest=null;}
function releaseDisplayLease(){
 const lease=displayLease;displayLease=null;
 if(lease&&currentHost(lease))lease.game?.SetHostSettingsOpen?.(false);
}
function closeGiveDialog(){
 const lease=giveLease;
 try{if(giveDialog.open)giveDialog.close();}
 finally{
  if(!giveDialog.open&&lease&&giveLease===lease){
   giveLease=null;
   const panel=$('shell-transfer');$('transfer-home').appendChild(panel);panel.open=lease.wasOpen;
   if(currentHost(lease))lease.game?.SetHostSettingsOpen?.(false);
  }
 }
}
function openGiveDialog(){
 if(!game||busy||pageExiting||pageSuspended||retirement.blocked||displayDialog.open||fishDialog.open||giveDialog.open||displayRequest||fullscreenRequest||observationFlight||game.IsObserving?.())return;
 if(saveBlocked()){message('Saved game writes are blocked');return;}
 const request={...hostRequest(),wasOpen:$('shell-transfer').open};
 try{
  // Refresh from the same coordinated storage used by the setup form.
  const source=loadProfile(game.profile.name,appStorage);
  if(!source.finishedGame&&source.tank===1)throw Error('Complete the first tank before transferring shells.');
  refreshProfiles(source.name);
  $('transfer-status').textContent='';
  giveLease=request;resetSecondary();request.game.SetHostSettingsOpen(true);
  if(giveLease!==request||!currentHost(request)||request.epoch!==hostRequestEpoch||pageExiting||pageSuspended){if(giveLease===request)closeGiveDialog();return;}
  const panel=$('shell-transfer');$('give-panel').appendChild(panel);panel.open=true;
  giveDialog.showModal();$('transfer-to').focus();
 }catch(error){
  try{closeGiveDialog();}catch(cleanup){console.warn('Transfer dialog cleanup:',cleanup);}
  blockStorageWrites(error);message(ui.text(error?.message??String(error)));
 }
}
$('give-close').addEventListener('click',closeGiveDialog);
giveDialog.addEventListener('cancel',e=>{e.preventDefault();closeGiveDialog();});
giveDialog.addEventListener('close',()=>{if(!giveDialog.open)closeGiveDialog();});
function openDisplaySettings(){
 if(pageExiting||pageSuspended||busy||observationFlight||game?.IsObserving?.()||fishDialog.open||displayDialog.open||giveDialog.open||displayRequest)return;
 const request=hostRequest();displayRequest=request;fullscreenRequest=null;
 // Dialog outside a fullscreen subtree must not be hidden behind it.
 const show=()=>{
  if(displayRequest!==request)return;
  displayRequest=null;
  if(pageExiting||pageSuspended||busy||!currentHost(request)||game?.IsObserving?.()||displayDialog.open||fishDialog.open||giveDialog.open)return;
  let value;try{value=request.game?.GetSettings?.()??(profiles.selected?loadProfile(profiles.selected,appStorage).settings:undefined)??defaultClassicSettings();}
  catch(e){message(ui.t('Save failed: {0}',e.message??String(e)));return;}
  // Native close may already have happened while its event is pending.
  // Retire that lease before publishing another pause.
  try{
   releaseDisplayLease();
   if(!currentHost(request)||request.epoch!==hostRequestEpoch||pageExiting||pageSuspended)return;
   displayLease=request;
   resetSecondary();request.game?.SetHostSettingsOpen?.(true);
   if(displayLease!==request||!currentHost(request)||request.epoch!==hostRequestEpoch||pageExiting||pageSuspended){
    if(displayLease===request)releaseDisplayLease();return;
   }
   syncDisplayControls();syncPlayerSettingsControls(value);
   $('display-language').value=ui.locale;syncTouchControls();$('display-status').textContent='';displayDialog.showModal();
  }catch(error){
   // showModal or the host pause may throw after changing game state.
   try{closeDisplaySettings();}catch(cleanup){console.warn('Display dialog cleanup:',cleanup);}
   blockStorageWrites(error);message('Display settings unavailable: '+(error?.message??String(error)));
  }
 };
 if(document.fullscreenElement===gameShell&&document.exitFullscreen){
  try{void Promise.resolve(document.exitFullscreen()).then(show,show);}catch{show();}
 }else show();
}
function closeDisplaySettings(){
 displayRequest=null;
 try{if(displayDialog.open)displayDialog.close();}
 finally{if(!displayDialog.open)releaseDisplayLease();}
}
$('display-close').addEventListener('click',closeDisplaySettings);
displayDialog.addEventListener('cancel',e=>{e.preventDefault();closeDisplaySettings();});
displayDialog.addEventListener('close',()=>{
 // A close event for a previous opening can arrive after reopening.
 if(!displayDialog.open)releaseDisplayLease();
});
$('display-settings-button').addEventListener('click',openDisplaySettings);
$('display-filter').addEventListener('change',()=>applyDisplay({filter:$('display-filter').value}));
$('display-sharpness').addEventListener('input',()=>applyDisplay({strength:Number($('display-sharpness').value)/100},false));
$('display-sharpness').addEventListener('change',()=>applyDisplay({strength:Number($('display-sharpness').value)/100}));
$('page-background').addEventListener('change',()=>applyDisplay({background:$('page-background').checked}));
$('page-motion').addEventListener('change',()=>applyDisplay({backgroundMotion:$('page-motion').checked}));
for(const [id,field] of [['settings-music','musicVolume'],['settings-sfx','sfxVolume']]){
 $(id).addEventListener('input',()=>{$(id+'-value').textContent=$(id).value+'%';if(field==='musicVolume'&&music)music.volume=Number($(id).value)/100;if(field==='sfxVolume'&&sounds)sounds.volume=Number($(id).value)/100;});
 $(id).addEventListener('change',()=>setPlayerSettings({[field]:Number($(id).value)/100}));
}
$('settings-cursor').addEventListener('change',()=>setPlayerSettings({customCursors:$('settings-cursor').checked}));
$('settings-pause').addEventListener('change',()=>setPlayerSettings({pauseOnBlur:$('settings-pause').checked}));
$('display-language').addEventListener('change',()=>{
 if(busy||saveBlocked())return;try{rememberLanguage($('display-language').value);closeDisplaySettings();}
 catch(e){$('display-language').value=ui.locale;$('display-status').textContent=ui.t('Language preference could not be saved: {0}',e.message??String(e));}
});
$('fullscreen-button').addEventListener('click',()=>toggleFullscreen());
$('touch-action').addEventListener('click',()=>armSecondary(!secondaryArmed));
$('back-setup').addEventListener('click',()=>{if(busy){cancelLoading();return;}try{flushSession();dispose(false);}catch(e){message(ui.t('Save failed: {0}',e.message??String(e)));}});
globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').addEventListener?.('change',e=>{touchMode=e.matches;syncTouchControls();updateCursor();});
syncDisplayControls();syncTouchControls();
const dataStatus=$('data-status'),preview=$('save-preview'),apply=$('apply-save'),cancel=$('cancel-save');
const playerName=()=>game?.profile.name??(name.value.trim()||'Player');
const profileMessage=s=>{profileStatus.textContent=ui.text(s);};
const dataMessage=s=>{dataStatus.textContent=ui.text(s);};
const recoveryStatus=s=>{$('recovery-export-status').textContent=ui.text(s);};
let nativeExportKind=null,nativeRecoveryId=null,nativeExportSerial=0,nativeExportChannel=null;
function nativeExport(filename,text,kind){
 if(nativeExportKind)throw Error('Finish the previous file export first.');
 const bridge=window.WinFishNative,extended=kind==='recovery'&&typeof bridge?.saveRecoveryData==='function';
 const correlatedBackup=kind!=='recovery'&&typeof bridge?.saveBackupRequest==='function';
 const limit=extended?16*1024*1024:1024*1024;
 if(text.length>limit||new TextEncoder().encode(text).byteLength>limit)
  throw Error(extended?'Recovery diagnostic exceeds export limit':'This native export exceeds 1 MiB. No data was changed.');
 nativeExportKind=kind;
 nativeExportChannel=extended?'recovery':correlatedBackup?'backup':'legacy';
 nativeRecoveryId=extended||correlatedBackup?(globalThis.crypto?.randomUUID?.()??`${Date.now()}-${++nativeExportSerial}-${Math.random().toString(36).slice(2)}`):null;
 const prompt=kind==='recovery'?recoveryStatus:kind==='session-diagnostic'?sessionDiagnosticStatus:dataMessage;
 prompt(kind==='recovery'?'Choose where to save the recovery file.':kind==='session-diagnostic'?'Choose where to save the session diagnostic.':'Choose where to save the backup.');
 try{
  if(extended)bridge.saveRecoveryData(nativeRecoveryId,filename,text);
  else if(correlatedBackup)bridge.saveBackupRequest(nativeRecoveryId,filename,text);
  else bridge.saveBackup(filename,text);
 }catch(error){nativeExportKind=null;nativeRecoveryId=null;nativeExportChannel=null;throw error;}
}
function sessionDiagnosticStatus(text){$('session-diagnostic-status').textContent=ui.t(text);}
$('export-session-diagnostic').addEventListener('click',()=>{
 if(pageExiting||!(retirement.blocked||retirement.lastErrors.length))return;
 try{
  if(nativeExportKind)throw Error('Finish the previous file export first.');
  const {failures,total,omitted,...status}=retirement.diagnosticSnapshot();
  const raw=JSON.stringify({format:'winfish-web-session-diagnostic',version:1,projectVersion:PROJECT_VERSION,
   status:{...status,bootPending:busy,previewPending:pageAquarium.pending,gameActive:!!game},
   total,omitted,failures},null,2);
  const filename='winfish-session-diagnostic-save.json';
  if(typeof window.WinFishNative?.saveBackupRequest==='function'||typeof window.WinFishNative?.saveBackup==='function'){
   nativeExport(filename,raw,'session-diagnostic');return;
  }
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  try{const a=document.createElement('a');a.href=url;a.download=filename;a.click();}
  finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  sessionDiagnosticStatus('Session diagnostic exported. It contains no save data.');
 }catch(error){sessionDiagnosticStatus('Session diagnostic export failed.');console.warn('Session diagnostic export:',error);}
});
function captureReport(){return captureRecoveryReport(rawStorage,{writerState:saves.state,transient:transientStorage});}
function inspectSavedData(){
 if(busy||pageExiting)return;
 try{
  const report=captureReport(),invalid=report.entries.filter(e=>['invalid-profile','noncanonical-key','invalid-records','invalid-selection','invalid-journal'].includes(e.diagnosis)).length;
  const unreadable=report.entries.filter(e=>e.status==='read-error').length;
  const list=$('recovery-diagnostic-list');
  list.replaceChildren();
  for(const entry of report.entries){
   if(entry.status==='missing'&&entry.key!== 'winfish-web:save-recovery:v1')continue;
   const li=document.createElement('li');
   // Never inject raw names/JSON as HTML. Show keys and status only.
   li.textContent=entry.key+' — '+ui.t('Recovery status: '+entry.diagnosis);
   list.appendChild(li);
  }
  const result=$('recovery-diagnostic-summary');
  result.textContent=ui.t('Inspected {0} keys; {1} invalid, {2} unreadable.',report.entries.length,invalid,unreadable)
   +' '+ui.t('Recovery status: '+report.consistency)+' · '+ui.t('Recovery status: '+report.journal.status);
  $('recovery-diagnostic-details').hidden=false;
  recoveryStatus('Inspection only. No saved data was changed.');
 }catch(error){recoveryStatus(ui.t('Recovery inspection failed: {0}',String(error?.message??error)));}
}
function exportRecoveryData(kind){
 if(busy||pageExiting)return;
 try{
  const report=kind==='journal'?captureRecoveryJournal(rawStorage):captureReport();
  const {filename,text}=recoveryExport(report);
  if(typeof window.WinFishNative?.saveRecoveryData==='function'||typeof window.WinFishNative?.saveBackup==='function'){
   nativeExport(filename,text,'recovery');return;
  }
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  try{const a=document.createElement('a');a.href=url;a.download=filename;a.click();}
  finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  recoveryStatus('Recovery file prepared. No saved data was changed.');
 }catch(error){recoveryStatus(ui.t('Recovery export failed: {0}',String(error?.message??error)));}
}
$('inspect-saves').addEventListener('click',inspectSavedData);
$('export-recovery-journal').addEventListener('click',()=>exportRecoveryData('journal'));
$('export-recovery-report').addEventListener('click',()=>exportRecoveryData('report'));


function refreshProfiles(preferred=profiles.selected??playerName()){
 const entries=profiles.entries();profileList.replaceChildren();
 const blank=document.createElement('option');blank.value='';blank.textContent=ui.t(entries.length?'Choose saved player':'No saved players');profileList.appendChild(blank);
 for(const entry of entries){
  const o=document.createElement('option');o.value=entry.name;o.textContent=entry.profile?ui.t('{0} — Tank {1}-{2} ({3} shells)',entry.name,entry.profile.tank,entry.profile.level,entry.profile.shells)+(entry.profile.liveRuns?ui.t(' • saved run'):''):ui.t('{0} — unreadable save',entry.name);
  profileList.appendChild(o);
 }
 profileList.value=entries.some(e=>e.name===preferred)?preferred:'';
 $('profile-rename').disabled=$('profile-delete').disabled=!profileList.value||busy||saveBlocked();
 $('profile-create').disabled=profileList.disabled=busy||saveBlocked();
 const source=game?.profile.name??profiles.selected;
 $('transfer-source').textContent=source?ui.t('Transfer from: {0}',source):ui.t('Choose a player');
 const target=$('transfer-to'),old=target.value;target.replaceChildren();
 const opt=document.createElement('option');opt.value='';opt.textContent=ui.t('Choose a player');target.appendChild(opt);
 for(const entry of entries)if(entry.name!==source&&entry.profile){const o=document.createElement('option');o.value=entry.name;o.textContent=entry.name;target.appendChild(o);}
 target.value=entries.some(e=>e.name===old&&e.name!==source&&e.profile)?old:'';
 $('transfer-confirm').disabled=saveBlocked()||busy||!entries.some(e=>e.name===source&&e.profile&&(e.profile.finishedGame||e.profile.tank!==1));

}
$('transfer-confirm').addEventListener('click',()=>{
 if(busy||pageExiting||pageSuspended||retirement.blocked||saveBlocked()||giveDialog.open&&(!giveLease||!currentHost(giveLease)||giveLease.epoch!==hostRequestEpoch))return;
 const from=game?.profile.name??profiles.selected,to=$('transfer-to').value,raw=$('transfer-amount').value;
 const owner=hostRequest(),lease=giveLease;
 const result=$('transfer-status');
 try{
  if(!from||!to)throw Error('Choose a player');
  if(!/^\d+$/.test(raw)||Number(raw)<1||!Number.isSafeInteger(Number(raw)))throw Error('Enter a positive whole number of shells.');
  const amount=Number(raw);
  if(!window.confirm(ui.t('Transfer {0} shells from {1} to {2}?',amount,from,to)))return;
  if(pageExiting||pageSuspended||busy||saveBlocked()||retirement.blocked||!currentHost(owner)||owner.epoch!==hostRequestEpoch||giveLease!==lease||lease&&!giveDialog.open||from!==(game?.profile.name??profiles.selected))return;
  flushSession();
  const transfer=profiles.transferShells(from,to,amount);
  // Dispose without saving the stale active profile, then reload on demand.
  dispose(false);name.value=transfer.source.name;clearPending();refreshProfiles(from);
  result.textContent=ui.t('Transferred {0} shells to {1}.',amount,to);
  message(ui.t('Transfer complete. Load the game again to continue.'));
 }catch(e){blockStorageWrites(e);result.textContent=ui.text(e.message??String(e));}
});
function flushSession(){
 if(!game||retirement.blocked)return;
 if(saveBlocked())throw Error('Saved game writes are blocked');
 if(!game.SaveCurrentCheckpoint())throw Error('Could not save the running game. Export a backup or free storage before switching players.');
}
function switchPlayer(profile){
 dispose(false);name.value=profile.name;setPlayerLanguage(profile);clearPending();refreshProfiles(profile.name);
 message('Player selected. Load the classic game to continue.');
}
profileList.addEventListener('change',()=>{
 if(busy||saveBlocked()||!profileList.value)return;try{flushSession();switchPlayer(profiles.select(profileList.value));profileMessage('Selected '+name.value+'.');}catch(e){blockStorageWrites(e);profileMessage(String(e));if(!saveBlocked())refreshProfiles(playerName());}
});
$('profile-create').addEventListener('click',()=>{
 if(busy||saveBlocked())return;try{flushSession();const p=profiles.create(profileInput.value);switchPlayer(p);profileInput.value='';profileMessage('Created '+p.name+'.');}catch(e){blockStorageWrites(e);profileMessage(String(e));}
});
$('profile-rename').addEventListener('click',()=>{
 if(busy||saveBlocked()||!profileList.value)return;try{flushSession();const p=profiles.rename(profileList.value,profileInput.value);switchPlayer(p);profileInput.value='';profileMessage('Renamed player to '+p.name+'. Shared historical leaderboard names are unchanged.');}catch(e){blockStorageWrites(e);profileMessage(String(e));}
});
$('profile-delete').addEventListener('click',()=>{
 if(busy||saveBlocked()||!profileList.value)return;
 const target=profileList.value;if(!window.confirm(ui.t('Delete {0} and all their saved progress? Shared leaderboard entries will remain. Export first if you want a backup.',target)))return;
 try{
  if(game&&game.profile.name!==target)flushSession();
  const next=profiles.delete(target);
  if(game?.profile.name===target)dispose(false);
  name.value=game?.profile.name??next??'Player';clearPending();refreshProfiles(game?.profile.name??next??'');profileMessage('Deleted '+target+'.');
 }catch(e){blockStorageWrites(e);profileMessage(String(e));}
});
function recoverSavedGames(action){
 if(!saves.canRecover||busy||retirement.pending||game||pageExiting)return;
 const prompt=action==='restore'?'Restore the exact saved data from before the interrupted operation?':'Keep the current data only if the entire transaction is complete?';
 if(!window.confirm(ui.t(prompt)))return;
 try{
  saves.recover(action);$('recovery-diagnostic-details').hidden=true;storageFault=false;$('storage-fault').textContent='';clearPending();
  const selected=profiles.selected;name.value=selected??(profiles.names()[0]??'Player');
  if(selected)setPlayerLanguage(loadProfile(selected,appStorage));
  refreshProfiles(name.value);syncPlayerSettingsControls();saveCoordinationChanged();
  dataMessage('Save recovery completed. Review your players before loading a game.');
 }catch(error){blockStorageWrites(error);$('storage-fault').textContent=ui.text(String(error));syncSaveCoordination();}
}
$('recovery-restore').addEventListener('click',()=>recoverSavedGames('restore'));
$('recovery-keep').addEventListener('click',()=>recoverSavedGames('keep'));
$('save-now').addEventListener('click',()=>{if(busy||saveBlocked()||retirement.blocked)return;try{if(!game)throw Error('Load a player first.');flushSession();refreshProfiles(playerName());dataMessage('Checkpoint saved locally.');}catch(e){dataMessage('Save failed: '+e.message);}});
try{
 const selected=profiles.selected;
 if(selected){name.value=selected;try{setPlayerLanguage(loadProfile(selected,appStorage));}catch{translatePage(preferred);}}
 else translatePage(preferred);
 refreshProfiles();
}catch(e){profileMessage('Player list unavailable: '+e.message);}
function clearPending(){saveReadVersion++;pendingSave=null;preview.textContent='';apply.disabled=cancel.disabled=true;$('import-save').value='';}
$('export-save').addEventListener('click',()=>{if(busy||pageExiting)return;try{
 if(nativeExportKind)throw Error('Finish the previous file export first.');
 if(!saveBlocked())flushSession();if(saveBlocked()&&!profiles.names().includes(playerName()))throw Error('Player not found: '+playerName());const b=exportBackup(playerName(),appStorage),raw=JSON.stringify(b),filename='winfish-'+b.profile.name.replace(/[\\/:*?"<>|]/g,'_')+'-save.json';
 if(typeof window.WinFishNative?.saveBackupRequest==='function'||typeof window.WinFishNative?.saveBackup==='function'){nativeExport(filename,raw,'backup');return;}
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 dataMessage('Saved checkpoint exported, including unfinished runs.');
}catch(e){dataMessage('Export failed: '+e.message);}});
function finishNativeExport(status,id=null){
 if(pageExiting||!nativeExportKind||nativeRecoveryId!==id||!['saved','cancelled','failed'].includes(status))return;
 const kind=nativeExportKind;nativeExportKind=null;nativeRecoveryId=null;nativeExportChannel=null;
 if(kind==='recovery')recoveryStatus(status==='saved'?'Recovery file exported.':status==='cancelled'?'Recovery export cancelled.':'Recovery export failed. The destination file may be incomplete.');
 else if(kind==='backup')dataMessage(status==='saved'?'Saved checkpoint exported, including unfinished runs.':status==='cancelled'?'Backup export cancelled.':'Backup export failed. The destination file may be incomplete.');
 else if(kind==='session-diagnostic')sessionDiagnosticStatus(status==='saved'?'Session diagnostic exported. It contains no save data.':status==='cancelled'?'Session diagnostic export cancelled.':'Session diagnostic export failed.');
}
window.addEventListener('winfish-recovery-result',event=>{
 const result=event.detail;
 if(typeof result?.id==='string'&&nativeExportChannel==='recovery')finishNativeExport(result.status,result.id);
});
window.addEventListener('winfish-export-result',event=>{
 const result=event.detail;
 if(typeof result?.id==='string'&&nativeExportChannel==='backup')finishNativeExport(result.status,result.id);
});
window.addEventListener('winfish-backup-saved',()=>finishNativeExport('saved'));
window.addEventListener('winfish-backup-cancelled',()=>finishNativeExport('cancelled'));
window.addEventListener('winfish-backup-failed',()=>finishNativeExport('failed'));
function backupImportAllowed(){return !pageExiting&&!pageSuspended&&!busy&&!saveBlocked()&&!retirement.pending;}
$('import-save').addEventListener('change',async e=>{
 const file=e.target.files[0];clearPending();const request=saveReadVersion,owner=clientSession;
 if(!file||!backupImportAllowed())return;
 const current=()=>request===saveReadVersion&&owner===clientSession&&backupImportAllowed();
 try{
 if(file.size>1024*1024)throw Error('Backup exceeds 1 MiB');
 const raw=await file.text();if(!current())return;
 const prepared=prepareBackupImport(raw,appStorage),b=prepared.backup;pendingSave=prepared;
 const lines=`Player: ${b.profile.name}\nAdventure: ${b.profile.tank}-${b.profile.level}\nShells: ${b.profile.shells}\nUnlocked pets: ${b.profile.unlockedPets.length}\nChallenge tanks: ${b.profile.challengeCleared?.filter(Boolean).length??0}\nStories: ${b.profile.stories?.length??0}\nVirtual fish: ${b.profile.virtualTank?.fish.length??0}\nHidden fish: ${b.profile.virtualTank?.fish.filter(f=>f.hidden).length??0}\nVirtual encounters won: ${b.profile.virtualTank?.combat?.wins??0}\nSaved runs: ${Object.keys(b.profile.liveRuns??{}).map(k=>ui.t(k)).join(', ')||ui.t('None')}\nAudio settings: ${b.profile.settings?ui.t('{0}% music / {1}% SFX',Math.round(b.profile.settings.musicVolume*100),Math.round(b.profile.settings.sfxVolume*100)):ui.t('defaults')}\nImport replaces this profile and the local leaderboards. Any running game will stop.`;
 const target=prepared.targetStatus==='new'?ui.t('Destination: new player'):
  prepared.targetStatus==='unreadable'?ui.t('Destination: unreadable player. Export raw diagnostics before replacing it.'):
  ui.t('Destination: existing Tank {0}-{1}, {2} shells',prepared.existing.tank,prepared.existing.level,prepared.existing.shells);
 preview.textContent=lines.split('\n').map(line=>ui.text(line)).join('\n')+'\n'+target+'\n'+ui.t('Changed save and leaderboard keys: {0}',prepared.changedKeys.length);
 apply.disabled=saveBlocked();cancel.disabled=false;dataMessage('Backup validated. Confirm to import.');
}catch(e){if(current())dataMessage('Import rejected: '+e.message);}});
cancel.addEventListener('click',()=>{clearPending();dataMessage('Import cancelled. No saved data changed.');});
apply.addEventListener('click',()=>{if(!pendingSave||!backupImportAllowed())return;try{
 const prepared=pendingSave,owner=clientSession;
 const current=()=>pendingSave===prepared&&clientSession===owner&&backupImportAllowed();
 assertBackupImportPreview(prepared,appStorage);
 if(!window.confirm(ui.t('Replace the previewed player data and included leaderboards? Export the current backup first if you need it.')))return;
 if(!current())return;
 // Save even a same-name running game before replacing it. If that
 // checkpoint changes the previewed destination, require a fresh preview
 // rather than silently importing over progress the player did not see.
 assertBackupImportPreview(prepared,appStorage);
 if(game)flushSession();
 if(!current())return;
 const b=importBackup(prepared.text,appStorage,prepared);
 dispose(false);name.value=b.profile.name;setPlayerLanguage(b.profile);try{profiles.select(b.profile.name);}catch(e){blockStorageWrites(e);profileMessage('Imported player; selection preference could not be stored: '+e.message);}clearPending();refreshProfiles(b.profile.name);dataMessage('Imported. Load the classic game to continue from the saved checkpoint.');message('Checkpoint imported. Load classic game.');
}catch(e){
 if(e instanceof BackupPreviewChangedError)clearPending();
 blockStorageWrites(e);dataMessage('Import failed: '+ui.text(e.message));
}});
$('story-file').addEventListener('change',async e=>{
 const file=e.target.files[0],request=++storyReadVersion;if(!file||pageExiting||pageSuspended||busy)return;
 const current=()=>request===storyReadVersion&&!pageExiting&&!pageSuspended&&!busy;
 try{
  if(file.size>128*1024)throw Error('Story file exceeds 128 KiB');
  const text=await file.text();if(!current())return;
  const stories=parseStoryText(text),locale=resolveLocale(JSON.parse(text).language);
  storyText=stories;storyTextLocale=locale;dataMessage('33 original stories loaded for the next game session.');
 }catch(e){if(current())dataMessage('Story text rejected: '+e.message);}
});
$('fish-bios-file').addEventListener('change',async e=>{
 const file=e.target.files[0],request=++bioReadVersion,owner=game;if(!file||pageExiting||pageSuspended||busy)return;
 const current=()=>request===bioReadVersion&&owner===game&&!pageExiting&&!pageSuspended&&!busy;
 try{
  if(file.size>262144)throw Error('Biography file exceeds 256 KiB');
  const text=await file.text();if(!current())return;
  const catalog=parseFishBiographyCatalog(text);
  fishBios=catalog;owner?.SetFishBiographyCatalog(catalog);dataMessage('375 original hometowns and 331 interests loaded. Reopen the fish screen to view.');
 }catch(e){if(current())dataMessage('Fish biography import rejected: '+e.message);}
});
// Observation owns only fullscreen it requested, not an existing
// user fullscreen. Keep a retired native operation fenced until it
// settles: a late successful entry must not escape into a newer view.
let observationView=null,observationFlight=null;
function releaseObservationFullscreen(view){
 if(!view?.ownsFullscreen||document.fullscreenElement!==gameShell||!document.exitFullscreen||observationFlight)return;
 const flight={view,kind:'exit'};observationFlight=flight;
 const settle=()=>{if(observationFlight===flight)observationFlight=null;};
 const failure=error=>{settle();console.warn('Observation fullscreen exit:',error);};
 try{void Promise.resolve(document.exitFullscreen()).then(settle,failure);}catch(error){failure(error);}
}
function retireObservationView(){
 const view=observationView;observationView=null;
 // A pending entry is cleaned up by its own settlement. Do not issue
 // an overlapping exit while the browser is still processing entry.
 if(view&&!observationFlight)releaseObservationFullscreen(view);
}
function observationCurrent(view){
 return observationView===view&&currentHost(view)&&view.game.IsObserving()&&!pageExiting&&!pageSuspended;
}
const observationTools=$('observation-tools'),observationStart=$('observe-start'),observationStop=$('observe-stop'),gameElement=$('game');
function screenChanged(screen){
 invalidateHostRequests();closeGiveDialog();closeDisplaySettings();finishFishName(null);resetSecondary();
 const active=screen==='virtual-tank',observing=screen==='virtual-observe';
 observationTools.hidden=!(active||observing);observationStart.disabled=!active;observationStop.disabled=!observing;
 if(!observing)retireObservationView();
 $('game-settings').disabled=!game||observing||screen==='disposed';
 if(screen==='title')message('Loading classic assets…');
}
observationStart.addEventListener('click',()=>{
 if(pageExiting||pageSuspended||busy||displayDialog.open||fishDialog.open||giveDialog.open||displayRequest||fullscreenRequest||observationFlight||!game||game.IsObserving?.())return;
 const owner=game;
 const options={rotateBackdrops:$('observe-rotate').checked,periodicDim:$('observe-dim').checked,showShells:$('observe-shells').checked,sound:$('observe-sound').checked};
 if(!owner.BeginObservation(options)){message('Return to the aquarium and close any dialog before observing.');return;}
 if(game!==owner||!owner.IsObserving()||pageExiting||pageSuspended)return;
 const view={...hostRequest(),ownsFullscreen:false,entered:document.fullscreenElement===gameShell};
 observationView=view;
 if(view.entered)return;
 if(!gameShell.requestFullscreen){message('Fullscreen unavailable. Observation is active in the page.');return;}
 view.ownsFullscreen=true;
 const flight={view,kind:'enter'};observationFlight=flight;
 const settle=(failed=false)=>{
  if(observationFlight!==flight)return;
  observationFlight=null;
  if(!observationCurrent(view)){
   releaseObservationFullscreen(view);return;
  }
  view.entered=document.fullscreenElement===gameShell;
  if(failed){
   if(!view.entered)view.ownsFullscreen=false;
   message('Fullscreen unavailable. Observation is active in the page; click the tank or Exit observation to return.');
  }
 };
 try{
  const pending=gameShell.requestFullscreen();
  // Some hosts publish the actual DOM state before the Promise settles.
  if(observationView===view&&document.fullscreenElement===gameShell)view.entered=true;
  void Promise.resolve(pending).then(()=>settle(),()=>settle(true));
 }catch{settle(true);}
});
observationStop.addEventListener('click',()=>game?.EndObservation());
document.addEventListener('fullscreenchange',()=>{
 const view=observationView;
 if(!view||!observationCurrent(view))return;
 if(document.fullscreenElement===gameShell)view.entered=true;
 else if(view.entered){
  // Only a view which actually entered (or inherited) fullscreen can
  // end because that state was lost. Ignore unrelated/denied entries.
  view.entered=false;view.game.EndObservation();
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&game?.IsObserving()){e.preventDefault();game.EndObservation();return;}
 if(e.key==='Escape'&&expanded&&!displayDialog.open&&!fishDialog.open&&!giveDialog.open){e.preventDefault();setExpanded(false);return;}
 if(game&&!busy&&!fishDialog.open&&!displayDialog.open&&!giveDialog.open&&fullscreenShortcut(e)){e.preventDefault();toggleFullscreen();return;}
 const target=e.target,tag=target?.tagName;
 if(!game||busy||pageExiting||pageSuspended||fishDialog.open||displayDialog.open||giveDialog.open||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||target?.isContentEditable||['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(tag))return;
 if(game.HandleKey?.(e.key))e.preventDefault();
});
let nameRequest=null;
const fishDialog=$('fish-name-dialog'),fishInput=$('fish-name-input');
function requestFishName(initial,complete){
 if(nameRequest||pageExiting||pageSuspended||displayDialog.open||giveDialog.open){complete(null);return;}
 const request={...hostRequest(),complete};nameRequest=request;
 try{
  resetSecondary();fishInput.value=initial;$('fish-name-error').textContent='';
  fishDialog.showModal();fishInput.focus();fishInput.select();
 }catch(error){
  if(nameRequest===request)finishFishName(null);
  message('Fish name dialog unavailable: '+(error?.message??String(error)));
 }
}
function finishFishName(value){
 const request=nameRequest;nameRequest=null;
 try{if(fishDialog.open)fishDialog.close();}
 finally{if(request&&currentHost(request)&&!pageExiting)request.complete(value);}
}
$('fish-name-form').addEventListener('submit',e=>{
 e.preventDefault();const value=cleanDisplayName(fishInput.value);
 if(value)finishFishName(value);else $('fish-name-error').textContent=ui.t('Name must contain 1–15 visible characters.');
});
$('fish-name-cancel').addEventListener('click',()=>finishFishName(null));
fishDialog.addEventListener('cancel',e=>{e.preventDefault();finishFishName(null);});
fishDialog.addEventListener('close',()=>{if(!fishDialog.open)finishFishName(null);});

function message(s){status.textContent=ui.text(s);}
function audioMessage(s){audioStatus.textContent=ui.text(s);}
function applySettings(value){
 settings=value;syncPlayerSettingsControls(value);updateCursor();if(sounds)sounds.volume=value.sfxVolume;if(music)music.volume=value.musicVolume;
}
function unlockAudio(){audioSession?.Unlock();}
$('enable-audio').addEventListener('click',()=>{unlockAudio();audioMessage('Audio enabled when permitted by the browser.');});
$('game-settings').addEventListener('click',()=>{resetSecondary();game?.OpenSettings();});
function updateFocus(){dragging=false;resetSecondary();game?.SetBackgrounded(pageSuspended||nativeBackgrounded||isBackgrounded(document));pageAquarium.setSuspended(pageSuspended||nativeBackgrounded||!!document.hidden);updateCursor();}
window.addEventListener('winfish-native-background',()=>{nativeBackgrounded=true;updateFocus();});
window.addEventListener('winfish-native-foreground',()=>{nativeBackgrounded=false;updateFocus();});
window.__winfishHandleBack=()=>{
 if(busy){cancelLoading();return true;}
 if(fishDialog.open){finishFishName(null);return true;}
 if(giveDialog.open){closeGiveDialog();return true;}
 if(displayDialog.open){closeDisplaySettings();return true;}
 if(game?.IsObserving()){game.EndObservation();return true;}
 if(!observationFlight&&document.fullscreenElement===gameShell){void document.exitFullscreen?.();return true;}
 if(expanded){setExpanded(false);return true;}
 if(game){try{flushSession();dispose(false);}catch(e){message(ui.t('Save failed: {0}',e.message??String(e)));}return true;}
 return false;
};
function openProject(){
 if(typeof window.WinFishNative?.openProject==='function')window.WinFishNative.openProject();
 else window.open(PROJECT_URL,'_blank','noopener,noreferrer');
}
for(const link of document.querySelectorAll?.('a[data-project-link]')??[])link.addEventListener('click',e=>{e.preventDefault();openProject();});
const GAME_STORE_URL='https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/';
$('purchase-game').addEventListener('click',e=>{
 e.preventDefault();
 if(typeof window.WinFishNative?.openGameStore==='function')window.WinFishNative.openGameStore();
 else window.open(GAME_STORE_URL,'_blank','noopener,noreferrer');
});

document.addEventListener('visibilitychange',updateFocus);
window.addEventListener('blur',updateFocus);window.addEventListener('focus',updateFocus);
function updateCursor(){
 if(!renderer?.canvas)return;if(touchMode){renderer.canvas.style.cursor='none';return;}const w=game?.mWidgetManager.mOverWidget,over=w instanceof ButtonWidget&&w.mDoFinger;
 const custom=settings?.customCursors!==false,kind=cursorKind(custom,over,dragging);
 renderer.canvas.style.cursor=custom?(cursors[kind]??(over?'pointer':'default')):kind;
}


function setExpanded(value){expanded=value;gameShell.classList?.toggle('expanded',value);}
function toggleFullscreen(){
 if(!game||busy||pageExiting||pageSuspended||observationFlight||displayDialog.open||fishDialog.open||giveDialog.open||displayRequest)return false;
 // Some hosts update fullscreenElement before settling the promise.
 // Once the requested DOM state is reached, a fresh toggle is valid.
 if(fullscreenRequest){
  if(currentHost(fullscreenRequest)&&(document.fullscreenElement===gameShell)===!fullscreenRequest.exiting)fullscreenRequest=null;
  else if(!currentHost(fullscreenRequest))fullscreenRequest=null;
  else return false;
 }
 if(expanded){setExpanded(false);return true;}
 const request=hostRequest();fullscreenRequest=request;
 const settle=()=>{if(fullscreenRequest===request)fullscreenRequest=null;};
 const failure=error=>{
  if(fullscreenRequest!==request)return;
  settle();
  if(!currentHost(request)||pageExiting||pageSuspended||displayDialog.open||fishDialog.open)return;
  if(request.exiting)message('Fullscreen: '+(error?.message??String(error)));
  else{setExpanded(true);message('Fullscreen unavailable. Using expanded view.');}
 };
 request.exiting=document.fullscreenElement===gameShell;
 try{
  const operation=request.exiting?document.exitFullscreen:gameShell.requestFullscreen;
  if(!operation){failure(Error('Fullscreen unavailable'));return true;}
  void Promise.resolve(operation.call(request.exiting?document:gameShell)).then(settle,failure);
 }catch(error){failure(error);}
 return true;
}
window.__winfishToggleFullscreen=()=>!fishDialog.open&&!displayDialog.open&&toggleFullscreen();

function bindClassicInput(boundCanvas,boundGame){
 const controller=new AbortController();
 let closed=false;
 const current=()=>!closed&&!controller.signal.aborted&&game===boundGame&&renderer?.canvas===boundCanvas&&!pageExiting&&!retirement.blocked;
 const allowed=()=>current()&&!busy&&!pageSuspended&&!nativeBackgrounded&&!isBackgrounded(document)&&!displayDialog.open&&!fishDialog.open&&!giveDialog.open&&!boundGame.IsObserving?.();
 const auxiliary=new SecondaryInput(boundCanvas,{
  canStart:allowed,beforeAction:()=>{boundGame.CancelInput();dragging=false;updateCursor();},
  onAction:(x,y)=>{if(allowed())boundGame.RightClick(x,y);},
  onArmed:value=>{if(secondaryInput===auxiliary)showSecondaryArmed(value);}
 });
 const listen=(type,fn,options={})=>boundCanvas.addEventListener(type,e=>{if(current())fn(e);},{...options,signal:controller.signal});
 hostInput=()=>{
  if(closed)return;closed=true;
  // Invalidate before either external operation; an abort exception
  // must not suppress the auxiliary owner's independent cleanup.
  const errors=[];
  try{controller.abort();}catch(error){errors.push(error);}
  try{auxiliary.dispose();}catch(error){errors.push(error);}
  if(errors.length)throw new AggregateError(errors,'Host input release failed');
 };
 secondaryInput=auxiliary;showSecondaryArmed(false);
 boundGame.BindInput(boundCanvas);
 listen('pointerdown',e=>{
  if(auxiliary.owner!==null){auxiliary.down(e);return;}
  const touched=isTouchPointer(e);
  if(touched!==touchMode){touchMode=touched;syncTouchControls();updateCursor();}
  if(auxiliary.down(e)){if(current())unlockAudio();return;}
 },{capture:true});
 for(const event of ['pointermove','pointerup','pointercancel','lostpointercapture','pointerleave'])
  listen(event,e=>auxiliary.event(e),{capture:true});
 listen('pointerdown',unlockAudio,{capture:true});
 listen('contextmenu',e=>{
  e.preventDefault();if(!allowed()||touchMode||boundGame.mWidgetManager.mNativeCapture)return;
  const pos=logicalPoint(boundCanvas,e.clientX,e.clientY);if(pos)boundGame.RightClick(...pos);
 });
 listen('pointermove',e=>{if(e.pointerType==='mouse'&&touchMode){touchMode=false;syncTouchControls();}updateCursor();});
 listen('pointerdown',()=>{dragging=true;updateCursor();});
 for(const event of ['pointerup','pointercancel','lostpointercapture','pointerleave'])listen(event,()=>{dragging=false;updateCursor();});
 boundGame.SetBackgrounded(pageSuspended||nativeBackgrounded||isBackgrounded(document));
}

function armBootSlowTimer(attempt){
 const token={};attempt.timerToken=token;attempt.slow=false;
 globalThis.clearTimeout?.(attempt.timer);
 attempt.timer=setTimeout(()=>{
  if(bootAttempt===attempt&&attempt.timerToken===token){attempt.slow=true;syncSessionStatus();}
 },10000);
}
function beginBootAttempt(session){
 const attempt={session,controller:new AbortController(),slow:false,timer:null,timerToken:null};
 bootAttempt=attempt;armBootSlowTimer(attempt);
 syncSessionStatus();return attempt;
}
function finishBootAttempt(attempt){
 if(!attempt||bootAttempt!==attempt)return;
 bootAttempt=null;attempt.timerToken=null;
 globalThis.clearTimeout?.(attempt.timer);
 syncSessionStatus();
}
function cancelLoading(){
 const attempt=bootAttempt;
 if(!attempt||attempt.controller.signal.aborted||pageExiting)return false;
 // Do not checkpoint a partially initialized game. Profile creation and
 // prior committed saves remain untouched; cancelling is not rollback.
 message('Loading cancelled.');
 try{dispose(false);}catch(error){console.warn('Cancel startup:',error);}
 finally{syncSessionStatus();syncFolderControls();}
 return true;
}
$('cancel-load').addEventListener('click',cancelLoading);
function dispose(flush=true){
 // Saving is a preflight, not a late callback of an already retired game.
 if(flush)flushSession();
 if(bootAttempt?.session===clientSession){
  bootAttempt.controller.abort();armBootSlowTimer(bootAttempt);
 }
 clientSession=null;invalidateHostRequests();invalidateAssetReads();clearPending();nameRequest=null;displayLease=null;
 const old={game,renderer,resources,presenter,glyphCache,audio:audioSession,input:hostInput};
 const hasSession=!!(game||renderer||resources||audioSession||presenter||glyphCache||hostInput);
 // Unpublish synchronously; old callbacks cannot resolve the next session.
 game=resources=audioSession=sounds=music=renderer=fishSongs=glyphCache=presenter=hostInput=undefined;secondaryInput=null;
 const detachUI=()=>{
  const errors=[],attempt=fn=>{try{fn();}catch(error){errors.push(error);}};
  attempt(retireObservationView);
  attempt(closeGiveDialog);attempt(closeDisplaySettings);attempt(()=>setExpanded(false));attempt(()=>showSetup(true));
  gameShell.hidden=true;document.body?.classList.remove('playing');$('game').hidden=true;dragging=false;
  cursors={};attempt(()=>showSecondaryArmed(false));attempt(()=>{if(fishDialog.open)fishDialog.close();});
  attempt(()=>screenChanged('disposed'));attempt(()=>$('game').replaceChildren());
  if(!observationFlight&&document.fullscreenElement===gameShell&&document.exitFullscreen)attempt(()=>{void document.exitFullscreen().catch(()=>{});});
  attempt(syncFolderControls);
  if(errors.length)throw new AggregateError(errors,'Session UI detach failed');
 };
 if(!hasSession){
  try{detachUI();}catch(error){retirement.recordFailure('detach-ui',error);throw error;}
  return retirement.whenIdle();
 }
 return retirement.retire(old,detachUI);
}



function preparePageAquarium(source){
 if(previewGeneration===folderGeneration)return;previewGeneration=folderGeneration;
 if(source.getFile('properties/resources.xml'))void pageAquarium.load(source);else pageAquarium.dispose();
}
function previewSelection(){
 try{
  const choice=folderChoice??{files:folder.files,label:folderLabel(folder.files)};
  if(!choice.files.length){pageAquarium.dispose();return;}
  preparePageAquarium(new DirectoryAssetSource(choice.files,choice.paths));
 }catch(e){console.warn('Page aquarium:',e);pageAquarium.dispose();}
}
function cancelAssetRequest(){
 const request=assetRequest;assetRequest=null;request?.controller.abort();
}
function invalidateAssetReads(){cancelAssetRequest();storyReadVersion++;bioReadVersion++;}
function assetSelectionAllowed(){return !pageExiting&&!pageSuspended&&!busy;}
function beginAssetRequest(){
 cancelAssetRequest();const request={controller:new AbortController()};assetRequest=request;
 try{syncFolderControls();}catch(error){cancelAssetRequest();throw error;}
 return request;
}
function currentAssetRequest(request){return assetRequest===request&&!request.controller.signal.aborted&&assetSelectionAllowed();}
function finishAssetRequest(request){if(assetRequest===request){assetRequest=null;syncFolderControls();}}
function publishAssetChoice(choice,zip){
 folderGeneration++;folderChoice=choice;folder.value='';if(!zip)zipInput.value='';
 previewSelection();
}
function syncFolderControls(){
 const locked=!assetSelectionAllowed();
 boot.disabled=locked||saveBlocked()||!!assetRequest||retirement.pending||retirement.blocked||pageAquarium.pending||pageAquarium.blocked||!folderAvailable();
 pickFolder.disabled=zipInput.disabled=locked;reuseFolder.disabled=locked;showFolderStatus();
}
pickFolder.hidden=typeof window.showDirectoryPicker!=='function';
reuseFolder.hidden=typeof window.showDirectoryPicker!=='function';
if(window.WinFishNative){folder.hidden=true;$('folder-label').hidden=true;pickFolder.hidden=true;reuseFolder.hidden=true;}
folder.addEventListener('change',()=>{
 if(!assetSelectionAllowed())return;
 cancelAssetRequest();folderGeneration++;folderChoice=null;zipInput.value='';syncFolderControls();previewSelection();
});
zipInput.addEventListener('change',async()=>{
 if(!assetSelectionAllowed())return;
 const file=zipInput.files[0];if(!file){cancelAssetRequest();syncFolderControls();return;}
 const request=beginAssetRequest();
 try{
  message('Reading local game ZIP…');
  const choice=await readGameZip(file,request.controller.signal);
  if(!currentAssetRequest(request))return;
  publishAssetChoice(choice,true);message('Game ZIP ready.');
 }catch(e){if(currentAssetRequest(request)){message(ui.t('Game ZIP rejected: {0}',ui.text(e.message??String(e))));zipInput.value='';}}
 finally{finishAssetRequest(request);}
});
async function chooseDirectory(reuse){
 if(!assetSelectionAllowed())return;
 const request=beginAssetRequest();
 try{
  if(reuse)setFolderMemoryNotice('Folder memory was not verified. Choose the folder again if needed.');
  const handle=reuse?await storedDirectory(request.controller.signal):await window.showDirectoryPicker({mode:'read',id:'winfish-data'});
  if(!currentAssetRequest(request))return;
  if(!handle){
   if(reuse)setFolderMemoryNotice('No remembered folder is available. Choose the game directory again.');
   message('Choose the game directory again.');return;
  }
  if(reuse)setFolderMemoryNotice('Remembered folder found: {0}. Access must be checked again.',handle.name);
  const choice=await readAuthorizedDirectory(handle,request.controller.signal);
  if(!currentAssetRequest(request))return;
  publishAssetChoice(choice,false);
  if(reuse)setFolderMemoryNotice('Remembered folder opened: {0}. Access was checked for this selection.',choice.label);
 }catch(e){if(currentAssetRequest(request)&&e?.name!=='AbortError'){
  if(reuse)setFolderMemoryNotice('Could not read remembered folder or obtain access. Choose the folder again.');
  message(ui.t('Folder selection failed: {0}',e.message??String(e)));
 }}
 finally{finishAssetRequest(request);}
}
pickFolder.addEventListener('click',()=>chooseDirectory(false));reuseFolder.addEventListener('click',()=>chooseDirectory(true));
syncFolderControls();

boot.addEventListener('click',async()=>{
 if(pageExiting||pageSuspended||saveBlocked()||busy||assetRequest||retirement.pending||retirement.blocked||pageAquarium.pending||pageAquarium.blocked||!folderAvailable())return;
 busy=true;clearPending();boot.disabled=folder.disabled=name.disabled=language.disabled=zipInput.disabled=true;
 let session=null,attempt=null;
 try{
  // Validate the selected resource root before saving/replacing a live
  // game or creating a new profile. A wrong folder is recoverable.
  const choice=folderChoice??{files:folder.files,label:folderLabel(folder.files),handle:null};
  const rendererParams=new URLSearchParams(location.search);
  const nativeReference=['native-pixels','native-software'].includes(rendererParams.get('renderer'));
  const decodePolicy=nativeReference&&rendererParams.get('decode')==='native'?'native-straight':'browser';
  const source=new DirectoryAssetSource(choice.files,choice.paths,decodePolicy);
  if(!source.getFile('properties/resources.xml'))throw new Error('Select the game root containing properties/resources.xml.');
  refreshProfiles(playerName());
  try{flushSession();}catch(e){message('Could not switch game: '+e.message);return;}
  if(game||renderer||audioSession||resources){
   dispose(false);message('Previous session is closing. Load the classic game again.');return;
  }
  dispose(false);session={};clientSession=session;attempt=beginBootAttempt(session);
  requireSession(session);
  const selected=profiles.ensure(playerName());name.value=selected.name;setPlayerLanguage(selected);if(selected.settings?.language!==ui.locale){selected.settings={...(selected.settings??defaultClassicSettings()),language:ui.locale};saveProfile(selected,appStorage);}refreshProfiles(selected.name);message('Initializing renderer…');
  requireSession(session);preparePageAquarium(source);requireSession(session);
  if(pageAquarium.pending){await pageAquarium.whenIdle();requireSession(session);}
  // Construct/resume audio inside the initial trusted click, before renderer awaits.
  const audioError=ownedCallback(session,e=>{console.warn('Audio playback:',e);audioMessage('Audio blocked or unavailable. Press Enable audio to retry.');});
  // Prefer native module decoding only when the host has a working
  // shared AudioContext. Constructor failures fall back to HTMLAudio.
  const native=CLASSIC_MUSIC_NAMES.every(n=>!!source.getFile(openmptMusicCue(n).file));
  const audio=new ClassicAudioSession(source,{nativeMusic:native,runtime:globalThis.__WINFISH_PORTABLE_AUDIO__,
   onError:audioError,onDiagnostic:e=>console.warn('Audio context:',e),
   onReleaseFailure:(phase,error)=>liveReleaseFailure(session,'runtime-audio-'+phase,error)});
  if(!currentSession(session)){
   try{await audio.Dispose();}catch(error){retirement.recordFailure('late-audio-session',error);}
   for(const error of audio.closeErrors??[])retirement.recordFailure('late-audio-session',error);
   requireSession(session);
  }
  audioSession=audio;sounds=audio.sounds;music=audio.music;
  // Only the failed-constructor path waits here. Do not abandon an
  // orphan context close or use a fallback whose rollback is uncertain.
  if(audio.initialization){await audio.initialization;requireSession(session);}
  unlockAudio();
  const signal=attempt.controller.signal;
  if(music instanceof OpenmptMusicPlayer){
   // Prepare only joins PopLib's page-owned shared runtime. Dispose
   // prevents the retired player from adopting it; context teardown
   // remains owned by SessionRetirement.
   try{await waitBootDependency(music.Prepare(),signal);requireSession(session);audioMessage('Original MO3 music ready.');}
   catch(e){requireSession(session);console.warn('MO3 decoder:',e);music=audio.fallbackMusic();audioMessage('Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');}
  }else{
   const available=CLASSIC_MUSIC_NAMES.filter(n=>music.has(classicMusicCue(n))).length;
   audioMessage(available===CLASSIC_MUSIC_NAMES.length?'Local MO3-derived music cues found.':'Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');
  }
  const library=await waitBootDependency(loadFishSongs(source,ownedCallback(session,e=>console.warn('Fish song:',e)),signal),signal);
  requireSession(session);fishSongs=library;
  const sampling=rendererParams.get('sampling')==='native'?'native-accelerated':'legacy';
  const textureProfile=rendererParams.get('texture-profile');
  // Keep every newly allocated renderer local until ownership is checked.
  let candidate;
  if(rendererParams.get('renderer')==='native-software')candidate=new NativeSoftwareReferenceRenderer(640,480,rendererParams.get('software-format')??'xrgb8888',{nativeResourceLifecycle:rendererParams.get('software-resources')==='raw-ddimage',nativeIndexedResources:rendererParams.get('software-resources')==='indexed-ddimage'});
  else if(rendererParams.get('renderer')==='native-pixels')candidate=new NativePixelReferenceRenderer(640,480,
    textureProfile==='native64-palette'?native64PaletteTextureCaps:textureProfile==='native64'?native64TextureCaps:undefined,
    textureProfile==='native64-palette');
  else if(globalThis.__WINFISH_PORTABLE_AUDIO__||rendererParams.get('renderer')==='canvas')candidate=new CanvasReferenceRenderer(640,480,sampling);
  else try{
   const pixi=await waitBootDependency(loadPixiModule(),signal);requireSession(session);
   candidate=await PixiRenderer.create(pixi,640,480,{backgroundColor:0,sampling});
  }catch(e){
   // Record uncertain cleanup even if the allocating boot was retired.
   if(e instanceof PixiInitializationCleanupError){retirement.recordFailure('renderer-init-cleanup',e);throw e;}
   requireSession(session);console.warn('Pixi renderer:',e);candidate=new CanvasReferenceRenderer(640,480,sampling);if(currentSession(session))audioMessage('PixiJS unavailable. Using Canvas2D rendering.');
  }
  // A late allocation was not part of the captured retired session.
  // This boot owns its cleanup, and the busy gate remains held until it settles.
  if(!currentSession(session)){try{await (candidate.destroyAsync??candidate.destroy)?.call(candidate);}catch(error){retirement.recordFailure('late-renderer',error);}requireSession(session);}
  renderer=candidate;renderer.onReleaseFailure=e=>liveReleaseFailure(session,'runtime-renderer',e);
  gameShell.hidden=false;$('game').hidden=false;$('game').appendChild(renderer.canvas);
  document.body?.classList.add('playing');
  const boundRenderer=renderer;
  const effect=new FramePresenter(boundRenderer.canvas,gameElement,ownedCallback(session,e=>{console.warn('Display filter:',e);applyDisplay({filter:'smooth'});message('Display filter unavailable. Using smooth scaling.');}));
  presenter=effect;effect.onReleaseFailure=e=>liveReleaseFailure(session,'runtime-presenter',e);effect.set(display);
  const draw=boundRenderer.render.bind(boundRenderer);
  const managedSharedImages=rendererParams.get('renderer')==='native-software'&&rendererParams.get('shared-images')==='native';
  const imageLoader=createBrowserImageLoader(source,boundRenderer);
  imageLoader.onReleaseFailure=e=>liveReleaseFailure(session,'runtime-images',e);
  boundRenderer.render=commands=>{draw(commands);if(currentSession(session)&&presenter===effect){if(boundRenderer.presentationAvailable!==false)effect.draw();else effect.showSource();}if(managedSharedImages)imageLoader.cleanRetiredFontAtlases();};
  resources=new ResourceManager(imageLoader,spec=>audio.sounds.LoadSound(spec),nativeReference&&rendererParams.get('font')==='native',managedSharedImages);
  {
   const family=ui.locale==='zh-TW'?'"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif':'"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
   const cache=new BrowserGlyphCache(boundRenderer,family);glyphCache=cache;
   cache.onReleaseFailure=e=>liveReleaseFailure(session,'runtime-glyphs',e);
   resources.SetFontDecorator((id,font)=>new UnicodeFallbackFont(font,cache,id.includes('OUTLINE')));
  }
  if(!touchMode){
   let loadedCursors;
   try{loadedCursors=await waitBootDependency(originalCursors(source,ImageLoader,Image,signal),signal);}catch(e){if(currentSession(session))console.warn('Original cursors:',e);}
   requireSession(session);if(loadedCursors)cursors=loadedCursors;
  }
  requireSession(session);
  game=new ClassicGame(renderer,resources,{storage:{
   getItem:key=>appStorage.getItem(key),
   setItem(key,value){
    // Fence writes from the rest of a faulting callback and stale game
    // objects. Terminal pagehide may still checkpoint a healthy owner.
    if(clientSession!==session||retirement.blocked||saveBlocked())throw Error('Game save owner retired or blocked');
    appStorage.setItem(key,value);
   }
  },
    playerName:selected.name,persistRuns:true,language:ui.locale,storyText,storyTextLocale,fishBios,fishSongs,
    requestFishName:ownedCallback(session,requestFishName),requestShellTransfer:ownedCallback(session,openGiveDialog),openProject:ownedCallback(session,openProject),cursorAvailable:()=>currentSession(session)&&!touchMode,
    playSample:ownedCallback(session,(id,opts)=>audio.sounds.PlaySample(id,opts)),stopSampleGroup:group=>audio.sounds.StopGroup(group),stopSamples:()=>audio.sounds.StopAll(),
    onMusic:ownedCallback(session,cue=>audio.music.Play(cue?(audio.music instanceof OpenmptMusicPlayer?openmptMusicCue(cue):classicMusicCue(cue)):null)),onMusicPause:ownedCallback(session,paused=>audio.music.SetPaused(paused)),onAudioPause:ownedCallback(session,paused=>audio.sounds.SetPaused(paused)),onSettings:ownedCallback(session,applySettings),toggleFullscreen:ownedCallback(session,toggleFullscreen),onStatus:ownedCallback(session,message),
    onScreen:ownedCallback(session,screenChanged)
  });
  game.mWidgetManager.onFontReleaseFailure=e=>liveReleaseFailure(session,'runtime-widget-fonts',e);
  bindClassicInput(renderer.canvas,game);
  const starting=game;await starting.Boot(()=>{requireSession(session);starting.Start();});requireSession(session);updateCursor();
  // A successful boot, not a selection or failed load, changes the memory.
  try{appStorage.setItem(FOLDER_LABEL_KEY,choice.label||'Game data');folderLabelNotice='';}
  catch(e){folderLabelNotice='Could not save the last-loaded folder name.';console.warn('Folder name:',e);}
  setFolderMemoryNotice('Folder memory was not verified. Choose the folder again if needed.');
  // Folder label records the successful title boot, not the authority
  // of the optional IDB permission. A memory transaction must settle
  // even when cancellation arrives after it has started.
  try{
   await rememberDirectory(choice.handle,signal);
   if(currentSession(session)){
    if(choice.handle)setFolderMemoryNotice('Folder handle remembered: {0}. Access is checked again when reused.',choice.handle.name);
    else setFolderMemoryNotice('No folder handle was remembered for this load.');
   }
  }catch(e){if(currentSession(session)){
   setFolderMemoryNotice('Could not update remembered folder. A previously remembered folder may differ from the last-loaded folder.');
   console.warn('Folder permission memory:',e);
  }}
  requireSession(session);showSetup(false);
 }catch(e){
  if(e instanceof RendererInitializationCleanupError)retirement.recordFailure('renderer-init-cleanup',e);
  if(e instanceof InputInitializationCleanupError)retirement.recordFailure('input-init-cleanup',e);
  // Retirement already owns published adapters. A late failure from
  // that session must not report or dispose a different current session.
  if(e instanceof StorageRollbackError&&session&&clientSession!==session)blockStorageWrites(e);
  if(!session||clientSession===session){
   if(!pageExiting)message('Startup failed: '+(e?.message??String(e)));
   blockStorageWrites(e);
   if(session&&clientSession===session)try{dispose(false);}catch(err){console.error(err);}
  }
 }
 finally{busy=false;finishBootAttempt(attempt);if(!pageExiting){folder.disabled=name.disabled=zipInput.disabled=false;language.disabled=saveBlocked();syncSaveCoordination();syncFolderControls();try{refreshProfiles(playerName());}catch(e){blockStorageWrites(e);profileMessage(String(e));}}}
});
window.addEventListener('pagehide',e=>{
 if(e.persisted){
  pageSuspended=true;invalidateHostRequests();
  // A failing checkpoint must not prevent the remaining suspension
  // boundaries. Do not treat a failed write as a successful save.
  const attempt=(phase,fn)=>{try{fn();}catch(error){console.warn('Page suspension ('+phase+'):',error);blockStorageWrites(error);}};
  attempt('input',resetSecondary);attempt('transfer dialog',closeGiveDialog);
  attempt('observation',retireObservationView);
  attempt('asset requests',()=>{invalidateAssetReads();clearPending();syncFolderControls();});
  if(!busy&&!saveBlocked()&&!retirement.blocked)attempt('checkpoint',()=>game?.SaveCurrentCheckpoint());
  attempt('game',()=>game?.SetBackgrounded(true));
  attempt('aquarium',()=>pageAquarium.setSuspended(true));return;
 }
 if(pageExiting)return;pageExiting=true;boot.disabled=true;invalidateAssetReads();
 void pageAquarium.dispose();
 if(!busy&&!saveBlocked()&&!retirement.blocked)try{game?.SaveCurrentCheckpoint();}catch(error){console.warn('Exit checkpoint:',error);}
 // The same retirement path handles an active game and partial startup.
 // A late renderer allocation will be caught by the session guard in the boot path.
 try{dispose(false);}catch(error){console.warn('Game shutdown:',error);}finally{saves.stop();}
});
window.addEventListener('pageshow',()=>{if(pageExiting)return;pageSuspended=false;updateFocus();syncFolderControls();});
window.addEventListener('storage',event=>saves.storageChanged(event));
saveCoordinationChanged();saves.start();
