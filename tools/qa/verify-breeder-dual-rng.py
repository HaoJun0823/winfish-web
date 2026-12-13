#!/usr/bin/env python3
"""Independent std::mt19937 raw-stream verification of the Web audit.
Not a WinFish C++ Board oracle; does not certify native call-site ordering.
"""
import argparse, gzip, hashlib, json, pathlib, subprocess, tempfile
P=pathlib.Path
CPP=r"""
#include <cstdint>
#include <iostream>
#include <random>
int main() {
    uint32_t seed;
    unsigned count;
    while(std::cin >> seed >> count) {
        std::mt19937 generator(seed ? seed : 4357u);
        for(unsigned i=0;i<count;i++)
            std::cout << (generator() & 0x7fffffffu) << '\n';
    }
}
"""
def sha(b):return hashlib.sha256(b).hexdigest()
def startup(r):
    # Check the scoped constructor schedule separately from the PRNG
    # output generator, following the public Board/Bubble/Breeder rules.
    # This is a source-derived projection, not a real native Board run.
    seed=[d for d in r['raw'] if d['phase']=='construct' and d['stream']=='seed']
    global_draws=[d for d in r['raw'] if d['phase']=='construct' and d['stream']=='global']
    indexes={'seed':0,'global':0}
    def take(stream,bound):
        i=indexes[stream];draw=(seed if stream=='seed' else global_draws)[i]
        if draw['bound']!=bound:raise ValueError(f'Startup order mismatch {stream}:{i}')
        indexes[stream]+=1
        return draw['value']
    for _ in range(3):take('seed',640)
    bubbles=take('seed',4)+3
    def pair(a,b):
        if r['order']=='rtl':
            y=take('seed',b);return take('seed',a),y
        x=take('seed',a);return x,take('seed',b)
    for _ in range(bubbles):
        pair(22,6)
        if take('global',4)==3:take('global',4)
        for bound in [6,22,6]:take('global',bound)
    for pet in sorted(r['spec']['pets']):
        take('seed',265);take('seed',520)
        for bound in [2,3,200,3,10,200]:take('global',bound)
        take('seed',5)
    x,y=pair(520,265)
    direction=take('seed',2)
    speed=take('seed',3)
    hunger=take('seed',200)
    needed=take('seed',2)
    state=take('seed',10)
    interval=take('seed',400)
    take('seed',5) # Shadow
    expected={'x':x+20,'y':y+105,'vx':-.1 if direction==0 else 0,
              'vy':-.5,'prevVX':-1 if direction==0 else 1,'speedMod':[2,1.8,1.6][speed],
              'direction':1,'hunger':hunger+400,'foodNeeded':needed+4,
              'state':state,'birthInterval':interval+1000,'foodAte':2,'size':0}
    actual=r['initial']['state']['breeders'][0]
    if any(actual[k]!=value for k,value in expected.items()):
        raise ValueError('Breeder constructor fields mismatch')
    if indexes!={'seed':len(seed),'global':len(global_draws)}:
        raise ValueError('Unaccounted startup RNG draws')
    if (r['initial']['seedCalls'],r['initial']['globalCalls'])!=(len(seed),len(global_draws)):
        raise ValueError('Startup count mismatch')
    return {'bubbles':bubbles,'seedCalls':len(seed),'globalCalls':len(global_draws),
            'constructorFields':expected}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('audit',type=P);p.add_argument('--out',required=True,type=P)
    p.add_argument('--compiler',default='g++');a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=False)
    report=json.loads((a.audit/'report.json').read_text())
    (a.out/'mt-reference.cpp').write_text(CPP)
    checks=[];startup_checks=[]
    with tempfile.TemporaryDirectory() as temp:
        exe=P(temp)/'mt-reference'
        cc=subprocess.run([a.compiler,'-std=c++17','-O2',str(a.out.resolve()/'mt-reference.cpp'),'-o',str(exe)],capture_output=True,text=True)
        (a.out/'compile.log').write_text(cc.stdout+cc.stderr)
        if cc.returncode:raise RuntimeError(cc.stderr)
        for e in report['entries']:
            data=(a.audit/e['file']).read_bytes()
            if sha(data)!=e['sha256']:raise ValueError('Trace hash mismatch: '+e['file'])
            r=json.loads(gzip.decompress(data))
            startup_checks.append({'file':e['file'],**startup(r)})
            for stream,key in [('seed','boardSeed'),('global','globalSeed')]:
                draws=[d for d in r['raw'] if d['stream']==stream]
                if len(draws)!=r['counts'][stream] or len(draws)!=e['counts'][stream]:
                    raise ValueError('Stream count mismatch')
                proc=subprocess.run([str(exe)],input=f"{r[key]} {len(draws)}\n",capture_output=True,text=True,check=True)
                want=list(map(int,proc.stdout.split()))
                if len(want)!=len(draws):raise ValueError('Reference row count')
                bounded=0
                for i,(d,expected) in enumerate(zip(draws,want)):
                    before=624 if i%624==0 else i%624
                    after=i%624+1
                    if (d['ordinal'],d['before'],d['after'],d['raw'])!=(i,before,after,expected):
                        raise ValueError(f"Raw or cursor mismatch {e['file']} {stream} {i}")
                    if d['bound'] is not None:
                        bounded+=1
                        if not isinstance(d['bound'],int) or d['bound']<1 or d['value']!=expected%d['bound']:
                            raise ValueError('Bounded result mismatch')
                    elif d['value'] is not None:raise ValueError('Unexpected bounded result')
                checks.append({'file':e['file'],'stream':stream,'seed':r[key],'rawExact':len(draws),'boundedExact':bounded,
                               'referenceSha256':sha(proc.stdout.encode())})
    result={'scope':'Independent C++ standard MT19937, 31-bit mask, cursor and bounded modulo verification; not the original WinFish code',
            'compiler':a.compiler,'checks':checks,'startupChecks':startup_checks,'startupExact':len(startup_checks),'rawExact':sum(r['rawExact'] for r in checks),
            'boundedExact':sum(r['boundedExact'] for r in checks)}
    (a.out/'report.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({k:v for k,v in result.items() if k not in ['checks','startupChecks']},indent=2))
if __name__=='__main__':main()
