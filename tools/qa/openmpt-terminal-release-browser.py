#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual vendored WASM + Chromium WebAudio; synthetic silent ProTracker module,
pre-adopted into the player cache (NOT the game's MO3 import path).
Fault injection follows real release; no original assets or GPU claims.
"""
import argparse, asyncio, base64, hashlib, json, pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
JS=r"""async ({source,glue,wasm,mode})=>{
 const check=(v,m)=>{if(!v)throw Error(m);};
 const modUrl=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 const scriptUrl=URL.createObjectURL(new Blob([glue],{type:'text/javascript'}));
 const {OpenmptMusicPlayer}=await import(modUrl);
 const ctx=new AudioContext(),errors=[],nodes=[],gains=[],destroys=[],frees=[];
 const player=new OpenmptMusicPlayer(ctx,{getFile:()=>({})},e=>errors.push(String(e)),{
  scriptUrl,wasmBytes:Uint8Array.from(atob(wasm),x=>x.charCodeAt(0))});
 let destroyError=null,freeError=null,closeError=null,actualPcmReads=0;
 const actualCreate=ctx.createBufferSource.bind(ctx),actualGain=ctx.createGain.bind(ctx);
 ctx.createBufferSource=()=>{
  const n=actualCreate(),record={disconnects:0,stops:0,started:0};
  nodes.push(record);
  const disconnect=n.disconnect.bind(n),stop=n.stop.bind(n),start=n.start.bind(n);
  n.start=(...a)=>{record.started++;return start(...a);};
  n.stop=(...a)=>{record.stops++;return stop(...a);};
  n.disconnect=(...a)=>{
   record.disconnects++;const result=disconnect(...a);
   if(mode==='node-disconnect'&&nodes[0]===record&&record.disconnects===1)throw Error('injected after real disconnect');
   return result;
  };
  return n;
 };
 ctx.createGain=()=>{
  const g=actualGain(),record={disconnects:0};gains.push(record);
  const disconnect=g.disconnect.bind(g);
  g.disconnect=(...a)=>{record.disconnects++;return disconnect(...a);};
  return g;
 };
 const pending=()=>new Promise(r=>setTimeout(r,0));
 const contains=(e,s)=>String(e?.message??e).includes(s)||Array.from(e?.errors??[]).some(x=>contains(x,s));
 let result;
 try{
  await player.Prepare();
  const api=player.runtime.api;
  // One pattern, two-word silent sample, one order, four channels.
  const bytes=new Uint8Array(1084+1024+4);
  bytes.set(new TextEncoder().encode('Synthetic silent MOD'),0);
  bytes[43]=2;bytes[45]=64;bytes[49]=1;
  bytes[950]=1;bytes[951]=127;
  bytes.set(new TextEncoder().encode('M.K.'),1080);
  bytes.set([1,0xac,0x10,0],1084);
  for(const file of ['a','b']){
   const data=api._malloc(bytes.length);
   check(data>0,'real source allocation failed');
   new Uint8Array(player.runtime.memory.buffer).set(bytes,data);
   const module=api._openmpt_module_create_from_memory(data,bytes.length,0,0,0);
   check(module>0,'actual synthetic MOD did not decode');
   player.modules.set(file,{module,data});
  }
  const modules=[...player.modules.values()];
  const read=api._openmpt_module_read_float_stereo.bind(api);
  api._openmpt_module_read_float_stereo=(...a)=>{const n=read(...a);if(n>0)actualPcmReads++;return n;};
  const destroy=api._openmpt_module_destroy.bind(api),free=api._free.bind(api);
  api._openmpt_module_destroy=mod=>{
   destroys.push(mod);destroy(mod);
   if(mode==='module-destroy'&&mod===modules[0].module)throw Error('injected after real module destroy');
  };
  api._free=ptr=>{
   frees.push(ptr);free(ptr);
   if(mode==='pcm-free'&&!freeError&&!modules.some(m=>m.data===ptr)){
    freeError='injected after real PCM free';throw Error(freeError);
   }
  };
  player.Play({file:'a',start:0,loop:0});
  // Drain the async Prepare continuation without permitting timer ticks.
  for(let i=0;i<12;i++)await Promise.resolve();
  check(actualPcmReads>0&&nodes.length>1,'real PCM scheduling not observed');
  const before=nodes.length;
  try{player.Dispose();}catch(e){
   destroyError=String(e);
   closeError=contains(e,mode==='node-disconnect'?'injected after real disconnect':
    mode==='module-destroy'?'injected after real module destroy':'injected after real PCM free');
  }
  result={mode,actualPcmReads,scheduledNodes:before,nodeDisconnectAttempts:nodes.map(n=>n.disconnects),
   nodeStopAttempts:nodes.map(n=>n.stops),gainDisconnectAttempts:gains.map(g=>g.disconnects),
   modulesDestroyed:destroys.length,moduleCount:modules.length,
   moduleBackingFrees:modules.map(m=>frees.filter(ptr=>ptr===m.data).length),
   pcmFreeAttempts:frees.filter(ptr=>!modules.some(m=>m.data===ptr)).length,
   playerDisposed:player.disposed,activeCleared:player.active===null,releaseError:destroyError,
   expectedErrorPreserved:closeError,playbackErrors:errors};
  const allNodes=nodes.every(n=>n.disconnects===1&&n.stops===1),allGains=gains.every(g=>g.disconnects===1);
  const backing=mode==='module-destroy'?[0,1]:[1,1];
  result.contractPassed=allNodes&&allGains&&destroys.length===2&&
   JSON.stringify(result.moduleBackingFrees)===JSON.stringify(backing)&&player.disposed&&player.active===null&&
   closeError===true&&(mode!=='pcm-free'||(errors.length===1&&result.pcmFreeAttempts===2));
 }finally{
  await ctx.close();URL.revokeObjectURL(modUrl);URL.revokeObjectURL(scriptUrl);
 }
 result.contextClosed=ctx.state==='closed';
 return result;
}"""
async def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--poplib',type=P,required=True);p.add_argument('--out',type=P,required=True)
 p.add_argument('--chromium',default='/usr/bin/chromium');p.add_argument('--expect-parent',action='store_true')
 a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 src=(a.poplib/'dist/resources/openmpt.js').read_bytes()
 glue=(a.poplib/'dist/assets/libopenmpt/libopenmpt.js').read_bytes()
 wasm=(a.poplib/'dist/assets/libopenmpt/libopenmpt.wasm').read_bytes()
 cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  version=b.version
  try:
   for mode in ['node-disconnect','module-destroy','pcm-free']:
    page=await b.new_page();errors=[];requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    async def deny(route):
     requests.append(route.request.url);await route.abort()
    await page.route('http://**/*',deny);await page.route('https://**/*',deny)
    try:
     result=await asyncio.wait_for(page.evaluate(JS,dict(source=src.decode(),glue=glue.decode(),wasm=base64.b64encode(wasm).decode(),mode=mode)),timeout=15)
     await page.wait_for_timeout(50)
     result.update(status='passed' if result['contractPassed'] and result['contextClosed'] else 'failed')
    except Exception as e:result=dict(mode=mode,status='error',reason=str(e))
    result.update(pageErrors=errors,externalRequests=requests)
    if errors or requests:result['status']='failed'
    cases.append(result);await page.close()
  finally:await b.close()
 report=dict(chromium=version,cases=cases,playerSha256=hashlib.sha256(src).hexdigest(),
  wasmSha256=hashlib.sha256(wasm).hexdigest(),scope=__doc__,expectedParent=a.expect_parent)
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\\n')
 print(json.dumps(report,indent=2))
 return 0 if all(c['status']==('failed' if a.expect_parent else 'passed') for c in cases) else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=70)))
