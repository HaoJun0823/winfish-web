#!/usr/bin/env python3
"""Browser-local encoded fixture files and compiled production ES modules."""
import argparse,asyncio,base64,hashlib,json,pathlib,posixpath,re,struct
from playwright.async_api import async_playwright
P=pathlib.Path
def suite(path):
 return dict(cases=json.loads((path/'cases.json').read_text()),files={f.relative_to(path/'assets').as_posix():base64.b64encode(f.read_bytes()).decode() for f in (path/'assets').rglob('*') if f.is_file()})
async def main():
 p=argparse.ArgumentParser()
 for key in ['winfish','poplib','decode','mask','out']:p.add_argument('--'+key,type=P,required=True)
 p.add_argument('--chromium',default='/usr/bin/chromium');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
 roots={'winfish-web':a.winfish.resolve(),'poplib-web':a.poplib.resolve()}
 modules={};entry='winfish-web/tools/qa/native-image-decode-browser.mjs'
 def collect(key):
  if key in modules:return
  prefix,rel=key.split('/',1);s=(roots[prefix]/rel).read_text();modules[key]=s
  for spec in re.findall(r"(?:from\s*|import\s*)['\"]([^'\"]+)['\"]",s):
   if not spec.startswith('.'):raise ValueError('external module '+spec)
   collect(posixpath.normpath(posixpath.join(posixpath.dirname(key),spec)))
 collect(entry)
 # Two colors in a top-left BGRA atlas, one transparent with hidden RGB.
 tga=struct.pack('<BBBHHBHHHHBB',0,0,2,0,0,0,0,0,2,1,32,40)+bytes([255,255,255,255,252,253,254,0])
 desc="CreateLayer Main; LayerSetImage Main 'tiny'; LayerSetAscent Main 1; LayerSetCharWidths Main ('A') (2); LayerSetImageMap Main ('A') ((0,0,2,1));"
 font={'files':{'fonts/tiny.tga':base64.b64encode(tga).decode(),'fonts/tiny.txt':base64.b64encode(desc.encode()).decode()}}
 inp=dict(decode=suite(a.decode),mask=suite(a.mask),font=font)
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  try:
   page=await b.new_page()
   result=await page.evaluate("""async ({modules,entry,inp})=>{
    const urls={},resolve=(k,s)=>{const p=k.split('/');p.pop();for(const v of s.split('/')){if(v==='..')p.pop();else if(v!=='.')p.push(v);}return p.join('/')};
    function url(k){
     if(urls[k])return urls[k];
     if(!(k in modules))throw Error('Missing module '+k);
     const src=modules[k].replace(/((?:from\\s*|import\\s*)['"])(\\.[^'"]+)(['"])/g,(_,a,s,c)=>a+url(resolve(k,s))+c);
     return urls[k]=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    }
    const r=await (await import(url(entry))).runDecodeBrowser(inp);
    for(const k of ['decodeBytes','maskBytes']){
     const a=r[k];let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));r[k]=btoa(s);
    }
    for(const u of Object.values(urls))URL.revokeObjectURL(u);return r;
   }""",dict(modules=modules,entry=entry,inp=inp))
  finally:await b.close()
 for name,path in [('decode',a.decode),('mask',a.mask)]:
  data=base64.b64decode(result.pop(name+'Bytes'));rows=result.pop(name+'Rows')
  (a.out/(name+'.rgba')).write_bytes(data);(a.out/(name+'.json')).write_text(json.dumps(rows))
  expected=[json.loads(l) for l in (path/'native.jsonl').open()]
  assert rows==expected and data==(path/'native.rgba').read_bytes(),name
  result[name]=dict(cases=len(rows),matched=len(rows),bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
 assert result['fontReport']==dict(format=8,palletization='converted',definedEntries=2,width=4,commands=2,pixel=[100,150,200,255,0,0,0,255])
 (a.out/'font-readback.rgba').write_bytes(bytes(result.pop('fontReadback')))
 result['modules']={k:hashlib.sha256(s.encode()).hexdigest() for k,s in modules.items()}
 (a.out/'report.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='modules'},indent=2))
if __name__=='__main__':asyncio.run(main())
