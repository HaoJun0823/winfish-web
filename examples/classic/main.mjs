import {normalizeDisplay,readDisplay,writeDisplay,FramePresenter,isTouchPointer,fullscreenShortcut,logicalPoint} from './display.mjs';
import {PageAquarium} from './page-aquarium.mjs';
import {readGameZip} from './zip-assets.mjs';
import {FOLDER_LABEL_KEY,folderLabel,isBackgrounded,readAuthorizedDirectory,storedDirectory,rememberDirectory,cursorKind,originalCursors} from './local-assets.mjs';
import {PixiRenderer,CanvasReferenceRenderer,NativePixelReferenceRenderer,NativeSoftwareReferenceRenderer,native64TextureCaps,native64PaletteTextureCaps,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,BrowserSoundManager,WebAudioSoundManager,BrowserMusicPlayer,OpenmptMusicPlayer,ButtonWidget,BrowserGlyphCache,UnicodeFallbackFont,ImageLoader,Image} from 'poplib-web';
import {ClassicGame,exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,loadFishSongs,CLASSIC_MUSIC_NAMES,classicMusicCue,openmptMusicCue,defaultClassicSettings,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,loadProfile,saveProfile,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let renderer,game,resources,sounds,music,settings,fishSongs,glyphCache,presenter,cursors={},dragging=false,folderChoice=null,folderGeneration=0,previewGeneration=-1,touchMode=false,nativeBackgrounded=false,expanded=false,secondaryArmed=false,secondaryPointer=null,busy=false,pendingSave=null,storyText,storyTextLocale="en",fishBios,saveReadVersion=0,bioReadVersion=0;
// Some file:// browsers disable persistent storage. Keep the same save API
// for the session and explicitly tell the player to export before closing.
let transientStorage=false;
const appStorage=(()=>{
 try{
  const store=window.localStorage,key='winfish-web:storage-probe',previous=store.getItem(key);
  store.setItem(key,'1');if(previous===null)store.removeItem(key);else store.setItem(key,previous);
  return store;
 }catch{
  transientStorage=true;const data=new Map();
  return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(String(k),String(v)),removeItem:k=>data.delete(k)};
 }
})();
const profiles=new ProfileManager(appStorage),profileList=$('profile-list'),profileInput=$('profile-new-name'),profileStatus=$('profile-status');
const audioStatus=$('audio-status'),setup=$('setup'),folderStatus=$('folder-status'),reuseFolder=$('reuse-folder'),pickFolder=$('pick-folder'),zipInput=$('zip-file');
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
let display=readDisplay(appStorage,{reducedMotion});
const pageAquarium=new PageAquarium($('page-aquarium'),e=>console.warn('Page aquarium:',e));
pageAquarium.set(display);
const gameShell=$('game-shell'),displayDialog=$('display-dialog');
touchMode=globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches??false;

$('project-version').textContent='v'+PROJECT_VERSION;
function folderAvailable(){return !!(folderChoice?.files.length||folder.files.length);}
function showFolderStatus(){
 const last=appStorage.getItem(FOLDER_LABEL_KEY);
 folderStatus.textContent=folderChoice?ui.t('Game folder ready: {0}',folderChoice.label):folder.files.length?ui.t('Game folder ready: {0}',folderLabel(folder.files)):last?ui.t('Last loaded folder: {0}',last):ui.t('Select the folder containing properties/resources.xml.');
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
 showFolderStatus();
 for(const node of document.querySelectorAll?.('[data-i18n]')??[])node.textContent=ui.t(node.dataset.i18n);
 for(const attr of ['placeholder','aria-label'])for(const node of document.querySelectorAll?.(`[data-i18n-${attr}]`)??[])node.setAttribute(attr,ui.t(node.getAttribute('data-i18n-'+attr)));
}
function setPlayerLanguage(profile){
 translatePage(resolveLocale(profile?.settings?.language,preferred));
}
function rememberLanguage(locale){
 if(!validLocale(locale))return;
 const active=game?.profile.name??profiles.selected;
 flushSession();
 if(active){const p=loadProfile(active,appStorage);p.settings={...(p.settings??defaultClassicSettings()),language:locale};saveProfile(p,appStorage);}
 try{appStorage.setItem(LANGUAGE_KEY,locale);}catch(e){console.warn('Language preference:',e);}preferred=locale;dispose(false);translatePage(locale);refreshProfiles(active??'');
 message(ui.t('Language changed. Load the game again to continue in the selected language.'));
}
language.addEventListener('change',()=>{
 if(busy){language.value=ui.locale;return;}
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
 const disabled=!game&&!profiles.selected;
 for(const id of ['settings-music','settings-sfx','settings-cursor','settings-pause'])$(id).disabled=disabled;
}
function setPlayerSettings(patch){
 try{
  if(game)game.ApplySettings(patch);
  else if(profiles.selected){const p=loadProfile(profiles.selected,appStorage);p.settings={...(p.settings??defaultClassicSettings()),...patch};saveProfile(p,appStorage);applySettings(p.settings);}
 }catch(e){$('display-status').textContent=ui.t('Save failed: {0}',e.message??String(e));}
}
function syncTouchControls(){
 $('touch-action').hidden=!touchMode;$('touch-hint').hidden=!touchMode;$('cursor-setting-row').hidden=touchMode;
 if(!touchMode)armSecondary(false);
}
function armSecondary(value){
 secondaryArmed=value;$('touch-action').setAttribute?.('aria-pressed',String(value));
 $('touch-action').textContent=ui.t(value?'Tap a pet to use ability':'Pet ability');
}
function openDisplaySettings(){
 if(busy||game?.IsObserving?.()||fishDialog.open)return;
 if(displayDialog.open)return;
 // Dialog outside a fullscreen subtree must not be hidden behind it.
 const show=()=>{
  if(displayDialog.open)return;
  let value;try{value=game?.GetSettings?.()??(profiles.selected?loadProfile(profiles.selected,appStorage).settings:undefined)??defaultClassicSettings();}
  catch(e){message(ui.t('Save failed: {0}',e.message??String(e)));return;}
  game?.SetHostSettingsOpen?.(true);syncDisplayControls();syncPlayerSettingsControls(value);
  $('display-language').value=ui.locale;syncTouchControls();$('display-status').textContent='';displayDialog.showModal();
 };
 if(document.fullscreenElement===gameShell&&document.exitFullscreen){void document.exitFullscreen().then(show,show);}
 else show();
}
function closeDisplaySettings(){
 if(displayDialog.open)displayDialog.close();game?.SetHostSettingsOpen?.(false);
}
$('display-close').addEventListener('click',closeDisplaySettings);
displayDialog.addEventListener('cancel',e=>{e.preventDefault();closeDisplaySettings();});
displayDialog.addEventListener('close',()=>game?.SetHostSettingsOpen?.(false));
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
 if(busy)return;try{rememberLanguage($('display-language').value);closeDisplaySettings();}
 catch(e){$('display-language').value=ui.locale;$('display-status').textContent=ui.t('Language preference could not be saved: {0}',e.message??String(e));}
});
$('fullscreen-button').addEventListener('click',()=>toggleFullscreen());
$('touch-action').addEventListener('click',()=>armSecondary(!secondaryArmed));
$('back-setup').addEventListener('click',()=>{if(busy)return;try{flushSession();dispose(false);}catch(e){message(ui.t('Save failed: {0}',e.message??String(e)));}});
globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').addEventListener?.('change',e=>{touchMode=e.matches;syncTouchControls();updateCursor();});
syncDisplayControls();syncTouchControls();
const dataStatus=$('data-status'),preview=$('save-preview'),apply=$('apply-save'),cancel=$('cancel-save');
const playerName=()=>game?.profile.name??(name.value.trim()||'Player');
const profileMessage=s=>{profileStatus.textContent=ui.text(s);};
const dataMessage=s=>{dataStatus.textContent=ui.text(s);};

function refreshProfiles(preferred=profiles.selected??playerName()){
 const entries=profiles.entries();profileList.replaceChildren();
 const blank=document.createElement('option');blank.value='';blank.textContent=ui.t(entries.length?'Choose saved player':'No saved players');profileList.appendChild(blank);
 for(const entry of entries){
  const o=document.createElement('option');o.value=entry.name;o.textContent=entry.profile?ui.t('{0} — Tank {1}-{2} ({3} shells)',entry.name,entry.profile.tank,entry.profile.level,entry.profile.shells)+(entry.profile.liveRuns?ui.t(' • saved run'):''):ui.t('{0} — unreadable save',entry.name);
  profileList.appendChild(o);
 }
 profileList.value=entries.some(e=>e.name===preferred)?preferred:'';
 $('profile-rename').disabled=$('profile-delete').disabled=!profileList.value||busy;
 $('profile-create').disabled=profileList.disabled=busy;
 const source=game?.profile.name??profiles.selected;
 $('transfer-source').textContent=source?ui.t('Transfer from: {0}',source):ui.t('Choose a player');
 const target=$('transfer-to'),old=target.value;target.replaceChildren();
 const opt=document.createElement('option');opt.value='';opt.textContent=ui.t('Choose a player');target.appendChild(opt);
 for(const entry of entries)if(entry.name!==source&&entry.profile){const o=document.createElement('option');o.value=entry.name;o.textContent=entry.name;target.appendChild(o);}
 target.value=entries.some(e=>e.name===old&&e.name!==source&&e.profile)?old:'';
 $('transfer-confirm').disabled=busy||!entries.some(e=>e.name===source&&e.profile&&(e.profile.finishedGame||e.profile.tank!==1));

}
$('transfer-confirm').addEventListener('click',()=>{
 if(busy)return;
 const from=game?.profile.name??profiles.selected,to=$('transfer-to').value,raw=$('transfer-amount').value;
 const result=$('transfer-status');
 try{
  if(!from||!to)throw Error('Choose a player');
  if(!/^\d+$/.test(raw)||Number(raw)<1||!Number.isSafeInteger(Number(raw)))throw Error('Enter a positive whole number of shells.');
  const amount=Number(raw);
  if(!window.confirm(ui.t('Transfer {0} shells from {1} to {2}?',amount,from,to)))return;
  flushSession();
  const transfer=profiles.transferShells(from,to,amount);
  // Dispose without saving the stale active profile, then reload on demand.
  dispose(false);name.value=transfer.source.name;clearPending();refreshProfiles(from);
  result.textContent=ui.t('Transferred {0} shells to {1}.',amount,to);
  message(ui.t('Transfer complete. Load the game again to continue.'));
 }catch(e){result.textContent=ui.text(e.message??String(e));}
});
function flushSession(){
 if(!game)return;
 if(!game.SaveCurrentCheckpoint())throw Error('Could not save the running game. Export a backup or free storage before switching players.');
}
function switchPlayer(profile){
 dispose(false);name.value=profile.name;setPlayerLanguage(profile);clearPending();refreshProfiles(profile.name);
 message('Player selected. Load the classic game to continue.');
}
profileList.addEventListener('change',()=>{
 if(busy||!profileList.value)return;try{flushSession();switchPlayer(profiles.select(profileList.value));profileMessage('Selected '+name.value+'.');}catch(e){profileMessage(String(e));refreshProfiles(playerName());}
});
$('profile-create').addEventListener('click',()=>{
 if(busy)return;try{flushSession();const p=profiles.create(profileInput.value);switchPlayer(p);profileInput.value='';profileMessage('Created '+p.name+'.');}catch(e){profileMessage(String(e));}
});
$('profile-rename').addEventListener('click',()=>{
 if(busy||!profileList.value)return;try{flushSession();const p=profiles.rename(profileList.value,profileInput.value);switchPlayer(p);profileInput.value='';profileMessage('Renamed player to '+p.name+'. Shared historical leaderboard names are unchanged.');}catch(e){profileMessage(String(e));}
});
$('profile-delete').addEventListener('click',()=>{
 if(busy||!profileList.value)return;
 const target=profileList.value;if(!window.confirm(ui.t('Delete {0} and all their saved progress? Shared leaderboard entries will remain. Export first if you want a backup.',target)))return;
 try{
  if(game&&game.profile.name!==target)flushSession();
  const next=profiles.delete(target);
  if(game?.profile.name===target)dispose(false);
  name.value=game?.profile.name??next??'Player';clearPending();refreshProfiles(game?.profile.name??next??'');profileMessage('Deleted '+target+'.');
 }catch(e){profileMessage(String(e));}
});
$('save-now').addEventListener('click',()=>{if(busy)return;try{if(!game)throw Error('Load a player first.');flushSession();refreshProfiles(playerName());dataMessage('Checkpoint saved locally.');}catch(e){dataMessage('Save failed: '+e.message);}});
try{if(profiles.selected){name.value=profiles.selected;setPlayerLanguage(loadProfile(profiles.selected,appStorage));}else translatePage(preferred);refreshProfiles();}catch(e){profileMessage('Player list unavailable: '+e.message);}
function clearPending(){saveReadVersion++;pendingSave=null;preview.textContent='';apply.disabled=cancel.disabled=true;$('import-save').value='';}
$('export-save').addEventListener('click',()=>{if(busy)return;try{
 flushSession();const b=exportBackup(playerName(),appStorage),raw=JSON.stringify(b),filename='winfish-'+b.profile.name.replace(/[\\/:*?"<>|]/g,'_')+'-save.json';
 if(typeof window.WinFishNative?.saveBackup==='function'){window.WinFishNative.saveBackup(filename,raw);dataMessage('Choose where to save the backup.');return;}
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 dataMessage('Saved checkpoint exported, including unfinished runs.');
}catch(e){dataMessage('Export failed: '+e.message);}});
window.addEventListener('winfish-backup-saved',()=>dataMessage('Saved checkpoint exported, including unfinished runs.'));
window.addEventListener('winfish-backup-cancelled',()=>dataMessage('Backup export cancelled.'));
window.addEventListener('winfish-backup-failed',()=>dataMessage('Backup export failed.'));
$('import-save').addEventListener('change',async e=>{const file=e.target.files[0];clearPending();const request=saveReadVersion;if(!file)return;try{
 if(file.size>1024*1024)throw Error('Backup exceeds 1 MiB');const b=parseBackup(await file.text());if(request!==saveReadVersion)return;pendingSave=JSON.stringify(b);
 const lines=`Player: ${b.profile.name}\nAdventure: ${b.profile.tank}-${b.profile.level}\nShells: ${b.profile.shells}\nUnlocked pets: ${b.profile.unlockedPets.length}\nChallenge tanks: ${b.profile.challengeCleared?.filter(Boolean).length??0}\nStories: ${b.profile.stories?.length??0}\nVirtual fish: ${b.profile.virtualTank?.fish.length??0}\nHidden fish: ${b.profile.virtualTank?.fish.filter(f=>f.hidden).length??0}\nVirtual encounters won: ${b.profile.virtualTank?.combat?.wins??0}\nSaved runs: ${Object.keys(b.profile.liveRuns??{}).map(k=>ui.t(k)).join(', ')||ui.t('None')}\nAudio settings: ${b.profile.settings?ui.t('{0}% music / {1}% SFX',Math.round(b.profile.settings.musicVolume*100),Math.round(b.profile.settings.sfxVolume*100)):ui.t('defaults')}\nImport replaces this profile and the local leaderboards. Any running game will stop.`;
 preview.textContent=lines.split('\n').map(line=>ui.text(line)).join('\n');
 apply.disabled=cancel.disabled=false;dataMessage('Backup validated. Confirm to import.');
}catch(e){if(request===saveReadVersion)dataMessage('Import rejected: '+e.message);}});
cancel.addEventListener('click',()=>{clearPending();dataMessage('Import cancelled. No saved data changed.');});
apply.addEventListener('click',()=>{if(!pendingSave||busy)return;try{
 if(game&&game.profile.name!==parseBackup(pendingSave).profile.name)flushSession();const b=importBackup(pendingSave,appStorage);dispose(false);name.value=b.profile.name;setPlayerLanguage(b.profile);try{profiles.select(b.profile.name);}catch(e){profileMessage('Imported player; selection preference could not be stored: '+e.message);}clearPending();refreshProfiles(b.profile.name);dataMessage('Imported. Load the classic game to continue from the saved checkpoint.');message('Checkpoint imported. Load classic game.');
}catch(e){dataMessage('Import failed: '+e.message);}});
$('story-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{
 if(file.size>128*1024)throw Error('Story file exceeds 128 KiB');const text=await file.text();storyText=parseStoryText(text);storyTextLocale=resolveLocale(JSON.parse(text).language);dataMessage('33 original stories loaded for the next game session.');
}catch(e){dataMessage('Story text rejected: '+e.message);}});

$('fish-bios-file').addEventListener('change',async e=>{
 const file=e.target.files[0],request=++bioReadVersion;if(!file)return;
 try{if(file.size>262144)throw Error('Biography file exceeds 256 KiB');
  const catalog=parseFishBiographyCatalog(await file.text());if(request!==bioReadVersion)return;
  fishBios=catalog;game?.SetFishBiographyCatalog(catalog);dataMessage('375 original hometowns and 331 interests loaded. Reopen the fish screen to view.');
 }catch(e){if(request===bioReadVersion)dataMessage('Fish biography import rejected: '+e.message);}
});
let observationFullscreen=false;
const observationTools=$('observation-tools'),observationStart=$('observe-start'),observationStop=$('observe-stop'),gameElement=$('game');
function screenChanged(screen){
 const active=screen==='virtual-tank',observing=screen==='virtual-observe';
 observationTools.hidden=!(active||observing);observationStart.disabled=!active;observationStop.disabled=!observing;
 if(!observing&&document.fullscreenElement===gameShell&&observationFullscreen&&document.exitFullscreen){observationFullscreen=false;document.exitFullscreen().catch(()=>{});}
 $('game-settings').disabled=!game||observing||screen==='disposed';
 if(screen==='title')message('Loading classic assets…');
}
observationStart.addEventListener('click',()=>{
 const options={rotateBackdrops:$('observe-rotate').checked,periodicDim:$('observe-dim').checked,showShells:$('observe-shells').checked,sound:$('observe-sound').checked};
 if(!game?.BeginObservation(options)){message('Return to the aquarium and close any dialog before observing.');return;}
 if(gameShell.requestFullscreen){
  observationFullscreen=document.fullscreenElement!==gameShell;
  try{Promise.resolve(observationFullscreen?gameShell.requestFullscreen():undefined).catch(()=>message('Fullscreen unavailable. Observation is active in the page; click the tank or Exit observation to return.'));}
  catch(e){message('Fullscreen unavailable. Observation is active in the page.');}
 }else message('Fullscreen unavailable. Observation is active in the page.');
});
observationStop.addEventListener('click',()=>game?.EndObservation());
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){observationFullscreen=false;if(game?.IsObserving())game.EndObservation();}});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&game?.IsObserving()){e.preventDefault();game.EndObservation();return;}
 if(e.key==='Escape'&&expanded&&!displayDialog.open&&!fishDialog.open){e.preventDefault();setExpanded(false);return;}
 if(game&&!busy&&!fishDialog.open&&!displayDialog.open&&fullscreenShortcut(e)){e.preventDefault();toggleFullscreen();}
});
let nameComplete=null;
const fishDialog=$('fish-name-dialog'),fishInput=$('fish-name-input');
function requestFishName(initial,complete){
 if(nameComplete)return;
 nameComplete=complete;fishInput.value=initial;$('fish-name-error').textContent='';
 fishDialog.showModal();fishInput.focus();fishInput.select();
}
function finishFishName(value){
 const done=nameComplete;nameComplete=null;
 if(fishDialog.open)fishDialog.close();
 done?.(value);
}
$('fish-name-form').addEventListener('submit',e=>{
 e.preventDefault();const value=cleanDisplayName(fishInput.value);
 if(value)finishFishName(value);else $('fish-name-error').textContent=ui.t('Name must contain 1–15 visible characters.');
});
$('fish-name-cancel').addEventListener('click',()=>finishFishName(null));
fishDialog.addEventListener('cancel',e=>{e.preventDefault();finishFishName(null);});

function message(s){status.textContent=ui.text(s);}
function audioMessage(s){audioStatus.textContent=ui.text(s);}
function applySettings(value){
 settings=value;syncPlayerSettingsControls(value);updateCursor();if(sounds)sounds.volume=value.sfxVolume;if(music)music.volume=value.musicVolume;
}
function unlockAudio(){void sounds?.Unlock();music?.Unlock();}
$('enable-audio').addEventListener('click',()=>{unlockAudio();audioMessage('Audio enabled when permitted by the browser.');});
$('game-settings').addEventListener('click',()=>game?.OpenSettings());
function updateFocus(){dragging=false;if(secondaryPointer!==null&&renderer?.canvas?.hasPointerCapture?.(secondaryPointer))try{renderer.canvas.releasePointerCapture(secondaryPointer);}catch{}secondaryPointer=null;armSecondary(false);game?.SetBackgrounded(nativeBackgrounded||isBackgrounded(document));pageAquarium.setSuspended(nativeBackgrounded||!!document.hidden);updateCursor();}
window.addEventListener('winfish-native-background',()=>{nativeBackgrounded=true;updateFocus();});
window.addEventListener('winfish-native-foreground',()=>{nativeBackgrounded=false;updateFocus();});
window.__winfishHandleBack=()=>{
 if(fishDialog.open){finishFishName(null);return true;}
 if(displayDialog.open){closeDisplaySettings();return true;}
 if(game?.IsObserving()){game.EndObservation();return true;}
 if(document.fullscreenElement===gameShell){void document.exitFullscreen?.();return true;}
 if(expanded){setExpanded(false);return true;}
 if(busy)return true;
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
 if(!game||busy)return false;
 if(expanded){setExpanded(false);return true;}
 if(document.fullscreenElement===gameShell){void document.exitFullscreen?.().catch(e=>message('Fullscreen: '+e.message));return true;}
 const fallback=()=>{if(game){setExpanded(true);message('Fullscreen unavailable. Using expanded view.');}};
 if(gameShell.requestFullscreen)try{Promise.resolve(gameShell.requestFullscreen()).catch(fallback);}catch{fallback();}
 else fallback();
 return true;
}
window.__winfishToggleFullscreen=()=>!fishDialog.open&&!displayDialog.open&&toggleFullscreen();

function dispose(flush=true){
 closeDisplaySettings();setExpanded(false);showSetup(true);gameShell.hidden=true;document.body?.classList.remove('playing');$('game').hidden=true;dragging=false;secondaryPointer=null;armSecondary(false);cursors={};finishFishName(null);if(game?.IsObserving())game.EndObservation();screenChanged('disposed');
 if(flush)game?.SaveCurrentCheckpoint();
 if(game)game.Stop();
 presenter?.dispose();presenter=undefined;
 if(renderer)renderer.render([]);
 game?.mWidgetManager.ReleaseOwnedFonts();
 resources?.Dispose();glyphCache?.Dispose();sounds?.Dispose();music?.Dispose();
 if(document.fullscreenElement===gameShell&&document.exitFullscreen)void document.exitFullscreen().catch(()=>{});
 if(game)game.Shutdown();else renderer?.destroy();
 game=resources=sounds=music=renderer=fishSongs=glyphCache=undefined;
 $('game').replaceChildren();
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
function syncFolderControls(){boot.disabled=busy||!folderAvailable();pickFolder.disabled=busy;zipInput.disabled=busy;reuseFolder.disabled=busy||!appStorage.getItem(FOLDER_LABEL_KEY);showFolderStatus();}

pickFolder.hidden=typeof window.showDirectoryPicker!=='function';
reuseFolder.hidden=typeof window.showDirectoryPicker!=='function';
if(window.WinFishNative){folder.hidden=true;$('folder-label').hidden=true;pickFolder.hidden=true;reuseFolder.hidden=true;}
folder.addEventListener('change',()=>{folderGeneration++;folderChoice=null;zipInput.value='';syncFolderControls();previewSelection();});
zipInput.addEventListener('change',async()=>{
 if(busy||!zipInput.files[0])return;const generation=++folderGeneration,file=zipInput.files[0];busy=true;syncFolderControls();
 try{
  message('Reading local game ZIP…');const choice=await readGameZip(file);
  if(generation!==folderGeneration)return;
  folderChoice=choice;folder.value='';previewSelection();message('Game ZIP ready.');
 }catch(e){if(generation===folderGeneration){message(ui.t('Game ZIP rejected: {0}',ui.text(e.message??String(e))));zipInput.value='';previewSelection();}}
 finally{busy=false;syncFolderControls();}
});
async function chooseDirectory(reuse){
 if(busy)return;const generation=++folderGeneration;
 try{
  const handle=reuse?await storedDirectory():await window.showDirectoryPicker({mode:'read',id:'winfish-data'});
  if(!handle){message('Choose the game directory again.');return;}
  const choice=await readAuthorizedDirectory(handle);
  if(generation!==folderGeneration||busy)return;
  folderChoice=choice;folder.value='';zipInput.value='';syncFolderControls();previewSelection();
 }catch(e){if(generation===folderGeneration&&e?.name!=='AbortError')message(ui.t('Folder selection failed: {0}',e.message??String(e)));}
}
pickFolder.addEventListener('click',()=>chooseDirectory(false));reuseFolder.addEventListener('click',()=>chooseDirectory(true));
syncFolderControls();

boot.addEventListener('click',async()=>{
 if(busy||!folderAvailable())return;
 busy=true;boot.disabled=folder.disabled=name.disabled=language.disabled=zipInput.disabled=true;
 let replacing=false;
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
  replacing=true;
  dispose(false);const selected=profiles.ensure(playerName());name.value=selected.name;setPlayerLanguage(selected);if(selected.settings?.language!==ui.locale){selected.settings={...(selected.settings??defaultClassicSettings()),language:ui.locale};saveProfile(selected,appStorage);}refreshProfiles(selected.name);message('Initializing renderer…');
  preparePageAquarium(source);
  // Construct/resume audio inside the initial trusted click, before renderer awaits.
  const audioError=e=>{console.warn('Audio playback:',e);audioMessage('Audio blocked or unavailable. Press Enable audio to retry.');};
  const audioContext=typeof AudioContext==='function'?new AudioContext():null;
  try{sounds=audioContext?new WebAudioSoundManager(source,audioError,audioContext):new BrowserSoundManager(source,audioError);}catch(e){sounds=new BrowserSoundManager(source,audioError);}
  // Prefer decoding the player's original MO3 modules in the browser. The WAV
  // path stays as a fallback for installations without the three modules.
  const native=!!audioContext&&CLASSIC_MUSIC_NAMES.every(n=>!!source.getFile(openmptMusicCue(n).file));
  music=native?new OpenmptMusicPlayer(audioContext,source,audioError,globalThis.__WINFISH_PORTABLE_AUDIO__):new BrowserMusicPlayer(source,audioError);
  unlockAudio();
  if(music instanceof OpenmptMusicPlayer){
   try{await music.Prepare();audioMessage('Original MO3 music ready.');}
   catch(e){console.warn('MO3 decoder:',e);music.Dispose();music=new BrowserMusicPlayer(source,audioError);audioMessage('Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');}
  }else{
   const available=CLASSIC_MUSIC_NAMES.filter(n=>music.has(classicMusicCue(n))).length;
   audioMessage(available===CLASSIC_MUSIC_NAMES.length?'Local MO3-derived music cues found.':'Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');
  }
  fishSongs=await loadFishSongs(source,e=>console.warn('Fish song:',e));
  const sampling=rendererParams.get('sampling')==='native'?'native-accelerated':'legacy';
  const textureProfile=rendererParams.get('texture-profile');
  if(rendererParams.get('renderer')==='native-software')renderer=new NativeSoftwareReferenceRenderer(640,480,rendererParams.get('software-format')??'xrgb8888',{nativeResourceLifecycle:rendererParams.get('software-resources')==='raw-ddimage',nativeIndexedResources:rendererParams.get('software-resources')==='indexed-ddimage'});
  else if(rendererParams.get('renderer')==='native-pixels')renderer=new NativePixelReferenceRenderer(640,480,
    textureProfile==='native64-palette'?native64PaletteTextureCaps:textureProfile==='native64'?native64TextureCaps:undefined,
    textureProfile==='native64-palette');
  else if(globalThis.__WINFISH_PORTABLE_AUDIO__||rendererParams.get('renderer')==='canvas')renderer=new CanvasReferenceRenderer(640,480,sampling);
  else try{renderer=await PixiRenderer.create(await import('pixi.js'),640,480,{backgroundColor:0,sampling});}
  catch(e){console.warn('Pixi renderer:',e);renderer=new CanvasReferenceRenderer(640,480,sampling);audioMessage('PixiJS unavailable. Using Canvas2D rendering.');}
  gameShell.hidden=false;$('game').hidden=false;$('game').appendChild(renderer.canvas);
  document.body?.classList.add('playing');
  const effect=new FramePresenter(renderer.canvas,gameElement,e=>{console.warn('Display filter:',e);applyDisplay({filter:'smooth'});message('Display filter unavailable. Using smooth scaling.');});
  presenter=effect;effect.set(display);
  const draw=renderer.render.bind(renderer);
  const managedSharedImages=rendererParams.get('renderer')==='native-software'&&rendererParams.get('shared-images')==='native';
  const imageLoader=createBrowserImageLoader(source,renderer);
  renderer.render=commands=>{draw(commands);if(presenter===effect)effect.draw();if(managedSharedImages)imageLoader.cleanRetiredFontAtlases();};
  resources=new ResourceManager(imageLoader,spec=>sounds.LoadSound(spec),nativeReference&&rendererParams.get('font')==='native',managedSharedImages);
  {
   const family=ui.locale==='zh-TW'?'"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif':'"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
   glyphCache=new BrowserGlyphCache(renderer,family);
   resources.SetFontDecorator((id,font)=>new UnicodeFallbackFont(font,glyphCache,id.includes('OUTLINE')));
  }
  if(!touchMode)try{cursors=await originalCursors(source,ImageLoader,Image);}catch(e){console.warn('Original cursors:',e);}
  game=new ClassicGame(renderer,resources,{storage:appStorage,
    playerName:selected.name,persistRuns:true,language:ui.locale,storyText,storyTextLocale,fishBios,fishSongs,
    requestFishName:requestFishName,openProject,cursorAvailable:()=>!touchMode,
    playSample:(id,opts)=>sounds.PlaySample(id,opts),stopSampleGroup:group=>sounds.StopGroup(group),stopSamples:()=>sounds.StopAll(),
    onMusic:cue=>music.Play(cue?(music instanceof OpenmptMusicPlayer?openmptMusicCue(cue):classicMusicCue(cue)):null),onMusicPause:paused=>music.SetPaused(paused),onAudioPause:paused=>sounds.SetPaused(paused),onSettings:applySettings,toggleFullscreen,onStatus:message,
    onScreen:screenChanged
  });
  game.BindInput(renderer.canvas);
  renderer.canvas.addEventListener('pointerdown',e=>{
    const touched=isTouchPointer(e);if(touched!==touchMode){touchMode=touched;syncTouchControls();updateCursor();}
    if(touched&&secondaryPointer!==null){e.preventDefault();e.stopImmediatePropagation();return;}
    if(!touched||!secondaryArmed)return;
    const pos=logicalPoint(renderer.canvas,e.clientX,e.clientY);
    e.preventDefault();e.stopImmediatePropagation();secondaryPointer=e.pointerId;try{renderer.canvas.setPointerCapture(e.pointerId);}catch{}armSecondary(false);
    if(pos)game?.RightClick(...pos);
  },{capture:true});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.canvas.addEventListener(event,e=>{
    if(secondaryPointer!==e.pointerId)return;secondaryPointer=null;e.preventDefault();e.stopImmediatePropagation();
  },{capture:true});
  renderer.canvas.addEventListener('pointerdown',unlockAudio,{capture:true});
  game.SetBackgrounded(nativeBackgrounded||isBackgrounded(document));
  renderer.canvas.addEventListener('contextmenu',e=>{
    e.preventDefault();if(touchMode||game?.mWidgetManager.mNativeCapture)return;const pos=logicalPoint(renderer.canvas,e.clientX,e.clientY);if(pos)game?.RightClick(...pos);
  });
  renderer.canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&touchMode){touchMode=false;syncTouchControls();}updateCursor();});
  renderer.canvas.addEventListener('pointerdown',()=>{dragging=true;updateCursor();});
  for(const event of ['pointerup','pointercancel','lostpointercapture','pointerleave'])renderer.canvas.addEventListener(event,()=>{dragging=false;updateCursor();});
  await game.Boot(()=>game.Start());updateCursor();
  // A successful boot, not a selection or failed load, changes the memory.
  try{appStorage.setItem(FOLDER_LABEL_KEY,choice.label||'Game data');}catch(e){console.warn('Folder name:',e);}
  try{await rememberDirectory(choice.handle);}catch(e){console.warn('Folder permission memory:',e);}
  showSetup(false);
 }catch(e){message('Startup failed: '+(e?.message??String(e)));if(replacing)try{dispose();}catch(err){console.error(err);}}
 finally{busy=false;folder.disabled=name.disabled=language.disabled=zipInput.disabled=false;syncFolderControls();try{refreshProfiles(playerName());}catch(e){profileMessage(String(e));}}
});
window.addEventListener('pagehide',e=>{if(!busy){if(e.persisted){game?.SaveCurrentCheckpoint();game?.SetBackgrounded(true);}else{dispose();pageAquarium.dispose();}}});
window.addEventListener('pageshow',updateFocus);
