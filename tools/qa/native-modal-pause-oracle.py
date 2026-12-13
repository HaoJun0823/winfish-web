#!/usr/bin/env python3
# PauseGame and delivered Board clock projection, source-pinned.
import argparse,hashlib,json,pathlib,subprocess,runpy
from itertools import zip_longest
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/MenuButtonWidget.cpp': 'e2a9d1c38805d4750d59987421323a7cea05ed7c0ecd5bf91e41262fd17627bf', 'WinFish/MessageWidget.cpp': 'ea4eb4b47ba238a5043fd0e9e27ef7af023ef2ea81691197903072edfc14de61', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5'}
PRE='\n#include <iostream>\n#include <string>\n#include <iomanip>\n#include <cassert>\nstruct Board;struct WidgetManager;\nenum{GAMEMODE_VIRTUAL_TANK=5};\nstruct WinFishApp{Board* mBoard=nullptr;WidgetManager* mWidgetManager=nullptr;int mGameMode=0;bool IsScreenSaver(){return false;}};\nWinFishApp* gSexyApp;\nbool gUnkBool02=false;\nstruct WidgetContainer{int mUpdateCnt=0;void Update();};\nstruct Widget:WidgetContainer{void Update();};\nstruct SongMgr{struct{int size(){return 0;}}mSongList;int resumes=0;void PausedGameDelaySong(){resumes++;}};\nstruct WidgetManager{bool left=false;int mLastMouseX=400,mLastMouseY=200;bool IsLeftButtonDown(){return left;}};\nstruct Board:Widget{\n WinFishApp* mApp;WidgetManager manager,*mWidgetManager=&manager;\n SongMgr songs,*mFishSongMgr=&songs;\n bool mPause=false,m0x4ec=false,m0x4ed=false;\n int mDropFoodDelay=0,mGameUpdateCnt=0,mMoney=200,labels=0;std::string label="200";\n void PauseGame(bool);\n void TickProjection();\n void UpdateMoneyLabelText(){labels++;label=std::to_string(mMoney);}\n void WidgetSetupVT(){}void Unk13(){}void DetermineAlienSpawnCoordsVT(){}void UpdateNikoPosition(){}void UpdateHasVirtualTankFish(){assert(false);}\n};\nstruct MenuButtonWidget:Widget{int m0x138=0,m0x13c=8;void Update();};\nstruct MessageWidget:Widget{WinFishApp* mApp;int mMessageTimer=0;void Update();};\n'
DRIVER='\nint main(){\n int id,delay,hatch,msg,steps;\n while(std::cin>>id>>delay>>hatch>>msg>>steps){\n  WinFishApp app;Board b;MenuButtonWidget s;MessageWidget m;\n  app.mBoard=&b;app.mWidgetManager=&b.manager;gSexyApp=&app;b.mApp=&app;m.mApp=&app;\n  b.mDropFoodDelay=delay;s.m0x13c=hatch;m.mMessageTimer=msg;\n  for(int step=0;step<steps;step++){\n   int op,arg;std::cin>>op>>arg;\n   if(op==0)b.PauseGame(bool(arg));\n   if(op==1){b.TickProjection();s.Update();m.Update();}\n   if(op==2){b.m0x4ec=bool(arg&1);b.m0x4ed=bool(arg&2);b.manager.left=bool(arg&4);}\n   if(op==3)b.manager.left=bool(arg);\n   if(op==4)b.mMoney=arg;\n   std::cout<<"{\\"case\\":"<<id<<",\\"step\\":"<<step<<",\\"paused\\":"<<(int)b.mPause<<",\\"tick\\":"<<b.mGameUpdateCnt<<",\\"widgetTick\\":"<<b.mUpdateCnt<<",\\"delay\\":"<<b.mDropFoodDelay<<",\\"feed\\":"<<(int)b.m0x4ec<<",\\"laser\\":"<<(int)b.m0x4ed<<",\\"left\\":"<<(int)b.manager.left<<",\\"hatch\\":"<<s.m0x13c<<",\\"menuActive\\":"<<s.m0x138<<",\\"menuWidget\\":"<<s.mUpdateCnt<<",\\"message\\":"<<m.mMessageTimer<<",\\"label\\":"<<std::quoted(b.label)<<"}\\n";\n  }\n }\n}\n'
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 bodies=[]
 def add(file,sig):bodies.append(sig.replace('Sexy::','')+extract(texts[file],sig))
 add('WinFish/Board.cpp','void Sexy::Board::PauseGame(bool shouldPause)')
 add('WinFish/MenuButtonWidget.cpp','void Sexy::MenuButtonWidget::Update()')
 add('WinFish/MessageWidget.cpp','void Sexy::MessageWidget::Update()')
 add('SexyAppFramework/Widget.cpp','void Widget::Update()')
 add('SexyAppFramework/WidgetContainer.cpp','void WidgetContainer::Update()')
 b=extract(texts['WinFish/Board.cpp'],'void Board::Update()')
 prefix=b[:b.index('mFishSongMgr->Update();')].lstrip('{').rstrip()
 # Use exact physical-left release statements, but omit gameplay
 # operations; scripted armed intervals never reach a repeat threshold.
 feed=extract(b,'if (m0x4ec)');laser=extract(b,'if (m0x4ed)')
 def clear(body):
  start=body.index('if (!isLeftBtnDown)');end=body.index('else if',start)
  return 'bool isLeftBtnDown = mWidgetManager->IsLeftButtonDown();'+body[start:end]
 incr=b[b.index('mGameUpdateCnt++;'):b.index('if (mGameUpdateCnt % 2048 == 0)')]
 bodies.append('void Board::TickProjection(){'+prefix+'if(m0x4ec){'+clear(feed)+'}if(m0x4ed){'+clear(laser)+'}'+incr+'}')
 (out/'oracle.cpp').write_text(PRE+'\n'+'\n'.join(bodies)+'\n'+DRIVER)
 r=subprocess.run([a.compiler,'-std=c++17','-O2','oracle.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=[]
 for delay in [0,1,12,36]:
  for hatch in [0,1,7,8]:
   for msg in [0,1,185]:
    ops=[[2,7],[0,1],[0,1],[1,0],[1,0],[3,0],[1,0],[4,500],[0,0],[0,0],[1,0],[2,7],[1,0],[3,0],[1,0],[2,3],[0,1],[1,0],[1,0],[0,0],[1,0]]
    cs.append(dict(delay=delay,hatch=hatch,message=msg,ops=ops))
 (out/'cases.json').write_text(json.dumps(cs))
 inputs=''.join(f"{i} {c['delay']} {c['hatch']} {c['message']} {len(c['ops'])}\n"+''.join(' '.join(map(str,op))+'\n' for op in c['ops']) for i,c in enumerate(cs))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-modal-pause-web.mjs')),str(out/'cases.json')],stdout=f,check=True)
 rows=matched=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None;x,y=json.loads(x),json.loads(y);rows+=1
   if x==y:matched+=1
   elif len(diffs)<8:diffs.append(dict(fields=[k for k in x if x[k]!=y.get(k)],native=x,web=y))
 report=dict(status='matched-scoped' if matched==rows else 'mismatch',cases=len(cs),rows=rows,matched=matched,hashes=hashes,compiler=a.compiler,diffs=diffs,scope='Actual PauseGame, Board clock/pause and physical-left release fragments, Widget base clock, actual MenuButtonWidget/MessageWidget Update. Actual Tank1Model setPaused/tick on stationary ordinary setup; unrelated native motion, VT, song, GUI and OS callbacks stubbed; held input intervals below repeat threshold.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
