#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Classic portable UI, silent WAV, WebAudio, HTMLAudio and embedded WASM.
Faults injected after real release calls; no physical audio or GPU claim."""
import argparse,asyncio,hashlib,json,pathlib,runpy
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=runpy.run_path(str(P(__file__).with_name('classic-boot-close-browser.py')))['SETUP']
WAV=r"""
const wav=()=>{
 const b=new ArrayBuffer(44+16000*2),d=new DataView(b);
 const tag=(i,s)=>{for(let j=0;j<s.length;j++)d.setUint8(i+j,s.charCodeAt(j));};
 tag(0,'RIFF');d.setUint32(4,b.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
 d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);
 d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,b.byteLength-44,true);
 return new File([b],'qa-silent.wav',{type:'audio/wav'});
};
"""
HOOK=r"""
window.__audioRuntimeQA=(()=>{
 """+WAV+r"""
 const snapshot=()=>({busy,game:!!game,blocked:retirement.blocked,pending:retirement.pending,bootDisabled:boot.disabled,
  canvases:$('game').querySelectorAll('canvas').length,phases:retirement.blockingErrors.map(e=>e.phase),status:$('session-status').textContent});
 return {snapshot,boot:()=>boot.dispatchEvent(new Event('click')),
  inject:async mode=>{
   const app=game,audio=audioSession,renderer0=renderer,ctx=audio.context,source=audio.source;
   const original=source.getFile.bind(source),file=wav();
   source.getFile=path=>path==='qa-silent.wav'?file:original(path);
   let saves=0,releases=0,closeCalls=0,releaseClose;
   app.SaveCurrentCheckpoint=()=>{saves++;return true;};
   const fault=Error('PRIVATE /home/player/secret.wav');
   const spec={kind:'Sound',id:'S',group:'G',path:'qa-silent.wav',attributes:{}};
   const origAudio=globalThis.Audio,media=[];
   const origCreate=URL.createObjectURL.bind(URL),origClick=HTMLAnchorElement.prototype.click;
   const downloads=[];
   URL.createObjectURL=blob=>{if(blob.type==='application/json')downloads.push({blob});return origCreate(blob);};
   HTMLAnchorElement.prototype.click=function(){if(downloads.length)downloads.at(-1).filename=this.download;};
   try{
    if(ctx){
     const close=ctx.close.bind(ctx),gate=new Promise(r=>releaseClose=r);
     ctx.close=async()=>{closeCalls++;await gate;return close();};
     const make=ctx.createBufferSource.bind(ctx);
     ctx.createBufferSource=()=>{
      const n=make(),disconnect=n.disconnect.bind(n);
      if(mode==='ordinary')n.connect=()=>{throw Error('ordinary connect failure');};
      n.disconnect=(...args)=>{const v=disconnect(...args);releases++;if(mode!=='ordinary')throw fault;return v;};
      return n;
     };
     const id=await audio.sounds.LoadSound(spec);
     if(!(audio.sounds.samples[id].buffer instanceof AudioBuffer))throw Error('Expected real decoded audio');
     if(!await audio.sounds.Unlock())throw Error('Actual AudioContext did not resume');
     audio.sounds.PlaySample(id,{delayMs:500,group:'qa'});
     if(mode!=='ordinary')audio.sounds.StopGroup('qa');
    }else{
     globalThis.Audio=function(url){
      const a=new origAudio(url);a.muted=true;media.push(a);
      const pause=a.pause.bind(a);a.pause=()=>{pause();releases++;throw fault;};
      return a;
     };
     if(mode==='html-sfx'){
      const id=await audio.sounds.LoadSound(spec);audio.sounds.PlaySample(id,{group:'qa'});audio.sounds.StopGroup('qa');
     }else{audio.music.Play({intro:'qa-silent.wav'});audio.music.Unlock();audio.music.Stop();}
    }
    const early=snapshot(),key='winfish-web:classic:v1:'+encodeURIComponent(app.profile.name),before=appStorage.getItem(key);
    let writeRejected=false;
    try{app.options.storage.setItem(key,before??'{}');}catch{writeRejected=true;}
    if(mode!=='ordinary')$('export-save').dispatchEvent(new Event('click'));
    await new Promise(r=>setTimeout(r,100));
    const mid=snapshot();
    document.getElementById('export-session-diagnostic')?.dispatchEvent(new Event('click'));
    const diagnostic=downloads.find(d=>d.filename==='winfish-session-diagnostic-save.json');
    const raw=diagnostic?await diagnostic.blob.text():null,report=raw?JSON.parse(raw):null;
    releaseClose?.();
    await retirement.whenIdle();
    const after=snapshot(),phase=mode==='html-music'?'runtime-audio-music':'runtime-audio-sound';
    const result={mode,early,mid,after,saves,releases,writeRejected,closeCalls,contextClosed:ctx?ctx.state==='closed':null,canvasWidth:renderer0.canvas.width,
     diagnostic:report,diagnosticPrivate:raw?!/PRIVATE|secret\.wav|home\/player|stack|Player/.test(raw):false,
     saveExported:downloads.some(d=>d.filename.endsWith('-save.json')&&d.filename!=='winfish-session-diagnostic-save.json'),
     mediaDetached:media.every(a=>!a.hasAttribute('src'))};
    result.pass=mode==='ordinary'?!early.blocked&&after.game&&!writeRejected&&releases===1:
     early.blocked&&early.bootDisabled&&writeRejected&&saves===0&&releases===1&&!after.game&&after.canvases===0&&result.canvasWidth===0&&after.phases.includes(phase)&&result.saveExported&&result.diagnosticPrivate&&report?.format==='winfish-web-session-diagnostic'&&report.status.blocked&&result.mediaDetached&&(!ctx||closeCalls===1&&result.contextClosed&&mid.pending&&report.status.pending);
    // Fixture cleanup of remaining parent objects is not credited.
    return result;
   }finally{
    releaseClose?.();globalThis.Audio=origAudio;URL.createObjectURL=origCreate;HTMLAnchorElement.prototype.click=origClick;
    await dispose(false);await retirement.whenIdle();await pageAquarium.dispose();
   }
  }
 };
})();
"""
WASM=r"""async ()=>{
 const {ClassicAudioSession}=__qaLoad('/examples/classic/audio-session.mjs');
 const ctx=new AudioContext(),source={getFile:()=>new Blob([new Uint8Array([77,79,51,0])])},notices=[];
 const a=new ClassicAudioSession(source,{createContext:()=>ctx,nativeMusic:true,runtime:globalThis.__WINFISH_PORTABLE_AUDIO__,onReleaseFailure:(phase,e)=>notices.push([phase,e])});
 const fault=Error('injected actual WASM free uncertainty');
 try{
  await a.music.Prepare();
  const runtime=a.music.runtime,api=runtime.api,free=api._free;let calls=0;
  api._free=ptr=>{free(ptr);calls++;throw fault;};
  a.music.Play({file:'invalid.mo3',start:0,loop:0});
  for(let i=0;i<100&&!calls;i++)await new Promise(r=>setTimeout(r,10));
  const before=notices.length,preserved=a.closeErrors.includes(fault),actual=runtime.memory instanceof WebAssembly.Memory;
  api._free=free;await a.Dispose();
  return {mode:'wasm-rollback',actual,calls,before,preserved,closed:ctx.state==='closed',pass:actual&&calls===1&&before===1&&preserved&&notices[0][0]==='music'&&notices[0][1]===fault&&ctx.state==='closed'};
 }finally{await a.Dispose();if(ctx.state!=='closed')await ctx.close();}
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--html',type=P,required=True);p.add_argument('--out',type=P,required=True)
 p.add_argument('--chromium',default='/usr/bin/chromium');p.add_argument('--expect-parent',action='store_true');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor="load('/examples/classic/main.mjs');"
 assert html.count(anchor)==1
 html=html.replace(anchor,"globalThis.__qaLoad=load;"+anchor,1)
 host_anchor='saveCoordinationChanged();\nsaves.start();'
 assert html.count(host_anchor)==1
 host_html=html.replace(host_anchor,host_anchor+'\n'+HOOK,1)
 a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
  version=b.version
  try:
   for mode in ['web-audio','html-sfx','html-music','wasm-rollback','ordinary']:
    page=await b.new_page(viewport={'width':1100,'height':900},locale='en-US');errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     if mode=='wasm-rollback':
      await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
      result=await asyncio.wait_for(page.evaluate(WASM),timeout=20)
     else:
      await page.set_content(host_html,wait_until='domcontentloaded',timeout=20000)
      if mode.startswith('html-'):await page.evaluate("()=>{globalThis.AudioContext=function(){throw Error('fixture audio fallback');}}")
      await page.evaluate(SETUP,{'block':'never.png'})
      await page.evaluate('()=>__audioRuntimeQA.boot()')
      await page.wait_for_function('!__audioRuntimeQA.snapshot().busy && __audioRuntimeQA.snapshot().game',timeout=15000)
      result=await asyncio.wait_for(page.evaluate('mode=>__audioRuntimeQA.inject(mode)',mode),timeout=20)
     result['status']='passed' if result['pass'] else 'failed'
    except Exception as e:result=dict(mode=mode,status='error',reason=str(e))
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='error'
    cases.append(result);await page.close()
  finally:await b.close()
 report=dict(chromium=version,cases=cases,htmlSha256=hashlib.sha256(raw).hexdigest(),scope=__doc__,expectedParent=a.expect_parent)
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if all(c['status']==('failed' if a.expect_parent and c['mode']!='ordinary' else 'passed') for c in cases) else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=140)))
