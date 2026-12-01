import test from 'node:test';
import assert from 'node:assert/strict';
import {ResourceManager,ImageLoader,Image,RecordingRenderer} from 'poplib-web';
import {ClassicGame,TitleScreen,GameSelector,NoticeDialog} from '../dist/index.js';
const init={TITLEPAGE:[640,480],TITLEPAGEMASK:[100,92],LOADERBAR:[250,31],LOADERBAROVER:[250,31],LOADERBARLOADING:[155,28],LOADERPLAY:[250,31],BLANK:[107,34]};
const register={DIALOG:[240,240],DIALOGBUTTON:[90,29]};
const loading={STINKY:[800,240],SELECTORSCREEN:[640,480],BATTLETANKBUTTON:[217,66],BATTLETANKBUTTOND:[217,66],MIDDLEBUTTON:[213,48],MIDDLEBUTTOND:[213,48],MAINBUTTON:[270,29],LEFTBUTTON:[189,29],RIGHTBUTTON:[189,29],CENTERBUTTON:[189,29],SELECTORSPEECHBUBBLE:[250,124],MERYLBLINK:[165,25],MERYLTAIL:[1904,165],WELCOMETO:[120,30]};
const fonts=['JUNGLEFEVER10OUTLINE','JUNGLEFEVER17OUTLINE','JUNGLEFEVER12OUTLINE','JUNGLEFEVER15OUTLINE','BLAMBOTPRO8','BLAMBOTPRO15','TINY'];
const desc=`CreateLayer Main; LayerSetImage Main 'atlas'; LayerSetAscent Main 8;
 LayerSetCharWidths Main ('A',' ') (6,3); LayerSetImageMap Main ('A') ((0,0,5,8));
 LayerSetPointSize Main 8; SetDefaultPointSize 8;`;
function make(){
 const images={...init,...register,...loading};
 const img=(obj)=>Object.entries(obj).map(([id])=>`<Image id="IMAGE_${id}" path="${id}" noalpha=""/>`).join('');
 const font=(names)=>names.map(id=>`<Font id="FONT_${id}" path="${id}.txt"/>`).join('');
 const xml=`<ResourceManifest><Resources id="Init">${img(init)}${font(fonts.slice(0,2))}<Sound id="SOUND_BUTTONCLICK" path="buttonclick"/></Resources><Resources id="Register">${img(register)}${font(fonts.slice(2))}</Resources><Resources id="LoadingThread">${img(loading)}</Resources></ResourceManifest>`;
 const source={async readText(path){return path==='properties/resources.xml'?xml:desc;},
 async readPixels(path){
   if(path==='atlas.png')return {width:5,height:8,data:new Uint8ClampedArray(160).fill(255)};
   if(!path.endsWith('.png'))return null;
   const size=images[path.slice(0,-4)];if(!size)return null;
   const data=new Uint8ClampedArray(size[0]*size[1]*4);
   if(path==='TITLEPAGE.png')for(let i=0;i<data.length;i+=4)data.set([24,56,80,255],i);
   if(path==='TITLEPAGEMASK.png')for(let i=0;i<data.length;i+=4)data.set([255,255,255,192],i);
   return {width:size[0],height:size[1],data};
 }};
 const rm=new ResourceManager(new ImageLoader(source,p=>new Image(p.width,p.height,p)),async()=>0);
 const renderer=new RecordingRenderer(640,480);
 const screens=[],clicks=[];let projects=0;
 const game=new ClassicGame(renderer,rm,{random:()=>0.5,onScreen:s=>screens.push(s),openProject:()=>projects++,playSample:id=>clicks.push(id)});
 return {game,rm,renderer,screens,clicks,projects:()=>projects};
}
test('classic boot loads title then releases play and transitions to selector',async()=>{
 const {game,rm,renderer,screens,clicks,projects}=make();
 await game.Boot(()=>assert.deepEqual([...rm.GetImageThrow('IMAGE_TITLEPAGEMASK').source.data.slice(0,4)],[24,56,80,192]));
 const wm=game.mWidgetManager,title=wm.mWidgets[0];
 assert.ok(title instanceof TitleScreen);assert.equal(title.ready,false);
 wm.MouseDown(200,430);wm.MouseUp(200,430);assert.deepEqual(screens,['title']);
 for(let i=0;i<100;i++)game.Step(28);
 assert.equal(title.ready,true);assert.equal(renderer.commands[0].image,rm.GetImage('IMAGE_TITLEPAGE'));
 wm.MouseDown(200,430);wm.MouseUp(200,430);game.Step(28);
 assert.deepEqual(screens,['title','selector']);assert.deepEqual(clicks,[0]);
 const selector=wm.mWidgets[0];assert.ok(selector instanceof GameSelector);
 assert.equal(renderer.commands[0].image,rm.GetImage('IMAGE_SELECTORSCREEN'));
 assert.equal(selector.buttons.get(1).mLabel,'Start Adventure');
 assert.deepEqual([selector.buttons.get(1).mX,selector.buttons.get(1).mY],[357,48]);
 // Original time-trial restriction for a fresh profile.
 wm.MouseDown(400,160);wm.MouseUp(400,160);
 assert.ok(wm.mWidgets.at(-1) instanceof NoticeDialog);
 assert.notEqual(wm.GetWidgetAt(400,160),selector.buttons.get(8));
 wm.MouseDown(300,330);wm.MouseUp(300,330);assert.equal(wm.mWidgets.length,1);
 assert.equal(selector.buttons.get(4).mLabel,'GitHub');wm.MouseDown(555,425);wm.MouseUp(555,425);assert.equal(projects(),1);assert.equal(wm.mWidgets[0],selector);
 rm.Dispose();
});
