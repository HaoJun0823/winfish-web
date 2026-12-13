#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Fail-closed driver for pinned native rotation and paired SWTri oracles.
No native compilation or pass count when exact reference files are absent.
"""
import argparse, hashlib, json, pathlib, runpy, subprocess, sys
P=pathlib.Path

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=P,required=True)
    parser.add_argument('--out',type=P,required=True)
    parser.add_argument('--compiler',default='g++')
    a=parser.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
    qa=P(__file__).resolve().parent
    stages=[('rotation','native-software-transform-oracle.py',[]),('swtri','native-swtri-oracle.py',['--indexed-sources'])]
    pins={}
    for _,name,_ in stages:
        for filename,pin in runpy.run_path(str(qa/name))['PINS'].items():
            if filename in pins and pins[filename]!=pin:raise ValueError('Conflicting source pins: '+filename)
            pins[filename]=pin
    source=[]
    for filename,pin in sorted(pins.items()):
        path=a.source/filename
        row={'file':filename,'expectedNormalizedSha256':pin}
        if not path.is_file():row['status']='missing'
        else:
            raw=path.read_bytes();actual=hashlib.sha256(raw.replace(b'\r\n',b'\n')).hexdigest()
            row.update(status='exact' if actual==pin else 'mismatch',actualNormalizedSha256=actual,rawSha256=hashlib.sha256(raw).hexdigest())
        source.append(row)
    report={'status':'blocked' if any(r['status']!='exact' for r in source) else 'running','source':source,'compiler':a.compiler,'stages':{name:{'status':'not-run'} for name,_,_ in stages}}
    def write():
        (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    write()
    if report['status']=='blocked':
        print(json.dumps({'status':'blocked','missing':sum(r['status']=='missing' for r in source),'mismatch':sum(r['status']=='mismatch' for r in source),'nativeExecutions':0}));return 2
    for name,script,extra in stages:
        with (out/(name+'.log')).open('w') as log:
            result=subprocess.run([sys.executable,str(qa/script),'--source',str(a.source.resolve()),'--out',str(out/name),'--compiler',a.compiler,*extra],stdout=log,stderr=subprocess.STDOUT)
        stage={'status':'passed' if result.returncode==0 else 'failed','exitCode':result.returncode}
        detail=out/name/'report.json'
        if detail.exists():stage['report']=json.loads(detail.read_text())
        report['stages'][name]=stage
        if result.returncode:
            report['status']='failed';write();print(json.dumps({'status':'failed','stage':name,'exitCode':result.returncode}));return 1
        write()
    report['status']='passed';write();print(json.dumps({'status':'passed'}));return 0
if __name__=='__main__':raise SystemExit(main())
