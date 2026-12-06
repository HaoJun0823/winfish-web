#!/usr/bin/env python3
"""Source-pinned birth, protection and fish/targeted-missile removal oracle.
Native branches run with fixed stationary prey, explicit species dispatch,
mapped OS/ownership/corpse callbacks and the existing zero-storage Shot
convention. This is not a full original Board replay."""
import argparse,hashlib,json,pathlib,random,subprocess,math
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'WinFish/Shot.cpp': '9ef7024ba9565ff2e35bdb621c86fef7df39bf27918671075989c5629223e06d', 'WinFish/Food.cpp': '713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'WinFish/DeadAlien.cpp': '610448ce9b7c7cf6e283ff399f834a822c25179d83c3417a969b4fed756b1621', 'WinFish/DeadAlien.h': 'c7ad9ef9d1057ffdaa642b5b47ebbef535626f0ff0c2fb67d877023950be7d66', 'WinFish/WinFishCommon.cpp': 'd1c12e3b7fddd3d91e423391e273d47529e4ef693a700a11ba2cc8d9d9884696', 'WinFish/Missle.cpp': '7a6430df8fe3a8dced496031841542f34455acfd84c027ffbe7e55bf9fd7d208', 'WinFish/Missle.h': 'a833d8d21668ccc716d41af9ed2c873730e2d6ef06b1a0b1dadca171078ff75e', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be', 'WinFish/Bilaterus.cpp': '93db59b157e9bbb75d21e009a7b23805d418f19a4b05dd1c9d430b9390ca54e9', 'WinFish/Bilaterus.h': '2ef203b8c380eafd5ee25d051506ceaab7b1d5e12b2735a44e03773e9bece06f', 'WinFish/BilaterusHead.cpp': '00edffca894f8521a70f61317738b8a11ea8495c8f647942821c58d1a14df564', 'WinFish/BilaterusHead.h': 'e879196117b5dea7e827d8fae52a63cd356cc24d83ad2e5be8c59e94dc64e2ec', 'WinFish/BilaterusBone.cpp': '11992a15b2ece9250fe549b770f0eb0cb34436cb78cd6e2531af45871552fb23', 'WinFish/BilaterusBone.h': '01941bf1c4725452de3ca30bda13b2584942e59027f1c7cef18f98cffc0423b5', 'SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5', 'WinFish/Oscar.cpp': '9067279db3348c661e502d0f4d418390a5d410133c45db2a4959be06f0101a1d', 'WinFish/Ultra.cpp': 'af7f155fef10af11a3dab4d4677eec131aa5d104232e355f53766890178e5140', 'WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'WinFish/Fish.h': 'e7d1bc75385491425fb5bfe0659f16e767aaa5b247fe26eb337379e2e10df557', 'WinFish/Breeder.h': 'b62fb9516a7a218ec49e7ce65c54fb532088f576174413d1cd7171fe8480c444', 'WinFish/Oscar.h': 'b34003e9159701dcc76b3ba0bdc1326e1f9b021431d3e15b5a0ac3779fea2210', 'WinFish/Ultra.h': 'b35c9523dd75997539d796b81921ba67b472dc39a52672f84aa53507811d8391', 'WinFish/FishTypePet.h': '1301446cd179b1d87ea8404124f08b4ed270266b331349790edc2e3fe25ae637'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

def cases():
 r=random.Random(261208);cs=[]
 # birth source, mode, diet, ordinary (all other VT branches explicitly
 # projected), counter 0/1/40/150/255, paused frame.
 for source in [0,1]:
  for vt in [0,1]:
   for exotic in [0,1]:
    for delay in [0,1,2,40,150,255]:
     for paused in [0,1]:
      cs.append(dict(action=0,source=source,vt=vt,exotic=exotic,delay=delay,paused=paused,seed=r.getrandbits(32),globalSeed=r.getrandbits(32),kind=0,energy=0,cap=0,battle=0,other=0,x=200,y=200))
 # Explicit Remove, Die, classic/energy impact, reflected own-target
 # death, reflected cross-target death, and consumer phase.
 for action in range(1,10):
  for kind in [0,5,6,10]:
   for i in range(24):
    # Oscar eats only guppy; Ultra eats only Oscar.
    if action==7 and kind!=0 or action==8 and kind!=5:continue
    # Gash eats guppies, intentionally ignores mCanBeEatenDelay.
    if action==9 and kind!=0:continue
    cs.append(dict(action=action,source=0,vt=0,exotic=0,delay=[0,1,40,150,255,0][i%6],paused=0,seed=r.getrandbits(32),globalSeed=r.getrandbits(32),kind=kind,energy=i%2,cap=[0,17,19,20][i%4],battle=int(i%3==0 and action<=2),other=int(i%3==1),x=200,y=200))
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
#include <set>
#include <vector>
using namespace Sexy;using std::abs;
enum{SIZE_SMALL=0,PET_PREGO=3,JOHNNYV=1000,KILGORE=1001,GAMEMODE_VIRTUAL_TANK=1,COIN_DIAMOND=4,EXO_FOOD_PIZZA=3,EXO_FOOD_ICE_CREAM=4,EXO_FOOD_CHICKEN=5};
std::vector<int> sounds;std::vector<uint32_t> seedDraws,globalDraws;
using Event=std::array<int,4>;std::vector<Event> events;
struct TraceRand{MTRand rng;bool global;TraceRand(uint32_t seed,bool g=false):rng(seed),global(g){}uint32_t Next(){auto n=rng.Next();(global?globalDraws:seedDraws).push_back(n);return n;}};
TraceRand* globalRand=nullptr;int Rand(){return globalRand->Next();}
int gUnkInt03=0,gUnkInt07=0;
struct SoundInstance{int id;void SetVolume(double){}void AdjustPitch(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Board;struct GameObject;struct Alien;struct Shot;struct Food;struct Fish;struct DeadAlien;struct Bilaterus;struct BilaterusHead;struct BilaterusBone;
struct WM{void AddWidget(GameObject*){}void BringToFront(GameObject*){}void RemoveWidget(GameObject*){}};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0,mUpdateCount=0;bool mRelaxMode=false,m0x882=true;
 SoundManager snd;SoundManager* mSoundManager=&snd;WM wm;WM* mWidgetManager=&wm;
 void SafeDeleteWidget(GameObject*);bool CanAlienChaseAnyFish();bool IsScreenSaver(){return false;}void SomeMusicPlayFunc(bool){}
};App* mApp;
struct Widget{int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mMouseVisible=false;void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);};
struct Missle;
struct Shadow{void Remove(){assert(false);}};
struct GameObject:Widget{
 WM* mWidgetManager=nullptr;GameObject(){mWidth=mHeight=0;mWidgetManager=mApp?mApp->mWidgetManager:nullptr;}
 int mExoticDietFoodType=0,mHunger=299,mHungerAnimationTimer=0,mTimesFedToday=0,m0x118=0;bool mInvisible=false,mSinging=false,mVoracious=false;
 int mType=-1,mVirtualTankId=-1,mCanBeEatenDelay=0,mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,id=0;
 bool mRemoved=false,mClip=false;Missle* mMisslePtr=nullptr;Shadow* mShadowPtr=nullptr;
 virtual void Remove(){assert(false);}virtual ~GameObject()=default;
 void MarkDirty(){}void UpdateCounters();void Unk02(bool);bool IsHungryVisible();void UpdateHungerStateIfWasHungry(bool);void UpdateHungerState(bool){mHungerAnimationTimer=6;}void VoraciousScream(int){assert(!mVoracious);}bool UpdateMentalState(){assert(false);return false;}bool CanDropCoin();void ShowInvisibility(){}
 void UpdateCrosshairAnimation(){assert(false);}void RemoveHelper02(bool){assert(false);}
};
using GameObjectSet=std::set<GameObject*>;
struct Food:GameObject{int mCantEatTimer=0,mExoticFoodType=0,mFoodType=0;void Remove() override;};
struct Fish:GameObject{double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=1.6;int mSize=0,m0x1d0=9,m0x1d4=10,mCoinDropTimer=9,mCoinDropT=10,mEatingAnimationTimer=0,mFishTypePetType=PET_PREGO;
 bool WadsworthActive(){return false;}bool RelaxModeCanDrop(){return true;}bool GiveBirth(){return false;}
 void Remove() override;void RemoveFromGame(bool);void RemoveGuppy(bool);void RemoveOscar(bool);void RemoveUltra(bool);void RemoveBreeder(bool);void Die(bool);void DieFish(bool);void DieBreeder(bool);
 void DropBreeder();void DropPrego();void GashContact();GameObject* FindOscarFood();GameObject* FindUltraFood();void CollideOscarFood();void CollideUltraFood();void OscarMeal(GameObject*);void UltraMeal(GameObject*);
 GameObject* FindNearestExoticFood(int,int){assert(false);return nullptr;}int ExoticFoodCollision(int,int){assert(false);return 0;}
 void OnFoodAte(GameObject* o){if(mType==5)OscarMeal(o);else UltraMeal(o);}};
using Penta=Fish;using Grubber=Fish;using Oscar=Fish;using Ultra=Fish;using Gekko=Fish;using Breeder=Fish;
using FishTypePet=Fish;using OtherTypePet=Fish;

struct Graphics{};struct Image{};Image* IMAGE_BILATERUS=nullptr;
struct Rect{int mX,mY,mWidth,mHeight;Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};
namespace CoinTypes{enum{COIN_DIAMOND=4};}
struct BilaterusHead:GameObject{
 Bilaterus* mBilaterus=nullptr;bool m0x15c=false,m0x15d=false,mHeadActive=false;int m0x160=0;
 double mXD=0,mYD=0,mVX=0,mVY=0,m0x188=0,m0x190=0,m0x198=.8,m0x1a0=1;
 int m0x1a8=370,m0x1ac=10,m0x1b0=95,m0x1b4=540,m0x1b8=0,m0x1bc=40,m0x1c0=0,m0x1c4=0,m0x1c8=0,m0x1cc=0,m0x1d0=0,m0x1d4=100;
 double m0x1d8=100,m0x1e0=0,m0x1e8=0,m0x1f0=0,m0x1f8=0;int m0x200=12;
 BilaterusHead(Bilaterus*,int,int,bool);void UpdateHead();void UpdateAnimation();bool TakeHit(int,int);bool ShouldChaseTarget();GameObject* FindNearestTarget();void ChaseTarget();void Die(bool);void BHUnk01();void CheckCollision();void OnFoodAte(GameObject*);void Remove()override{Die(true);}
 void DrawHead(Graphics*,bool);void DrawHeadHelper(Graphics*,Image*,Rect&,bool){}
};
struct BilaterusBone:GameObject{
 Bilaterus* mBilaterus=nullptr;int mBoneId=0;
 double mXD=0,mYD=0,m0x170=0,m0x178=-.5,m0x180=0,m0x188=0,m0x190=.8,m0x198=1;
 int m0x1a0=370,m0x1a4=10,m0x1a8=95,m0x1ac=540,m0x1b0=0,m0x1b4=0,m0x1b8=0,m0x1bc=0,m0x1c0=100;
 double m0x1c8=0,m0x1d0=0,m0x1d8=0,m0x1e0=0;int m0x1e8=12;
 BilaterusBone(Bilaterus*,int,int,int);void UpdateBone();void UpdateFollowPosAndVel();void CheckCollision();void OnFoodAte(GameObject*);
};
using BoneList=std::vector<BilaterusBone*>;
struct Bilaterus:GameObject{
 BilaterusHead* mActiveHead=nullptr,*mPassiveHead=nullptr;BoneList* mBoneList=nullptr;
 bool m0x164=false;int m0x168=8,m0x16c=15,m0x170=0;
 Bilaterus(int,int);void Update();void ChangeHead();bool Shoot(int,int);void Remove(bool);void Remove()override{Remove(true);}
};

int gWadsworthTimer=0;enum{SIZE_LARGE=2};
struct Missle:GameObject{
 enum{MISSLE_CLASSIC,MISSLE_ENERGYBALL,MISSLE_BALL,MISSLE_BONE,MISSLE_HEAD1,MISSLE_HEAD2};
 double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=.8;int mMissleType=0,m0x194=1,m0x198=1,m0x1a8=0,m0x1ac=10,m0x17c=15,m0x180=0,m0x1a0=0;
 bool m0x190=false;GameObject* mTarget=nullptr;
 Missle(int,int,GameObject*,int);void Update();void Remove()override;void OnFoodAte(GameObject*);bool IsTargetless();void UpdateAnimations();bool ChaseTarget();bool CheckCollision();bool Shot(int,int);
};
struct Alien:GameObject{
 double mXD=0,mYD=0,mVX=3,mVY=0,mPrevVX=1,mSpeedMod=1.6,mHealth=100,mTargetVX=0,mTargetVY=0;
 int mAlienType=4,mAnimIndex=1,mSpawnAnimationTimer=0,mHitFlashTimer=0,mTurnAnimTimer=0,mSwimAnimTimer=0,mSpecialAnimTimer=0,mChaseTargetDelay=100,mMovementState=0,mMovementChangeTimer=20,m0x1d4=40,
 mPsychosquidSwitchTimer=0,mPsychosquidSwitchThreshold=0,mMissleLaunchTimer=0,mMissleReloadTime=75,mCyraxSpawnAlienTimer=0,mCyraxSpawnAlienThreshold=300,mCyraxSpawnMiniTimer=0,mCyraxSpawnMiniThreshold=75;
 bool mGusFoundFood=false,mIsPsychosquidHealing=false,mWasPsychosquidHealing=false;
 bool Shot(int,int);void Update();bool AlienUnk01();bool TankHasFish();GameObject* FindNearestFood();void ChaseBehavior();void CheckCollision();void OnFoodAte(GameObject*);void UpdateAnimations();void Remove(bool);void Remove()override{Remove(true);}
 GameObject* FindObjectToShoot();void CyraxDieCleanup(){assert(mAlienType==5||mAlienType==6);}
};
struct Shot:GameObject{
 // Read-before-assignment in source: this explicit fixture starts at zero.
 int mShotType=0,m0x158=0,m0x15c=0,m0x164=0,m0x168=0;
 Shot(int,int,int);void Update();void Remove()override;
};
const float gBubbleParticleSpeed1=2,gBubbleParticleSpeed2=2.5,gBubbleParticleSpeed3=3,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=0;Bubble();};
struct BubbleMgr{std::vector<Bubble*> mBubbleList;void SpawnBubble(int,int);~BubbleMgr(){for(auto b:mBubbleList)delete b;}};
struct Color{Color(int,int,int){}};
struct Message{int mMessageId=-1,mMessageTimer=0;std::string mMessage;bool mIsBlinking=false;Color mColor1{0,0,0},mColor2{0,0,0};};
struct DeadAlien:GameObject{
 int mAlienType=0,mTimer=0,m0x19c=0,mDeathAnimationIdx=0;double mXD=0,mYD=0,mVX=0,mVY=0,mOpacity=1;bool mFacingRight=false;
 DeadAlien(int,int,int,int,bool);void Update();void RemoveDeadAlien();bool DeadAlienUnk01();void Remove()override{RemoveDeadAlien();}
};
int InterpolateInt(int,int,int,int,bool);
struct Board:Widget{
 int mTank=4,m0x468=0,m0x474=0;bool mShouldSave=false,mAlwaysShowWhenHungry=false;
 bool mPause=false,m0x4ed=false,m0x4ec=false;int m0x500=0,m0x400=0,mAlienExpect=4,mDropFoodDelay=0,mGuppiesDeadCount=0;
 Alien* mCyraxPtr=nullptr;int mSoundPlayedTimerArray[64],m0x3e4=2;Message msg;Message* mMessageWidget=&msg;bool mMessageShown[128]={};
 GameObjectSet mGameObjectSet;std::vector<Food*> foods;std::vector<Food*>* mFoodList=&foods;
 std::vector<Fish*> fish,oscars,pentas,ultras,grubbers,gekkos,breeders,pets;
 std::vector<Fish*> *mFishList=&fish,*mOscarList=&oscars,*mPentaList=&pentas,*mUltraList=&ultras,*mGrubberList=&grubbers,*mGekkoList=&gekkos,*mBreederList=&breeders,*mFishTypePetList=&pets,*mOtherTypePetList=&pets;
 std::vector<Alien*> aliens;std::vector<Alien*>* mAlienList=&aliens;
 std::vector<Bilaterus*> bil;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<Missle*> missiles,fragments,ownedMissiles;std::vector<Missle*>* mMissleList1=&missiles;GameObject* mBoardOverlay2=nullptr;
 bool AliensInTank(){return !aliens.empty()||!bil.empty();}
 void PlayDieSound(int);void PlayPunchSound(int){assert(false);}
 void SpawnDeadFish(int x,int y,double,double,double,int,bool,Shadow*){events.push_back({4,x,y,0});}
 bool IsTankAndLevelNB(int,int){return false;}GameObject* GetGameObjectByVirtualId(int){assert(false);return nullptr;}
 Fish newborn;Fish* SpawnGuppy(int x,int y){newborn.mX=x;newborn.mY=y;newborn.mCanBeEatenDelay=0;fish.push_back(&newborn);return &newborn;}
 void GetExoticFoodsRequiredInTank(int* a){a[0]=0;}void GetExoticFoodsInTank(int* a){a[0]=0;}void PlayBirthSound(bool){}
 void StopFishSong(int){assert(false);}
 std::vector<Shot*> shots;std::vector<Shot*>* mShotList=&shots;std::vector<Shot*> ownedShots;
 BubbleMgr bm;BubbleMgr* mBubbleMgr=&bm;WM wm;WM* mWidgetManager=&wm;
 std::vector<DeadAlien*> bodies,ownedBodies;std::vector<DeadAlien*>* mDeadAlienList=&bodies;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 ~Board(){for(auto p:ownedShots)delete p;for(auto p:ownedBodies)delete p;for(auto p:ownedMissiles)delete p;}
 void AddGameObject(GameObject* p){if(auto s=dynamic_cast<Shot*>(p)){shots.push_back(s);ownedShots.push_back(s);}else if(auto d=dynamic_cast<DeadAlien*>(p)){bodies.push_back(d);ownedBodies.push_back(d);}else if(auto m=dynamic_cast<Missle*>(p)){(m->IsTargetless()?fragments:missiles).push_back(m);ownedMissiles.push_back(m);}else assert(false);}
 void RemoveGameObjectFromLists(GameObject* p,bool){
  mGameObjectSet.erase(p);
  auto erase=[&](auto& xs){xs.erase(std::remove_if(xs.begin(),xs.end(),[&](auto x){return x==p;}),xs.end());};
  if(auto f=dynamic_cast<Food*>(p))events.push_back({1,f->id,0,0});
  else if(auto f=dynamic_cast<Fish*>(p))events.push_back({2,f->id,0,0});
  else if(auto m=dynamic_cast<Missle*>(p))events.push_back({5,m->id,0,0});
  erase(foods);erase(fish);erase(oscars);erase(pentas);erase(ultras);erase(grubbers);erase(gekkos);erase(breeders);erase(aliens);erase(shots);erase(bodies);erase(missiles);erase(fragments);erase(bil);
 }
 bool HasAnyFish();void Unk12();void Unk14(bool){}void SortGameObjects(){}
 void SpawnBubble(int,int);void SpawnShot(int,int,int);
 void DropCoin(int x,int y,int kind,void*,double,int){events.push_back({3,x,y,kind});}
 void SpawnMissle(int,int,GameObject*,int);
 void SpawnAlien(int,bool){assert(false);}void CyraxSpawnMiniAlien(int,int){assert(false);}
 void SpawnLaserShot(int,int){assert(false);}void SpawnDeadAlien(int,int,int,int,bool);
 void ResetMessageWidget(int);void ShowText(std::string,bool,int);
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
 void PlaySample(int,int,double);bool CanPlaySound(int,int);void PlaySlurpSound(bool);void PlayChompSound(bool);
};
void App::SafeDeleteWidget(GameObject* p){p->mRemoved=true;}
void Fish::RemoveFromGame(bool flag){if(mType==5)RemoveOscar(flag);else if(mType==6)RemoveUltra(flag);else if(mType==10)RemoveBreeder(flag);else RemoveGuppy(flag);}
void Fish::Die(bool flag){if(mType==10)DieBreeder(flag);else DieFish(flag);}

"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,action,source,vt,exotic,delay,paused,kind,energy,cap,battle,other,x,y;uint32_t seed,global;
 while(std::cin>>id>>action>>source>>vt>>exotic>>delay>>paused>>seed>>global>>kind>>energy>>cap>>battle>>other>>x>>y){
  TraceRand rng(seed),grng(global,true);globalRand=&grng;mApp=nullptr;Board b;App app{&rng,&b};mApp=&app;
  b.mPause=paused;app.mGameMode=vt?GAMEMODE_VIRTUAL_TANK:0;
  Fish f;f.mType=kind;f.id=0;f.mX=x;f.mY=y;f.mXD=x;f.mYD=y;f.mWidth=f.mHeight=kind==TYPE_ULTRA?160:80;f.mCanBeEatenDelay=delay;
  Fish second;second.id=1;second.mType=TYPE_OSCAR;second.mX=second.mXD=200;second.mY=second.mYD=200;second.mWidth=second.mHeight=80;second.mCanBeEatenDelay=255;
  Fish remote;remote.id=2;remote.mType=TYPE_GUPPY;remote.mX=remote.mXD=500;remote.mY=remote.mYD=95;remote.mWidth=remote.mHeight=80;
  Alien a;a.mAlienType=ALIEN_BALROG;a.mX=a.mXD=160;a.mY=a.mYD=160;a.mWidth=a.mHeight=160;
  int newborn=-1,afterDelay=-1,nearest=-1;
  if(action==0){
   f.mSize=SIZE_LARGE;f.mExoticDietFoodType=exotic;
   // Breeder::DropCoin is reached only after the Update pause check.
   if(!paused){f.UpdateCounters();if(source==0)f.DropBreeder();else f.DropPrego();}
   newborn=b.fish.empty()?-1:b.newborn.mCanBeEatenDelay;
   afterDelay=f.mCanBeEatenDelay;
  }else{
   (kind==TYPE_GUPPY?b.fish:kind==TYPE_OSCAR?b.oscars:kind==TYPE_ULTRA?b.ultras:b.breeders).push_back(&f);b.mGameObjectSet.insert(&f);
   if(battle)b.aliens.push_back(&a);
   if(other){b.fish.push_back(&remote);b.mGameObjectSet.insert(&remote);}
   if(action==6){b.oscars.push_back(&second);b.mGameObjectSet.insert(&second);if(other){remote.mType=TYPE_GUPPY;}}
   for(int j=0;j<cap;j++)b.AddGameObject(new Shot(0,0,1));
   // Use exact source missile constructor and SpawnMissle association.
   b.SpawnMissle((kind==TYPE_ULTRA?x+40:x),(kind==TYPE_ULTRA?y+40:y),&f,energy?Missle::MISSLE_ENERGYBALL:Missle::MISSLE_CLASSIC);
   Missle* own=b.missiles.back();own->id=10;
   if(other){b.SpawnMissle(100,110,&remote,Missle::MISSLE_CLASSIC);b.missiles.back()->id=11;}
   if(action==5||action==6){
    // Reflected ball is attached to either the colliding fish or a
    // separate live remote fish. Native CheckCollision scans all species.
    if(action==6&&other){
     own->mTarget->mMisslePtr=nullptr;
     auto q=b.missiles.back();q->mTarget=&f;f.mMisslePtr=q;own->mTarget=&remote;remote.mMisslePtr=own;
    }
    own->mMissleType=Missle::MISSLE_ENERGYBALL;own->m0x190=true;own->mVX=1.5;own->mVY=-.5;own->m0x17c=0;
   }
   // Compare only the action's draws, not fixture setup.
   rng.rng=MTRand(seed);grng.rng=MTRand(global);seedDraws.clear();globalDraws.clear();sounds.clear();events.clear();app.mUpdateCount=b.mUpdateCnt=10;
   if(action==1)f.Remove();
   else if(action==2)f.Die(true);
   else if(action==3||action==4||action==5||action==6)own->Update();
   else if(action==7||action==8){
    Fish hunter;hunter.mType=action==7?TYPE_OSCAR:TYPE_ULTRA;hunter.mSize=hunter.mType;hunter.mXD=action==7?x:x-40;hunter.mYD=action==7?y:y-50;hunter.mX=hunter.mXD;hunter.mY=hunter.mYD;
    GameObject* p=action==7?hunter.FindOscarFood():hunter.FindUltraFood();nearest=p?1:0;
    if(p){if(action==7)hunter.CollideOscarFood();else hunter.CollideUltraFood();}
   }else if(action==9){
    // Actual hungry-Gash contact block, extracted below. No protection
    // predicate, removes fish before PlayChompSound.
    Fish pet;pet.mXD=x;pet.mYD=y;pet.mCoinDropT=10;pet.mCoinDropTimer=11;pet.GashContact();
   }
   std::cout<<"{\"case\":"<<id<<",\"newborn\":"<<newborn<<",\"delay\":"<<afterDelay<<",\"dead\":"<<f.mRemoved<<",\"feedDelay\":"<<b.mDropFoodDelay<<",\"foundPrey\":"<<nearest<<",\"own\":["<<own->mXD<<','<<own->mYD<<','<<own->mVX<<','<<own->mVY<<','<<own->mUpdateCnt<<','<<own->m0x17c<<','<<own->m0x194<<','<<own->mRemoved<<"],\"targets\":[";
   for(size_t j=0;j<b.missiles.size();j++){if(j)std::cout<<',';std::cout<<b.missiles[j]->mTarget->id;}
   std::cout<<"],\"shots\":[";
   for(size_t j=cap;j<b.shots.size();j++){if(j>size_t(cap))std::cout<<',';auto q=b.shots[j];std::cout<<'['<<q->mX<<','<<q->mY<<','<<q->m0x168<<','<<q->mShotType<<']';}
   std::cout<<"],\"events\":[";
   for(size_t j=0;j<events.size();j++){if(j)std::cout<<',';auto e=events[j];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
   auto arr=[](const auto& v){for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}};
   std::cout<<"],\"seed\":[";arr(seedDraws);std::cout<<"],\"global\":[";arr(globalDraws);std::cout<<"],\"sounds\":[";arr(sounds);std::cout<<"]}\n";continue;
  }
  std::cout<<"{\"case\":"<<id<<",\"newborn\":"<<newborn<<",\"delay\":"<<afterDelay<<"}\n";
 }
}
"""

def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');p.add_argument('--shot-queue',action='store_true');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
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
 def add(file,sig,replace=None):
  name=sig.replace('Sexy::','')
  if replace:name=name.replace(*replace)
  bodies.append(name+extract(texts[file],sig))
 for sig in ['void Sexy::Alien::Update()','bool Sexy::Alien::Shot(int x, int y)','Sexy::GameObject* Sexy::Alien::FindObjectToShoot()','bool Sexy::Alien::TankHasFish()','bool Sexy::Alien::AlienUnk01()','Sexy::GameObject* Sexy::Alien::FindNearestFood()','void Sexy::Alien::ChaseBehavior()','void Sexy::Alien::CheckCollision()','void Sexy::Alien::OnFoodAte(GameObject* obj)','void Sexy::Alien::UpdateAnimations()','void Sexy::Alien::Remove(bool removeShadow)']:add('WinFish/Alien.cpp',sig)
 for sig in ['void Sexy::Board::SpawnMissle(int theX, int theY, GameObject* theTarget, int theType)','void Sexy::Board::PlayDieSound(int theObjType)','void Board::ShowText(std::string aText, bool aFlag, int anID)','void Sexy::Board::ResetMessageWidget(int unk)','void Sexy::Board::SpawnDeadAlien(int theX, int theY, int theAnimationIndex, int theAlienType, bool facingRight)','bool Sexy::Board::HasAnyFish()','void Sexy::Board::Unk12()','void Sexy::Board::SpawnShot(int theX, int theY, int theType)','void Board::SpawnBubble(int theX, int theY)','void Sexy::Board::PlayChompSound(bool flag)','void Sexy::Board::PlaySlurpSound(bool isVoracious)','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']:add('WinFish/Board.cpp',sig)
 for file,sig in [('Shot.cpp','Sexy::Shot::Shot(int theX, int theY, int theType)'),('Shot.cpp','void Sexy::Shot::Update()'),('Shot.cpp','void Sexy::Shot::Remove()'),('BubbleMgr.cpp','Bubble::Bubble()'),('BubbleMgr.cpp','void BubbleMgr::SpawnBubble(int theX, int theY)'),('Food.cpp','void Sexy::Food::Remove()'),('Fish.cpp','void Sexy::Fish::Remove()'),('GameObject.cpp','void GameObject::UpdateCounters()'),('GameObject.cpp','bool Sexy::GameObject::CanDropCoin()')]:add('WinFish/'+file,sig)
 for sig in ['Sexy::Missle::Missle(int x, int y, GameObject* theTarget, int theType)','void Sexy::Missle::Update()','void Sexy::Missle::Remove()','void Sexy::Missle::OnFoodAte(GameObject* obj)','bool Sexy::Missle::IsTargetless()','void Sexy::Missle::UpdateAnimations()','bool Sexy::Missle::ChaseTarget()','bool Sexy::Missle::CheckCollision()','bool Sexy::Missle::Shot(int x, int y)']:add('WinFish/Missle.cpp',sig)
 for sig in ['Sexy::DeadAlien::DeadAlien(int theX, int theY, int theAlienType, int theAnimIndex, bool facingRight)','void Sexy::DeadAlien::Update()','void Sexy::DeadAlien::RemoveDeadAlien()','bool Sexy::DeadAlien::DeadAlienUnk01()']:add('WinFish/DeadAlien.cpp',sig)
 for sig in ['Bilaterus::Bilaterus(int theX, int theY)','void Bilaterus::Update()','void Sexy::Bilaterus::ChangeHead()','bool Sexy::Bilaterus::Shoot(int theX, int theY)','void Sexy::Bilaterus::Remove(bool flag)']:add('WinFish/Bilaterus.cpp',sig)
 for sig in ['Sexy::BilaterusHead::BilaterusHead(Bilaterus* theBilaterus,int theX, int theY, bool active)','void Sexy::BilaterusHead::UpdateHead()','void Sexy::BilaterusHead::DrawHead(Graphics* g, bool mirror)','void Sexy::BilaterusHead::UpdateAnimation()','bool Sexy::BilaterusHead::TakeHit(int theX, int theY)','bool Sexy::BilaterusHead::ShouldChaseTarget()','Sexy::GameObject* Sexy::BilaterusHead::FindNearestTarget()','void Sexy::BilaterusHead::ChaseTarget()','void Sexy::BilaterusHead::Die(bool flag)','void Sexy::BilaterusHead::BHUnk01()','void Sexy::BilaterusHead::CheckCollision()','void Sexy::BilaterusHead::OnFoodAte(GameObject* obj)']:add('WinFish/BilaterusHead.cpp',sig)
 for sig in ['Sexy::BilaterusBone::BilaterusBone(Bilaterus* theBilaterus, int theX, int theY, int theBoneId)','void Sexy::BilaterusBone::UpdateBone()','void Sexy::BilaterusBone::UpdateFollowPosAndVel()','void Sexy::BilaterusBone::CheckCollision()','void Sexy::BilaterusBone::OnFoodAte(GameObject* obj)']:add('WinFish/BilaterusBone.cpp',sig)
 for file,sig,newname in [
  ('Fish.cpp','void Fish::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveGuppy(bool aRemoveShadow)'),
  ('Fish.cpp','void Fish::Die(bool flag)','void Fish::DieFish(bool flag)'),
  ('Oscar.cpp','void Sexy::Oscar::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveOscar(bool aRemoveShadow)'),
  ('Ultra.cpp','void Sexy::Ultra::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveUltra(bool aRemoveShadow)'),
  ('Breeder.cpp','void Sexy::Breeder::RemoveFromGame(bool removeShadow)','void Fish::RemoveBreeder(bool removeShadow)'),
  ('Breeder.cpp','void Sexy::Breeder::Die(bool playDieSound)','void Fish::DieBreeder(bool playDieSound)'),
  ('Breeder.cpp','void Sexy::Breeder::DropCoin()','void Fish::DropBreeder()'),
  ('Oscar.cpp','GameObject* Sexy::Oscar::FindNearestFood()','GameObject* Fish::FindOscarFood()'),
  ('Ultra.cpp','Sexy::GameObject* Sexy::Ultra::FindNearestFood()','GameObject* Fish::FindUltraFood()'),
  ('Oscar.cpp','void Sexy::Oscar::CollideWithFood()','void Fish::CollideOscarFood()'),
  ('Ultra.cpp','void Sexy::Ultra::CollideWithFood()','void Fish::CollideUltraFood()'),
  ('Oscar.cpp','void Sexy::Oscar::OnFoodAte(GameObject* obj)','void Fish::OscarMeal(GameObject* obj)'),
  ('Ultra.cpp','void Sexy::Ultra::OnFoodAte(GameObject* obj)','void Fish::UltraMeal(GameObject* obj)')]:
  bodies.append(newname+extract(texts['WinFish/'+file],sig))
 for sig in ['void Sexy::GameObject::Unk02(bool flag)','bool Sexy::GameObject::IsHungryVisible()','void Sexy::GameObject::UpdateHungerStateIfWasHungry(bool wasHungry)']:add('WinFish/GameObject.cpp',sig)
 # Prego and hungry Gash branches, exact source blocks, with the same
 # local declaration context; other pet types deliberately excluded.
 pet=texts['WinFish/FishTypePet.cpp'];drop=extract(pet,'void Sexy::FishTypePet::DropCoin()')
 prego=extract(drop,'if (mFishTypePetType == PET_PREGO)')
 bodies.append('void Fish::DropPrego(){int anExoticFoodReqsInTank[8],anExoticFoodInTank[8];if(mApp->mBoard->mTank==5||mApp->mBoard->mPause)return;'+prego+'}')
 contact=extract(pet,'else if(mCoinDropT < mCoinDropTimer && !mApp->mBoard->mFishList->empty())')
 bodies.append('void Fish::GashContact()'+contact)
 add('WinFish/WinFishCommon.cpp','int Sexy::InterpolateInt(int startValue, int endValue, int currentProgress, int totalDuration, bool swap)')
 add('SexyAppFramework/Widget.cpp','void Widget::Move(int theNewX, int theNewY)')
 # Only non-Relax branch is in scope. Keep exact return from source and
 # explicitly fail if reference fixture tries entering Relax.
 chase=extract(texts['WinFish/WinFishApp.cpp'],'bool Sexy::WinFishApp::CanAlienChaseAnyFish()')
 assert chase.rstrip().endswith('return true;\\n}') or chase.rstrip().endswith('return true;\n}')
 bodies.append('bool App::CanAlienChaseAnyFish(){assert(!mRelaxMode);'+chase[chase.rfind('return true;'):])
 (out/'oracle.cpp').write_text(PRE+enum+'\n'.join(bodies)+DRIVER)
 cc=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle'],cwd=out,capture_output=True,text=True)
 (out/'compile.log').write_text(cc.stdout+cc.stderr)
 if cc.returncode:raise RuntimeError(cc.stderr)
 cs=cases();(out/'cases.json').write_text(json.dumps(cs))
 idmap={};cur=261
 for line in chunk.splitlines():
  item=line.strip().rstrip(',')
  if '=' in item:continue
  if item.endswith('_ID'):cur+=1;idmap[item[6:-3]]=cur
 (out/'sound-map.json').write_text(json.dumps(idmap))
 # Determine actual compiler evaluation order using a separate probe.
 (out/'order.cpp').write_text('#include <cstdio>\nint n=0;int f(){return ++n;}void g(int a,int b,int c){std::printf("%d%d%d",a,b,c);}int main(){g(f(),f(),f());}\n')
 subprocess.run([a.compiler,'-std=c++17','order.cpp','-o','order'],cwd=out,check=True)
 order={'321':'rtl','123':'ltr'}[subprocess.check_output([str(out/'order')],text=True)]
 with (out/'inputs.txt').open('w') as f:
  for i,c in enumerate(cs):
   data=[i,*[c[k] for k in ['action','source','vt','exotic','delay','paused','seed','globalSeed','kind','energy','cap','battle','other','x','y']]]
   f.write(' '.join(map(str,data))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-protection-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json'),order,*(['--shot-queue'] if a.shot_queue else [])],stdout=h,check=True,timeout=120)
 count=matched=seedN=globalN=eventsN=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;seedN+=len(x.get('seed',[]));globalN+=len(x.get('global',[]));eventsN+=len(x.get('events',[]));bad=[]
   def cmp(v,w,path):
    nonlocal err
    if isinstance(v,list):
     if not isinstance(w,list) or len(v)!=len(w):bad.append(path+' length');return
     for j,(a,b) in enumerate(zip(v,w)):cmp(a,b,path+':'+str(j))
    elif isinstance(v,(int,float)) and isinstance(w,(int,float)):
     if isinstance(v,int) and isinstance(w,int):
      if v!=w:bad.append(path)
     else:
      delta=abs(v-w);err=max(err,delta)
      if delta>1e-9:bad.append(path)
    elif v!=w:bad.append(path)
   for k in x:cmp(x[k],y.get(k),k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,seedDraws=seedN,globalDraws=globalN,events=eventsN,maxAbsoluteFloatError=err,compiler=a.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Native birth-rule branches and UpdateCounters, species RemoveFromGame/Die, targeted/reflected Missle Update, Oscar/Ultra capture, hungry Gash contact vs mapped Web actions. Fixed stationary prey and explicit ownership/OS/corpse projection; not full Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
