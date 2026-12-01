import {PixiRenderer,CanvasReferenceRenderer,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,BrowserSoundManager,ButtonWidget} from 'poplib-web';
import {ClassicGame,exportBackup,parseBackup,importBackup,parseStoryText} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let renderer,game,resources,sounds,busy=false,pendingSave=null,storyText,saveReadVersion=0;
const dataStatus=$('data-status'),preview=$('save-preview'),apply=$('apply-save'),cancel=$('cancel-save');
const playerName=()=>game?.profile.name??(name.value.trim().replace(/[^\x20-\x7e]/g,'')||'Player');
const dataMessage=s=>{dataStatus.textContent=s;};
function clearPending(){saveReadVersion++;pendingSave=null;preview.textContent='';apply.disabled=cancel.disabled=true;$('import-save').value='';}
$('export-save').addEventListener('click',()=>{try{
 game?.SaveVirtualCheckpoint();const b=exportBackup(playerName(),localStorage),url=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='winfish-'+b.profile.name.replace(/[^a-z0-9_-]/gi,'_')+'-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 dataMessage('Saved checkpoint exported (not the current unfinished tank).');
}catch(e){dataMessage('Export failed: '+e.message);}});
$('import-save').addEventListener('change',async e=>{const file=e.target.files[0];clearPending();const request=saveReadVersion;if(!file)return;try{
 if(file.size>1024*1024)throw Error('Backup exceeds 1 MiB');const b=parseBackup(await file.text());if(request!==saveReadVersion)return;pendingSave=JSON.stringify(b);
 preview.textContent=`Player: ${b.profile.name}\nAdventure: ${b.profile.tank}-${b.profile.level}\nShells: ${b.profile.shells}\nUnlocked pets: ${b.profile.unlockedPets.length}\nChallenge tanks: ${b.profile.challengeCleared?.filter(Boolean).length??0}\nStories: ${b.profile.stories?.length??0}\nVirtual fish: ${b.profile.virtualTank?.fish.length??0}\nVirtual encounters won: ${b.profile.virtualTank?.combat?.wins??0}\nImport replaces this profile and the two local leaderboards. Any running game will stop.`;
 apply.disabled=cancel.disabled=false;dataMessage('Backup validated. Confirm to import.');
}catch(e){if(request===saveReadVersion)dataMessage('Import rejected: '+e.message);}});
cancel.addEventListener('click',()=>{clearPending();dataMessage('Import cancelled. No saved data changed.');});
apply.addEventListener('click',()=>{if(!pendingSave||busy)return;try{
 const b=importBackup(pendingSave,localStorage);dispose(false);name.value=b.profile.name;clearPending();dataMessage('Imported. Load the classic game to continue from the saved checkpoint.');message('Checkpoint imported. Load classic game.');
}catch(e){dataMessage('Import failed: '+e.message);}});
$('story-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{
 if(file.size>128*1024)throw Error('Story file exceeds 128 KiB');storyText=parseStoryText(await file.text());dataMessage('33 original stories loaded for the next game session.');
}catch(e){dataMessage('Story text rejected: '+e.message);}});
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
function dispose(flush=true){
 finishFishName(null);
 if(flush)game?.SaveVirtualCheckpoint();
 if(game)game.Stop();
 if(renderer)renderer.render([]);
 resources?.Dispose();sounds?.Dispose();
 if(game)game.Shutdown();else renderer?.destroy();
 game=resources=sounds=renderer=undefined;
 $('game').replaceChildren();
}
folder.addEventListener('change',()=>{boot.disabled=busy||!folder.files.length;});
boot.addEventListener('click',async()=>{
 if(busy||!folder.files.length)return;
 busy=true;boot.disabled=folder.disabled=name.disabled=true;
 try{
  dispose();message('Initializing renderer…');
  const source=new DirectoryAssetSource(folder.files);
  if(!source.getFile('properties/resources.xml'))throw new Error('Select the game root containing properties/resources.xml.');
  if(new URLSearchParams(location.search).get('renderer')==='canvas')renderer=new CanvasReferenceRenderer(640,480);
  else renderer=await PixiRenderer.create(await import('pixi.js'),640,480,{backgroundColor:0});
  $('game').appendChild(renderer.canvas);
  sounds=new BrowserSoundManager(source,e=>console.warn('SFX playback:',e));
  resources=new ResourceManager(createBrowserImageLoader(source,renderer),spec=>sounds.LoadSound(spec));
  game=new ClassicGame(renderer,resources,{storage:window.localStorage,
    playerName:name.value.trim().replace(/[^\x20-\x7e]/g,'')||'Player',storyText,
    requestFishName:requestFishName,
    playSample:id=>sounds.PlaySample(id),onStatus:message,
    onScreen:screen=>{if(screen==='title')message('Loading classic assets…');}
  });
  game.BindInput(renderer.canvas);
  renderer.canvas.addEventListener('contextmenu',e=>{
    e.preventDefault();const r=renderer.canvas.getBoundingClientRect();
    game?.RightClick((e.clientX-r.left)*640/r.width,(e.clientY-r.top)*480/r.height);
  });
  renderer.canvas.addEventListener('pointermove',()=>{
    const w=game?.mWidgetManager.mOverWidget;
    renderer.canvas.style.cursor=w instanceof ButtonWidget&&w.mDoFinger?'pointer':'default';
  });
  await game.Boot(()=>game.Start());
 }catch(e){message('Startup failed: '+(e?.message??String(e)));try{dispose();}catch(err){console.error(err);}}
 finally{busy=false;folder.disabled=name.disabled=false;boot.disabled=!folder.files.length;}
});
window.addEventListener('pagehide',()=>{if(!busy)dispose();},{once:true});
