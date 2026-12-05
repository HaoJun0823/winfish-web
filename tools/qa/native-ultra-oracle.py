#!/usr/bin/env python3
"""Ultra source-pinned ordinary Adventure oracle, including native purchase.
Extracts actual Fish/Ultra/Board/Shadow/Shot bodies, uses explicit fixtures
for OS services and zero storage; not a full Board replay."""
import argparse,hashlib,json,pathlib,random,subprocess
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'WinFish/Oscar.cpp': '9067279db3348c661e502d0f4d418390a5d410133c45db2a4959be06f0101a1d', 'WinFish/Shot.cpp': '9ef7024ba9565ff2e35bdb621c86fef7df39bf27918671075989c5629223e06d', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/Shadow.cpp': '8c1d17d261e8e4864c22e4809bffdd27b8c1130b59957d162fe2e0b3a3a6c5a0', 'WinFish/Ultra.cpp': 'af7f155fef10af11a3dab4d4677eec131aa5d104232e355f53766890178e5140', 'WinFish/Ultra.h': 'b35c9523dd75997539d796b81921ba67b472dc39a52672f84aa53507811d8391', 'WinFish/Coin.h': 'e23924a719922e11636d86ff2a6223700e50f363f101a89a8cfb2aba3fec4c38'}
def extract(s,signature):
 a=s.index('{',s.index(signature));b=a+1;depth=1
 while depth:
  depth+=(s[b]=='{')-(s[b]=='}');b+=1
 return s[a:b]

KEYS=['x','y','vx','vy','prevVX','state','direction','specialTimer','stateTimer','nativeGuppyRate','swim','turn','frame','hunger','foodAte','foodNeeded','coinTicks','coinInterval','bought','eat','growth','speedyTimer','hungerFade','hungerWasVisible']

def cases():
 r=random.Random(260506);cs=[]
 def add(frames,ov=None,prey=(),battle=0,cap=0,paused=False,other=0,purchase=False,x=200,y=200):
  cs.append(dict(seed=r.getrandbits(32),globalSeed=r.getrandbits(32),x=x,y=y,frames=frames,override=ov,prey=list(prey),battle=battle,cap=cap,paused=paused,otherShots=other,purchase=purchase))
 def state(**kw):
  a=dict(x=200.25,y=200.75,vx=-.1,vy=-.5,prevVX=1,state=0,direction=1,specialTimer=3,stateTimer=0,nativeGuppyRate=0,swim=0,turn=0,frame=0,hunger=300,foodAte=0,foodNeeded=4,coinTicks=0,coinInterval=200,bought=0,eat=0,growth=0,speedyTimer=0,hungerFade=0,hungerWasVisible=0)
  a.update(kw);return a
 for i in range(64):add(80,battle=i%4,paused=i%3==0,x=r.randrange(540),y=r.randrange(75,371))
 for i in range(192):
  add(40,state(x=r.choice([-0.25,14.75,200.25,475.0,479.8,520.75]),y=r.choice([74.5,200.75,309.75,311.25]),state=[0,1,2,3,4,5,6,7,8,9,123][i%11],
   vx=r.choice([-5,-.1,0,1,4.5]),vy=r.choice([-3,-.5,0,3.5]),prevVX=r.choice([-1,1]),hunger=[1,301,499,500,800][i%5],
   specialTimer=[0,2,3,39,40,50,51][i%7],stateTimer=i%21,nativeGuppyRate=i%6,coinTicks=199,eat=i%21,swim=i%20,turn=[0,19,-19][i%3],growth=i%11,hungerFade=i%6,hungerWasVisible=i%2),battle=i%4,paused=i%7==0)
 # Strict collision boundaries, simultaneous prey and integer steering.
 for i in range(320):
  prey=[(200+[-40,-39,0,39,40,41,118,120,150,151][i%10],200+[10,11,50,90,91,110][i%6],5),
        (240,250,5),(241,251,5),(280,210,5)]
  add(32,state(hunger=[100,300,301,499,500,501][i%6],specialTimer=i%5,stateTimer=i%21,eat=i%3*8,
   vx=r.choice([-5,-.1,0,1,4.5]),vy=r.choice([-3,-.5,0,3.5]),hungerFade=i%6,hungerWasVisible=i%2),prey,battle=i%4,other=[0,17,19,20][i%4])
 # Native Board purchase includes shadow RNG and real argument order.
 for i in range(96):add(80,battle=i%4,cap=[0,28,29,30][i%4],paused=i%7==0,purchase=True)
 # Explicit edge contacts with a single candidate at exact integral mouth.
 for dx in [-150,-120,-119,-40,-39,39,40,69,70,71,150]:
  for dy in [-100,-80,-79,0,1,20,21]:
   add(2,state(x=200,y=200,vx=0,vy=0,specialTimer=0,hunger=100),[(280-dx,290-dy,5)])
 return cs

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--native-source',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');args=ap.parse_args()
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
 SOUND_AWOOGA_ID=10,SOUND_GROW_ID=11,SOUND_CROWNED_ID=12,SOUND_EXPLODE_ID=13,SOUND_PRIMALSCREAM=14,TYPE_FOOD=28,TYPE_SHOT=32,TYPE_SHADOW=31,JOHNNYV=103,COIN_TREASURE=7};
int gWadsworthTimer=0,gWadsworthX=0,gWadsworthY=0;bool gMerylActive=false;
std::vector<uint32_t> draws;std::vector<uint32_t> seedDraws;
struct TraceRand{MTRand rng;bool seedStream;TraceRand(uint32_t seed,bool s=false):rng(seed),seedStream(s){}uint32_t Next(){auto n=rng.Next();(seedStream?seedDraws:draws).push_back(n);return n;}};
TraceRand* globalRand;
int Rand(){return globalRand->Next();}int Rand(int n){return globalRand->Next()%n;}
using Event=std::array<int,4>;std::vector<Event> events;
struct Board;struct Shadow;struct Profile{bool mFinishedGame=false;};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0;bool mRelaxMode=false,m0x882=true;Profile profile;Profile* mCurrentProfile=&profile;
 bool IsScreenSaver(){return false;}void PlaySample(int){assert(false);}};App* mApp;
struct Widget{
 int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mClip=false,mMouseVisible=false;
 void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);
};
struct GameObject:Widget{
 int mType=TYPE_GUPPY,mVirtualTankId=-1,mPreNamedTypeId=-1,mHunger=0,mHungerAnimationTimer=0,mHungerShowTreshold=300,mTimesFedToday=0,mMentalState=0;
 int mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mCanBeEatenDelay=0,mExoticDietFoodType=0,m0x118=0,mInvisibleTimer=0;
 bool mHungerShown=false,mVoracious=false,mSinging=false,mInvisible=false,mSpeedy=false,mRemoved=false;
 void* mMisslePtr=nullptr;Shadow* mShadowPtr=nullptr;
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
 int id=-1;Fish()=default;Fish(int x,int y){Init(x,y);mSize=SIZE_SMALL;}void Init(int,int);void Update();virtual bool Hungry();virtual bool HungryBehavior();virtual GameObject* FindNearestFood();virtual void CollideWithFood();virtual void DropCoin();virtual void FishUpdateAnimation();bool CanEatFood(Food*);virtual void OnFoodAte(GameObject*);
 void UpdateRainbow(){assert(false);}void RemoveFromGame(bool);void Die(bool){mRemoved=true;events.push_back({6,mX,mY,0});}
 void FishOnGrow(){events.push_back({3,mSize,0,0});}
};
struct Oscar:Fish{
 void Init(int,int);void OnFoodAte(GameObject*) override;void DropCoin() override;bool Hungry() override;bool HungryBehavior() override;GameObject* FindNearestFood() override;void CollideWithFood() override;
 void SetFishColors(int,bool){assert(false);}
};
struct Ultra:Fish{
 Ultra(int,int);void Init();void OnFoodAte(GameObject*) override;void DropCoin() override;bool Hungry() override;bool HungryBehavior() override;GameObject* FindNearestFood() override;void CollideWithFood() override;void FishUpdateAnimation() override;
};
struct Shadow:GameObject{
 GameObject* mObjectPtr=nullptr;int m0x160=0,mShadowSize=0;double m0x168=1;
 Shadow(int,GameObject*);
};
struct Shot:GameObject{
 // Explicit initial storage convention: source reads mShotType before assignment.
 int m0x158=0,m0x15c=0,mShotType=0,m0x164=0,m0x168=0;
 Shot(int,int,int);void Update();void Remove(){mRemoved=true;}
};
bool gUnkBool06=false;
struct FishTypePet:Fish{int mFishTypePetType=0,m0x240=0;};
const float gBubbleParticleSpeed1=2,gBubbleParticleSpeed2=2.5,gBubbleParticleSpeed3=3,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=0;Bubble();};
struct BubbleMgr{std::vector<Bubble*> mBubbleList;void SpawnBubble(int,int);~BubbleMgr(){for(auto b:mBubbleList)delete b;}};
struct Board{
 int mTank=4,mLevel=4,m0x400=0,m0x500=0,m0x49c=0;bool mPause=false,mAlwaysShowWhenHungry=false,mShouldSave=false,mMessageShown[128]={},mPetsInTank[24]={};
 struct WM{void AddWidget(GameObject*){}} wm;WM* mWidgetManager=&wm;
 struct SongMgr{int Unk01(int){assert(false);return 0;}} song;SongMgr* mFishSongMgr=&song;
 std::vector<Oscar*> oscars;std::vector<Oscar*>* mOscarList=&oscars;
 std::vector<Ultra*> ultras;std::vector<Ultra*>* mUltraList=&ultras;int mMaxUltraCountEver=0;
 std::vector<Shadow*> shadows;GameObject* SpawnUltraBought();
 void AddGameObject(GameObject* obj){assert(obj->mType==TYPE_ULTRA);ultras.push_back(static_cast<Ultra*>(obj));}
 void MakeShadowForGameObject(GameObject* obj){assert(obj->mType==TYPE_ULTRA);shadows.push_back(new Shadow(2,obj));}
 void SortGameObjects(){}void StopFishSong(int){assert(false);}
 std::vector<Fish*> fish;std::vector<Fish*>* mFishList=&fish;std::vector<Shot*> shots;int otherShots=0;int tick=0,chompAt=-1000;
 std::vector<Alien*> aliens;std::vector<int> bil;std::vector<Food*> foods;std::vector<FishTypePet*> pets;
 std::vector<Alien*>* mAlienList=&aliens;std::vector<int>* mBilaterusList=&bil;std::vector<Food*>* mFoodList=&foods;std::vector<FishTypePet*>* mFishTypePetList=&pets;
 BubbleMgr bubbleMgr;BubbleMgr* mBubbleMgr=&bubbleMgr;
 bool AliensInTank();bool IsFirstLevel(){return false;}
 void SpawnBubble(int,int);void DropCoin(int x,int y,int kind,void*,double,int){events.push_back({5,x,y,kind});}
 void PlaySlurpSound(bool){events.push_back({1,0,0,0});}
 void PlaySample(int sound,int,double){if(sound==SOUND_GROW_ID)events.push_back({4,0,0,0});else if(sound==SOUND_CROWNED_ID)events.push_back({7,0,0,0});else assert(false);}
 void ShowText(const char*,bool,int){assert(false);}
 void SpawnShot(int x,int y,int type){
  if((int)shots.size()+otherShots>=20)return;
  shots.push_back(new Shot(x,y,type));
 }
 void PlayChompSound(bool){events.push_back({1,0,0,0});if(tick-chompAt>=3){chompAt=tick;mApp->mSeed->Next();}}
 ~Board(){for(auto p:shots)delete p;for(auto p:shadows)delete p;}GameObject* SpawnPet(int,int,int,bool,bool){assert(false);return nullptr;}
 bool HasAnyFish(){assert(false);return false;}void SpawnGuppyBought(){assert(false);}
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
};
int gUnkInt07=0;
void Food::Remove(){mRemoved=true;events.push_back({2,id,0,0});auto& xs=mApp->mBoard->foods;xs.erase(std::remove(xs.begin(),xs.end(),this),xs.end());}
void Fish::RemoveFromGame(bool){mRemoved=true;events.push_back({2,id,0,0});
 auto& xs=mApp->mBoard->fish;xs.erase(std::remove(xs.begin(),xs.end(),this),xs.end());
 auto& os=mApp->mBoard->oscars;os.erase(std::remove_if(os.begin(),os.end(),[&](Oscar* p){return p==this;}),os.end());
}

"""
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
 o=texts['WinFish/Oscar.cpp'];shot=texts['WinFish/Shot.cpp']
 for sig in ['void Sexy::Oscar::Init(int theX, int theY)','void Sexy::Oscar::OnFoodAte(GameObject* obj)','void Sexy::Oscar::DropCoin()','bool Sexy::Oscar::Hungry()','bool Sexy::Oscar::HungryBehavior()','GameObject* Sexy::Oscar::FindNearestFood()','void Sexy::Oscar::CollideWithFood()']:
  add(o,sig,sig.replace('Sexy::',''))
 u=texts['WinFish/Ultra.cpp']
 add(u,'Sexy::Ultra::Ultra(int theX, int theY)','Ultra::Ultra(int theX, int theY):Fish(theX,theY)')
 for sig in ['void Sexy::Ultra::Init()','void Sexy::Ultra::OnFoodAte(GameObject* obj)','void Sexy::Ultra::DropCoin()','bool Sexy::Ultra::Hungry()','bool Sexy::Ultra::HungryBehavior()','Sexy::GameObject* Sexy::Ultra::FindNearestFood()','void Sexy::Ultra::CollideWithFood()','void Sexy::Ultra::FishUpdateAnimation()']:
  add(u,sig,sig.replace('Sexy::',''))
 add(board,'GameObject* Sexy::Board::SpawnUltraBought()','GameObject* Board::SpawnUltraBought()')
 add(texts['WinFish/Shadow.cpp'],'Sexy::Shadow::Shadow(int theSize, GameObject* theObject)','Shadow::Shadow(int theSize, GameObject* theObject)')
 add(shot,'Sexy::Shot::Shot(int theX, int theY, int theType)','Shot::Shot(int theX, int theY, int theType)')
 add(shot,'void Sexy::Shot::Update()','void Shot::Update()')
 driver=r"""
void output(int id,int tick,Ultra& p,Board& b,const std::vector<Oscar>& fs,int before){
 std::cout<<"{\"case\":"<<id<<",\"tick\":"<<tick<<",\"state\":["<<p.mX<<','<<p.mY<<','<<p.mXD<<','<<p.mYD<<','<<p.mVX<<','<<p.mVY<<','<<p.mPrevVX<<','<<p.mSpeedMod<<','<<p.mHunger<<','<<p.mSize<<','<<p.mFoodAte<<','<<p.mFoodNeededToGrow<<','<<p.mCoinDropTimer<<','<<p.mCoinDropT<<','<<p.mMovementState<<','<<p.mXDirection<<','<<p.mSpecialMovementStateChangeTimer<<','<<p.mMovementStateChangeTimer<<','<<p.mVXAbs<<','<<p.mSwimFrameCounter<<','<<p.mAnimationFrameIndexFish<<','<<p.mTurnAnimationTimer<<','<<p.mEatingAnimationTimer<<','<<p.mGrowthAnimationTimer<<','<<p.mBoughtTimer<<','<<p.mUpdateCnt<<','<<p.mSpeedySpeedState<<','<<p.mHungerAnimationTimer<<','<<p.mHungerShown<<','<<p.mRemoved<<"],\"draws\":[";
 for(size_t i=0;i<draws.size();i++){if(i)std::cout<<',';std::cout<<draws[i];}
 std::cout<<"],\"seedDraws\":[";for(size_t i=0;i<seedDraws.size();i++){if(i)std::cout<<',';std::cout<<seedDraws[i];}
 std::cout<<"],\"events\":[";for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';auto e=events[i];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
 std::cout<<"],\"prey\":[";for(size_t i=0;i<fs.size();i++){if(i)std::cout<<',';std::cout<<fs[i].mRemoved;}
 std::cout<<"],\"bubbles\":[";for(int i=before;i<(int)b.bubbleMgr.mBubbleList.size();i++){if(i>before)std::cout<<',';auto t=b.bubbleMgr.mBubbleList[i];std::cout<<'['<<t->mType<<','<<t->mX<<','<<t->mY<<','<<t->mVY<<']';}
 std::cout<<"],\"shots\":[";for(size_t i=0;i<b.shots.size();i++){if(i)std::cout<<',';auto t=b.shots[i];std::cout<<'['<<t->mX<<','<<t->mY<<','<<t->m0x158<<','<<t->m0x168<<']';}
 std::cout<<"]}\n";
}
int main(){
 std::cout<<std::setprecision(17);int id,x,y,frames,over,nt,battle,cap,paused,other,purchase;uint32_t seed,global;
 int ctr=0;auto next=[&](){return ++ctr;};auto probe=[](int a,int b){return a<b;};std::cerr<<(probe(next(),next())?"ltr":"rtl")<<"\n";
 while(std::cin>>id>>seed>>global>>x>>y>>frames>>over>>nt>>battle>>cap>>paused>>other>>purchase){
  draws.clear();seedDraws.clear();events.clear();TraceRand rng(global),brng(seed,true);globalRand=&rng;Board b;b.otherShots=other;App app{&brng,&b};mApp=&app;
  std::unique_ptr<Ultra> owner(purchase?static_cast<Ultra*>(b.SpawnUltraBought()):new Ultra(x,y));Ultra& p=*owner;
  if(over){int shown;std::cin>>p.mXD>>p.mYD>>p.mVX>>p.mVY>>p.mPrevVX>>p.mMovementState>>p.mXDirection
    >>p.mSpecialMovementStateChangeTimer>>p.mMovementStateChangeTimer>>p.mVXAbs>>p.mSwimFrameCounter>>p.mTurnAnimationTimer>>p.mAnimationFrameIndexFish
    >>p.mHunger>>p.mFoodAte>>p.mFoodNeededToGrow>>p.mCoinDropTimer>>p.mCoinDropT>>p.mBoughtTimer>>p.mEatingAnimationTimer>>p.mGrowthAnimationTimer
    >>p.mSpeedySpeedState>>p.mHungerAnimationTimer>>shown;p.mHungerShown=shown;p.Move(p.mXD,p.mYD);}
  std::vector<Oscar> fs(nt);
  for(int i=0;i<nt;i++){auto& q=fs[i];q.id=i;std::cin>>q.mX>>q.mY>>q.mSize;q.mType=TYPE_OSCAR;b.oscars.push_back(&q);}
  Alien alien;alien.mAlienType=battle==1?ALIEN_GUS:2;
  if(battle==1||battle==3)b.aliens.push_back(&alien);if(battle==2)b.bil.push_back(0);
  TraceRand dummy(1);globalRand=&dummy;auto init=draws;
  for(int i=0;i<cap;i++)b.bubbleMgr.mBubbleList.push_back(new Bubble());
  draws=init;globalRand=&rng;output(id,0,p,b,fs,cap);
  for(int tick=1;tick<=frames&&!p.mRemoved;tick++){
   draws.clear();seedDraws.clear();events.clear();b.tick=tick;b.mPause=paused&&tick%11==0;
   int before=b.bubbleMgr.mBubbleList.size();p.Update();
   // Scoped shot updates after Oscar, with fixed prey and other shot count.
   for(auto s:b.shots)s->Update();
   for(auto it=b.shots.begin();it!=b.shots.end();)if((*it)->mRemoved){delete *it;it=b.shots.erase(it);}else ++it;
   output(id,tick,p,b,fs,before);
  }
 }
}

"""

 (out/'oracle.cpp').write_text(pre+'\n'.join(bodies)+driver)
 cc=[args.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle']
 r=subprocess.run(cc,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=cases();(out/'cases.json').write_text(json.dumps(cs))
 with (out/'inputs.txt').open('w') as h:
  for i,c in enumerate(cs):
   h.write(' '.join(map(str,[i,c['seed'],c['globalSeed'],c['x'],c['y'],c['frames'],int(c['override'] is not None),len(c['prey']),c['battle'],c['cap'],int(c['paused']),c['otherShots'],int(c['purchase'])]))+'\n')
   if c['override'] is not None:h.write(' '.join(str(c['override'][k]) for k in KEYS)+'\n')
   for q in c['prey']:h.write(' '.join(map(str,q))+'\n')
 with (out/'inputs.txt').open() as h,(out/'native.jsonl').open('w') as o:
  r=subprocess.run([str(out/'oracle')],stdin=h,stdout=o,stderr=subprocess.PIPE,text=True,check=True,timeout=90)
 order=r.stderr.strip();assert order in ['rtl','ltr'],order
 with (out/'web.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-ultra-model-web.mjs')),str(out/'cases.json'),order],stdout=o,check=True,timeout=90)
 count=matched=raw=init=events=bubbles=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as a,(out/'web.jsonl').open() as b:
  for x,y in zip_longest(a,b):
   if x is None or y is None:raise ValueError('row count')
   x,y=json.loads(x),json.loads(y);count+=1;raw+=len(x['draws'])+len(x['seedDraws']);init+=x['tick']==0;events+=len(x['events']);bubbles+=len(x['bubbles'])
   bad=[]
   for k in x:
    if k=='state':
     if len(x[k])!=len(y[k]):bad.append(k+' length')
     for i,(v,w) in enumerate(zip(x[k],y[k])):
      if i in [2,3,4,5,6,7]:
       err=max(err,abs(v-w))
       if abs(v-w)>1e-9:bad.append(k+str(i))
      elif v!=w:bad.append(k+str(i))
    elif x[k]!=y[k]:bad.append(k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(case=x['case'],tick=x['tick'],fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,initRows=init,rawDraws=raw,events=events,bubbles=bubbles,maxAbsoluteFloatError=err,compiler=args.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Actual extracted Fish::Update, Ultra constructor/Init/virtual hunger, prey, meal, coin and animation functions, Board::SpawnUltraBought, Shadow ctor, Shot ctor/update, shared GameObject and bubble functions versus actual Tank1Model. Fixed Oscar prey and battle flags, mapped shadow add/shot cap/audio/coin/death/Widget callbacks; explicit zero storage mVX and mShotType. Not full Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2))
 print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2))
 if report['status']!='matched-scoped':raise SystemExit(1)
if __name__=='__main__':main()
