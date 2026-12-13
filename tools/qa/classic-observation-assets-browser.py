#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Real bundled host, FileList, File and ZIP readers. Injected asynchronous
fullscreen and directory handles; no physical fullscreen or native picker."""
import argparse,asyncio,base64,hashlib,io,json,pathlib,zipfile
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__selectionQA=(()=>{
 const delay=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {resolve,reject,promise};};
 const task=()=>new Promise(r=>setTimeout(r,0));
 async function waitFor(fn){for(let i=0;i<300;i++){if(fn())return;await task();}throw Error('Fixture did not settle');}
 function select(id,files,paths=[]){
  const dt=new DataTransfer();for(const f of files)dt.items.add(f);
  const input=$(id);input.files=dt.files;
  for(let i=0;i<paths.length;i++)Object.defineProperty(input.files[i],'webkitRelativePath',{value:paths[i]});
  input.dispatchEvent(new Event('change',{bubbles:true}));
 }
 const chooseFolder=label=>select('folder',[new File(['<ResourceManifest/>'],'resources.xml')],[label+'/properties/resources.xml']);
 const pack=label=>JSON.stringify({format:'winfish-story-text',version:1,language:'en',stories:Array.from({length:33},(_,i)=>label+' '+i)});
 async function run(kind){
  // Keep preview rendering out of this selection-only test. The real
  // DirectoryAssetSource and ZIP/story parsers still execute.
  const previews=[];pageAquarium.load=async source=>{previews.push(!!source.getFile('properties/resources.xml'));};
  if(kind==='late-observation-entry'){
   const pending=delay(),calls=[];let actual=null,entries=0,exits=0;
   Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>actual});
   const adapter={active:false,IsObserving(){return this.active;},BeginObservation(){
    this.active=true;calls.push('begin');screenChanged('virtual-observe');return true;
   },EndObservation(){this.active=false;calls.push('end');screenChanged('virtual-tank');return true;},
   SetBackgrounded(){},SaveCurrentCheckpoint(){return true;}};
   game=adapter;screenChanged('virtual-tank');gameShell.requestFullscreen=()=>{entries++;return pending.promise;};
   document.exitFullscreen=async()=>{exits++;actual=null;document.dispatchEvent(new Event('fullscreenchange'));};
   observationStart.click();observationStop.click();observationStart.click();
   const before={active:adapter.active,entries};
   actual=gameShell;document.dispatchEvent(new Event('fullscreenchange'));pending.resolve();await task();await task();
   const after={active:adapter.active,entries,exits,fullscreen:!!actual,calls};
   return {kind,before,after,pass:!before.active&&before.entries===1&&exits===1&&!actual&&!adapter.active};
  }
  if(kind==='story-read-reversal'){
   const pending=delay(),original=File.prototype.text;let reads=0,oldCompleted=false;
   File.prototype.text=function(){
    reads++;
    return this.name==='old.json'?pending.promise.then(()=>original.call(this)).then(t=>{oldCompleted=true;return t;}):original.call(this);
   };
   try{
    select('story-file',[new File([pack('Old')],'old.json')]);
    select('story-file',[new File([pack('New')],'new.json')]);
    await waitFor(()=>storyText?.[0]==='New 0');
    pending.resolve();await waitFor(()=>oldCompleted);await task();
    return {kind,reads,firstStory:storyText?.[0],pass:reads===2&&storyText?.[0]==='New 0'};
   }finally{File.prototype.text=original;}
  }
  if(kind==='obsolete-directory-handle'){
   const pending=delay();let queries=0,permissions=0,enumerations=0;
   chooseFolder('Existing');
   window.showDirectoryPicker=()=>pending.promise;pickFolder.click();
   const pendingDisabled=boot.disabled;
   chooseFolder('New');
   pending.resolve({kind:'directory',name:'Obsolete',queryPermission:async()=>{queries++;return 'prompt';},
    requestPermission:async()=>{permissions++;return 'granted';},async *entries(){enumerations++;}});
   await task();await task();
   const label=folderStatus.textContent;
   return {kind,pendingDisabled,queries,permissions,enumerations,label,bootDisabled:boot.disabled,previews,
    pass:pendingDisabled&&!queries&&!permissions&&!enumerations&&!boot.disabled&&label.includes('New')};
  }
  if(kind==='obsolete-zip-read'){
   const pending=delay(),original=File.prototype.slice;let reads=0,oldCompleted=false;
   File.prototype.slice=function(...args){
    const part=original.apply(this,args);
    if(this.name==='obsolete.zip'){
     reads++;
     if(reads===1){const read=part.arrayBuffer.bind(part);Object.defineProperty(part,'arrayBuffer',{value:()=>pending.promise.then(read).then(data=>{oldCompleted=true;return data;})});}
    }
    return part;
   };
   try{
    const bytes=Uint8Array.from(atob('ZIP_DATA'),c=>c.charCodeAt(0));
    chooseFolder('Existing');select('zip-file',[new File([bytes],'obsolete.zip')]);
    const before=boot.disabled;chooseFolder('New');const afterSelection=boot.disabled;
    pending.resolve();await waitFor(()=>oldCompleted&&!busy);await task();await task();
    const label=folderStatus.textContent;
    return {kind,before,afterSelection,reads,label,bootDisabled:boot.disabled,previews,
      pass:before&&!afterSelection&&reads===1&&label.includes('New')&&!boot.disabled};
   }finally{File.prototype.slice=original;}
  }
  throw Error('Unknown case');
 }
 return {run};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_STORED) as z:
  for n,t in [('Game/properties/resources.xml','<ResourceManifest/>'),('Game/images/sample.gif','fixture')]:
   i=zipfile.ZipInfo(n,date_time=(1980,1,1,0,0,0));z.writestr(i,t)
 hook=HOOK.replace('ZIP_DATA',base64.b64encode(buf.getvalue()).decode('ascii'))
 html=html.replace(anchor,anchor+'\n'+hook,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];errors=[];requests=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['late-observation-entry','story-read-reversal','obsolete-directory-handle','obsolete-zip-read']:
    ctx=await b.new_context(viewport={'width':900,'height':700})
    page=await ctx.new_page()
    page.on('pageerror',lambda e:errors.append({'case':kind,'error':str(e)}))
    page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     cases.append(await asyncio.wait_for(page.evaluate('kind=>__selectionQA.run(kind)',kind),timeout=8))
    finally:await ctx.close()
   report={'chromium':b.version,'cases':cases,'pageErrors':errors,'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),'fixtureZipSha256':hashlib.sha256(buf.getvalue()).hexdigest(),
    'scope':'Actual Chromium DOM FileList/File and bundled host/ZIP/story parser; delayed reads and fullscreen/directory handles injected, observation/preview adapters; no physical fullscreen, picker, real BFCache or commercial asset load.'}
  finally:await b.close()
 report['status']='passed' if len(cases)==4 and all(c['pass'] for c in cases) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=45)))
