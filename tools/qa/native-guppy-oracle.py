#!/usr/bin/env python3
"""Actual pinned Fish.cpp ordinary Adventure guppy, with isolated world.
Compiles native bodies; unsupported branches have nonexecuting assert stubs.
No full Board replay or original heap initialization claim."""
import argparse,hashlib,json,pathlib,random,subprocess
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206'}
def extract(s,signature):
 a=s.index('{',s.index(signature));b=a+1;depth=1
 while depth:
  depth+=(s[b]=='{')-(s[b]=='}');b+=1
 return s[a:b]
def cases():
 r=random.Random(0x47555050);out=[]
 def add(seed,x,y,frames,override=None,food=[],battle=0,cap=0,paused=False):
  out.append(dict(seed=seed,x=x,y=y,frames=frames,override=override,food=food,battle=battle,cap=cap,paused=paused))
 for seed in [0,1,17,101,2026,65537,0x7fffffff,0xffffffff]:
  for x,y in [(20,100),(275,240),(539,369),(620,539)]:
   add(seed,x,y,160)
 for state in [0,1,2,3,4,5,6,7,8,9,123]:
  for i in range(12):
   ov=dict(x=[10.125,174.75,250.75,539.875][i%4],y=[94.75,115.25,240.25,370.875][i%4],
      vx=[-3.1,0,1.5,4.2][i%4],vy=[-4,.5,2.75,4.5][i%4],prevVX=[1,-1,-1,1][i%4],
      state=state,direction=1 if i%2==0 else -1,specialTimer=[0,39,40,51][i%4],stateTimer=[0,19,20][i%3],
      nativeGuppyRate=i%6,swim=[0,18,19,11][i%4],turn=[0,1,-1,19][i%4],frame=2,
      hunger=[1,304,500,800][i%4],size=i%5,foodAte=i%6,foodNeeded=4,coinTicks=i%2*149,coinInterval=150,
      bought=0,eat=i%21,growth=i%11,speedyTimer=i%2*100,hungerFade=i%6,hungerWasVisible=i%2)
   add(r.getrandbits(32),200,200,72,ov,battle=i%4,paused=i%3==0)
 for i in range(144):
  # Near/outer/equal-distance/strict boundary and eligibility tests.
  ov=dict(x=200.25,y=200.75,vx=r.choice([-4,-.1,0,1,3.5]),vy=r.choice([-3,-.5,0,3.5]),prevVX=r.choice([-1,1]),
   state=i%10,direction=1,specialTimer=i%5,stateTimer=i%21,nativeGuppyRate=i%6,swim=i%20,turn=0,frame=0,
   hunger=[1,2,107,108,299,300,301,499,500,501,800,1000][i%12],size=i%5,foodAte=[0,3,4,56,59,60][i%6],
   foodNeeded=4,coinTicks=149,coinInterval=150,bought=0,eat=i%3*8,growth=0,speedyTimer=i%2*100,hungerFade=0,hungerWasVisible=0)
  def pellet(x,y,t,delay=0,picked=0):
   return dict(x=x,y=y,type=t,delay=delay,pickedUp=picked)
  foods=[pellet(245,210,i%3),pellet(220,220,(i+1)%3,i%2*2),pellet(220,220,(i+2)%3,0,i%3==0),
         pellet(205 if i%2 else 235,220,i%3)]
  add(r.getrandbits(32),200,200,40,ov,foods,battle=i%4,paused=i%7==0)
 for i in range(64):
  ov=dict(x=200.25,y=30,vx=-.1 if i%2 else 0,vy=18+i%5,prevVX=-1 if i%2 else 1,
   state=i%10,direction=1,specialTimer=40,stateTimer=i%21,nativeGuppyRate=0,swim=0,turn=0,frame=0,
   hunger=800,size=i%5,foodAte=0,foodNeeded=4,coinTicks=0,coinInterval=150,
   bought=45+i%10,eat=0,growth=0,speedyTimer=0,hungerFade=0,hungerWasVisible=0)
  add(r.getrandbits(32),200,30,70,ov,cap=[0,29,30,50][i%4])
 # Fully independent ordinary meal/growth/crown matrix. Include exact
 # strict collision edges, meal floor, outer animation and no eligibility.
 for size in range(5):
  for hunger in [100,300,301,499,500]:
   for quality in range(3):
    for variant in range(4):
     ov=dict(x=200.25,y=200.75,vx=.1,vy=-.5,prevVX=1,state=variant,direction=1,
      specialTimer=3,stateTimer=20,nativeGuppyRate=variant,swim=19,turn=0,frame=9,
      hunger=hunger,size=size,foodAte=3 if size<2 else 59,foodNeeded=4,coinTicks=149,coinInterval=150,
      bought=0,eat=0,growth=0,speedyTimer=0,hungerFade=0,hungerWasVisible=0)
     foods=[dict(x=235 if variant==0 else 220,y=220,type=quality,delay=0,pickedUp=0)]
     if variant==1:foods.insert(0,dict(x=245,y=210,type=0,delay=0,pickedUp=0))
     if variant==2:foods[0]['delay']=1
     if variant==3:foods[0]['pickedUp']=1
     add(r.getrandbits(32),200,200,12,ov,foods)
 return out

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--native-source',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');ap.add_argument('--actual-model',action='store_true');args=ap.parse_args()
 out=args.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(args.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  if hashlib.sha256(norm).hexdigest()!=pin:raise ValueError('Unpinned '+rel)
  hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()));texts[rel]=norm.decode('utf-8-sig')
 for name in ['MTRand.cpp','MTRand.h']:
  s='#include <cstdint>\n#include <cstring>\n'+texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  s=s.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(s)
 f=texts['WinFish/Fish.cpp'];go=texts['WinFish/GameObject.cpp'];board=texts['WinFish/Board.cpp'];bubble=texts['WinFish/BubbleMgr.cpp'];widget=texts['SexyAppFramework/Widget.cpp']
 pre=r"""
#include "MTRand.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <vector>
#include <memory>
#include <array>
using namespace Sexy;using std::abs;
enum{TYPE_GUPPY=0,TYPE_MEDIUM_GUPPY=1,TYPE_BIG_GUPPY=2,TYPE_STAR_GUPPY=3,TYPE_CROWNED_GUPPY=4,TYPE_OSCAR=5,TYPE_ULTRA=6,TYPE_GEKKO=7,TYPE_PENTA=8,TYPE_GRUBBER=9,
 SIZE_SMALL=0,SIZE_MEDIUM=1,SIZE_LARGE=2,SIZE_STAR=3,SIZE_CROWNED=4,GAMEMODE_VIRTUAL_TANK=1,PET_GUMBO=12,PET_NOSTRADAMUS=21,ALIEN_GUS=1,
 ROCKY=100,SANTA=101,KILGORE=102,COIN_SILVER_C=1,COIN_GOLD_C=2,COIN_DIAMOND=4,COIN_PEARL=6,
 SOUND_AWOOGA_ID=10,SOUND_GROW_ID=11,SOUND_CROWNED_ID=12,SOUND_EXPLODE_ID=13,SOUND_PRIMALSCREAM=14};
int gWadsworthTimer=0,gWadsworthX=0,gWadsworthY=0;bool gMerylActive=false;
std::vector<uint32_t> draws;
struct TraceRand{MTRand rng;TraceRand(uint32_t seed):rng(seed){}uint32_t Next(){auto n=rng.Next();draws.push_back(n);return n;}};
TraceRand* globalRand;
int Rand(){return globalRand->Next();}int Rand(int n){return globalRand->Next()%n;}
using Event=std::array<int,4>;std::vector<Event> events;
struct Board;struct Profile{bool mFinishedGame=false;};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0;bool mRelaxMode=false;Profile profile;Profile* mCurrentProfile=&profile;
 bool IsScreenSaver(){return false;}void PlaySample(int){assert(false);}};App* mApp;
struct Widget{
 int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mClip=false,mMouseVisible=false;
 void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);
};
struct GameObject:Widget{
 int mType=TYPE_GUPPY,mVirtualTankId=-1,mPreNamedTypeId=-1,mHunger=0,mHungerAnimationTimer=0,mHungerShowTreshold=300,mTimesFedToday=0,mMentalState=0;
 int mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mCanBeEatenDelay=0,mExoticDietFoodType=0,m0x118=0,mInvisibleTimer=0;
 bool mHungerShown=false,mVoracious=false,mSinging=false,mInvisible=false,mSpeedy=false,mRemoved=false;
 void* mMisslePtr=nullptr;
 void UpdateCounters();void UpdateHungerAnimCounter();void UpdateHungerCounter();void UpdateHungerState(bool);bool ShouldDie();bool IsHungryVisible();
 void UpdateHungerStateIfWasHungry(bool);void Unk02(bool);void VoraciousScream(int);void ShowInvisibility();void UpdateInvisible();
 bool CoinDropTimerPassed(int,int);bool RelaxModeCanDrop();int DetermineCoinDropT(int);
 void UpdateCrosshairAnimation(){assert(false);}bool UpdateMentalState(){assert(false);return false;}
 GameObject* FindNearestExoticFood(int,int){assert(false);return nullptr;}int ExoticFoodCollision(int,int){assert(false);return 0;}
};
struct Food:GameObject{int id=0,mPickedUp=0,mCantEatTimer=0,mExoticFoodType=0,mFoodType=0;void Remove();};
struct Alien:GameObject{int mAlienType=0;};
struct Fish:GameObject{
 // Explicit zero initialization for source's unassigned positive mVX.
 double mXD=0,mYD=0,mVX=0,mVY=0,mPrevVX=0,mSpeedMod=0,mUnusedVXWadsworthAddon=0;
 int mXDirection=0,m0x17c=0,mYMax=0,mYMin=0,mXMin=0,mXMax=0,mFoodAte=0,mFoodNeededToGrow=0,mSpecialMovementStateChangeTimer=0,mMovementStateChangeTimer=0,mSwimFrameCounter=0,mVXAbs=0,mAnimationFrameIndexFish=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,mGrowthAnimationTimer=0,mRainbowFishDeterminant=0,mCoinDropTimer=0,mMovementState=0,mCoinDropT=0,mBoughtTimer=0,mWadsworthVXModCounter=0,mUnusedTimer=0,mSize=0;
 bool mVirtualFish=false,mHasSpecialColors=false,mRainbowFish=false,mBeginner=false,mIsGuppy=false;
 void Init(int,int);void Update();bool Hungry();bool HungryBehavior();GameObject* FindNearestFood();void CollideWithFood();void DropCoin();void FishUpdateAnimation();bool CanEatFood(Food*);void OnFoodAte(GameObject*);
 void UpdateRainbow(){assert(false);}void RemoveFromGame(bool){mRemoved=true;}void Die(bool){mRemoved=true;events.push_back({6,mX,mY,0});}
 void FishOnGrow(){events.push_back({3,mSize,0,0});}
};
struct FishTypePet:Fish{int mFishTypePetType=0,m0x240=0;};
const float gBubbleParticleSpeed1=2,gBubbleParticleSpeed2=2.5,gBubbleParticleSpeed3=3,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=0;Bubble();};
struct BubbleMgr{std::vector<Bubble*> mBubbleList;void SpawnBubble(int,int);~BubbleMgr(){for(auto b:mBubbleList)delete b;}};
struct Board{
 int mTank=4,mLevel=4,m0x400=0,m0x500=0,m0x49c=0;bool mPause=false,mAlwaysShowWhenHungry=false,mShouldSave=false,mMessageShown[128]={},mPetsInTank[24]={};
 std::vector<Alien*> aliens;std::vector<int> bil;std::vector<Food*> foods;std::vector<FishTypePet*> pets;
 std::vector<Alien*>* mAlienList=&aliens;std::vector<int>* mBilaterusList=&bil;std::vector<Food*>* mFoodList=&foods;std::vector<FishTypePet*>* mFishTypePetList=&pets;
 BubbleMgr bubbleMgr;BubbleMgr* mBubbleMgr=&bubbleMgr;
 bool AliensInTank();bool IsFirstLevel(){return false;}
 void SpawnBubble(int,int);void DropCoin(int x,int y,int kind,void*,double,int){events.push_back({5,x,y,kind});}
 void PlaySlurpSound(bool){events.push_back({1,0,0,0});}
 void PlaySample(int sound,int,double){if(sound==SOUND_GROW_ID)events.push_back({4,0,0,0});else if(sound==SOUND_CROWNED_ID)events.push_back({7,0,0,0});else assert(false);}
 void ShowText(const char*,bool,int){assert(false);}
 void SpawnShot(int,int,int){assert(false);}GameObject* SpawnPet(int,int,int,bool,bool){assert(false);return nullptr;}
 bool HasAnyFish(){assert(false);return false;}void SpawnGuppyBought(){assert(false);}
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
};
int gUnkInt07=0;
void Food::Remove(){mRemoved=true;events.push_back({2,id,0,0});auto& xs=mApp->mBoard->foods;xs.erase(std::remove(xs.begin(),xs.end(),this),xs.end());}
"""
 # The full real functions below include branches outside the declared
 # scope; stubbed callbacks cannot be reached by the provided scenarios.
 bodies=[]
 def add(text,sig,outSig=None):bodies.append((outSig or sig)+extract(text,sig))
 add(widget,'void Widget::Move(int theNewX, int theNewY)')
 for sig in ['void GameObject::UpdateCounters()','void GameObject::UpdateHungerAnimCounter()','void GameObject::UpdateHungerCounter()','void GameObject::UpdateHungerState(bool theHungryShown)','bool GameObject::ShouldDie()','bool Sexy::GameObject::IsHungryVisible()','void Sexy::GameObject::UpdateHungerStateIfWasHungry(bool wasHungry)','void Sexy::GameObject::Unk02(bool flag)','void Sexy::GameObject::VoraciousScream(int theNum)','void GameObject::ShowInvisibility()','void Sexy::GameObject::UpdateInvisible()','bool Sexy::GameObject::CoinDropTimerPassed(int theCurrentTime, int theToPassTime)','bool Sexy::GameObject::RelaxModeCanDrop()','int Sexy::GameObject::DetermineCoinDropT(int supposedTime)']:
  add(go,sig,sig.replace('Sexy::',''))
 for sig in ['void Fish::Init(int theX, int theY)','void Fish::Update()','bool Fish::Hungry()','bool Fish::HungryBehavior()','GameObject* Fish::FindNearestFood()','void Fish::CollideWithFood()','void Fish::DropCoin()','void Fish::FishUpdateAnimation()','bool Fish::CanEatFood(Food* theFood)','void Sexy::Fish::OnFoodAte(GameObject* obj)']:
  add(f,sig,sig.replace('Sexy::',''))
 add(board,'bool Sexy::Board::AliensInTank()','bool Board::AliensInTank()')
 add(board,'void Board::SpawnBubble(int theX, int theY)')
 add(bubble,'void BubbleMgr::SpawnBubble(int theX, int theY)')
 add(bubble,'Bubble::Bubble()')
 driver=r"""
void output(int id,int tick,Fish& p,Board& b,const std::vector<Food>& fs,int oldBubbles){
 std::cout<<"{\"case\":"<<id<<",\"tick\":"<<tick<<",\"state\":["<<p.mX<<','<<p.mY<<','<<p.mXD<<','<<p.mYD<<','<<p.mVX<<','<<p.mVY<<','<<p.mPrevVX<<','<<p.mSpeedMod<<','<<p.mHunger<<','<<p.mSize<<','<<p.mFoodAte<<','<<p.mFoodNeededToGrow<<','<<p.mCoinDropTimer<<','<<p.mCoinDropT<<','<<p.mMovementState<<','<<p.mXDirection<<','<<p.mSpecialMovementStateChangeTimer<<','<<p.mMovementStateChangeTimer<<','<<p.mVXAbs<<','<<p.mSwimFrameCounter<<','<<p.mAnimationFrameIndexFish<<','<<p.mTurnAnimationTimer<<','<<p.mEatingAnimationTimer<<','<<p.mGrowthAnimationTimer<<','<<p.mBoughtTimer<<','<<p.mUpdateCnt<<','<<p.mSpeedySpeedState<<','<<p.mHungerAnimationTimer<<','<<p.mHungerShown<<','<<p.mRemoved<<"],\"draws\":[";
 for(size_t i=0;i<draws.size();i++){if(i)std::cout<<',';std::cout<<draws[i];}
 std::cout<<"],\"events\":[";for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';auto e=events[i];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
 std::cout<<"],\"foods\":[";for(size_t i=0;i<fs.size();i++){if(i)std::cout<<',';std::cout<<fs[i].mRemoved;}
 std::cout<<"],\"bubbles\":[";for(int i=oldBubbles;i<(int)b.bubbleMgr.mBubbleList.size();i++){if(i>oldBubbles)std::cout<<',';auto t=b.bubbleMgr.mBubbleList[i];std::cout<<'['<<t->mType<<','<<t->mX<<','<<t->mY<<','<<t->mVY<<']';}
 std::cout<<"]}\n";
}
int main(){
 std::cout<<std::setprecision(17);
 int id,x,y,frames,over,nt,battle,cap,paused;uint32_t seed;
 // Compiler actual argument order is probed using side effects.
 int counter=0;auto probe=[](int a,int b){return a<b;};bool ltr=probe(++counter,++counter);
 std::cerr<<(ltr?"ltr":"rtl")<<"\n";
 while(std::cin>>id>>seed>>x>>y>>frames>>over>>nt>>battle>>cap>>paused){
  draws.clear();events.clear();TraceRand rng(seed);globalRand=&rng;Board b;App app{&rng,&b};mApp=&app;
  Fish p;p.Init(x,y);p.mSize=0;
  if(over){
   int shown;std::cin>>p.mXD>>p.mYD>>p.mVX>>p.mVY>>p.mPrevVX>>p.mMovementState>>p.mXDirection
    >>p.mSpecialMovementStateChangeTimer>>p.mMovementStateChangeTimer>>p.mVXAbs>>p.mSwimFrameCounter>>p.mTurnAnimationTimer>>p.mAnimationFrameIndexFish
    >>p.mHunger>>p.mSize>>p.mFoodAte>>p.mFoodNeededToGrow>>p.mCoinDropTimer>>p.mCoinDropT>>p.mBoughtTimer>>p.mEatingAnimationTimer>>p.mGrowthAnimationTimer
    >>p.mSpeedySpeedState>>p.mHungerAnimationTimer>>shown;p.mHungerShown=shown;p.Move(p.mXD,p.mYD);
  }
  std::vector<Food> fs(nt);
  for(int i=0;i<nt;i++){auto& q=fs[i];q.id=i;q.mWidth=q.mHeight=40;std::cin>>q.mX>>q.mY>>q.mFoodType>>q.mCantEatTimer>>q.mPickedUp;b.foods.push_back(&q);}
  Alien alien;alien.mAlienType=battle==1?ALIEN_GUS:2;
  if(battle==1||battle==3)b.aliens.push_back(&alien);if(battle==2)b.bil.push_back(0);
  // Cap fixtures create placeholder bubbles without consuming live RNG.
  // Actual ctor calls are replayed on a separate RNG, then discarded.
  TraceRand dummy(1);globalRand=&dummy;auto init=draws;
  for(int i=0;i<cap;i++)b.bubbleMgr.mBubbleList.push_back(new Bubble());
  draws=init;globalRand=&rng;
  output(id,0,p,b,fs,cap);
  for(int tick=1;tick<=frames&&!p.mRemoved;tick++){
   draws.clear();events.clear();b.mPause=paused&&tick%11==0;
   int before=b.bubbleMgr.mBubbleList.size();p.Update();output(id,tick,p,b,fs,before);
  }
 }
}
"""
 # Determine evaluation order without relying on optimizer folding
 # of unsequenced arithmetic (C++17 indeterminately sequenced arguments).
 driver=driver.replace('int counter=0;auto probe=[](int a,int b){return a<b;};bool ltr=probe(++counter,++counter);','int counter=0;auto next=[&](){return ++counter;};auto probe=[](int a,int b){return a<b;};bool ltr=probe(next(),next());')
 (out/'oracle.cpp').write_text(pre+'\n'.join(bodies)+driver)
 cc=[args.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle']
 if P(args.compiler).name.lower() in ['cl','cl.exe']:cc=[args.compiler,'/nologo','/std:c++17','/EHsc','/O2','/fp:strict','oracle.cpp','MTRand.cpp','/Fe:oracle.exe']
 r=subprocess.run(cc,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=cases();(out/'cases.json').write_text(json.dumps(cs))
 keys=['x','y','vx','vy','prevVX','state','direction','specialTimer','stateTimer','nativeGuppyRate','swim','turn','frame','hunger','size','foodAte','foodNeeded','coinTicks','coinInterval','bought','eat','growth','speedyTimer','hungerFade','hungerWasVisible']
 with (out/'inputs.txt').open('w') as h:
  for i,c in enumerate(cs):
   h.write(' '.join(map(str,[i,c['seed'],c['x'],c['y'],c['frames'],int(c['override'] is not None),len(c['food']),c['battle'],c['cap'],int(c['paused'])]))+'\n')
   if c['override'] is not None:h.write(' '.join(str(c['override'][k]) for k in keys)+'\n')
   for q in c['food']:h.write(' '.join(map(str,[q['x'],q['y'],q['type'],q['delay'],int(q['pickedUp'])]))+'\n')
 exe=out/('oracle.exe' if P(args.compiler).name.lower() in ['cl','cl.exe'] else 'oracle')
 with (out/'inputs.txt').open() as h,(out/'native.jsonl').open('w') as o:
  result=subprocess.run([str(exe)],stdin=h,stdout=o,stderr=subprocess.PIPE,text=True,check=True,timeout=90)
 order=result.stderr.strip();assert order in ['rtl','ltr'],order
 with (out/'web.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-guppy-web.mjs')),str(out/'cases.json'),order],stdout=o,check=True,timeout=90)
 count=matched=raw=init=0;err=0;diffs=[];events=0;bubbles=0
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in zip_longest(a,b):
   if x is None or y is None:raise ValueError('row count')
   x,y=json.loads(x),json.loads(y);count+=1;raw+=len(x['draws']);init+=x['tick']==0;events+=len(x['events']);bubbles+=len(x['bubbles'])
   bad=[]
   for k in x:
    if k=='state':
     for i,(v,w) in enumerate(zip(x[k],y[k])):
      if i in [2,3,4,5,6,7]:
       err=max(err,abs(v-w))
       if abs(v-w)>1e-9:bad.append(k+str(i))
      elif v!=w:bad.append(k+str(i))
    elif x[k]!=y[k]:bad.append(k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(case=x['case'],tick=x['tick'],fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,initRows=init,rawDraws=raw,events=events,bubbles=bubbles,maxAbsoluteFloatError=err,compiler=args.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Actual extracted Fish/GameObject/Board bubble functions; ordinary non-VT guppy with supplied stationary food and alien flags, zero storage initial mVX, symbolic death/grow/audio/coin callbacks; not full Board.')
 if args.actual_model:
  with (out/'actual-model.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-guppy-model-web.mjs')),str(out/'cases.json'),order],stdout=o,check=True,timeout=90)
  actual=am=0;adiff=[]
  with (out/'native.jsonl').open() as aa,(out/'actual-model.jsonl').open() as bb:
   for x,y in zip_longest(aa,bb):
    if x is None or y is None:raise ValueError('actual model row count')
    x,y=json.loads(x),json.loads(y);actual+=1
    if x==y:am+=1
    elif len(adiff)<10:adiff.append(dict(case=x['case'],tick=x['tick'],fields=[k for k in x if x[k]!=y[k]],native=x,model=y))
  report['actualModel']=dict(rows=actual,matched=am,diffs=adiff,scope='Actual Tank1Model createOrdinaryGuppy/updateFish; supplied isolated world, symbolic slurp event before actual sound selection; no Board.tick')
  if actual!=am:report['status']='mismatch'
 (out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2))
 if report['status']!='matched-scoped':raise SystemExit(1)
if __name__=='__main__':main()
