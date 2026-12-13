#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual bundled story and biography pointer navigation with synthetic content."""
import argparse,asyncio,hashlib,json,pathlib
from playwright.async_api import async_playwright
P=pathlib.Path
HOOK=r"""
window.__contentQA=(()=>{
 const {ClassicGame,StoryScreen,VirtualFishScreen,loadProfile,importBackup,exportBackup,parseStoryText,parseFishBiographyCatalog}=require('/dist/index.js');
 const {CanvasReferenceRenderer,ResourceManager,Font,Image}=require('poplib-web');
 let app,store,now,name,prior,control,commands=[],images;
 function install(backup){
  const map=new Map();store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  importBackup(JSON.stringify(backup),store);name=backup.profile.name;
  const p=loadProfile(name,store);now=new Date(1970,0,1+p.virtualTank.day,12).getTime();
  const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
  res.GetFontThrow=()=>font;res.GetSound=()=>-1;
  const sizes={SMALLDIE:[800,400,10,5],BUBBLES:[100,20,5,1],SMALLSWIM:[800,400,10,5],HUNGRYSWIM:[800,400,10,5],DIALOGBUTTON:[330,29,3,1],DIALOG:[240,240,1,1],SELECTORSCREEN:[640,480,1,1],
   BLANK:[107,34,1,1],OPTIONSBUTTON:[101,29,1,1],OPTIONSBUTTOND:[101,29,1,1],
   LEFTBUTTON:[276,29,3,1],CENTERBUTTON:[279,29,3,1],RIGHTBUTTON:[267,29,3,1],MAINBUTTON:[381,29,3,1],
   WAVE:[160,80,1,1],WAVESIDE:[160,80,1,1],TANKLIGHTING:[640,115,1,1],
   MENUBAR:[640,69,1,1],MENUBTNU:[58,60,1,1],MENUBTNO:[58,60,1,1],MENUBTND2:[58,60,1,1]};
  images=new Map();
  res.GetImageThrow=id=>{
   if(!images.has(id)){
    const name=id.replace(/^IMAGE_/,'');const [width,height,cols,rows]=sizes[name]??(/^AQUARIUM[1-6]$/.test(name)?[640,480,1,1]:/^TANKMASK[1-6]$/.test(name)?[640,115,1,1]:[160,160,10,10]);
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const ctx=c.getContext('2d');ctx.fillStyle=name.startsWith('AQUARIUM')?'#13465a':name==='SMALLDIE'?'#925020':'#d8b567';ctx.fillRect(0,0,width,height);
    const im=new Image(width,height,c);im.mNumCols=cols;im.mNumRows=rows;images.set(id,im);
   }return images.get(id);
  };
  res.GetImage=id=>res.GetImageThrow(id);
  renderer=new CanvasReferenceRenderer(640,480);
  const render=renderer.render.bind(renderer);renderer.render=(cmds,...args)=>{commands=cmds;return render(cmds,...args);};
  renderer.canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483646;touch-action:none';
  document.body.append(renderer.canvas);
  const stories=parseStoryText(JSON.stringify({format:'winfish-story-text',version:1,stories:Array.from({length:33},(_,i)=>'Local story '+i+' '+('A complete synthetic paragraph for paging. ').repeat(50))}));
  const bios=parseFishBiographyCatalog(JSON.stringify({format:'winfish-fish-bios',version:1,hometowns:Array(375).fill('Long hometown '.repeat(10).trim()),likes:Array(331).fill('Long interest '.repeat(11).trim())}));
  app=new ClassicGame(renderer,res,{playerName:p.name,storage:store,persistRuns:true,language:'en',storyText:stories,fishBios:bios,now:()=>now});
  game=app;busy=false;app.booted=true;app.showSelector();app.showStory();
  bindClassicInput(renderer.canvas,app);app.DrawFrame();return state();
 }
 function state(){
  app.DrawFrame();const screen=app.current;
  if(screen instanceof StoryScreen)return {screen:'story',id:screen.storyId,page:screen.textPage,count:screen.textPageCount,lines:screen.visibleStoryLines()};
  if(screen instanceof VirtualFishScreen)return {screen:'fish',page:screen.biographyPage,count:screen.biographyPageCount,lines:screen.visibleBiographyLines()};
  return {screen:'other'};
 }
 function biography(){app.enterVirtual();if(app.modal)app.closeModal();app.virtualAction('fish');return state();}
 return {install,state,biography};
})();
"""


async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=P,required=True);p.add_argument('--backup',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args()
 raw=a.html.read_bytes();html=raw.decode();anchor='saveCoordinationChanged();\nsaves.start();'
 if html.count(anchor)!=1:raise ValueError('Expected unique host anchor')
 html=html.replace(anchor,anchor+'\n'+HOOK,1);a.out.mkdir(parents=True,exist_ok=False)
 backup=json.loads(a.backup.read_text());cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  try:
   ctx=await b.new_context(viewport={'width':850,'height':650})
   page=await ctx.new_page();errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)))
   async def deny(route):requests.append(route.request.url);await route.abort()
   await page.route('http://**/*',deny);await page.route('https://**/*',deny)
   await page.set_content(html,wait_until='domcontentloaded',timeout=20000)
   initial=await page.evaluate('b=>__contentQA.install(b)',backup)
   async def state():return await page.evaluate('()=>__contentQA.state()')
   async def click(x,y):await page.mouse.click(x,y);return await state()
   try:
    assert initial['screen']=='story' and initial['count']>1
    lines=list(initial['lines'])
    for i in range(1,initial['count']):
     s=await click(510,420);assert s['page']==i,s;lines.extend(s['lines'])
    assert ' '.join(' '.join(lines).split())==' '.join(('Local story 0 '+('A complete synthetic paragraph for paging. '*50)).split())
    assert (await click(510,420))['page']==initial['count']-1
    assert (await click(130,420))['page']==initial['count']-2
    s=await click(450,23);assert s['id']==1 and s['page']==0,s
    cases.append({'case':'story-pages','status':'passed','pages':initial['count'],'lines':len(lines)})
   except Exception as e:cases.append({'case':'story-pages','status':'failed','reason':str(e)[:1000]})
   try:
    await page.evaluate('()=>__contentQA.biography()')
    # The first owned fish is named Santa; select an ordinary guppy.
    await click(18+2*78+36,80)
    s=await click(480,377);assert s['screen']=='fish' and s['count']>1,s
    lines=list(s['lines']);count=s['count']
    for i in range(1,count):
     s=await click(558,352);assert s['page']==i,s;lines.extend(s['lines'])
    assert 'Long hometown' in ' '.join(lines) and 'Long interest' in ' '.join(lines)
    assert (await click(410,352))['page']==count-2
    s=await click(18+3*78+36,80);assert s['page']==0,s
    cases.append({'case':'biography-pages','status':'passed','pages':count,'lines':len(lines)})
   except Exception as e:cases.append({'case':'biography-pages','status':'failed','reason':str(e)[:1000]})
   report={'chromium':b.version,'htmlSha256':hashlib.sha256(raw).hexdigest(),'backupSha256':hashlib.sha256(a.backup.read_bytes()).hexdigest(),'cases':cases,'pageErrors':errors,'externalRequests':requests,
    'scope':'Actual bundled ClassicGame, WidgetManager, Canvas renderer and genuine pointer events; synthetic content/fonts/images and memory storage. No original commercial assets.'}
   await ctx.close()
  finally:await b.close()
 report['status']='passed' if all(c['status']=='passed' for c in cases) and not errors and not requests else 'failed'
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));return 0 if report['status']=='passed' else 1
if __name__=='__main__':raise SystemExit(asyncio.run(asyncio.wait_for(main(),timeout=60)))
