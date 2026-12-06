#!/usr/bin/env python3
"""Pinned Board clock, ordinary BubbleMgr and draw-phase oracle.
No full native Board, audio backend, Widget scheduler or gameplay claim."""
import argparse,hashlib,json,pathlib,re,subprocess,runpy
P=pathlib.Path
prev=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))
extract=prev['extract'];digest=prev['digest']
pins={k:v for k,v in prev['PINS'].items() if k in ['SexyAppFramework/MTRand.cpp','SexyAppFramework/MTRand.h','WinFish/Board.cpp','WinFish/BubbleMgr.cpp']}
PIN_EXTRA={'WinFish/Board.h': '77ab537aebe5e0a20d4fe1a82b1bee80deb2659fca438a28de46a83a9553c683', 'WinFish/BubbleMgr.h': '9562c778d85fb73917d79ee0362743c6b787e3878b71dd319a3a45a666c2c2d0', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5', 'SexyAppFramework/Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'SexyAppFramework/Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465'}
for rel in ['WinFish/Board.h','WinFish/BubbleMgr.h','SexyAppFramework/Widget.cpp','SexyAppFramework/WidgetContainer.cpp','SexyAppFramework/Graphics.cpp','SexyAppFramework/Image.cpp']:
 pins[rel]=PIN_EXTRA[rel]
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

struct Color{int alpha;Color(int,int,int,int a=255):alpha(a){}};
struct Image{int id;};
Image light{1},mask{2},bubblesArt{3},crosshair{4};Image* IMAGE_TANKLIGHTING=&light,*IMAGE_BUBBLES=&bubblesArt,*IMAGE_CROSSHAIR=&crosshair;
enum {IMAGE_TANKMASK1_ID=1,GAMEMODE_VIRTUAL_TANK=1};
Image* GetImageById(int){return &mask;}
struct Graphics{
 enum{DRAWMODE_NORMAL,DRAWMODE_ADDITIVE};
 int mode=0,alpha=255;bool colorize=false;
 std::vector<std::array<int,7>> calls;
 Graphics()=default;Graphics(const Graphics& o):mode(o.mode),alpha(o.alpha),colorize(o.colorize){}
 void SetDrawMode(int m){mode=m;}void SetColorizeImages(bool b){colorize=b;}void SetColor(Color c){alpha=c.alpha;}
 void ClipRect(Rect){}
 void DrawImage(Image* im,int x,int y){calls.push_back({im->id,x,y,0,mode,colorize?alpha:255,0});}
 void DrawImageMirror(Image* im,int x,int y,bool mirror){calls.push_back({im->id,x,y,0,mode,colorize?alpha:255,mirror});}
 void DrawImageCel(Image* im,int x,int y,int cel){calls.push_back({im->id,x,y,cel,mode,colorize?alpha:255,0});}
};
struct WidgetContainer{int mUpdateCnt=0;void Update();};
struct Widget:WidgetContainer{void Update();};
struct Bubble {int mType,mShakeOffset;float mX,mY,mVY;Bubble();void Update();void Draw(Graphics*);};

struct BubbleFish {float mVX,mX,mY;void Update(){assert(false);}void Draw(Graphics*){assert(false);}};
typedef std::list<BubbleFish> BubbleFishList;
struct BubbleMgr {
 Rect mBubbleBounds{0,82,640,398},mBubbleFishBounds{0,0,640,480};
 int mMaxBubbles=0,mBubbleSpawnChance=0,mMaxFish=0,mFishSpawnChance=10;bool mClipBubbleFish=true;
 std::list<Bubble*> mBubbleList;BubbleFishList mFishList;
 void Update();void Draw(Graphics*);void SpawnBubble(int,int);void SpawnRandomBubble();void SpawnRandomBubbleFish(){assert(false);}
};
"""
 pre+=enum+'\n'+constants+'\nconst char* soundName(int id){switch(id){'+soundnames+'default:assert(false);return "";}}\n'
 pre+=r"""
std::vector<int> sounds;
struct SoundInstance {int id;void AdjustPitch(int){}void SetVolume(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager {SoundInstance inst;SoundInstance* GetSoundInstance(int id){inst.id=id;return &inst;}};
struct App {Traced* mSeed;SoundManager* mSoundManager;int mGameMode=0;void PlaySample(int s){sounds.push_back(s);}};
struct Board:Widget {
 App* mApp;BubbleMgr* mBubbleMgr;
 int mGameUpdateCnt=0,mDropFoodDelay=0,mCurrentBackgroundId=5,mAlienTimer=225,mAlienExpect=8,mTank=4,mCrosshair1X=200,mCrosshair1Y=123,mCrosshair2X=300,mCrosshair2Y=150;
 int mPetsInTank[24]={};float mTankLightingSpeeds[3]={};
 bool mPause=false,mBubbulatorShown=false,mIsBonusRound=false;
 void ClockUpdate();void DrawLight(Graphics*);void DrawPreview(Graphics*);void Overlay(Graphics*);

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
 ('void Bubble::Draw(Graphics* g)','void Bubble::Draw(Graphics* g)'),('void BubbleMgr::Draw(Graphics* g)','void BubbleMgr::Draw(Graphics* g)'),('void BubbleMgr::Update()','void BubbleMgr::Update()'),('void BubbleMgr::SpawnBubble(int theX, int theY)','void BubbleMgr::SpawnBubble(int theX, int theY)'),('void BubbleMgr::SpawnRandomBubble()','void BubbleMgr::SpawnRandomBubble()')]
 body=speeds+'\n'+'\n'.join(dest+extract(bubble,src) for src,dest in functions)
 specs=['void Board::SpawnBubble(int theX, int theY)','void Sexy::Board::SpawnRandomBubble()','void Sexy::Board::PlayChompSound(bool flag)','void Sexy::Board::PlaySlurpSound(bool isVoracious)','void Sexy::Board::PlayPointsSound()','void Sexy::Board::PlaySplashSound()','void Sexy::Board::PlayZapSound()','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']
 body+='\n'+'\n'.join(s.replace('Sexy::','')+extract(board,s) for s in specs)
 cond='if (!mBubbulatorShown && mApp->mSeed->Next() % 1000 == 0)'
 body+='\nvoid Board::Ambient(){'+cond+extract(board,cond)+'}\n'
 # Exact clock fragments from Board::Update. The ordinary fixture
 # omits input/song/cheat/other unrelated subsystems, not the pause gate.
 update=extract(board,'void Board::Update()')
 prefix=update[update.index('Widget::Update();'):update.index('int aLastMX')]
 delay=update[update.index('if (mDropFoodDelay != 0)'):update.index('if (mPause ||')]
 pause=update[update.index('if (mPause)\n'):update.index('mFishSongMgr->Update();')]
 lighting=update[update.index('mTankLightingSpeeds[0] -= 1.6;'):update.index('if (mApp->mGameMode == GAMEMODE_SANDBOX')]
 active=update[update.index('mGameUpdateCnt++;'):update.index('if (mGameUpdateCnt % 2048')]
 body+='\nvoid Board::ClockUpdate(){'+prefix+delay+pause+'mBubbleMgr->Update();'+lighting+active+'Ambient();}'
 body+='\nvoid WidgetContainer::Update()'+extract(texts['SexyAppFramework/WidgetContainer.cpp'],'void WidgetContainer::Update()')
 body+='\nvoid Widget::Update()'+extract(texts['SexyAppFramework/Widget.cpp'],'void Widget::Update()')
 bg=extract(board,'void Sexy::Board::DrawTankBackground(Graphics* g)')
 body+='\nvoid Board::DrawLight(Graphics* g){'+bg[bg.index('g->SetDrawMode(Graphics::DRAWMODE_ADDITIVE);'):bg.index('g->Translate(-aRandTransX')].rsplit('}',1)[0]+'}'
 draw=extract(board,'void Board::Draw(Graphics* g)')
 body+='\nvoid Board::DrawPreview(Graphics* g){'+draw[draw.index('if (mAlienTimer < 1 || mAlienTimer > 225'):]
 overlay=extract(board,'void Board::DrawOverlay1(Graphics* g)')
 body+='\nvoid Board::Overlay(Graphics* g){'+overlay[1:overlay.index('if (!mApp->IsScreenSaver())')]+'}'
 # The native two-argument expression is executed, not rewritten. Probe
 # actual compiler order before choosing the TS mode.
 driver=r"""
std::pair<int,int> pairProbe(int x,int y){return {x,y};}
void row(int id,int tick,Board& b){
 size_t priorSounds=sounds.size();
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
 std::cout<<"],\"clock\":["<<b.mUpdateCnt<<','<<b.mGameUpdateCnt<<','<<b.mDropFoodDelay;
 for(auto v:b.mTankLightingSpeeds)std::cout<<','<<v;
 Graphics gr;b.DrawLight(&gr);b.DrawPreview(&gr);b.Overlay(&gr);
 // DrawPreview can play SONAR; compare its cooldown and post-draw state
 // separately from sounds emitted before Draw.
 std::cout<<"],\"preview\":["<<b.mCrosshair1Y<<','<<b.mCrosshair2Y<<','<<b.mSoundPlayedTimerArray[SOUND_SONAR_ID-SOUND_START_ID]<<"],\"drawSounds\":[";
 // row prints pre-Draw sounds, so track suffix added by Draw.
 for(size_t i=priorSounds;i<sounds.size();i++){if(i>priorSounds)std::cout<<',';std::cout<<'"'<<soundName(sounds[i])<<'"';}
 std::cout<<"],\"paint\":[";
 for(size_t i=0;i<gr.calls.size();i++){if(i)std::cout<<',';std::cout<<'[';for(int j=0;j<7;j++){if(j)std::cout<<',';std::cout<<gr.calls[i][j];}std::cout<<']';}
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
 int id,initial,ticks,pattern,kind,blip;uint32_t seed,gseed;
 while(std::cin>>id>>seed>>gseed>>initial>>ticks>>pattern>>kind>>blip){
  Traced r(seed,0),g(gseed,1);global=&g;SoundManager sm;App app{&r,&sm};BubbleMgr mgr;Board b(&app,&mgr);
  for(int i=0;i<3;i++)b.mTankLightingSpeeds[i]=r.Next()%640;
  b.mAlienExpect=kind;b.mPetsInTank[13]=blip;
  b.mDropFoodDelay=36;
  for(int i=0;i<initial;i++)b.SpawnRandomBubble();row(id,0,b);
  for(int tick=1;tick<=ticks;tick++){
   b.mPause=pattern==0?false:pattern==1?tick%11<4:pattern==2?tick>=3&&tick<70:tick%2==0;
   b.ClockUpdate();
   if(tick%17==0)b.SpawnBubble(200,85);
   if(tick%23==0)b.SpawnBubble(220,400);
   bool flag=tick%2==0;
   if(tick%2==0){b.PlaySlurpSound(false);b.PlaySlurpSound(false);}
   if(tick%3==0){b.PlayChompSound(false);b.PlayChompSound(false);}
   if(tick%4==0){b.PlayPointsSound();b.PlayPointsSound();}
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
 for seed in [0,101,2026,65537,0xffffffff]:
  for i,initial in enumerate([0,5,29,30,49,50]):
   for pattern in [0,1,2,3]:
    cases.append(dict(id=len(cases),seed=seed,globalSeed=seed^0x9e3779b9,initial=initial,ticks=420,order=order,pattern=pattern,kind=[4,8,9,10,11,12][i],blip=int(i%3!=0)))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(f"{c['id']} {c['seed']} {c['globalSeed']} {c['initial']} {c['ticks']} {c['pattern']} {c['kind']} {c['blip']}\n" for c in cases)
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:
  subprocess.run([str(exe)],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:
  subprocess.run(['node',str(P(__file__).with_name('native-board-clock-web.mjs')),str(out/'cases.json')],stdout=f,check=True)
 diffs=[];count=ndraw=ambient=0;variants=set()
 from itertools import zip_longest
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for l,r in zip_longest(a,b):
   assert l is not None and r is not None
   x,y=json.loads(l),json.loads(r);count+=1;ndraw+=len(x['draws'])
   variants.update(x['sounds']);ambient+=x['sounds'].count('BUBBLES')
   if x!=y:diffs.append(dict(id=x['id'],tick=x['tick'],fields=[k for k in x if x[k]!=y.get(k)]))
 report=dict(status='matched-scoped' if not diffs else 'mismatch',scenarios=len(cases),rows=count,matched=count-len(diffs),draws=ndraw,ambientEvents=ambient,soundVariants=sorted(variants),diffs=diffs[:30],compiler=args.compiler,order=order,hashes=hashes,
 scope='Source fragments from ordinary Board::Update clock/pause/delay/light/ambient, actual Widget::Update, BubbleMgr update/draw, Bubble update/draw, Board lighting and preview draw, five sound methods and cooldowns. Fixed non-cheat world; mapped audio/graphics calls, not native full gameplay.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='hashes'},indent=2))
 if diffs:raise SystemExit(1)
RES_PIN='e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b'
if __name__=='__main__':main()
