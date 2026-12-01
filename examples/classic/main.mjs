import {PixiRenderer,CanvasReferenceRenderer,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,BrowserSoundManager,ButtonWidget} from 'poplib-web';
import {ClassicGame} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),boot=$('boot'),status=$('status'),name=$('name');
let renderer,game,resources,sounds,busy=false;
function message(s){status.textContent=s;}
function dispose(){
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
    playerName:name.value.trim().replace(/[^\x20-\x7e]/g,'')||'Player',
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
