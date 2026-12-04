#!/usr/bin/env python3
"""Pinned BubbleMgr + selected Board methods, scoped active-tick oracle.
No full native Board, audio backend, Widget scheduler or gameplay claim."""
import argparse,hashlib,json,pathlib,re,subprocess,runpy
P=pathlib.Path
prev=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))
extract=prev['extract'];digest=prev['digest']
pins={k:v for k,v in prev['PINS'].items() if k in ['SexyAppFramework/MTRand.cpp','SexyAppFramework/MTRand.h','WinFish/Board.cpp','WinFish/BubbleMgr.cpp']}
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('--native-source',required=True,type=P)
 ap.add_argument('--out',required=True,type=P)
 ap.add_argument('--compiler',default='g++')
 args=ap.parse_args();out=args.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for k,pin in pins.items():
  raw=(args.native_source/k).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  if digest(norm)!=pin:raise ValueError('Unpinned '+k)
  texts[k]=norm.decode('utf-8-sig');hashes.append(dict(file=k,rawSha256=digest(raw),normalizedSha256=pin))
 for name in ['MTRand.cpp','MTRand.h']:
  text=texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  text='#include <cstdint>\n#include <cstring>\n'+text
  text=text.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(text)
 board=texts['WinFish/Board.cpp'];bubble=texts['WinFish/BubbleMgr.cpp']
 # Preserve actual Sound ID adjacency and indices; external resource IDs
 # are represented by the corresponding symbolic enum value.
 res=(args.native_source/'WinFish/Res.h').read_bytes()
 norm=res.replace(b'\r\n',b'\n')
 if digest(norm)!=RES_PIN:raise ValueError('Unpinned Res.h')
 hashes.append(dict(file='WinFish/Res.h',rawSha256=digest(res),normalizedSha256=RES_PIN))
 enum=norm.decode('utf-8-sig').split('SOUND_AWOOGA_ID,',1)[1].split('RESOURCE_ID_MAX',1)[0]
 enum='enum { SOUND_AWOOGA_ID=262, '+enum+'};'
 names=re.findall(r'\bSOUND_[A-Z0-9]+_ID\b',enum)
 names=list(dict.fromkeys(x for x in names if x not in ['SOUND_START_ID','SOUND_END_ID']))
 constants='\n'.join('constexpr int '+x[:-3]+'='+x+';' for x in names)
 soundnames='\n'.join('case '+x+':return "'+x[6:-3]+'";' for x in names)
 pre=r"""
#include "MTRand.h"
#include <iostream>
#include <iomanip>
#include <vector>
#include <list>
#include <array>
#include <string>
#include <algorithm>
#include <cassert>
using namespace Sexy;
std::vector<std::array<uint32_t,4>> draws;
struct Traced {
 MTRand mt; uint32_t cursor=624,stream;
 Traced(uint32_t s,uint32_t n):mt(s),stream(n){}
 uint32_t Next(){uint32_t old=cursor,raw=mt.Next();cursor=cursor==624?1:cursor+1;draws.push_back({stream,old,cursor,raw});return raw;}
};
Traced* global;int Rand(){return global->Next();}
struct Rect {int mX,mY,mWidth,mHeight;Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};
struct Bubble {int mType,mShakeOffset;float mX,mY,mVY;Bubble();void Update();};
struct BubbleFish {float mVX,mX,mY;void Update(){assert(false);}};
typedef std::list<BubbleFish> BubbleFishList;
struct BubbleMgr {
 Rect mBubbleBounds{0,82,640,398},mBubbleFishBounds{0,0,640,480};
 int mMaxBubbles=0,mBubbleSpawnChance=0,mMaxFish=0,mFishSpawnChance=10;
 std::list<Bubble*> mBubbleList;BubbleFishList mFishList;
 void Update();void SpawnBubble(int,int);void SpawnRandomBubble();void SpawnRandomBubbleFish(){assert(false);}
};
"""
 pre+=enum+'\n'+constants+'\nconst char* soundName(int id){switch(id){'+soundnames+'default:assert(false);return "";}}\n'
 pre+=r"""
std::vector<int> sounds;
struct SoundInstance {int id;void AdjustPitch(int){}void SetVolume(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager {SoundInstance inst;SoundInstance* GetSoundInstance(int id){inst.id=id;return &inst;}};
struct App {Traced* mSeed;SoundManager* mSoundManager;void PlaySample(int s){sounds.push_back(s);}};
struct Board {
 App* mApp;BubbleMgr* mBubbleMgr;int mUpdateCnt=0;bool mBubbulatorShown=false,mIsBonusRound=false;
 int mSoundPlayedTimerArray[64];
 Board(App* app,BubbleMgr* mgr):mApp(app),mBubbleMgr(mgr){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 int GetSoundById(int s){return s;}
 void SpawnBubble(int,int);void SpawnRandomBubble();void Ambient();
 bool CanPlaySound(int,int);void PlaySample(int,int,double);
 void PlaySlurpSound(bool);void PlayChompSound(bool);void PlayPointsSound();void PlaySplashSound();void PlayZapSound();
};
"""
 speeds='\n'.join(re.findall(r'const float gBubbleParticleSpeed[1-6]\s*=\s*[^;]+;',bubble))
 if len(speeds.splitlines())!=6:raise ValueError('Bubble speeds')
 functions=[('Bubble::Bubble()','Bubble::Bubble()'),('void Bubble::Update()','void Bubble::Update()'),
 ('void BubbleMgr::Update()','void BubbleMgr::Update()'),('void BubbleMgr::SpawnBubble(int theX, int theY)','void BubbleMgr::SpawnBubble(int theX, int theY)'),('void BubbleMgr::SpawnRandomBubble()','void BubbleMgr::SpawnRandomBubble()')]
 body=speeds+'\n'+'\n'.join(dest+extract(bubble,src) for src,dest in functions)
 specs=['void Board::SpawnBubble(int theX, int theY)','void Sexy::Board::SpawnRandomBubble()','void Sexy::Board::PlayChompSound(bool flag)','void Sexy::Board::PlaySlurpSound(bool isVoracious)','void Sexy::Board::PlayPointsSound()','void Sexy::Board::PlaySplashSound()','void Sexy::Board::PlayZapSound()','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']
 body+='\n'+'\n'.join(s.replace('Sexy::','')+extract(board,s) for s in specs)
 cond='if (!mBubbulatorShown && mApp->mSeed->Next() % 1000 == 0)'
 body+='\nvoid Board::Ambient(){'+cond+extract(board,cond)+'}\n'
 # The native two-argument expression is executed, not rewritten. Probe
 # actual compiler order before choosing the TS mode.
 driver=r"""
std::pair<int,int> pairProbe(int x,int y){return {x,y};}
void row(int id,int tick,Board& b){
 std::cout<<"{\"id\":"<<id<<",\"tick\":"<<tick<<",\"bubbles\":[";
 bool first=true;for(auto p:b.mBubbleMgr->mBubbleList){
  if(!first)std::cout<<',';first=false;
  std::cout<<'['<<p->mType<<','<<p->mX<<','<<p->mY<<','<<p->mVY<<','<<p->mShakeOffset<<']';
 }
 std::cout<<"],\"sounds\":[";
 for(size_t i=0;i<sounds.size();i++){if(i)std::cout<<',';std::cout<<'"'<<soundName(sounds[i])<<'"';}
 std::cout<<"],\"draws\":[";
 for(size_t i=0;i<draws.size();i++){if(i)std::cout<<',';auto d=draws[i];std::cout<<'['<<d[0]<<','<<d[1]<<','<<d[2]<<','<<d[3]<<']';}
 std::cout<<"],\"timers\":[";
 int ids[]={SOUND_SLURP_ID,SOUND_CHOMP_ID,SOUND_POINTS_ID,SOUND_ZAP_ID,SOUND_ZZAM_ID,SOUND_RICOCHET_ID,SOUND_BUBBLES_ID};
 for(int i=0;i<7;i++){if(i)std::cout<<',';std::cout<<b.mSoundPlayedTimerArray[ids[i]-SOUND_START_ID];}
 std::cout<<"]}\n";sounds.clear();draws.clear();
}
int main(int argc,char**argv){
 std::cout<<std::setprecision(17);
 if(argc>1){
  MTRand a(17),b(17);
  auto result=pairProbe(a.Next()%22+150,a.Next()%6+400);
  int x=b.Next()%22+150,y=b.Next()%6+400;
  std::cout<<(result==std::make_pair(x,y)?"ltr":"rtl")<<"\n";return 0;
 }
 int id,initial,ticks;uint32_t seed,gseed;
 while(std::cin>>id>>seed>>gseed>>initial>>ticks){
  Traced r(seed,0),g(gseed,1);global=&g;SoundManager sm;App app{&r,&sm};BubbleMgr mgr;Board b(&app,&mgr);
  for(int i=0;i<initial;i++)b.SpawnRandomBubble();row(id,0,b);
  for(int tick=1;tick<=ticks;tick++){
   b.mUpdateCnt=tick;
   mgr.Update();b.Ambient();
   if(tick%17==0)b.SpawnBubble(200,85);
   if(tick%23==0)b.SpawnBubble(220,400);
   bool flag=tick%2==0;
   if(tick%2==0){b.PlaySlurpSound(tick%4==0);b.PlaySlurpSound(tick%4==0);}
   if(tick%3==0){b.PlayChompSound(flag);b.PlayChompSound(flag);}
   if(tick%4==0){b.mIsBonusRound=tick%8==0;b.PlayPointsSound();b.PlayPointsSound();b.mIsBonusRound=false;}
   if(tick%7==0){b.PlaySplashSound();b.PlaySplashSound();}
   if(tick%5==0){b.PlayZapSound();b.PlayZapSound();}
   row(id,tick,b);
  }
  for(auto p:mgr.mBubbleList)delete p;
 }
}
"""
 (out/'oracle.cpp').write_text(pre+body+driver)
 msvc=P(args.compiler).name.lower() in ['cl','cl.exe']
 cmd=[args.compiler,'/nologo','/std:c++17','/EHsc','/O2','MTRand.cpp','oracle.cpp','/Fe:oracle.exe'] if msvc else [args.compiler,'-std=c++17','-O2','MTRand.cpp','oracle.cpp','-o','oracle']
 cp=subprocess.run(cmd,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(cp.stdout+cp.stderr)
 if cp.returncode:raise RuntimeError(cp.stdout+cp.stderr)
 exe=out/('oracle.exe' if msvc else 'oracle')
 order=subprocess.run([str(exe),'probe'],capture_output=True,text=True,check=True).stdout.strip()
 cases=[]
 for seed in [0,1,17,101,2026,4357,5489,65537,0x80000000,0xffffffff]:
  for initial in [0,5,29,30,49,50]:
   cases.append(dict(id=len(cases),seed=seed,globalSeed=seed^0x9e3779b9,initial=initial,ticks=240,order=order))
 # Seeds chosen to trigger Board's first ambient draw after initial
 # coordinate draws, covering the full capacity and single free slot.
 for initial,seed in [[0, 474], [29, 853], [30, 3382], [49, 1610], [50, 726]]:
  cases.append(dict(id=len(cases),seed=seed,globalSeed=seed^0x9e3779b9,initial=initial,ticks=240,order=order))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(f"{c['id']} {c['seed']} {c['globalSeed']} {c['initial']} {c['ticks']}\n" for c in cases)
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:
  subprocess.run([str(exe)],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:
  subprocess.run(['node',str(P(__file__).with_name('native-runtime-web.mjs')),str(out/'cases.json')],stdout=f,check=True)
 diffs=[];count=ndraw=ambient=0;variants=set()
 from itertools import zip_longest
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for l,r in zip_longest(a,b):
   assert l is not None and r is not None
   x,y=json.loads(l),json.loads(r);count+=1;ndraw+=len(x['draws'])
   variants.update(x['sounds']);ambient+=x['sounds'].count('BUBBLES')
   if x!=y:diffs.append(dict(id=x['id'],tick=x['tick'],fields=[k for k in x if x[k]!=y.get(k)]))
 report=dict(status='matched-scoped' if not diffs else 'mismatch',scenarios=len(cases),rows=count,matched=count-len(diffs),draws=ndraw,ambientEvents=ambient,soundVariants=sorted(variants),diffs=diffs[:30],compiler=args.compiler,order=order,hashes=hashes,
 scope='Exact extracted BubbleMgr::Update, Bubble::Bubble/Update, Board::SpawnBubble/SpawnRandomBubble, Board ambient block and five sound methods + CanPlaySound/PlaySample; stubbed audio names, empty BubbleFish list; scripted operations, not full Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='hashes'},indent=2))
 if diffs:raise SystemExit(1)
RES_PIN='e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b'
if __name__=='__main__':main()
