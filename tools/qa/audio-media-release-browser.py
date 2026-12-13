#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual Chromium audio adapters and ClassicAudioSession, synthetic silent WAV.
Release faults are injected after native operations. No audible output claim.
Pixi case uses real DOM Canvas/EventTarget plus a structural application fixture."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
JS=r"""async mode=>{
 const {BrowserMusicPlayer,PixiRenderer}=__qaLoad('/framework/index.js');
 const {ClassicAudioSession}=__qaLoad('/examples/classic/audio-session.mjs');
 const {SessionRetirement}=__qaLoad('/examples/classic/session-retirement.mjs');
 const check=(v,m)=>{if(!v)throw Error(m);};
 const contains=(e,s)=>String(e?.message??e).includes(s)||Array.from(e?.errors??[]).some(x=>contains(x,s));
 const wav=new ArrayBuffer(44+16000*2),d=new DataView(wav);
 const tag=(i,s)=>{for(let j=0;j<s.length;j++)d.setUint8(i+j,s.charCodeAt(j));};
 tag(0,'RIFF');d.setUint32(4,wav.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
 d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);
 d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,wav.byteLength-44,true);
 const file=new File([wav],'tone.wav',{type:'audio/wav'}),source={getFile:()=>file};
 const spec={kind:'Sound',id:'S',group:'G',path:'tone.wav',attributes:{}};
 const errors=[],diagnostics=[],retirement=new SessionRetirement();
 const fault=Error('injected release fault');
 const observed=audio=>audio.closeErrors.some(e=>contains(e,fault.message));
 if(mode==='web-audio'){
  const ctx=new AudioContext(),nodes=[],gains=[];
  const makeGain=ctx.createGain.bind(ctx),makeNode=ctx.createBufferSource.bind(ctx);
  ctx.createGain=()=>{
   const g=makeGain(),r={disconnects:0},disconnect=g.disconnect.bind(g);gains.push(r);
   g.disconnect=(...a)=>{r.disconnects++;return disconnect(...a);};return g;
  };
  ctx.createBufferSource=()=>{
   const n=makeNode(),r={stops:0,disconnects:0},stop=n.stop.bind(n),disconnect=n.disconnect.bind(n);nodes.push(r);
   n.stop=(...a)=>{r.stops++;return stop(...a);};
   n.disconnect=(...a)=>{r.disconnects++;const v=disconnect(...a);if(r===nodes[0])throw fault;return v;};return n;
  };
  const audio=new ClassicAudioSession(source,{createContext:()=>ctx,onError:e=>errors.push(String(e)),onDiagnostic:e=>diagnostics.push(String(e))});
  try{
   const id=await audio.sounds.LoadSound(spec);
   const decoded=audio.sounds.samples[0].buffer instanceof AudioBuffer;
   check(await audio.sounds.Unlock(),'audio resume failed');
   for(let i=0;i<3;i++)audio.sounds.PlaySample(id,{delayMs:1000});
   check(nodes.length===3&&gains.length===4,'actual voice construction failed');
   await audio.Dispose();
   const preserved=observed(audio),closed=ctx.state==='closed';
   // The actual retirement owner reads the settled audio fault ledger.
   await retirement.retire({audio});
   const result={mode,decoded,nodes,gains,closed,preserved,blocked:retirement.blocked,remainingVoices:audio.sounds.voices.size};
   result.pass=decoded&&closed&&preserved&&retirement.blocked&&result.remainingVoices===0&&nodes.every(n=>n.stops===1&&n.disconnects===1)&&gains.every(g=>g.disconnects===1);
   return result;
  }finally{if(ctx.state!=='closed')await ctx.close();}
 }
 if(mode==='pixi-listener'){
  const canvas=document.createElement('canvas'),add=canvas.addEventListener.bind(canvas),remove=canvas.removeEventListener.bind(canvas);
  const calls=[],registered=[],init=Error('injected listener registration fault');let destroyed=0;
  canvas.addEventListener=(name,fn)=>{registered.push(name);add(name,fn);if(name==='webglcontextrestored')throw init;};
  canvas.removeEventListener=(name,fn)=>{calls.push(name);if(name==='webglcontextlost')throw fault;remove(name,fn);};
  class Application{
   canvas=canvas;stage={addChild(){}};async init(){}destroy(){destroyed++;}
  }
  let error;
  try{await PixiRenderer.create({Application,Container:class{}},64,48);}catch(e){error=e;}
  const callbackFenced=canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  return {mode,registered,calls,destroyed,callbackFenced,errorName:error?.name,
   initialPreserved:contains(error,init.message),cleanupPreserved:contains(error,fault.message),
   pass:destroyed===1&&calls.length===2&&callbackFenced&&error?.name==='PixiInitializationCleanupError'&&contains(error,init.message)&&contains(error,fault.message)};
 }
 const nativeAudio=globalThis.Audio,realRevoke=URL.revokeObjectURL.bind(URL),realCreate=URL.createObjectURL.bind(URL);
 const media=[],createdUrls=[],revoked=[];
 URL.createObjectURL=blob=>{const u=realCreate(blob);createdUrls.push(u);return u;};
 URL.revokeObjectURL=u=>{revoked.push(u);realRevoke(u);};
 globalThis.Audio=function(url){
  const a=new nativeAudio(url);a.muted=true;
  const pause=a.pause.bind(a),remove=a.removeAttribute.bind(a),load=a.load.bind(a);
  const record={a,pauses:0,removes:0,loads:0,pause,remove,load};media.push(record);
  a.pause=()=>{record.pauses++;pause();if(mode==='html-sfx'&&record===media[0])throw fault;};
  a.removeAttribute=k=>{record.removes++;remove(k);if(mode==='html-music'&&record===media[0])throw fault;};
  a.load=()=>{record.loads++;load();};return a;
 };
 const audio=new ClassicAudioSession(source,{createContext:()=>null,onError:e=>errors.push(String(e)),onDiagnostic:e=>diagnostics.push(String(e))});
 try{
  let escaped=false,active=null,ended;
  if(mode==='html-sfx'){
   const a=await audio.sounds.LoadSound(spec),b=await audio.sounds.LoadSound(spec);
   audio.sounds.PlaySample(a);audio.sounds.PlaySample(b);
   check(media.length===2,'real media voice construction failed');
  }else{
   audio.music.Play({intro:'intro.wav',loop:'loop.wav'});audio.music.Unlock();
   check(media.length===1,'real music construction failed');
   ended=media[0].a.onended;
   try{ended();}catch(e){escaped=true;}
   active=audio.music.active;
   audio.music.Play({intro:'other.wav'});
  }
  await audio.Dispose();
  // Capture before the test harness force-cleans parent leftovers.
  const count=media.length,records=media.map(r=>({pauses:r.pauses,removes:r.removes,loads:r.loads,srcRemoved:!r.a.hasAttribute('src')}));
  const urlsReleased=createdUrls.every(u=>revoked.filter(v=>v===u).length===1);
  const preserved=observed(audio);
  await retirement.retire({audio});
  const result={mode,count,records,createdUrls:createdUrls.length,revoked:revoked.length,urlsReleased,preserved,blocked:retirement.blocked,escaped,active,errors,diagnostics};
  result.pass=urlsReleased&&preserved&&retirement.blocked&&!escaped&&records.every(r=>r.pauses===1&&r.removes===1&&r.loads===1&&r.srcRemoved)&&(mode==='html-sfx'?count===2:count===1&&active===null&&errors.length===1);
  return result;
 }finally{
  // Test-only cleanup of deliberately faulted parent objects; not counted.
  globalThis.Audio=nativeAudio;URL.createObjectURL=realCreate;URL.revokeObjectURL=realRevoke;
  for(const r of media){r.a.onended=null;r.a.onerror=null;r.pause();r.remove('src');r.load();}
  for(const u of createdUrls)realRevoke(u);
 }
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True)
 p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium')
 p.add_argument('--expect-parent',action='store_true');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor="load('/examples/classic/main.mjs');"
 if html.count(anchor)!=1:raise ValueError('Expected unique portable registry entry')
 html=html.replace(anchor,"globalThis.__qaLoad=load;"+anchor,1)
 a.out.mkdir(parents=True,exist_ok=False);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
  version=b.version
  try:
   for mode in ['web-audio','html-sfx','html-music','pixi-listener']:
    page=await b.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     result=await asyncio.wait_for(page.evaluate(JS,mode),timeout=15)
     await page.wait_for_timeout(80)
     result['status']='passed' if result['pass'] else 'failed'
    except Exception as e:result=dict(mode=mode,status='error',reason=str(e))
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='error'
    cases.append(result);await page.close()
  finally:await b.close()
 report=dict(chromium=version,cases=cases,htmlSha256=hashlib.sha256(raw).hexdigest(),scope=__doc__,expectedParent=a.expect_parent)
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
 return 0 if all(c['status']==('failed' if a.expect_parent else 'passed') for c in cases) else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=90)))
