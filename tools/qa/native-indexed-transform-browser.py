#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Compare actual Node and Chromium CPU transform records, without WebGL."""
import argparse, asyncio, hashlib, json, pathlib, posixpath, re, subprocess
from playwright.async_api import async_playwright
P=pathlib.Path

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()

async def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--poplib',type=P,required=True);ap.add_argument('--out',type=P,required=True)
    ap.add_argument('--chromium',default='/usr/bin/chromium');a=ap.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
    root=a.poplib.resolve();entry='tests/fixtures/native-indexed-transform-matrix.mjs';modules={}
    def collect(key):
        if key in modules:return
        p=(root/key).resolve()
        if not p.is_relative_to(root):raise ValueError('Module outside PopLib '+key)
        s=p.read_text();modules[key]=s
        for spec in re.findall(r"(?m)^\s*import\s+(?:[^;\n]*?\s+from\s+)?['\"]([^'\"]+)['\"]",s):
            if not spec.startswith('.'):raise ValueError('External module '+spec)
            collect(posixpath.normpath(posixpath.join(posixpath.dirname(key),spec)))
    collect(entry)
    with (out/'node.json').open('w') as f,(out/'node.log').open('w') as log:
        subprocess.run(['node','--input-type=module','-e',"const {indexedTransformMatrix}=await import(process.argv[1]);console.log(JSON.stringify(indexedTransformMatrix()));",(root/entry).as_uri()],stdout=f,stderr=log,check=True)
    expected=json.loads((out/'node.json').read_text())
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path=a.chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        try:
            page=await b.new_page();version=b.version
            result=await page.evaluate(r"""async ({modules,entry})=>{
              const urls={},resolve=(k,s)=>{const p=k.split('/');p.pop();for(const v of s.split('/')){if(v==='..')p.pop();else if(v!=='.')p.push(v);}return p.join('/')};
              function url(k){if(urls[k])return urls[k];if(!(k in modules))throw Error('Missing module '+k);
                const s=modules[k].replace(/(^\s*import\s+(?:[^;\n]*?\s+from\s+)?['"])(\.[^'"]+)(['"])/gm,(_,a,s,c)=>a+url(resolve(k,s))+c);
                return urls[k]=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));}
              try{return (await import(url(entry))).indexedTransformMatrix();}finally{for(const u of Object.values(urls))URL.revokeObjectURL(u);}
            }""",dict(modules=modules,entry=entry))
        finally:await b.close()
    (out/'chromium.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
    mismatch=[i for i,(x,y) in enumerate(zip(expected['records'],result['records'])) if x!=y]
    matched=expected==result
    report={'scope':'Actual Node and Chromium CPU ES modules, exact packed words and SW packet records; no native C++, Canvas readback or GPU claim',
        'status':'passed' if matched else 'failed','chromiumVersion':version,'nodeVersion':subprocess.check_output(['node','-v']).decode().strip(),
        'nodeCounts':expected['counts'],'chromiumCounts':result['counts'],'recordsExact':len(expected['records'])-len(mismatch) if len(expected['records'])==len(result['records']) else None,'mismatchIds':mismatch[:30],
        'nodeSha256':digest(out/'node.json'),'chromiumSha256':digest(out/'chromium.json'),'modules':{k:hashlib.sha256(s.encode()).hexdigest() for k,s in modules.items()}}
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items() if k!='modules'},indent=2))
    if not matched:raise SystemExit(1)
if __name__=='__main__':asyncio.run(asyncio.wait_for(main(),timeout=120))
