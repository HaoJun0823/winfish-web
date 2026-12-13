#!/usr/bin/env python3
"""Historical Web regression isolation. Requires separately built, pinned
revisions; never changes production files, historical tests or player inputs.
"""
import argparse, hashlib, json, pathlib, re, shutil, subprocess, tempfile
P=pathlib.Path
PINS = {'stable': '45fd9705cde130e06ecb8be077f0609277d4de2d007e291a47cd8b256d7c6265', 'breeder': '2828b8f52fa52376225256bae3e56b2e1f14a74cc119c2c15e1bdea152f88804', 'coupled': 'b643845786b61ef2e33517ea8396aae378f40c80652134586d1d6e6d294c70a0', 'parent': 'd9eba603e99a15ff55b392b509bac642f6887c785453f94c557c06f5b3436bb6'}
DRIVERS = {'tests/tank1-final.test.mjs': '58988b81fc91462c7f57ae2cb31e6d0f00f7fa0b1e88be5cfb8da89b62f875b0', 'tests/tank2.test.mjs': '08fd14c396a8fe46a246a037313b3712bcc836bfc76dc28fb332062a4471b596'}
MODEL = 'dist/gameplay/Tank1Model.js'

def digest(data): return hashlib.sha256(data).hexdigest()
def checked(path, expected):
    raw=path.read_bytes()
    if digest(raw)!=expected: raise ValueError('Hash mismatch: '+str(path))
    return raw
def block(s,a,b):
    i=s.index(a);return s[i:s.index(b,i)]
def order_block(s):
    i=s.index('        for (const food of this.food)')
    a=s.rfind('        for (const f of this.livestock)',0,i)
    if a<0: raise ValueError('Historical order block missing')
    return s[a:s.index('        for (const coin of this.coins)',i)]
def once(s,old,new):
    if s.count(old)!=1: raise ValueError('Historical compiled block is not unique')
    return s.replace(old,new)
def run(name,repo,out):
    for f,h in DRIVERS.items(): checked(repo/f,h)
    proc=subprocess.run(['node','--test','--test-name-pattern=normal-action',*DRIVERS],
                         cwd=repo,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    (out/(name+'.log')).write_bytes(proc.stdout)
    # Only count an executed five-test suite. Loader failures do not count.
    txt=re.sub(r'\x1b\[[0-9;]*m','',proc.stdout.decode('utf-8',errors='replace'))
    def count(label):
        m=re.search(r'^# '+label+r' (\d+)$',txt,re.M)
        if not m: raise ValueError('Missing TAP '+label+' count: '+name)
        return int(m[1])
    total,passed,failed=count('tests'),count('pass'),count('fail')
    if total!=5 or passed+failed!=5 or proc.returncode!=(1 if failed else 0):
        raise ValueError('Unexpected test execution: '+name)
    return {'case':name,'total':total,'passed':passed,'failed':failed,'exit':proc.returncode,
            'modelSha256':digest((repo/MODEL).read_bytes()),'logSha256':digest(proc.stdout),
            'outcomes':re.findall(r'^(?:not ok|ok) \d+ - .+$',txt,re.M)}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in [*PINS,'candidate']:p.add_argument('--'+name,type=P,required=True)
    p.add_argument('--out',type=P,required=True);a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=False)
    repos={n:getattr(a,n).resolve() for n in [*PINS,'candidate']}
    texts={n:checked(repos[n]/MODEL,h).decode('utf-8') for n,h in PINS.items()}
    results=[run(n,r,a.out) for n,r in repos.items()]
    b,c=texts['breeder'],texts['coupled']
    olddrop=block(b,'    dropFood(x, y, auto = false) {','    pointerDown(')
    newdrop=block(c,'    dropFood(x, y, auto = false) {','    pointerDown(')
    place=once(c,order_block(c),order_block(b))
    order=once(c,newdrop,olddrop)
    both=once(place,newdrop,olddrop)
    # Use the coupled revision's own exact compiled dependency. Copy only
    # package metadata and compiled files, not a live mutable dependency.
    source=repos['coupled'];framework=source/'node_modules/poplib-web'
    if not framework.is_dir(): framework=source/'poplib-web'
    with tempfile.TemporaryDirectory(prefix='wf-feeding-rollback-') as temp:
        dest=P(temp)
        shutil.copytree(source/'dist',dest/'dist')
        shutil.copy2(source/'package.json',dest/'package.json')
        for f in DRIVERS:
            (dest/f).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source/f,dest/f)
        dep=dest/'node_modules/poplib-web';dep.mkdir(parents=True)
        shutil.copy2(framework/'package.json',dep/'package.json')
        shutil.copytree(framework/'dist',dep/'dist')
        for name,js in [('placement-only',place),('ordering-only',order),('neither',both)]:
            (dest/MODEL).write_bytes(js.encode('utf-8'))
            results.append(run(name,dest,a.out))
    # Candidate's two changed functions: isolate meal versus chase using
    # compiled parent functions, without editing either real checkout.
    source=repos['candidate'];current=(source/MODEL).read_text(encoding='utf-8')
    parent=texts['parent']
    oldmeal=block(parent,'    ate(f, food) {','    breederContext(f, s) {')
    newmeal=block(current,'    ate(f, food) {','    breederContext(f, s) {')
    oldchase=block(parent,'    chase(f) {','    chaseOscar(f) {')
    newchase=block(current,'    chase(f) {','    chaseOscar(f) {')
    if oldmeal==newmeal or oldchase==newchase: raise ValueError('Expected both candidate adapter changes')
    framework=source/'node_modules/poplib-web'
    if not framework.is_dir(): framework=source/'poplib-web'
    with tempfile.TemporaryDirectory(prefix='wf-guppy-rollback-') as temp:
        dest=P(temp);shutil.copytree(source/'dist',dest/'dist')
        shutil.copy2(source/'package.json',dest/'package.json')
        for f in DRIVERS:
            (dest/f).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source/f,dest/f)
        dep=dest/'node_modules/poplib-web';dep.mkdir(parents=True)
        shutil.copy2(framework/'package.json',dep/'package.json')
        shutil.copytree(framework/'dist',dep/'dist')
        for name,js in [('candidate-meal-only',once(current,newchase,oldchase)),
                        ('candidate-chase-only',once(current,newmeal,oldmeal))]:
            (dest/MODEL).write_bytes(js.encode('utf-8'))
            results.append(run(name,dest,a.out))
    report={'scope':'actual historical Web tests; rollback counterfactuals are diagnostic, not proposed fixes',
            'driverSha256':DRIVERS,'historicalCompiledSha256':PINS,'results':results}
    (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))
    # A useful diagnostic report is not an all-pass compatibility gate.
    return 0
if __name__=='__main__':raise SystemExit(main())
