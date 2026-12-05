#!/usr/bin/env python3
"""GCC/Clang portable test of the real MTRand source with trace hooks.
This does NOT compile or run Board/WidgetManager/WinFishApp on Windows.
All generated trace rows are explicitly fixture evidence."""
import argparse,json,pathlib,subprocess,shutil
P=pathlib.Path
HERE=P(__file__).resolve().parent
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--original',required=True,type=P);ap.add_argument('--patched',required=True,type=P);ap.add_argument('--cases',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
 logs={}
 for tag,src in [('original',a.original),('patched',a.patched)]:
  dest=out/tag;dest.mkdir()
  for name in ['MTRand.cpp','MTRand.h']:
   text=(src/'source/SexyAppFramework'/name).read_text(encoding='utf-8-sig')
   text='#include <cstdint>\n#include <cstring>\n'+text.replace('unsigned long','uint32_t')
   text=text.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
   (dest/name).write_text(text)
  shutil.copyfile(HERE/'NativeBoardTrace.h',dest/'NativeBoardTrace.h')
  test=r"""
#include "MTRand.h"
#include "NativeBoardTrace.h"
#include <cassert>
#include <iostream>
using namespace Sexy;
static int callbacks=0;
void before(){callbacks++;}
void after(){callbacks++;}
int main(int argc,char** argv){
 MTRand s(2026),g(17);
 #ifdef PATCHED
 WFTrace::Config c;std::ifstream f(argv[1]);assert(WFTrace::ReadConfig(f,c));assert(c.actions.size()>0);
 for(const char* invalid: {"WFBTRACE1 t 17 17 3 1200 0 0","WFBTRACE1 t 17 17 3 1200 73736 1 1200 0 0","WFBTRACE1 t 4294967296 17 3 1200 73736 0","WFBTRACE1 t 17 17 3 1200 73736 0 extra"}){
  std::istringstream in(invalid);WFTrace::Config bad;assert(!WFTrace::ReadConfig(in,bad));
 }
 assert(WFTrace::Arm(c,argv[2],&s,&g,"rtl","portable-fixture"));
 // Core fixture uses fixed seeds distinct from the game input metadata.
 WFTrace::S().beforeFrame=before;WFTrace::S().afterFrame=after;
 WFTrace::BeforeFrame();WFTrace::AfterFrame();assert(callbacks==2);
 auto& o=WFTrace::Row("stage");o<<",\"name\":\"fixture-initial\",\"seedIndex\":"<<s.TraceCursor()<<",\"seedHash\":"<<s.TraceHash()<<",\"globalIndex\":"<<g.TraceCursor()<<",\"globalHash\":"<<g.TraceHash();WFTrace::CloseRow();
 #endif
 for(int i=0;i<1500;++i){
  #ifdef PATCHED
  WFTrace::OwnerScope owner(&s,true);
  #endif
  std::cout<<s.Next()<<','<<g.Next()<<'\\n';
 }
 #ifdef PATCHED
 auto& z=WFTrace::Row("stage");z<<",\"name\":\"fixture-final\",\"seedIndex\":"<<s.TraceCursor()<<",\"seedHash\":"<<s.TraceHash()<<",\"globalIndex\":"<<g.TraceCursor()<<",\"globalHash\":"<<g.TraceHash();WFTrace::CloseRow();
 WFTrace::S().phase="input";WFTrace::Hit(&g,10,20);WFTrace::InputCall("fixture",&g,10,20,1);WFTrace::FoodRequest(10,10,0,false,0,-1);
 std::thread t([&](){WFTrace::Draw(&s,0,1,1);});t.join();
 WFTrace::Stop("fixture-end");assert(!WFTrace::On());
 #endif
}
""".replace("'\\\\n'","'\\n'")
  (dest/'test.cpp').write_text(test)
  cmd=[a.compiler,'-std=c++14','-O2','-pthread','test.cpp','MTRand.cpp','-o','test']
  if tag=='patched':cmd+=['-DPATCHED','-DWF_TRACE_TEST_FIXTURE']
  r=subprocess.run(cmd,cwd=dest,text=True,capture_output=True);(dest/'compile.log').write_text(r.stdout+r.stderr)
  if r.returncode:raise RuntimeError(r.stdout+r.stderr)
  trace=dest/'fixture.jsonl'
  r=subprocess.run([str(dest/'test'),str(a.cases.resolve()),str(trace)],cwd=dest,text=True,capture_output=True,check=True);(dest/'draws.txt').write_text(r.stdout)
  logs[tag]=r.stdout
 assert logs['original']==logs['patched']
 rows=[json.loads(l) for l in (out/'patched/fixture.jsonl').open()]
 assert rows[0]['source']=='fixture'
 raw=[r for r in rows if r['type']=='draw']
 assert len(raw)==3000
 assert [r['raw'] for r in raw]==[int(x) for line in logs['original'].splitlines() for x in line.split(',')]
 assert all(r['stream']==('seed' if i%2==0 else 'global') for i,r in enumerate(raw))
 assert rows[-1]['offThreadDraws']==1
 assert sum(r['type']=='hit' for r in rows)==1 and sum(r['type']=='food-request' for r in rows)==1
 report={'status':'passed-portable-fixture','compiler':a.compiler,'rawDraws':len(raw),'identicalUnpatched':True,'configRejectCases':4,'offThreadDetection':True,'cursorHashStages':[r for r in rows if r['type']=='stage'],'scope':'Actual patched MTRand.cpp fixed-width Windows ABI projection + portable trace core, not real Board.'}
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=='__main__':main()
