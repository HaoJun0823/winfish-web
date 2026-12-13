// SPDX-License-Identifier: AGPL-3.0-only
// Real WebGL2 loss/restoration of Classic's presentation pass. Optional
// actual pinned Pixi integration; never substitute a mock for Pixi pixels.
import {FramePresenter} from '../../examples/classic/display.mjs';
import {PixiRenderer} from '/poplib/dist/pixi.js';
import {Graphics} from '/poplib/dist/graphics.js';
import {Rect,Color} from '/poplib/dist/math.js';
const check=(v,msg)=>{if(!v)throw Error(msg);};
const eq=(a,b,msg)=>{check(a.length===b.length&&a.every((v,i)=>v===b[i]),msg);};
const encode=bytes=>{const chunks=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));return btoa(chunks.join(''));};
function event(canvas,name){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{canvas.removeEventListener(name,listener);reject(Error('Timed out: '+name));},12000);function listener(e){clearTimeout(timer);resolve(e);}canvas.addEventListener(name,listener,{once:true});});}
async function lose(canvas,gl,immediate){
 const ext=gl.getExtension('WEBGL_lose_context');check(ext,'WEBGL_lose_context unavailable');
 const next=event(canvas,'webglcontextlost');ext.loseContext();check(gl.isContextLost(),'WebGL context not actually lost');immediate?.();
 const e=await next;check(e.defaultPrevented,'Restore not authorized');check(gl.isContextLost(),'loss event without actual loss');return ext;
}
async function restore(canvas,gl,ext){const next=event(canvas,'webglcontextrestored');ext.restoreContext();await next;check(!gl.isContextLost(),'Context not actually restored');}
function sourceCanvas(w=8,h=6){const c=document.createElement('canvas');c.width=w;c.height=h;c.style.width='64px';c.style.height='48px';return c;}
function paint(c,phase){const x=c.getContext('2d');const d=x.createImageData(c.width,c.height);for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++){const o=4*(y*c.width+i),a=(i+2*y+phase)%5;d.data.set(a===0?[245,60,25,255]:a===1?[25,200,90,255]:a===2?[30,90,225,255]:a===3?[235,225,180,255]:[40,30,70,255],o);}x.putImageData(d,0,0);}
function pixels(p){const gl=p.gl,b=new Uint8Array(p.canvas.width*p.canvas.height*4);gl.readPixels(0,0,p.canvas.width,p.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,b);check(gl.getError()===gl.NO_ERROR,'readPixels failed');check(b.some((v,i)=>i%4!==3&&v!==0),'blank presentation');return b;}
function canvasPixels(canvas){const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;const x=c.getContext('2d');x.drawImage(canvas,0,0);const b=x.getImageData(0,0,c.width,c.height).data;check(b.some((v,i)=>i%4!==3&&v!==0),'blank Pixi readback');return new Uint8Array(b);}
function fresh(source,mode,strength){const p=new FramePresenter(source,document.body,e=>{throw e;});p.set({filter:mode,strength});p.draw();const b=pixels(p);p.dispose();return b;}
async function presenterCases(){
 const source=sourceCanvas();document.body.append(source);paint(source,0);const failures=[];
 const p=new FramePresenter(source,document.body,e=>failures.push(String(e)));p.set({filter:'scale2x',strength:.55});p.draw();
 const before=pixels(p),gl=p.gl,canvas=p.canvas,old=[p.program,p.texture,p.vao],out=[];
 const renderer=gl.getParameter(gl.RENDERER),vendor=gl.getParameter(gl.VENDOR),version=gl.getParameter(gl.VERSION),debug=gl.getExtension('WEBGL_debug_renderer_info');
 const unmaskedRenderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null;
 const ext=await lose(canvas,gl,()=>{p.draw();check(canvas.hidden&&source.style.opacity==='1','early loss fallback');});
 check(!p.program&&!p.texture&&!p.vao&&p.uploadedW===undefined,'invalid handles retained');check(!p.gpuFailed,'loss treated as permanent failure');
 p.draw();check(canvas.hidden,'draw during loss');await restore(canvas,gl,ext);check(canvas.hidden&&!p.program,'restore must not present stale frame');
 p.draw();const same=pixels(p);eq(same,before,'Scale2x before/after mismatch');check(old.every((v,i)=>v!==[p.program,p.texture,p.vao][i]),'old handle reused');
 out.push({case:'scale2x-same-frame',bytes:same.length,pixelBase64:encode(same),exact:true});
 // New input pixels with the same source dimensions. This catches stale
 // texSubImage2D bookkeeping and old-frame replay after restoration.
 const ext2=await lose(canvas,gl);paint(source,2);p.set({filter:'sharp',strength:.8});p.draw();check(canvas.hidden,'effect visible during loss');
 await restore(canvas,gl,ext2);p.draw();const sharp=pixels(p),sharpExpected=fresh(source,'sharp',.8);eq(sharp,sharpExpected,'sharp latest frame mismatch');
 out.push({case:'sharp-latest-frame-after-mode-change',bytes:sharp.length,pixelBase64:encode(sharp),exact:true});
 // Disable while lost, resize the source, and re-enable after restoration.
 const ext3=await lose(canvas,gl);p.set({filter:'smooth',strength:.2});source.width=9;source.height=7;paint(source,4);
 await restore(canvas,gl,ext3);p.draw();check(canvas.hidden&&!p.program,'inactive effect rebuilt prematurely');
 p.set({filter:'scale2x',strength:.2});p.draw();const resized=pixels(p),resizeExpected=fresh(source,'scale2x',.2);eq(resized,resizeExpected,'resized frame mismatch');
 out.push({case:'disabled-during-loss-resized-source',bytes:resized.length,pixelBase64:encode(resized),exact:true});
 // Dispose while lost, then let the actual browser restore the detached
 // canvas. No callbacks or GPU resource allocation may resurrect it.
 const ext4=await lose(canvas,gl);p.dispose();p.dispose();await restore(canvas,gl,ext4);p.set({filter:'sharp',strength:1});p.draw();
 check(p.canvas===null&&p.gl===null&&!canvas.isConnected&&!p.program,'disposed presenter resurrected');check(failures.length===0,'loss caused permanent fallback');
 source.remove();
 // Genuine non-context allocation failure remains a permanent fallback.
 const badSource=sourceCanvas();document.body.append(badSource);paint(badSource,0);let errors=0;
 const bad=new FramePresenter(badSource,document.body,()=>errors++);bad.set({filter:'sharp',strength:1});
 const badGL=bad.gl;badGL.createTexture=()=>null;bad.draw();bad.draw();check(bad.gpuFailed&&errors===1&&bad.canvas.hidden&&!bad.program&&!bad.texture&&!bad.vao,'non-loss failure not cleaned');bad.dispose();badSource.remove();
 return {cases:out,contextCycles:4,failures,nonLossFailureCleanup:true,renderer,vendor,version,unmaskedRenderer};
}
async function pixiCases(pixi){
 check(pixi.VERSION==='8.23.0','Expected pinned PixiJS 8.23.0, got '+pixi.VERSION);
 const cases=[];
 for(const sampling of ['legacy','native-accelerated']){
  const r=await PixiRenderer.create(pixi,64,48,{sampling,antialias:false});document.body.append(r.canvas);const gl=r.app.renderer.gl;check(gl,'Pixi WebGL unavailable');
  const atlas=sourceCanvas();paint(atlas,1);const image=r.fromCanvas(atlas,2,1),alias=r.fromTexture(image.source),base=image.source;
  const other=r.fromCanvas(sourceCanvas());const makeFrame=(i,x)=>{const g=new Graphics(64,48);g.SetColor(new Color(0x123456));g.FillRect(0,0,64,48);g.DrawImageCel(i,x,2,0);g.ClipRect(0,0,60,40);g.DrawImageCel(i,new Rect(12,12,32,24),1);return g.commands;};
  const frame=makeFrame(image,2);r.render(frame);const before=canvasPixels(r.canvas);const ext=await lose(r.canvas,gl,()=>{r.render(frame);check(!r.presentationAvailable,'Pixi early loss not gated');});
  r.releaseImage(image);r.releaseImage(other);check(alias.source===base&&!base.destroyed,'alias lost original texture');r.render(makeFrame(alias,18));
  await restore(r.canvas,gl,ext);check(!r.presentationAvailable,'Pixi signaled ready without fresh Draw');r.render(makeFrame(alias,2));check(r.presentationAvailable,'Pixi did not present after restoration');const after=canvasPixels(r.canvas);eq(before,after,'Pixi pixels after restoration');
  const latest=makeFrame(alias,18);r.render(latest);const expected=canvasPixels(r.canvas);const ext2=await lose(r.canvas,gl);r.render(makeFrame(alias,2));await restore(r.canvas,gl,ext2);r.render(latest);eq(canvasPixels(r.canvas),expected,'Pixi latest frame replay mismatch');
  cases.push({sampling,contextCycles:2,bytes:after.length,pixelBase64:encode(after),latestPixelBase64:encode(expected),exact:true,ownerRetained:true});r.releaseImage(alias);r.destroy();
 }
 return {status:'passed',version:pixi.VERSION,cases};
}
async function fallbackCases(contextAvailable){
 // Real browser Canvas2D source and DOM, not an emulated GL renderer.
 // Force only the context-allocation boundary to fail in one case; when
 // the actual environment lacks WebGL2, also exercise its genuine failure.
 const cases=[];
 for(const forced of contextAvailable?[true]:[true,false]){
  const parent=document.createElement('div'),source=sourceCanvas(),errors=[];
  parent.append(source);document.body.append(parent);
  let p;
  const create=document.createElement;
  try{
   if(forced)document.createElement=function(...args){
    const canvas=create.apply(this,args);
    if(args[0]==='canvas'){
     const getContext=canvas.getContext.bind(canvas);
     canvas.getContext=(type,...opts)=>type==='webgl2'?null:getContext(type,...opts);
    }
    return canvas;
   };
   paint(source,0);
   const initial=canvasPixels(source);
   p=new FramePresenter(source,parent,error=>{
    errors.push(String(error));
    p.set({filter:'smooth',strength:.55}); // same fallback as Classic
   });
   p.set({filter:'sharp',strength:.8});
   p.draw();
   eq(canvasPixels(source),initial,'initial fallback source corrupted');
   check(p.gpuFailed&&p.canvas===null&&source.style.opacity==='1','fallback state');
   check(parent.children.length===1&&errors.length===1,'leaked effect or repeated failure');
   paint(source,3);p.set({filter:'scale2x',strength:.55});p.draw();
   const latest=canvasPixels(source);
   check(latest.some((v,i)=>v!==initial[i]),'source stopped updating');
   check(errors.length===1&&parent.children.length===1,'retried permanent failure');
   p.set({filter:'nearest',strength:.55});
   check(source.style.imageRendering==='pixelated','nearest setting ignored');
   p.dispose();p.dispose();p.set({filter:'sharp',strength:1});p.draw();
   eq(canvasPixels(source),latest,'disposed fallback changed source');
   check(parent.children.length===1,'disposed effect recreated');
   cases.push({case:forced?'forced-context-unavailable':'actual-context-unavailable',
    realCanvas2D:true,forcedFailure:forced,errors,bytes:latest.length,pixelBase64:encode(latest),exact:true});
  }finally{
   document.createElement=create;p?.dispose();parent.remove();
  }
 }
 return {cases};
}
const checked=async fn=>{
 try{return {status:'passed',...await fn()};}
 catch(error){return {status:'failed',reason:String(error),stack:error?.stack??null};}
};
export async function run(pixi,{webglAvailable=true,contextAvailable=webglAvailable}={}){
 const fallback=await checked(()=>fallbackCases(contextAvailable));
 const presenter=webglAvailable?await checked(presenterCases):{status:'blocked',reason:'WebGL2 or WEBGL_lose_context unavailable'};
 const pixiResult=webglAvailable&&pixi?await checked(()=>pixiCases(pixi)):
  {status:'blocked',reason:webglAvailable?'Pinned pixi.js 8.23.0 runtime not provided':'WebGL2 or WEBGL_lose_context unavailable'};
 return {fallback,presenter,pixi:pixiResult,userAgent:navigator.userAgent};
}
