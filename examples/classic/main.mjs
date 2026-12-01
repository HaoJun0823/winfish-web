import {PixiRenderer,CanvasReferenceRenderer,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,BrowserSoundManager,WebAudioSoundManager,BrowserMusicPlayer,ButtonWidget} from 'poplib-web';
import {ClassicGame,exportBackup,parseBackup,importBackup,parseStoryText,parseFishBiographyCatalog,loadFishSongs,CLASSIC_MUSIC_NAMES,classicMusicCue,defaultClassicSettings,ProfileManager} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let renderer,game,resources,sounds,music,settings,fishSongs,busy=false,pendingSave=null,storyText,fishBios,saveReadVersion=0,bioReadVersion=0;
const profiles=new ProfileManager(localStorage),profileList=$('profile-list'),profileInput=$('profile-new-name'),profileStatus=$('profile-status');
const audioStatus=$('audio-status');
const dataStatus=$('data-status'),preview=$('save-preview'),apply=$('apply-save'),cancel=$('cancel-save');
const playerName=()=>game?.profile.name??(name.value.trim().replace(/[^\x20-\x7e]/g,'')||'Player');
const profileMessage=s=>{profileStatus.textContent=s;};
const dataMessage=s=>{dataStatus.textContent=s;};

function refreshProfiles(preferred=profiles.selected??playerName()){
 const entries=profiles.entries();profileList.replaceChildren();
 const blank=document.createElement('option');blank.value='';blank.textContent=entries.length?'Choose saved player':'No saved players';profileList.appendChild(blank);
 for(const entry of entries){
  const o=document.createElement('option');o.value=entry.name;o.textContent=entry.profile?`${entry.name} — Tank ${entry.profile.tank}-${entry.profile.level} (${entry.profile.shells} shells)${entry.profile.liveRuns?' • saved run':''}`:`${entry.name} — unreadable save`;
  profileList.appendChild(o);
 }
 profileList.value=entries.some(e=>e.name===preferred)?preferred:'';
 $('profile-rename').disabled=$('profile-delete').disabled=!profileList.value||busy;
 $('profile-create').disabled=profileList.disabled=busy;
}
function flushSession(){
 if(!game)return;
 if(!game.SaveCurrentCheckpoint())throw Error('Could not save the running game. Export a backup or free storage before switching players.');
}
function switchPlayer(profile){
 dispose(false);name.value=profile.name;clearPending();refreshProfiles(profile.name);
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
 const target=profileList.value;if(!window.confirm(`Delete ${target} and all their saved progress? Shared leaderboard entries will remain. Export first if you want a backup.`))return;
 try{
  if(game&&game.profile.name!==target)flushSession();
  const next=profiles.delete(target);
  if(game?.profile.name===target)dispose(false);
  name.value=game?.profile.name??next??'Player';clearPending();refreshProfiles(game?.profile.name??next??'');profileMessage('Deleted '+target+'.');
 }catch(e){profileMessage(String(e));}
});
$('save-now').addEventListener('click',()=>{if(busy)return;try{if(!game)throw Error('Load a player first.');flushSession();refreshProfiles(playerName());dataMessage('Checkpoint saved locally.');}catch(e){dataMessage('Save failed: '+e.message);}});
try{if(profiles.selected)name.value=profiles.selected;refreshProfiles();}catch(e){profileMessage('Player list unavailable: '+e.message);}
function clearPending(){saveReadVersion++;pendingSave=null;preview.textContent='';apply.disabled=cancel.disabled=true;$('import-save').value='';}
$('export-save').addEventListener('click',()=>{if(busy)return;try{
 flushSession();const b=exportBackup(playerName(),localStorage),url=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='winfish-'+b.profile.name.replace(/[^a-z0-9_-]/gi,'_')+'-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 dataMessage('Saved checkpoint exported, including unfinished runs.');
}catch(e){dataMessage('Export failed: '+e.message);}});
$('import-save').addEventListener('change',async e=>{const file=e.target.files[0];clearPending();const request=saveReadVersion;if(!file)return;try{
 if(file.size>1024*1024)throw Error('Backup exceeds 1 MiB');const b=parseBackup(await file.text());if(request!==saveReadVersion)return;pendingSave=JSON.stringify(b);
 preview.textContent=`Player: ${b.profile.name}\nAdventure: ${b.profile.tank}-${b.profile.level}\nShells: ${b.profile.shells}\nUnlocked pets: ${b.profile.unlockedPets.length}\nChallenge tanks: ${b.profile.challengeCleared?.filter(Boolean).length??0}\nStories: ${b.profile.stories?.length??0}\nVirtual fish: ${b.profile.virtualTank?.fish.length??0}\nHidden fish: ${b.profile.virtualTank?.fish.filter(f=>f.hidden).length??0}\nVirtual encounters won: ${b.profile.virtualTank?.combat?.wins??0}\nSaved runs: ${Object.keys(b.profile.liveRuns??{}).join(', ')||'None'}\nAudio settings: ${b.profile.settings?Math.round(b.profile.settings.musicVolume*100)+'% music / '+Math.round(b.profile.settings.sfxVolume*100)+'% SFX':'defaults'}\nImport replaces this profile and the two local leaderboards. Any running game will stop.`;
 apply.disabled=cancel.disabled=false;dataMessage('Backup validated. Confirm to import.');
}catch(e){if(request===saveReadVersion)dataMessage('Import rejected: '+e.message);}});
cancel.addEventListener('click',()=>{clearPending();dataMessage('Import cancelled. No saved data changed.');});
apply.addEventListener('click',()=>{if(!pendingSave||busy)return;try{
 if(game&&game.profile.name!==parseBackup(pendingSave).profile.name)flushSession();const b=importBackup(pendingSave,localStorage);dispose(false);name.value=b.profile.name;try{profiles.select(b.profile.name);}catch(e){profileMessage('Imported player; selection preference could not be stored: '+e.message);}clearPending();refreshProfiles(b.profile.name);dataMessage('Imported. Load the classic game to continue from the saved checkpoint.');message('Checkpoint imported. Load classic game.');
}catch(e){dataMessage('Import failed: '+e.message);}});
$('story-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{
 if(file.size>128*1024)throw Error('Story file exceeds 128 KiB');storyText=parseStoryText(await file.text());dataMessage('33 original stories loaded for the next game session.');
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
 nameComplete=complete;fishInput.value=initial.slice(0,15);
 fishDialog.showModal();fishInput.focus();fishInput.select();
}
function finishFishName(value){
 const done=nameComplete;nameComplete=null;
 if(fishDialog.open)fishDialog.close();
 done?.(value);
}
$('fish-name-form').addEventListener('submit',e=>{
 e.preventDefault();const value=fishInput.value.trim().replace(/[^\x20-\x7e]/g,'');
 if(value)finishFishName(value.slice(0,15));
});
$('fish-name-cancel').addEventListener('click',()=>finishFishName(null));
fishDialog.addEventListener('cancel',e=>{e.preventDefault();finishFishName(null);});

function message(s){status.textContent=s;}
function audioMessage(s){audioStatus.textContent=s;}
function applySettings(value){
 settings=value;if(sounds)sounds.volume=value.sfxVolume;if(music)music.volume=value.musicVolume;
}
function unlockAudio(){void sounds?.Unlock();music?.Unlock();}
$('enable-audio').addEventListener('click',()=>{unlockAudio();audioMessage('Audio enabled when permitted by the browser.');});
$('game-settings').addEventListener('click',()=>game?.OpenSettings());
document.addEventListener('visibilitychange',()=>game?.SetBackgrounded(!!document.hidden));
function toggleFullscreen(){
 if(document.fullscreenElement===gameElement){void document.exitFullscreen?.().catch(e=>message('Fullscreen: '+e.message));}
 else if(gameElement.requestFullscreen){void gameElement.requestFullscreen().catch(e=>message('Fullscreen unavailable: '+e.message));}
 else message('Fullscreen unavailable in this browser.');
}

function dispose(flush=true){
 finishFishName(null);if(game?.IsObserving())game.EndObservation();screenChanged('disposed');
 if(flush)game?.SaveCurrentCheckpoint();
 if(game)game.Stop();
 if(renderer)renderer.render([]);
 resources?.Dispose();sounds?.Dispose();music?.Dispose();
 if(document.fullscreenElement===gameElement&&document.exitFullscreen)void document.exitFullscreen().catch(()=>{});
 if(game)game.Shutdown();else renderer?.destroy();
 game=resources=sounds=music=renderer=fishSongs=undefined;
 $('game').replaceChildren();
}
folder.addEventListener('change',()=>{boot.disabled=busy||!folder.files.length;});
boot.addEventListener('click',async()=>{
 if(busy||!folder.files.length)return;
 busy=true;boot.disabled=folder.disabled=name.disabled=true;refreshProfiles(playerName());
 try{
  try{flushSession();}catch(e){message('Could not switch game: '+e.message);return;}
  dispose(false);const selected=profiles.ensure(playerName());name.value=selected.name;refreshProfiles(selected.name);message('Initializing renderer…');
  const source=new DirectoryAssetSource(folder.files);
  if(!source.getFile('properties/resources.xml'))throw new Error('Select the game root containing properties/resources.xml.');
  // Construct/resume audio inside the initial trusted click, before renderer awaits.
  const audioError=e=>{console.warn('Audio playback:',e);audioMessage('Audio blocked or unavailable. Press Enable audio to retry.');};
  try{sounds=typeof AudioContext==='function'?new WebAudioSoundManager(source,audioError):new BrowserSoundManager(source,audioError);}catch(e){sounds=new BrowserSoundManager(source,audioError);}
  music=new BrowserMusicPlayer(source,audioError);unlockAudio();
  const available=CLASSIC_MUSIC_NAMES.filter(n=>music.has(classicMusicCue(n))).length;
  audioMessage(available===CLASSIC_MUSIC_NAMES.length?'Local MO3-derived music cues found.':'Background music requires local preparation: python3 tools/prepare_music.py GAME_ROOT.');
  fishSongs=await loadFishSongs(source,e=>console.warn('Fish song:',e));
  if(new URLSearchParams(location.search).get('renderer')==='canvas')renderer=new CanvasReferenceRenderer(640,480);
  else renderer=await PixiRenderer.create(await import('pixi.js'),640,480,{backgroundColor:0});
  $('game').appendChild(renderer.canvas);
  resources=new ResourceManager(createBrowserImageLoader(source,renderer),spec=>sounds.LoadSound(spec));
  game=new ClassicGame(renderer,resources,{storage:window.localStorage,
    playerName:selected.name,persistRuns:true,storyText,fishBios,fishSongs,
    requestFishName:requestFishName,
    playSample:(id,opts)=>sounds.PlaySample(id,opts),stopSampleGroup:group=>sounds.StopGroup(group),stopSamples:()=>sounds.StopAll(),
    onMusic:cue=>music.Play(cue?classicMusicCue(cue):null),onMusicPause:paused=>music.SetPaused(paused),onAudioPause:paused=>sounds.SetPaused(paused),onSettings:applySettings,toggleFullscreen,onStatus:message,
    onScreen:screenChanged
  });
  game.BindInput(renderer.canvas);
  renderer.canvas.addEventListener('pointerdown',unlockAudio,{capture:true});
  game.SetBackgrounded(!!document.hidden);
  renderer.canvas.addEventListener('contextmenu',e=>{
    e.preventDefault();const r=renderer.canvas.getBoundingClientRect();
    game?.RightClick((e.clientX-r.left)*640/r.width,(e.clientY-r.top)*480/r.height);
  });
  renderer.canvas.addEventListener('pointermove',()=>{
    const w=game?.mWidgetManager.mOverWidget;
    renderer.canvas.style.cursor=settings?.customCursors!==false&&w instanceof ButtonWidget&&w.mDoFinger?'pointer':'default';
  });
  await game.Boot(()=>game.Start());
 }catch(e){message('Startup failed: '+(e?.message??String(e)));try{dispose();}catch(err){console.error(err);}}
 finally{busy=false;folder.disabled=name.disabled=false;boot.disabled=!folder.files.length;try{refreshProfiles(playerName());}catch(e){profileMessage(String(e));}}
});
window.addEventListener('pagehide',()=>{if(!busy)dispose();},{once:true});
