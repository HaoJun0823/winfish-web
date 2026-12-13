#!/usr/bin/env python3
"""Source-pinned ordinary Tank4 Board invasion, constructor and warp projection.
Extracts the native phase, recursive SpawnAlien, constructors and Draw tail.
Fixed board state and one Draw per active phase; no native alien Update."""
import argparse,hashlib,json,pathlib,random,subprocess,re
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/Bilaterus.cpp': '93db59b157e9bbb75d21e009a7b23805d418f19a4b05dd1c9d430b9390ca54e9', 'WinFish/Bilaterus.h': '2ef203b8c380eafd5ee25d051506ceaab7b1d5e12b2735a44e03773e9bece06f', 'WinFish/BilaterusHead.cpp': '00edffca894f8521a70f61317738b8a11ea8495c8f647942821c58d1a14df564', 'WinFish/BilaterusHead.h': 'e879196117b5dea7e827d8fae52a63cd356cc24d83ad2e5be8c59e94dc64e2ec', 'WinFish/BilaterusBone.cpp': '11992a15b2ece9250fe549b770f0eb0cb34436cb78cd6e2531af45871552fb23', 'WinFish/BilaterusBone.h': '01941bf1c4725452de3ca30bda13b2584942e59027f1c7cef18f98cffc0423b5', 'WinFish/Shadow.cpp': '8c1d17d261e8e4864c22e4809bffdd27b8c1130b59957d162fe2e0b3a3a6c5a0', 'WinFish/Warp.cpp': '5ceb3263dfe4e076d1738180481a39009c01319199d9f2768f043c97808b95e3', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

def cases():
 r=random.Random(260508);cs=[]
 # The actual Tank4-3 and Tank4-4 invaders, including their follow-up pairs.
 # All start with explicit test crosshair coordinates. The full first
 # warning to spawn path uses new independently generated coordinates.
 for level,types in [(3,[4,10]),(4,[8,11])]:
  for kind in types:
   for blip in [0,1]:
    for timer in [278,276,226,225,101,2,1,0]:
     for blocked in [0,1,2,3]:
      cs.append(dict(level=level,kind=kind,blip=blip,timer=timer,blocked=blocked,
        frames=300 if timer>226 else timer+20 if timer>0 else 20,
        pause=blocked==3,seed=r.getrandbits(32),globalSeed=r.getrandbits(32),
        x=r.randrange(20,470),y=r.randrange(105,300),x2=r.randrange(20,470),y2=r.randrange(105,300)))
 # Every seed must enter the actual constructor path; include MT edge seeds,
 # both head swap branches, and adjacent warning/preview/spawn boundaries.
 for i in range(96):
  level=3+i%2;kind=([4,10] if level==3 else [8,11])[(i//2)%2]
  cs.append(dict(level=level,kind=kind,blip=i%3!=0,timer=1,blocked=0,frames=8,pause=False,
   seed=[0,1,17,101,2026,65537,4294967295,r.getrandbits(32)][i%8],globalSeed=r.getrandbits(32),x=200,y=150,x2=300,y2=260))
 return cs

PRE=r"""
#include "MTRand.h"
#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <memory>
#include <string>
#include <vector>
using namespace Sexy;
using uint=unsigned int;
enum {GAMEMODE_VIRTUAL_TANK=1,GAMEMODE_CHALLENGE=2,DIALOG_INFO=1,PET_NOSTRADAMUS=15,PET_CLYDE=5,PET_NIKO=1,PET_AMP=16,PET_BRINKLEY=22};
enum {IMAGE_CROSSHAIR=1};
struct Dialog{enum{BUTTONS_FOOTER};};
struct Color{Color(int,int,int,int=255){}};
struct Graphics{enum{DRAWMODE_ADDITIVE,DRAWMODE_NORMAL};void SetDrawMode(int){}void DrawImageCel(int,int,int,int){}};
std::string StrFormat(const char*,const char*){assert(false);return "";}
std::string GetCyraxEndGameString(int){assert(false);return "";}
std::vector<int> sounds;std::vector<uint32_t> draws;
struct TraceRand{MTRand rng;TraceRand(uint32_t seed):rng(seed){}uint32_t Next(){auto n=rng.Next();draws.push_back(n);return n;}};
TraceRand* globalRand=nullptr;uint32_t Rand(){return globalRand->Next();}
struct SoundInstance{int id;void SetVolume(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Board;struct GameObject;struct Shadow;struct Bilaterus;struct BilaterusHead;struct BilaterusBone;
struct WM{void AddWidget(GameObject*){}void BringToFront(GameObject*){}};
struct Profile{int mFinishedGameCount=1,mCyraxNum=0;};
struct App{
 TraceRand* mSeed;Board* mBoard;int mGameMode=0;bool mRelaxMode=false;
 Profile profile;Profile* mCurrentProfile=&profile;WM wm;WM* mWidgetManager=&wm;
 SoundManager snd;SoundManager* mSoundManager=&snd;
 bool Is3DAccelerated(){return false;}void PlaySample(int id){sounds.push_back(id);}
 void SomeMusicFunc(bool){}void SomeMusicPlayFunc(bool){}void PlayMusic(int,int){}
 void DoDialogUnkF(int,bool,const char*,const char*,const char*,int){assert(false);}
};App* mApp;
struct GameObject{
 int mX=0,mY=0,mWidth=0,mHeight=0,mType=-1;
 bool mClip=true,mMouseVisible=true,mVisible=true;Shadow* mShadowPtr=nullptr;
 virtual ~GameObject()=default;
};
struct OtherTypePet:GameObject{int mOtherTypePetType=0;};
struct FishTypePet:GameObject{int mFishTypePetType=0;};
struct SylvesterFish:GameObject{int mSize=0;};
struct Alien:GameObject{
 double mXD=0,mYD=0,mVX=0,mVY=0,mTargetVX=0,mTargetVY=0,mPrevVX=0,mSpeedMod=0,mHealth=0,mMaxHealth=0;
 int mSpawnAnimationTimer=0,mAnimIndex=0,mAlienType=0,mTurnAnimTimer=0,mHitFlashTimer=0,mChaseTargetDelay=0,mMissleLaunchTimer=0,mMissleReloadTime=0,mSpecialAnimTimer=0,
 mCyraxSpawnAlienTimer=0,mCyraxSpawnAlienThreshold=0,mCyraxSpawnMiniTimer=0,mCyraxSpawnMiniThreshold=0,mPsychosquidSwitchTimer=0,mPsychosquidSwitchThreshold=0,m0x1d4=0,mMovementChangeTimer=0,mSwimAnimTimer=0,mMovementState=0;
 bool mIsPsychosquidHealing=false,mWasPsychosquidHealing=false;
 Alien()=default;Alien(int,int,int);void SpawnWarp();
};
struct BilaterusHead:GameObject{
 Bilaterus* mBilaterus=nullptr;bool mHeadActive=false,m0x15c=false,m0x15d=false;
 double mXD=0,mYD=0,mVX=0,mVY=0,m0x1a0=0,m0x188=0,m0x190=0,m0x198=0,m0x1d8=0,m0x1e0=0,m0x1e8=0,m0x1f0=0,m0x1f8=0;
 int m0x1a8=0,m0x1b0=0,m0x1ac=0,m0x1b4=0,m0x1bc=0,m0x1c0=0,m0x1c4=0,m0x1c8=0,m0x1cc=0,m0x200=0,m0x1d4=0,m0x1d0=0,m0x1b8=0,m0x160=0;
 BilaterusHead(Bilaterus*,int,int,bool);void BHUnk01();
};
struct BilaterusBone:GameObject{
 Bilaterus* mBilaterus=nullptr;int mBoneId=0;
 double mXD=0,mYD=0,m0x170=0,m0x178=0,m0x198=0,m0x180=0,m0x188=0,m0x190=0,m0x1d8=0,m0x1e0=0,m0x1c8=0,m0x1d0=0;
 int m0x1a0=0,m0x1a8=0,m0x1a4=0,m0x1ac=0,m0x1c0=0,m0x1b0=0,m0x1b4=0,m0x1b8=0,m0x1bc=0,m0x1e8=0;
 BilaterusBone(Bilaterus*,int,int,int);void UpdateFollowPosAndVel();
};
using BoneList=std::vector<BilaterusBone*>;
struct Bilaterus:GameObject{
 BilaterusHead* mActiveHead=nullptr;BilaterusHead* mPassiveHead=nullptr;BoneList* mBoneList=nullptr;
 int m0x168=0,m0x170=0,m0x16c=0;bool m0x164=false;
 Bilaterus()=default;Bilaterus(int,int);void ChangeHead();void SpawnWarp();
 ~Bilaterus(){delete mActiveHead;delete mPassiveHead;if(mBoneList){for(auto b:*mBoneList)delete b;delete mBoneList;}}
};
struct Shadow:GameObject{
 GameObject* mObjectPtr=nullptr;int m0x160=0,mShadowSize=0;double m0x168=0;
 Shadow(int,GameObject*);
};
struct Warp:GameObject{int mExistenceCounter=0;Warp(int,int);};
struct Message{std::string mMessage;bool mIsBlinking=false;int mMessageTimer=0;Color mColor1{0,0,0},mColor2{0,0,0};};
struct Board{
 int mTank=4,mLevel=3,mAlienTimer=3000,mAlienExpect=4,mCrosshair1X=200,mCrosshair1Y=120,mCrosshair2X=300,mCrosshair2Y=180,
 mGameUpdateCnt=0,mUpdateCnt=0,m0x2c4=0,m0x45c=0,m0x3e4=0,mDropFoodDelay=0;
 bool mAlienAttractorShown=false,m0x4f4=false,m0x4ed=false,m0x4ec=false,mShouldSave=false,mPause=false;
 bool mMessageShown[64]={};int mPetsInTank[24]={};int mSoundPlayedTimerArray[64];
 Alien* mCyraxPtr=nullptr;Message message;Message* mMessageWidget=&message;WM wm;WM* mWidgetManager=&wm;
 std::vector<Alien*> aliens;std::vector<Alien*>* mAlienList=&aliens;
 std::vector<Bilaterus*> bil;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<GameObject*> missiles;std::vector<GameObject*>* mMissleList1=&missiles;
 std::vector<Shadow*> shadows;std::vector<Shadow*>* mShadowList=&shadows;
 std::vector<GameObject*> owned;std::vector<GameObject*> born;std::vector<Warp*> warps;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 ~Board(){for(auto p:owned)delete p;}
 void AddGameObject(GameObject* p){owned.push_back(p);if(auto a=dynamic_cast<Alien*>(p)){aliens.push_back(a);born.push_back(p);}else if(auto b=dynamic_cast<Bilaterus*>(p)){bil.push_back(b);born.push_back(p);}else if(auto s=dynamic_cast<Shadow*>(p))shadows.push_back(s);else if(auto w=dynamic_cast<Warp*>(p))warps.push_back(w);}
 void SortGameObjects(){}void Unk14(bool){}
 void NostradamusSneezeEffect(){assert(false);}bool IsTankAndLevelNB(int,int){return false;}
 void DetermineAlienSpawnCoordsVT(){assert(false);}void SetAlienExpectVT(){assert(false);}void RelaxModeConfig(){assert(false);}
 void SpawnAlien(int,int,int,bool);void MakeShadowForGameObject(GameObject*);void SpawnShadow(int,GameObject*);
 void PlaySample(int,int,double);void phase();void drawTail(Graphics*);
};
"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,level,kind,blip,timer,blocked,frames,pause,x,y,x2,y2;uint32_t seed,global;
 while(std::cin>>id>>level>>kind>>blip>>timer>>blocked>>frames>>pause>>seed>>global>>x>>y>>x2>>y2){
  draws.clear();sounds.clear();TraceRand rng(seed),grng(global);globalRand=&grng;Board b;App app{&rng,&b};mApp=&app;
  b.mLevel=level;b.mAlienExpect=kind;b.mAlienTimer=timer;b.mPetsInTank[13]=blip;
  b.mCrosshair1X=x;b.mCrosshair1Y=y;b.mCrosshair2X=x2;b.mCrosshair2Y=y2;
  Alien blocker;Bilaterus bilBlocker;GameObject missile;
  for(int t=0;t<frames;t++){
   draws.clear();sounds.clear();b.born.clear();b.warps.clear();b.mUpdateCnt=t+1;b.mGameUpdateCnt=t+1;
   // Independent fixture blocking the first 3 phase calls with one of the
   // three relevant native lists. No real alien movement is simulated.
   if(t==0){if(blocked==1)b.aliens.push_back(&blocker);if(blocked==2)b.bil.push_back(&bilBlocker);if(blocked==3)b.missiles.push_back(&missile);}
   if(t==3){if(blocked==1)b.aliens.clear();if(blocked==2)b.bil.clear();if(blocked==3)b.missiles.clear();}
   b.mPause=pause&&t%11==0;
   if(!b.mPause){
    if(b.message.mMessageTimer>0)b.message.mMessageTimer--;
    b.phase();Graphics g;b.drawTail(&g);
   }
   std::cout<<"{\"case\":"<<id<<",\"tick\":"<<t+1<<",\"state\":["<<b.mAlienTimer<<','<<b.mAlienExpect<<','<<b.mCrosshair1X<<','<<b.mCrosshair1Y<<','<<b.mCrosshair2X<<','<<b.mCrosshair2Y<<','<<b.m0x45c<<','<<b.m0x2c4<<','<<b.mMessageShown[46]<<','<<b.message.mMessageTimer<<"],\"message\":\""<<b.message.mMessage<<"\",\"births\":[";
   for(size_t i=0;i<b.born.size();i++){
    if(i)std::cout<<',';auto p=b.born[i];
    if(auto a=dynamic_cast<Alien*>(p)){
     std::cout<<'['<<a->mAlienType<<','<<a->mX<<','<<a->mY<<','<<a->mVX<<','<<a->mVY<<','<<a->mPrevVX<<','<<a->mHealth<<','<<a->mSpeedMod<<','<<a->mAnimIndex<<','<<a->mSpawnAnimationTimer<<','<<(a->mAlienType==ALIEN_PSYCHOSQUID?a->mMovementState:-1)<<']';
    }else if(auto q=dynamic_cast<Bilaterus*>(p)){
     auto a=q->mActiveHead,h=q->mPassiveHead;std::cout<<"[8,"<<a->mX<<','<<a->mY<<','<<a->m0x160<<','<<a->mVX<<','<<a->mVY<<','<<a->m0x1d8<<','<<h->m0x160<<','<<h->mVX<<','<<h->mVY<<','<<h->m0x1d8<<','<<q->m0x16c;
     for(auto bone:*q->mBoneList)std::cout<<','<<bone->mX<<','<<bone->mY;
     std::cout<<']';
    }
   }
   std::cout<<"],\"warps\":[";for(size_t i=0;i<b.warps.size();i++){if(i)std::cout<<',';auto p=b.warps[i];std::cout<<'['<<p->mX<<','<<p->mY<<']';}
   std::cout<<"],\"draws\":[";for(size_t i=0;i<draws.size();i++){if(i)std::cout<<',';std::cout<<draws[i];}
   std::cout<<"],\"sounds\":[";for(size_t i=0;i<sounds.size();i++){if(i)std::cout<<',';std::cout<<sounds[i];}
   std::cout<<"]}\n";
  }
 }
}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');p.add_argument('--warp-queue',action='store_true');p.add_argument('--scheduled-draw',action='store_true');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 for name in ['MTRand.cpp','MTRand.h']:
  s='#include <cstdint>\n#include <cstring>\n'+texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  s=s.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(s)
 res=texts['WinFish/Res.h'];chunk=res[res.index('SOUND_AWOOGA_ID,'):res.index('RESOURCE_ID_MAX',res.index('SOUND_AWOOGA_ID,'))]
 enum='enum {'+chunk.replace('SOUND_AWOOGA_ID,','SOUND_AWOOGA_ID=262,',1)+'\n};\n'
 names=[line.strip().rstrip(',').removesuffix('_ID') for line in chunk.splitlines() if line.strip().endswith('_ID,') and '=' not in line]
 enum+='enum {'+','.join(f'{k}={k}_ID' for k in names)+'};\n'
 enum+='enum '+extract(texts['WinFish/Alien.h'],'enum AlienTypes')+';\n'
 enum+='enum '+extract(texts['WinFish/GameObject.h'],'enum GameObjectTypes')+';\n'
 bodies=[]
 def add(file,sig):bodies.append(sig.replace('Sexy::','')+extract(texts['WinFish/'+file],sig))
 for file,sig in [
  ('Alien.cpp','Sexy::Alien::Alien(int theX, int theY, int theAlienType)'),
  ('Alien.cpp','void Sexy::Alien::SpawnWarp()'),
  ('Bilaterus.cpp','Bilaterus::Bilaterus(int theX, int theY)'),
  ('Bilaterus.cpp','void Sexy::Bilaterus::ChangeHead()'),
  ('Bilaterus.cpp','void Sexy::Bilaterus::SpawnWarp()'),
  ('BilaterusHead.cpp','void Sexy::BilaterusHead::BHUnk01()'),
  ('BilaterusBone.cpp','Sexy::BilaterusBone::BilaterusBone(Bilaterus* theBilaterus, int theX, int theY, int theBoneId)'),
  ('BilaterusBone.cpp','void Sexy::BilaterusBone::UpdateFollowPosAndVel()'),
  ('Shadow.cpp','Sexy::Shadow::Shadow(int theSize, GameObject* theObject)'),
  ('Warp.cpp','Sexy::Warp::Warp(int theX, int theY)'),
  ('Board.cpp','void Sexy::Board::SpawnAlien(int theType, int theX, int theY, bool unk)'),
  ('Board.cpp','void Board::MakeShadowForGameObject(GameObject* theObject)'),
  ('Board.cpp','void Sexy::Board::SpawnShadow(int theSize, GameObject* theObject)'),
  ('Board.cpp','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)')]:add(file,sig)
 sig='Sexy::BilaterusHead::BilaterusHead(Bilaterus* theBilaterus,int theX, int theY, bool active)'
 add('BilaterusHead.cpp',sig)
 board=texts['WinFish/Board.cpp'];update=extract(board,'void Board::Update()') if 'void Board::Update()' in board else extract(board,'void Sexy::Board::Update()')
 flash=update[update.index('if (m0x2c4 != 0)'):update.index('if (mPause || (mApp->mGameMode',update.index('if (m0x2c4 != 0)'))]
 sig='if (mAlienList->empty() && mBilaterusList->empty() && mMissleList1->empty())'
 phase=extract(update,sig)
 bodies.append('void Board::phase(){'+flash+sig+phase+'}')
 draw=extract(board,'void Board::Draw(Graphics* g)')
 tail=draw[draw.index('if (mAlienTimer < 1 || mAlienTimer > 225'): -1]
 bodies.append('void Board::drawTail(Graphics* g){'+tail+'}')
 driver=DRIVER
 if a.scheduled_draw:
  # Keep the old fixture as the default; change only event delivery.
  driver=driver.replace('pause,x,y,x2,y2;','pause,x,y,x2,y2,schedule;').replace('>>x2>>y2){','>>x2>>y2>>schedule){')
  driver=driver.replace('b.mUpdateCnt=t+1;b.mGameUpdateCnt=t+1;','b.mUpdateCnt=t+1;')
  driver=driver.replace('b.phase();Graphics g;b.drawTail(&g);','b.mGameUpdateCnt++;b.phase();')
  driver=driver.replace('   std::cout<<"{\\"case\\":"','   if(schedule==0||schedule==2||(schedule==1&&(t+1)%3==0)){Graphics g;b.drawTail(&g);if(schedule==2&&b.mPause){b.drawTail(&g);b.drawTail(&g);}}\n   std::cout<<"{\\"case\\":"',1)
 (out/'oracle.cpp').write_text(PRE+enum+'\n'.join(bodies)+driver)
 cc=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle'],cwd=out,capture_output=True,text=True)
 (out/'compile.log').write_text(cc.stdout+cc.stderr)
 if cc.returncode:raise RuntimeError(cc.stderr)
 cs=cases()
 if a.scheduled_draw:
  # Cover the timer275->spawn path and short boundary/blocked cases.
  # Pair every case's seed/coordinates across the four schedules.
  cs=[dict(v,schedule=schedule) for v in cs[:256] if v['timer'] in [276,225,2,1] for schedule in range(4)]
 (out/'cases.json').write_text(json.dumps(cs))
 idmap={};cur=261
 for line in chunk.splitlines():
  item=line.strip().rstrip(',')
  if '=' in item:continue
  if item.endswith('_ID'):cur+=1;idmap[item[6:-3]]=cur
 (out/'sound-map.json').write_text(json.dumps(idmap))
 with (out/'inputs.txt').open('w') as f:
  for i,c in enumerate(cs):f.write(' '.join(map(str,[i,*[int(c[k]) for k in ['level','kind','blip','timer','blocked','frames','pause','seed','globalSeed','x','y','x2','y2']],*([c['schedule']] if a.scheduled_draw else [])]))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-invasion-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json'),*(['--warp-queue'] if a.warp_queue else []),*(['--scheduled-draw'] if a.scheduled_draw else [])],stdout=h,check=True,timeout=120)
 count=matched=draws=births=warps=sounds=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;draws+=len(x['draws']);births+=len(x['births']);warps+=len(x['warps']);sounds+=len(x['sounds'])
   bad=[k for k in x if x[k]!=y.get(k)]
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,rawDraws=draws,births=births,warps=warps,sounds=sounds,compiler=a.compiler,hashes=hashes,diffs=diffs,scope='Extracted Board invasion phase, Draw preview tail, SpawnAlien, Alien/Bilaterus head and bone constructors, ChangeHead helpers, Shadow and Warp creation, PlaySample. Actual Web Board phase and spawn factory. Fixed ordinary Tank4 input; no alien Update, actual OS services, full native shadow capacity, or native render frequency.' if not a.scheduled_draw else 'Source invasion phase, native constructor/shadow/warp calls and actual Draw tail; four explicit schedules incl no Draw, actual Web Board.DrawFrame with synthetic command resources. Other model phases and alien motion isolated.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
