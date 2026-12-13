import test from 'node:test';
import assert from 'node:assert/strict';
import {ResourceManager,ImageLoader,Image,RecordingRenderer} from 'poplib-web';
import {ClassicGame,TitleScreen,GameSelector,NoticeDialog,ProfileManager,loadProfile,profileKey,saveProfile} from '../dist/index.js';
const init={TITLEPAGE:[640,480],TITLEPAGEMASK:[100,92],LOADERBAR:[250,31],LOADERBAROVER:[250,31],LOADERBARLOADING:[155,28],LOADERPLAY:[250,31],BLANK:[107,34]};
const register={DIALOG:[240,240],DIALOGBUTTON:[90,29]};
const loading={STINKY:[800,240],SELECTORSCREEN:[640,480],BATTLETANKBUTTON:[217,66],BATTLETANKBUTTOND:[217,66],MIDDLEBUTTON:[213,48],MIDDLEBUTTOND:[213,48],MAINBUTTON:[270,29],LEFTBUTTON:[189,29],RIGHTBUTTON:[189,29],CENTERBUTTON:[189,29],SELECTORSPEECHBUBBLE:[250,124],MERYLBLINK:[165,25],MERYLTAIL:[1904,165],WELCOMETO:[120,30]};
const fonts=['JUNGLEFEVER10OUTLINE','JUNGLEFEVER17OUTLINE','JUNGLEFEVER12OUTLINE','JUNGLEFEVER15OUTLINE','BLAMBOTPRO8','BLAMBOTPRO15','TINY'];
const desc=`CreateLayer Main; LayerSetImage Main 'atlas'; LayerSetAscent Main 8;
 LayerSetCharWidths Main ('A',' ') (6,3); LayerSetImageMap Main ('A') ((0,0,5,8));
 LayerSetPointSize Main 8; SetDefaultPointSize 8;`;
function make(options={}){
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
 const made=[],released=[],order=[];
 const rm=new ResourceManager(new ImageLoader(source,p=>{const im=new Image(p.width,p.height,p);made.push(im);return im;},im=>{assert.ok(!released.includes(im));released.push(im);order.push('image');}),async()=>0);
 const renderer=new RecordingRenderer(640,480);renderer.destroy=()=>order.push('renderer');
 const screens=[],clicks=[],statuses=[];let projects=0;
 const game=new ClassicGame(renderer,rm,{random:()=>0.5,onScreen:s=>screens.push(s),onStatus:s=>statuses.push(s),openProject:()=>projects++,playSample:id=>clicks.push(id),...options});
 return {game,rm,renderer,screens,clicks,statuses,made,released,order,source};
}

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const block=(source,method,path)=>{
 const original=source[method].bind(source),gate=deferred(),started=deferred();
 source[method]=async p=>{if(p===path){started.resolve();await gate.promise;}return original(p);};
 return {started:started.promise,release:gate.resolve};
};
const cancel=async(f,pending,gate)=>{
 const {game,order,rm}=f;
 const rejection=assert.rejects(pending,/closing|shut down/);
 assert.throws(()=>game.Shutdown(),/CloseAsync/);
 let callback=0;const closing=game.CloseAsync(()=>{callback++;order.push('host');});
 assert.equal(game.CloseAsync(),closing);assert.equal(order.includes('renderer'),false);
 assert.throws(()=>game.Start(),/closing|shut down/);
 const before=game.mUpdateCount;game.UpdateFrame();game.DrawFrame();assert.equal(game.mUpdateCount,before);
 gate.release();await rejection;await closing;
 assert.equal(callback,1);assert.equal(game.mShutdown,true);assert.equal(rm.GetImage('IMAGE_TITLEPAGE'),null);
 assert.equal(f.released.length,f.made.length);assert.deepEqual(order.slice(-2),['host','renderer']);
 assert.equal(f.statuses.some(x=>x.includes('Classic resources loaded')),false);
 await assert.rejects(game.Boot(),/closing|shut down/);
};
test('CloseAsync drains pending manifest without publishing title or destroying renderer early',async()=>{
 const f=make(),gate=block(f.source,'readText','properties/resources.xml');
 const p=f.game.Boot();await gate.started;await cancel(f,p,gate);assert.deepEqual(f.screens,[]);
});
test('CloseAsync drains initial image decode before releasing renderer',async()=>{
 const f=make(),gate=block(f.source,'readPixels','TITLEPAGE.png');
 const p=f.game.Boot();await gate.started;await cancel(f,p,gate);assert.deepEqual(f.screens,[]);assert.ok(f.made.length>0);
});
test('CloseAsync during register group stops title callbacks and remaining resources',async()=>{
 const f=make(),gate=block(f.source,'readPixels','DIALOG.png');
 let title=0;const p=f.game.Boot(()=>title++);await gate.started;
 assert.equal(title,1);assert.deepEqual(f.screens,['title']);await cancel(f,p,gate);
 assert.deepEqual(f.screens,['title']);assert.equal(f.rm.IsGroupLoaded('Register'),false);
});
test('Closing from the title callback prevents Register and LoadingThread from starting',async()=>{
 const f=make();let close;
 const p=f.game.Boot(()=>{close=f.game.CloseAsync(()=>f.order.push('host'));});
 await assert.rejects(p,/closing/);await close;
 assert.deepEqual(f.screens,['title']);assert.equal(f.rm.IsGroupLoaded('Register'),false);
 assert.equal(f.made.length,f.released.length);assert.deepEqual(f.order.slice(-2),['host','renderer']);
});
test('Completed Boot closes resources before renderer and keeps shutdown idempotent',async()=>{
 const f=make();await f.game.Boot();
 const close=f.game.CloseAsync(()=>f.order.push('host'));await close;
 assert.equal(f.game.CloseAsync(),close);f.game.Shutdown();
 assert.equal(f.made.length,f.released.length);assert.deepEqual(f.order.slice(-2),['host','renderer']);
 assert.equal(f.order.filter(x=>x==='renderer').length,1);assert.equal(f.game.OpenSettings(),false);
});
test('Shutdown detaches held pointer capture before draining and rejects new input binding',async()=>{
 const f=make(),handlers=new Map();let held=null,cancelled=0;
 const canvas={style:{},getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),
  addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name),
  setPointerCapture:id=>held=id,hasPointerCapture:id=>held===id,releasePointerCapture:()=>{held=null;cancelled++;}};
 f.game.BindInput(canvas);handlers.get('pointerdown')({pointerId:7,button:0,clientX:20,clientY:20});
 assert.equal(held,7);const close=f.game.CloseAsync();assert.equal(held,null);assert.equal(cancelled,1);
 assert.equal(handlers.size,0);assert.throws(()=>f.game.BindInput(canvas),/closing|shut down/);await close;
});

test('CloseAsync awaits asynchronous host cleanup before final renderer shutdown',async()=>{
 const f=make();await f.game.Boot();const gate=deferred(),started=deferred();
 const closing=f.game.CloseAsync(async()=>{f.order.push('host-start');started.resolve();await gate.promise;f.order.push('host-end');});
 await started.promise;assert.equal(f.made.length,f.released.length);
 assert.equal(f.order.includes('renderer'),false);assert.equal(f.game.mShutdown,false);
 assert.equal(f.game.CloseAsync(),closing);
 gate.resolve();await closing;assert.deepEqual(f.order.slice(-3),['host-start','host-end','renderer']);assert.equal(f.game.mShutdown,true);
});
test('CloseAsync publishes completion before reentrant cleanup and continues after host/renderer errors',async()=>{
 const f=make();await f.game.Boot();let inner,called=0;
 f.renderer.destroy=()=>{f.order.push('renderer');throw Error('renderer fault');};
 const release=f.game.mWidgetManager.ReleaseOwnedFonts.bind(f.game.mWidgetManager);
 f.game.mWidgetManager.ReleaseOwnedFonts=()=>{called++;inner=f.game.CloseAsync();release();throw Error('font fault');};
 const closing=f.game.CloseAsync(()=>{f.order.push('host');throw Error('host fault');});
 assert.equal(inner,closing);
 await assert.rejects(closing,e=>e instanceof AggregateError&&e.errors.map(x=>x.message).join('|')==='font fault|host fault|renderer fault');
 assert.equal(called,1);assert.equal(f.made.length,f.released.length);
 assert.deepEqual(f.order.slice(-2),['host','renderer']);assert.equal(f.game.mShutdown,true);
 f.game.Shutdown();assert.equal(f.order.filter(x=>x==='renderer').length,1);
});
test('CloseAsync still calls host and destroys renderer after resource release rejection',async()=>{
 const f=make();await f.game.Boot();
 const actual=f.rm.DisposeAsync.bind(f.rm);
 f.rm.DisposeAsync=async()=>{await actual();throw Error('resource fault');};
 const closing=f.game.CloseAsync(async()=>{f.order.push('host');});
 await assert.rejects(closing,e=>e instanceof AggregateError&&e.errors[0].message==='resource fault');
 assert.deepEqual(f.order.slice(-2),['host','renderer']);assert.equal(f.game.mShutdown,true);
});

function profileStore(){
 const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
test('Retired game cannot recreate a renamed profile during or after CloseAsync',async()=>{
 const storage=profileStore(),pm=new ProfileManager(storage);pm.create('Alice');
 const f=make({storage,playerName:'Alice'});await f.game.Boot();assert.equal(f.game.SaveCurrentCheckpoint(),true);
 pm.rename('Alice','Bob');const before=storage.getItem(profileKey('Bob'));
 const gate=deferred(),started=deferred(),closing=f.game.CloseAsync(async()=>{started.resolve();await gate.promise;});
 assert.equal(f.game.SaveCurrentCheckpoint(),false);assert.equal(storage.getItem(profileKey('Alice')),null);
 await started.promise;f.game.ApplySettings({musicVolume:.2});assert.equal(f.game.SaveCurrentCheckpoint(),false);
 gate.resolve();await closing;assert.equal(f.game.SaveCurrentCheckpoint(),false);
 assert.equal(storage.getItem(profileKey('Alice')),null);assert.equal(storage.getItem(profileKey('Bob')),before);
});
test('Retired same-name game cannot overwrite imported checkpoint or fire stale name completion',async()=>{
 const storage=profileStore(),pm=new ProfileManager(storage);pm.create('Player');
 let done,completed=[];const f=make({storage,requestFishName:(initial,callback)=>{done=callback;}});await f.game.Boot();
 f.game.askFishName('Guppy',name=>{completed.push(name);f.game.profile.shells=777;f.game.SaveCurrentCheckpoint();});
 saveProfile({...loadProfile('Player',storage),shells:4321},storage);
 const before=storage.getItem(profileKey('Player')),closing=f.game.CloseAsync();
 done('Late');done(null);await closing;
 assert.deepEqual(completed,[]);assert.equal(storage.getItem(profileKey('Player')),before);
});
test('Fish-name completion is single-use while game is active',async()=>{
 let done;const f=make({requestFishName:(initial,callback)=>{done=callback;}});await f.game.Boot();
 const names=[];f.game.askFishName('Guppy',name=>names.push(name));
 done('Goldie');done('Duplicate');done(null);assert.deepEqual(names,['Goldie']);await f.game.CloseAsync();
});


// Deterministic browser-style dispatch. The actual ClassicGame and
// AppBase callbacks run; only the browser scheduler is replaced.
async function withGameRAF(fn){
 const request=globalThis.requestAnimationFrame,cancel=globalThis.cancelAnimationFrame;
 const pending=new Map();let next=0;
 globalThis.requestAnimationFrame=cb=>{pending.set(++next,cb);return next;};
 globalThis.cancelAnimationFrame=id=>pending.delete(id);
 const frame=now=>{const batch=[...pending];for(const [id] of batch)pending.delete(id);for(const [,cb] of batch)cb(now);};
 try{await fn({pending,frame});}
 finally{globalThis.requestAnimationFrame=request;globalThis.cancelAnimationFrame=cancel;}
}
test('Classic host timing reset inside an update does not accumulate paused time',()=>withGameRAF(async({pending,frame})=>{
 const f=make();await f.game.Boot();const app=f.game;
 const update=app.UpdateFrame.bind(app);let reset=false;
 app.UpdateFrame=()=>{update();if(!reset){reset=true;app.SetHostSettingsOpen(true);app.SetHostSettingsOpen(false);}};
 // Render the real title commands into the recording renderer.
 let draws=0;f.renderer.render=()=>{draws++;};
 app.Start();frame(0);frame(56);
 assert.equal(app.mUpdateCount,1);assert.equal(pending.size,1);
 frame(10000);assert.equal(app.mUpdateCount,1);frame(10028);
 assert.equal(app.mUpdateCount,2);assert.equal(draws,4);
 await app.CloseAsync();assert.equal(pending.size,0);assert.equal(f.made.length,f.released.length);
}));
test('Classic close invoked from Update retires the active loop and prevents further Draw',()=>withGameRAF(async({pending,frame})=>{
 const f=make();await f.game.Boot();const app=f.game;let close;
 const update=app.UpdateFrame.bind(app);app.UpdateFrame=()=>{update();close=app.CloseAsync();};
 let rendered=0;f.renderer.render=()=>{rendered++;};
 app.Start();frame(0);frame(500);assert.ok(close);
 assert.equal(app.mUpdateCount,1);assert.equal(rendered,1);assert.equal(pending.size,0);
 await close;assert.equal(f.made.length,f.released.length);
 assert.equal(f.order.filter(x=>x==='renderer').length,1);
 frame(600);assert.equal(app.mUpdateCount,1);assert.equal(rendered,1);
}));

test('CloseAsync remains pending until asynchronous renderer destruction settles',async()=>{
 const f=make();await f.game.Boot();const gate=deferred(),started=deferred();
 f.renderer.destroy=()=>{started.resolve();return gate.promise;};
 let settled=false;const close=f.game.CloseAsync();
 close.then(()=>settled=true,()=>settled=true);
 await started.promise;await new Promise(setImmediate);const early=settled;
 gate.resolve();await close;assert.equal(early,false);assert.equal(f.game.mShutdown,true);
});
test('Asynchronous renderer rejection is aggregated with earlier close failures',async()=>{
 const f=make();await f.game.Boot();const gate=deferred();
 gate.promise.catch(()=>{});
 f.renderer.destroy=()=>gate.promise;
 const close=f.game.CloseAsync(()=>{throw Error('host failure');});
 const result=close.then(()=>null,error=>error);
 gate.reject(Error('async renderer failure'));
 const error=await result;
 assert.ok(error instanceof AggregateError);
 assert.deepEqual(error.errors.map(x=>x.message),['host failure','async renderer failure']);
 assert.equal(f.game.CloseAsync(),close);
});
test('Explicit asynchronous renderer destruction is preferred at the Classic close boundary',async()=>{
 const f=make();await f.game.Boot();let calls=0;
 f.renderer.destroyAsync=async()=>{calls++;f.order.push('async renderer');};
 await f.game.CloseAsync();
 assert.equal(calls,1);assert.equal(f.order.includes('renderer'),false);
});

test('ClassicGame terminal close retains earlier button release errors after the button is detached',async()=>{
 const {ButtonWidget,Font}=await import('poplib-web');
 const f=make(),error=Error('old font cleanup uncertain'),calls=[];
 class Owned extends Font{
  constructor(name){super();this.name=name;}
  Duplicate(){return new Owned(this.name);}
  Dispose(){calls.push(this.name);if(this.name==='old')throw error;}
 }
 const b=new ButtonWidget(1);f.game.mWidgetManager.AddWidget(b);b.SetFont(new Owned('old'));
 assert.throws(()=>b.SetFont(new Owned('next')),e=>e===error||e instanceof AggregateError&&e.errors.includes(error));
 f.game.mWidgetManager.RemoveWidget(b);
 const has=(e,x)=>e===x||e instanceof AggregateError&&e.errors.some(v=>has(v,x));
 await assert.rejects(f.game.CloseAsync(),e=>has(e,error));
 assert.deepEqual(calls,['old','next']);assert.equal(f.order.at(-1),'renderer');
});
