import {FOLDER_LABEL_KEY,folderLabel,isBackgrounded,readAuthorizedDirectory,storedDirectory,rememberDirectory,cursorKind,originalCursors} from './local-assets.mjs';
import {PixiRenderer,CanvasReferenceRenderer,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,BrowserSoundManager,WebAudioSoundManager,BrowserMusicPlayer,OpenmptMusicPlayer,ButtonWidget,BrowserGlyphCache,UnicodeFallbackFont,ImageLoader,Image} from 'poplib-web';
import {ClassicGame,exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,loadFishSongs,CLASSIC_MUSIC_NAMES,classicMusicCue,openmptMusicCue,defaultClassicSettings,ProfileManager,Localizer,browserLocale,resolveLocale,validLocale,loadProfile,saveProfile,cleanDisplayName,PROJECT_VERSION,PROJECT_URL} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let renderer,game,resources,sounds,music,settings,fishSongs,glyphCache,cursors={},dragging=false,folderChoice=null,folderGeneration=0,busy=false,pendingSave=null,storyText,storyTextLocale="en",fishBios,saveReadVersion=0,bioReadVersion=0;
const profiles=new ProfileManager(localStorage),profileList=$('profile-list'),profileInput=$('profile-new-name'),profileStatus=$('profile-status');
const audioStatus=$('audio-status'),setup=$('setup'),folderStatus=$('folder-status'),reuseFolder=$('reuse-folder'),pickFolder=$('pick-folder');
$('project-version').textContent='v'+PROJECT_VERSION;
function folderAvailable(){return !!(folderChoice?.files.length||folder.files.length);}
function showFolderStatus(){
 const last=localStorage.getItem(FOLDER_LABEL_KEY);
 folderStatus.textContent=folderChoice?ui.t('Game folder ready: {0}',folderChoice.label):folder.files.length?ui.t('Game folder ready: {0}',folderLabel(folder.files)):last?ui.t('Last loaded folder: {0}',last):ui.t('Select the folder containing properties/resources.xml.');
}
function showSetup(open=true){setup.hidden=!open;}
$('settings-toggle').addEventListener('click',()=>showSetup(setup.hidden));

const language=$('language'),LANGUAGE_KEY='winfish-web:language:v1';
let preferred=browserLocale(globalThis.navigator?.language??'en');
try{preferred=resolveLocale(localStorage.getItem(LANGUAGE_KEY),preferred);}catch{}
let ui=new Localizer(preferred);
function translatePage(locale){
 ui=new Localizer(locale);language.value=locale;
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
 if(active){const p=loadProfile(active,localStorage);p.settings={...(p.settings??defaultClassicSettings()),language:locale};saveProfile(p,localStorage);}
 try{localStorage.setItem(LANGUAGE_KEY,locale);}catch(e){console.warn('Language preference:',e);}preferred=locale;dispose(false);translatePage(locale);refreshProfiles(active??'');
 message(ui.t('Language changed. Load the game again to continue in the selected language.'));
}
language.addEventListener('change',()=>{
 if(busy){language.value=ui.locale;return;}
 try{rememberLanguage(language.value);}catch(e){language.value=ui.locale;profileMessage(ui.t('Language preference could not be saved: {0}',String(e)));}
});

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
try{if(profiles.selected){name.value=profiles.selected;setPlayerLanguage(loadProfile(profiles.selected,localStorage));}else translatePage(preferred);refreshProfiles();}catch(e){profileMessage('Player list unavailable: '+e.message);}
function clearPending(){saveReadVersion++;pendingSave=null;preview.textContent='';apply.disabled=cancel.disabled=true;$('import-save').value='';}
$('export-save').addEventListener('click',()=>{if(busy)return;try{
 flushSession();const b=exportBackup(playerName(),localStorage),url=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='winfish-'+b.profile.name.replace(/[\\/:*?"<>|]/g,'_')+'-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 dataMessage('Saved checkpoint exported, including unfinished runs.');
}catch(e){dataMessage('Export failed: '+e.message);}});
$('import-save').addEventListener('change',async e=>{const file=e.target.files[0];clearPending();const request=saveReadVersion;if(!file)return;try{
 if(file.size>1024*1024)throw Error('Backup exceeds 1 MiB');const b=parseBackup(await file.text());if(request!==saveReadVersion)return;pendingSave=JSON.stringify(b);
 const lines=`Player: ${b.profile.name}\nAdventure: ${b.profile.tank}-${b.profile.level}\nShells: ${b.profile.shells}\nUnlocked pets: ${b.profile.unlockedPets.length}\nChallenge tanks: ${b.profile.challengeCleared?.filter(Boolean).length??0}\nStories: ${b.profile.stories?.length??0}\nVirtual fish: ${b.profile.virtualTank?.fish.length??0}\nHidden fish: ${b.profile.virtualTank?.fish.filter(f=>f.hidden).length??0}\nVirtual encounters won: ${b.profile.virtualTank?.combat?.wins??0}\nSaved runs: ${Object.keys(b.profile.liveRuns??{}).map(k=>ui.t(k)).join(', ')||ui.t('None')}\nAudio settings: ${b.profile.settings?ui.t('{0}% music / {1}% SFX',Math.round(b.profile.settings.musicVolume*100),Math.round(b.profile.settings.sfxVolume*100)):ui.t('defaults')}\nImport replaces this profile and the local leaderboards. Any running game will stop.`;
 preview.textContent=lines.split('\n').map(line=>ui.text(line)).join('\n');
 apply.disabled=cancel.disabled=false;dataMessage('Backup validated. Confirm to import.');
}catch(e){if(request===saveReadVersion)dataMessage('Import rejected: '+e.message);}});
cancel.addEventListener('click',()=>{clearPending();dataMessage('Import cancelled. No saved data changed.');});
apply.addEventListener('click',()=>{if(!pendingSave||busy)return;try{
 if(game&&game.profile.name!==parseBackup(pendingSave).profile.name)flushSession();const b=importBackup(pendingSave,localStorage);dispose(false);name.value=b.profile.name;setPlayerLanguage(b.profile);try{profiles.select(b.profile.name);}catch(e){profileMessage('Imported player; selection preference could not be stored: '+e.message);}clearPending();refreshProfiles(b.profile.name);dataMessage('Imported. Load the classic game to continue from the saved checkpoint.');message('Checkpoint imported. Load classic game.');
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
 if(!observing&&document.fullscreenElement===gameElement&&observationFullscreen&&document.exitFullscreen){observationFullscreen=false;document.exitFullscreen().catch(()=>{});}
 $('game-settings').disabled=!game||observing||screen==='disposed';
 if(screen==='title')message('Loading classic assets…');
}
observationStart.addEventListener('click',()=>{
 const options={rotateBackdrops:$('observe-rotate').checked,periodicDim:$('observe-dim').checked,showShells:$('observe-shells').checked,sound:$('observe-sound').checked};
 if(!game?.BeginObservation(options)){message('Return to the aquarium and close any dialog before observing.');return;}
 if(gameElement.requestFullscreen){
  observationFullscreen=document.fullscreenElement!==gameElement;
  try{Promise.resolve(observationFullscreen?gameElement.requestFullscreen():undefined).catch(()=>message('Fullscreen unavailable. Observation is active in the page; click the tank or Exit observation to return.'));}
  catch(e){message('Fullscreen unavailable. Observation is active in the page.');}
 }else message('Fullscreen unavailable. Observation is active in the page.');
});
observationStop.addEventListener('click',()=>game?.EndObservation());
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){observationFullscreen=false;if(game?.IsObserving())game.EndObservation();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&game?.IsObserving()){e.preventDefault();game.EndObservation();}});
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
 settings=value;updateCursor();if(sounds)sounds.volume=value.sfxVolume;if(music)music.volume=value.musicVolume;
}
function unlockAudio(){void sounds?.Unlock();music?.Unlock();}
$('enable-audio').addEventListener('click',()=>{unlockAudio();audioMessage('Audio enabled when permitted by the browser.');});
$('game-settings').addEventListener('click',()=>game?.OpenSettings());
function updateFocus(){dragging=false;game?.SetBackgrounded(isBackgrounded(document));updateCursor();}
document.addEventListener('visibilitychange',updateFocus);
window.addEventListener('blur',updateFocus);window.addEventListener('focus',updateFocus);
function updateCursor(){
 if(!renderer?.canvas)return;const w=game?.mWidgetManager.mOverWidget,over=w instanceof ButtonWidget&&w.mDoFinger;
 const custom=settings?.customCursors!==false,kind=cursorKind(custom,over,dragging);
 renderer.canvas.style.cursor=custom?(cursors[kind]??(over?'pointer':'default')):kind;
}

function toggleFullscreen(){
 if(document.fullscreenElement===gameElement){void document.exitFullscreen?.().catch(e=>message('Fullscreen: '+e.message));}
 else if(gameElement.requestFullscreen){void gameElement.requestFullscreen().catch(e=>message('Fullscreen unavailable: '+e.message));}
 else message('Fullscreen unavailable in this browser.');
}

function dispose(flush=true){
 showSetup(true);$('game').hidden=true;dragging=false;cursors={};finishFishName(null);if(game?.IsObserving())game.EndObservation();screenChanged('disposed');
 if(flush)game?.SaveCurrentCheckpoint();
 if(game)game.Stop();
 if(renderer)renderer.render([]);
 resources?.Dispose();glyphCache?.Dispose();sounds?.Dispose();music?.Dispose();
 if(document.fullscreenElement===gameElement&&document.exitFullscreen)void document.exitFullscreen().catch(()=>{});
 if(game)game.Shutdown();else renderer?.destroy();
 game=resources=sounds=music=renderer=fishSongs=glyphCache=undefined;
 $('game').replaceChildren();
}

function syncFolderControls(){boot.disabled=busy||!folderAvailable();pickFolder.disabled=busy;reuseFolder.disabled=busy||!localStorage.getItem(FOLDER_LABEL_KEY);showFolderStatus();}
pickFolder.hidden=typeof window.showDirectoryPicker!=='function';
reuseFolder.hidden=typeof window.showDirectoryPicker!=='function';
folder.addEventListener('change',()=>{folderGeneration++;folderChoice=null;syncFolderControls();});
async function chooseDirectory(reuse){
 if(busy)return;const generation=++folderGeneration;
 try{
  const handle=reuse?await storedDirectory():await window.showDirectoryPicker({mode:'read',id:'winfish-data'});
  if(!handle){message('Choose the game directory again.');return;}
  const choice=await readAuthorizedDirectory(handle);
  if(generation!==folderGeneration||busy)return;
  folderChoice=choice;folder.value='';syncFolderControls();
 }catch(e){if(generation===folderGeneration&&e?.name!=='AbortError')message(ui.t('Folder selection failed: {0}',e.message??String(e)));}
}
pickFolder.addEventListener('click',()=>chooseDirectory(false));reuseFolder.addEventListener('click',()=>chooseDirectory(true));
syncFolderControls();

boot.addEventListener('click',async()=>{
 if(busy||!folderAvailable())return;
 busy=true;boot.disabled=folder.disabled=name.disabled=language.disabled=true;refreshProfiles(playerName());
 try{
  try{flushSession();}catch(e){message('Could not switch game: '+e.message);return;}
  dispose(false);const selected=profiles.ensure(playerName());name.value=selected.name;setPlayerLanguage(selected);if(selected.settings?.language!==ui.locale){selected.settings={...(selected.settings??defaultClassicSettings()),language:ui.locale};saveProfile(selected,localStorage);}refreshProfiles(selected.name);message('Initializing renderer…');
  const choice=folderChoice??{files:folder.files,label:folderLabel(folder.files),handle:null};
  const source=new DirectoryAssetSource(choice.files,choice.paths);
  if(!source.getFile('properties/resources.xml'))throw new Error('Select the game root containing properties/resources.xml.');
  // Construct/resume audio inside the initial trusted click, before renderer awaits.
  const audioError=e=>{console.warn('Audio playback:',e);audioMessage('Audio blocked or unavailable. Press Enable audio to retry.');};
  const audioContext=typeof AudioContext==='function'?new AudioContext():null;
  try{sounds=audioContext?new WebAudioSoundManager(source,audioError,audioContext):new BrowserSoundManager(source,audioError);}catch(e){sounds=new BrowserSoundManager(source,audioError);}
  // Prefer decoding the player's original MO3 modules in the browser. The WAV
  // path stays as a fallback for installations without the three modules.
  const native=!!audioContext&&CLASSIC_MUSIC_NAMES.every(n=>!!source.getFile(openmptMusicCue(n).file));
  music=native?new OpenmptMusicPlayer(audioContext,source,audioError):new BrowserMusicPlayer(source,audioError);
  unlockAudio();
  if(music instanceof OpenmptMusicPlayer){
   try{await music.Prepare();audioMessage('Original MO3 music ready.');}
   catch(e){console.warn('MO3 decoder:',e);music.Dispose();music=new BrowserMusicPlayer(source,audioError);audioMessage('Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');}
  }else{
   const available=CLASSIC_MUSIC_NAMES.filter(n=>music.has(classicMusicCue(n))).length;
   audioMessage(available===CLASSIC_MUSIC_NAMES.length?'Local MO3-derived music cues found.':'Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');
  }
  fishSongs=await loadFishSongs(source,e=>console.warn('Fish song:',e));
  if(new URLSearchParams(location.search).get('renderer')==='canvas')renderer=new CanvasReferenceRenderer(640,480);
  else renderer=await PixiRenderer.create(await import('pixi.js'),640,480,{backgroundColor:0});
  $('game').hidden=false;$('game').appendChild(renderer.canvas);
  resources=new ResourceManager(createBrowserImageLoader(source,renderer),spec=>sounds.LoadSound(spec));
  {
   const family=ui.locale==='zh-TW'?'"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif':'"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
   glyphCache=new BrowserGlyphCache(renderer,family);
   resources.SetFontDecorator((id,font)=>new UnicodeFallbackFont(font,glyphCache,id.includes('OUTLINE')));
  }
  try{cursors=await originalCursors(source,ImageLoader,Image);}catch(e){console.warn('Original cursors:',e);}
  game=new ClassicGame(renderer,resources,{storage:window.localStorage,
    playerName:selected.name,persistRuns:true,language:ui.locale,storyText,storyTextLocale,fishBios,fishSongs,
    requestFishName:requestFishName,openProject:()=>window.open(PROJECT_URL,'_blank','noopener,noreferrer'),
    playSample:(id,opts)=>sounds.PlaySample(id,opts),stopSampleGroup:group=>sounds.StopGroup(group),stopSamples:()=>sounds.StopAll(),
    onMusic:cue=>music.Play(cue?(music instanceof OpenmptMusicPlayer?openmptMusicCue(cue):classicMusicCue(cue)):null),onMusicPause:paused=>music.SetPaused(paused),onAudioPause:paused=>sounds.SetPaused(paused),onSettings:applySettings,toggleFullscreen,onStatus:message,
    onScreen:screenChanged
  });
  game.BindInput(renderer.canvas);
  renderer.canvas.addEventListener('pointerdown',unlockAudio,{capture:true});
  game.SetBackgrounded(isBackgrounded(document));
  renderer.canvas.addEventListener('contextmenu',e=>{
    e.preventDefault();const r=renderer.canvas.getBoundingClientRect();
    game?.RightClick((e.clientX-r.left)*640/r.width,(e.clientY-r.top)*480/r.height);
  });
  renderer.canvas.addEventListener('pointermove',updateCursor);
  renderer.canvas.addEventListener('pointerdown',()=>{dragging=true;updateCursor();});
  for(const event of ['pointerup','pointercancel','lostpointercapture','pointerleave'])renderer.canvas.addEventListener(event,()=>{dragging=false;updateCursor();});
  await game.Boot(()=>game.Start());updateCursor();
  // A successful boot, not a selection or failed load, changes the memory.
  try{localStorage.setItem(FOLDER_LABEL_KEY,choice.label||'Game data');}catch(e){console.warn('Folder name:',e);}
  try{await rememberDirectory(choice.handle);}catch(e){console.warn('Folder permission memory:',e);}
  showSetup(false);
 }catch(e){message('Startup failed: '+(e?.message??String(e)));try{dispose();}catch(err){console.error(err);}}
 finally{busy=false;folder.disabled=name.disabled=language.disabled=false;syncFolderControls();try{refreshProfiles(playerName());}catch(e){profileMessage(String(e));}}
});
window.addEventListener('pagehide',()=>{if(!busy)dispose();},{once:true});
