#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual portable boot cancellation with synthetic local assets.
Browser File/image decoding is deliberately deferred. No physical GPU or OS claim."""
import argparse,ast,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
SETUP=next(ast.literal_eval(n.value) for n in ast.parse(P(__file__).with_name('classic-boot-close-browser.py').read_text()).body
 if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=='SETUP' for x in n.targets))
HOOK=r"""
window.__bootCancelQA=(()=>{
 const {loadProfile}=require('/dist/index.js');
 const {FOLDER_LABEL_KEY}=require('./local-assets.mjs');
 const delay=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};};
 const snapshot=()=>({busy,game:!!game,renderer:!!renderer,audio:!!audioSession,
  canvases:$('game').querySelectorAll('canvas').length,setupHidden:setup.hidden,bootDisabled:boot.disabled,
  button:!!$('cancel-load'),cancelVisible:!!$('cancel-load')&&!$('cancel-load').hidden,
  cancelDisabled:$('cancel-load')?.disabled??true,status:status.textContent,
  sessionStatus:$('session-status').textContent,
  profile:loadProfile('Player',appStorage),label:appStorage.getItem(FOLDER_LABEL_KEY)});
 const prepare=()=>{
  const gate=delay(),original=File.prototype.arrayBuffer,reads=[],finished=[];
  File.prototype.arrayBuffer=function(){
   if(this.name!=='a.txt'&&this.name!=='b.txt')return original.call(this);
   reads.push(this.name);
   return (this.name==='a.txt'?gate.promise:Promise.resolve()).then(()=>original.call(this)).then(data=>{finished.push(this.name);return data;});
  };
  const dt=new DataTransfer();for(const f of folder.files)dt.items.add(f);
  for(const n of ['a.txt','b.txt']){
   const f=new File(['# empty synthetic song\n'],n);
   Object.defineProperty(f,'webkitRelativePath',{value:'fixture/fishsongs/'+n});dt.items.add(f);
  }
  folder.files=dt.files;folder.dispatchEvent(new Event('change'));
  return {reads,finished,release:gate.resolve,restore:()=>File.prototype.arrayBuffer=original};
 };
 return {snapshot,prepare,back:()=>window.__winfishHandleBack()};
})();
"""
async def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--html',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args()
 raw=a.html.read_bytes();html=raw.decode('utf8');anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique portable entry')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 cases=[];errors=[];requests=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   for kind in ['readonly-song','owned-title-decode']:
    ctx=await b.new_context(viewport={'width':1000,'height':800})
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append({'case':kind,'error':str(e)}));page.on('request',lambda r:requests.append(r.url))
    await page.route('http://**/*',lambda r:r.abort());await page.route('https://**/*',lambda r:r.abort())
    try:
     await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
     await page.evaluate(SETUP,{'block':'TITLEPAGE.png' if kind=='owned-title-decode' else 'never.png'})
     if kind=='readonly-song':
      await page.evaluate('()=>window.songGate=__bootCancelQA.prepare()')
     await page.locator('#boot').click()
     await page.wait_for_function("songGate.reads.includes('a.txt')" if kind=='readonly-song' else "__bootCloseTest.reads.includes('TITLEPAGE.png')",timeout=15000)
     before=await page.evaluate('()=>__bootCancelQA.snapshot()')
     if before['button']:
      await page.locator('#cancel-load').click()
     else:await page.evaluate('()=>__bootCancelQA.back()')
     # Poll a bounded number of event-loop turns rather than requiring
     # the negative control to time out on an expected blocked gate.
     await page.evaluate('async()=>{for(let i=0;i<60;i++){if(!__bootCancelQA.snapshot().audio)break;await new Promise(r=>setTimeout(r,5));}await new Promise(r=>setTimeout(r,60));}')
     cancelled=await page.evaluate('()=>__bootCancelQA.snapshot()')
     if kind=='readonly-song':
      # Retry while the first File.arrayBuffer remains unresolved. The
      # new selection uses a fresh FileList with no songs.
      await page.evaluate("""()=>{const t=window.songGate;
       const input=document.getElementById('folder'),dt=new DataTransfer();
       for(const f of input.files)if(!['a.txt','b.txt'].includes(f.name))dt.items.add(f);
       input.files=dt.files;input.dispatchEvent(new Event('change'));
      }""")
      await page.evaluate("()=>document.getElementById('boot').click()")
      if not cancelled['busy']:await page.wait_for_function("!__bootCancelQA.snapshot().busy",timeout=15000)
      retried=await page.evaluate('()=>__bootCancelQA.snapshot()')
      await page.evaluate('()=>songGate.release()')
      await page.wait_for_function("songGate.finished.includes('a.txt')",timeout=10000)
      await page.wait_for_function("!__bootCancelQA.snapshot().busy",timeout=15000)
      final=await page.evaluate('()=>__bootCancelQA.snapshot()')
      reads=await page.evaluate('()=>{songGate.restore();return songGate.reads.slice()}')
      good=before['busy'] and before['audio'] and not before['renderer'] and not cancelled['busy'] and not cancelled['audio'] and not cancelled['bootDisabled'] and retried['game'] and not retried['busy'] and final['game'] and reads==['a.txt']
      result={'kind':kind,'before':before,'cancelled':cancelled,'retried':retried,'final':final,'reads':reads,'pass':good}
     else:
      # Real decode/resource allocation has not finished; the host must
      # detach immediately without unlocking another boot.
      await page.evaluate('()=>__bootCloseTest.release()')
      await page.wait_for_function("!__bootCancelQA.snapshot().busy",timeout=15000)
      await page.evaluate('async()=>{await new Promise(r=>setTimeout(r,80));}')
      final=await page.evaluate('()=>__bootCancelQA.snapshot()')
      reads=await page.evaluate('()=>__bootCloseTest.reads.slice()')
      good=before['game'] and before['canvases']>0 and cancelled['busy'] and cancelled['bootDisabled'] and not cancelled['game'] and cancelled['canvases']==0 and not final['busy'] and not final['bootDisabled'] and not final['game'] and final['canvases']==0 and final['profile']==before['profile'] and final['label']==before['label']
      result={'kind':kind,'before':before,'cancelled':cancelled,'final':final,'reads':reads,'pass':good}
     cases.append(result)
    finally:await ctx.close()
   report={'chromium':b.version,'cases':cases,'pageErrors':errors,'externalRequests':[r for r in requests if r.startswith(('http:','https:'))],
    'htmlSha256':hashlib.sha256(raw).hexdigest(),'scope':'Actual portable client, trusted browser click, real File/image decode, synthetic local assets, deferred I/O. No commercial asset, GPU, OS or real BFCache claim.'}
  finally:await b.close()
 report['status']='passed' if len(cases)==2 and all(c['pass'] for c in cases) and not errors and not report['externalRequests'] else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 print(json.dumps({'status':report['status'],'cases':[{'kind':c['kind'],'pass':c['pass'],'beforeBusy':c['before']['busy'],'cancelledBusy':c['cancelled']['busy'],'cancelledCanvases':c['cancelled']['canvases'],'finalGame':c['final']['game'],'reads':c['reads']} for c in cases],'pageErrors':errors},indent=2))
 return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=65)))
