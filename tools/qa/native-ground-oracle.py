#!/usr/bin/env python3
"""Actual native ground Alien::Update/Shot and targeted Missle phases, plus native collision,
animation, removal and particle functions. Fixed stationary target fixtures;
native pointer-set order is deliberately fixed by contiguous allocation.
The Shot ctor's initial mShotType is explicitly zero (source reads it
before assignment). OS services and Board object ownership are mapped."""
import argparse,hashlib,json,pathlib,random,subprocess,math
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'WinFish/Shot.cpp': '9ef7024ba9565ff2e35bdb621c86fef7df39bf27918671075989c5629223e06d', 'WinFish/Food.cpp': '713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'WinFish/DeadAlien.cpp': '610448ce9b7c7cf6e283ff399f834a822c25179d83c3417a969b4fed756b1621', 'WinFish/DeadAlien.h': 'c7ad9ef9d1057ffdaa642b5b47ebbef535626f0ff0c2fb67d877023950be7d66', 'WinFish/WinFishCommon.cpp': 'd1c12e3b7fddd3d91e423391e273d47529e4ef693a700a11ba2cc8d9d9884696', 'WinFish/Missle.cpp': '7a6430df8fe3a8dced496031841542f34455acfd84c027ffbe7e55bf9fd7d208', 'WinFish/Missle.h': 'a833d8d21668ccc716d41af9ed2c873730e2d6ef06b1a0b1dadca171078ff75e', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

KEYS=['x','y','vx','vy','prev','health','age','spawn','hitFlash','turn','frame','swim','worldX','worldY','chaseDelay','movementState','movementChange','steerCounter','targetVX','targetVY','special','foundFood','speedMod','launchTimer','reload']
def cases():
 r=random.Random(261206);cs=[]
 def add(kind,frames,fish=(),cap=0,other=0,paused=False,weapon=2,shotEvery=0,offset=(80,80),projectile=None,**kw):
  state=dict(x=200.25,y=280.,vx=3,vy=0,prev=1,health=220 if kind==6 else 150,age=0,spawn=0,hitFlash=0,turn=0,frame=1,swim=0,worldX=200,worldY=280,chaseDelay=100,movementState=0,movementChange=20,steerCounter=40,targetVX=0,targetVY=0,special=0,foundFood=0,speedMod=3.5 if kind==6 else 1.2,launchTimer=0,reload=75)
  state.update(kw);cs.append(dict(kind=kind,seed=r.getrandbits(32),globalSeed=r.getrandbits(32),frames=frames,state=state,fish=list(fish),cap=cap,other=other,paused=paused,weapon=weapon,shotEvery=shotEvery,offset=list(offset),projectile=projectile))
 for kind in [5,6]:
  for i in range(72):
   x=r.choice([-10.25,0,200.25,490.75]);fs=[(20,95,0,i%3*50),(420,105,5,0),(310,200,10,0),(160,140,6,0)] if i%4 else []
   add(kind,240,fish=fs,x=x,worldX=int(x),vx=r.choice([-3,-1.6,0,1.6,3]),prev=r.choice([-1,1]),spawn=i%16,chaseDelay=i%101,movementState=i%10,swim=i%(80 if kind==6 else 20),hitFlash=i%11,turn=i%(39 if kind==6 else 19)-(19 if kind==6 else 9),movementChange=i%21,paused=i%11==0,launchTimer=[0,59,60,74,75][i%5],special=(i%41 if kind==6 else 0),other=[0,17,19,20][i%4],cap=i%31)
  for i in range(60):
   add(kind,180,fish=[(20,95,0,0),(450,105,10,0),(160,140,6,0)],health=[1,4,8,15,100,150,220][i%7],weapon=[2,3,7,12][i%4],shotEvery=[1,7,11,17][i%4],offset=(r.choice([10,59,60,80,100,101,159,161]),80),launchTimer=[0,59,75][i%3],cap=[0,27,29,30][i%4],other=[0,17,19,20][i%4],vx=r.choice([-3,0,3]),special=i%10)
 # Independent targeted projectile runs: fixed ground alien, stationary prey,
 # own-target impacts, reflected ordinary-alien collision, multiple species,
 # shield boundaries, shot bounds, no valid target, and off-tank removal.
 for energy in [0,1]:
  for i in range(160):
   tx=r.choice([40,150,300,460]);ty=r.choice([95,140,220,330]);big=i%3==0
   half=80 if big else 40
   mx=tx+half-40+r.choice([-160,-120,-40,-30,-20,-1,0,20,30,40,120,160])
   my=ty+half-40+r.choice([-160,-120,-40,-30,-20,0,20,30,40,120,160])
   # projected target id=0, extra stationary fish outside target contact.
   fs=[(tx,ty,6 if big else 0,0)] if big else [(tx,ty,0,0),(480,110,10,0)]
   a=dict(energy=energy,x=mx,y=my,vx=r.choice([-2.4,-1.8,-.6,0,.6,1.8,2.4]),vy=r.choice([-2.4,-1.8,-.2,0,.2,1.8,2.4]),shield=i%16,reflected=int(energy and i%4==0),valid=int(i%13!=0))
   add(5,100,fish=fs,x=200,y=280,worldX=200,worldY=280,health=150,projectile=a,shotEvery=[0,1,7,17][i%4],offset=(r.choice([10,11,39,40,41,69,70]),r.choice([10,11,40,69,70])),other=[0,17,19,20][i%4],cap=i%31,paused=i%19==0)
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
enum{GAMEMODE_VIRTUAL_TANK=1,COIN_DIAMOND=4,EXO_FOOD_PIZZA=3,EXO_FOOD_ICE_CREAM=4,EXO_FOOD_CHICKEN=5};
std::vector<int> sounds;std::vector<uint32_t> seedDraws,globalDraws;
using Event=std::array<int,4>;std::vector<Event> events;
struct TraceRand{MTRand rng;bool global;TraceRand(uint32_t seed,bool g=false):rng(seed),global(g){}uint32_t Next(){auto n=rng.Next();(global?globalDraws:seedDraws).push_back(n);return n;}};
TraceRand* globalRand=nullptr;int Rand(){return globalRand->Next();}
int gUnkInt03=0,gUnkInt07=0;
struct SoundInstance{int id;void SetVolume(double){}void AdjustPitch(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Board;struct GameObject;struct Alien;struct Shot;struct Food;struct Fish;struct DeadAlien;
struct WM{void AddWidget(GameObject*){}void BringToFront(GameObject*){}void RemoveWidget(GameObject*){}};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0,mUpdateCount=0;bool mRelaxMode=false,m0x882=true;
 SoundManager snd;SoundManager* mSoundManager=&snd;WM wm;WM* mWidgetManager=&wm;
 void SafeDeleteWidget(GameObject*);bool CanAlienChaseAnyFish();bool IsScreenSaver(){return false;}void SomeMusicPlayFunc(bool){}
};App* mApp;
struct Widget{int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mMouseVisible=false;void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);};
struct Missle;
struct Shadow{void Remove(){assert(false);}};
struct GameObject:Widget{
 int mType=-1,mVirtualTankId=-1,mCanBeEatenDelay=0,mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,id=0;
 bool mRemoved=false,mClip=false;Missle* mMisslePtr=nullptr;Shadow* mShadowPtr=nullptr;
 virtual void Remove(){assert(false);}virtual ~GameObject()=default;
 void MarkDirty(){}void UpdateCounters();bool CanDropCoin();void ShowInvisibility(){assert(false);}
 void UpdateCrosshairAnimation(){assert(false);}void RemoveHelper02(bool){assert(false);}
};
using GameObjectSet=std::set<GameObject*>;
struct Food:GameObject{int mCantEatTimer=0,mExoticFoodType=0,mFoodType=0;void Remove() override;};
struct Fish:GameObject{double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=1.6;int mSize=0;bool WadsworthActive(){return false;}void Remove() override;void RemoveFromGame(bool);void Die(bool);};
using Penta=Fish;using Grubber=Fish;using Oscar=Fish;using Ultra=Fish;using Gekko=Fish;using Breeder=Fish;
using FishTypePet=Fish;using OtherTypePet=Fish;
struct BilaterusHead:GameObject{double m0x1d8=100;int m0x1d0=0;void Die(bool){assert(false);}};
struct Bilaterus:GameObject{BilaterusHead* mActiveHead=nullptr;};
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
 bool mPause=false,m0x4ed=false,m0x4ec=false;int m0x500=0,m0x400=0,mAlienExpect=4,mDropFoodDelay=0,mGuppiesDeadCount=0;
 Alien* mCyraxPtr=nullptr;int mSoundPlayedTimerArray[64],m0x3e4=2;Message msg;Message* mMessageWidget=&msg;bool mMessageShown[128]={};
 GameObjectSet mGameObjectSet;std::vector<Food*> foods;std::vector<Food*>* mFoodList=&foods;
 std::vector<Fish*> fish,oscars,pentas,ultras,grubbers,gekkos,breeders,pets;
 std::vector<Fish*> *mFishList=&fish,*mOscarList=&oscars,*mPentaList=&pentas,*mUltraList=&ultras,*mGrubberList=&grubbers,*mGekkoList=&gekkos,*mBreederList=&breeders,*mFishTypePetList=&pets,*mOtherTypePetList=&pets;
 std::vector<Alien*> aliens;std::vector<Alien*>* mAlienList=&aliens;
 std::vector<Bilaterus*> bil;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<Missle*> missiles,ownedMissiles;std::vector<Missle*>* mMissleList1=&missiles;GameObject* mBoardOverlay2=nullptr;
 bool AliensInTank(){return !aliens.empty()||!bil.empty();}
 void PlayDieSound(int);void PlayPunchSound(int){assert(false);}
 void SpawnDeadFish(int,int,double,double,double,int,bool,Shadow*){}
 std::vector<Shot*> shots;std::vector<Shot*>* mShotList=&shots;std::vector<Shot*> ownedShots;
 BubbleMgr bm;BubbleMgr* mBubbleMgr=&bm;WM wm;WM* mWidgetManager=&wm;
 std::vector<DeadAlien*> bodies,ownedBodies;std::vector<DeadAlien*>* mDeadAlienList=&bodies;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 ~Board(){for(auto p:ownedShots)delete p;for(auto p:ownedBodies)delete p;for(auto p:ownedMissiles)delete p;}
 void AddGameObject(GameObject* p){if(auto s=dynamic_cast<Shot*>(p)){shots.push_back(s);ownedShots.push_back(s);}else if(auto d=dynamic_cast<DeadAlien*>(p)){bodies.push_back(d);ownedBodies.push_back(d);}else if(auto m=dynamic_cast<Missle*>(p)){missiles.push_back(m);ownedMissiles.push_back(m);}else assert(false);}
 void RemoveGameObjectFromLists(GameObject* p,bool){
  mGameObjectSet.erase(p);
  auto erase=[&](auto& xs){xs.erase(std::remove_if(xs.begin(),xs.end(),[&](auto x){return x==p;}),xs.end());};
  if(auto f=dynamic_cast<Food*>(p))events.push_back({1,f->id,0,0});
  else if(auto f=dynamic_cast<Fish*>(p))events.push_back({2,f->id,0,0});
  erase(foods);erase(fish);erase(oscars);erase(pentas);erase(ultras);erase(grubbers);erase(gekkos);erase(breeders);erase(aliens);erase(shots);erase(bodies);erase(missiles);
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
"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,frames,cap,other,paused,pc,kind,weapon,shotEvery,ox,oy,projectile;uint32_t seed,global;
 while(std::cin>>id>>seed>>global>>frames>>cap>>other>>paused>>kind>>weapon>>shotEvery>>ox>>oy>>projectile){
  TraceRand rng(seed),grng(global,true);globalRand=&grng;Board b;App app{&rng,&b};mApp=&app;
  Alien a;a.mType=TYPE_ALIEN;a.mWidth=a.mHeight=160;a.mAlienType=kind;b.m0x3e4=weapon;
  std::cin>>a.mXD>>a.mYD>>a.mVX>>a.mVY>>a.mPrevVX>>a.mHealth>>a.mUpdateCnt>>a.mSpawnAnimationTimer>>a.mHitFlashTimer>>a.mTurnAnimTimer>>a.mAnimIndex>>a.mSwimAnimTimer>>a.mX>>a.mY>>a.mChaseTargetDelay>>a.mMovementState>>a.mMovementChangeTimer>>a.m0x1d4>>a.mTargetVX>>a.mTargetVY>>a.mSpecialAnimTimer>>a.mGusFoundFood>>a.mSpeedMod>>a.mMissleLaunchTimer>>a.mMissleReloadTime;
  b.aliens.push_back(&a);
  std::cin>>pc;std::vector<Fish> fish(pc);
  for(int i=0;i<pc;i++){
   auto& f=fish[i];f.id=i;std::cin>>f.mX>>f.mY>>f.mType>>f.mCanBeEatenDelay;f.mXD=f.mX;f.mYD=f.mY;f.mWidth=f.mHeight=f.mType==TYPE_ULTRA?160:80;
   (f.mType==TYPE_GUPPY?b.fish:f.mType==TYPE_OSCAR?b.oscars:f.mType==TYPE_ULTRA?b.ultras:b.breeders).push_back(&f);b.mGameObjectSet.insert(&f);
  }
  for(int i=0;i<cap;i++){auto p=new Bubble();p->mX=p->mY=0;p->mType=0;p->mVY=2;b.bm.mBubbleList.push_back(p);}
  for(int i=0;i<other;i++){auto p=new Shot(0,0,1);b.AddGameObject(p);}
  rng.rng=MTRand(seed);grng.rng=MTRand(global);
  if(projectile){
   int energy,x,y,shield,reflected,valid;double vx,vy;std::cin>>energy>>x>>y>>vx>>vy>>shield>>reflected>>valid;
   b.SpawnMissle(x,y,&fish[0],energy);auto m=b.missiles.back();m->mVX=vx;m->mVY=vy;m->m0x17c=shield;m->m0x190=reflected;
   if(!valid)fish[0].mMisslePtr=nullptr;
  }
  for(int t=0;t<frames;t++){
   seedDraws.clear();globalDraws.clear();sounds.clear();events.clear();app.mUpdateCount=b.mUpdateCnt=t+1;b.mPause=paused;
   int shotReturn=-1;
   if(!paused&&shotEvery>0&&t%shotEvery==0){
    if(projectile){if(!b.missiles.empty()){auto m=b.missiles.front();shotReturn=m->Shot(int(m->mXD)+ox,int(m->mYD)+oy);}}
    else if(!a.mRemoved)shotReturn=a.Shot(int(a.mXD)+ox,int(a.mYD)+oy);
   }
   if(!projectile&&!a.mRemoved)a.Update();
   auto ms=b.missiles;for(auto m:ms)if(!m->mRemoved)m->Update();
   auto ds=b.bodies;for(auto d:ds)d->Update();
   auto ss=b.shots;for(size_t i=other;i<ss.size();i++)ss[i]->Update();
   std::cout<<"{\"case\":"<<id<<",\"tick\":"<<t+1<<",\"state\":["<<a.mXD<<','<<a.mYD<<','<<a.mVX<<','<<a.mVY<<','<<a.mPrevVX<<','<<a.mHealth<<','<<a.mUpdateCnt<<','<<a.mSpawnAnimationTimer<<','<<a.mHitFlashTimer<<','<<a.mTurnAnimTimer<<','<<a.mAnimIndex<<','<<a.mSwimAnimTimer<<','<<a.mX<<','<<a.mY<<','<<a.mChaseTargetDelay<<','<<a.mMovementState<<','<<a.mMovementChangeTimer<<','<<a.m0x1d4<<','<<a.mTargetVX<<','<<a.mTargetVY<<','<<a.mSpecialAnimTimer<<','<<a.mGusFoundFood<<','<<a.mSpeedMod<<','<<a.mMissleLaunchTimer<<','<<a.mMissleReloadTime<<"],\"removed\":"<<a.mRemoved<<",\"feedDelay\":"<<b.mDropFoodDelay<<",\"shotReturn\":"<<shotReturn<<",\"dead\":[";
   for(size_t i=0;i<b.bodies.size();i++){if(i)std::cout<<',';auto d=b.bodies[i];std::cout<<'['<<d->mXD<<','<<d->mYD<<','<<d->mX<<','<<d->mY<<','<<d->mVX<<','<<d->mVY<<','<<d->mTimer<<','<<d->mOpacity<<','<<d->mDeathAnimationIdx<<','<<d->mFacingRight<<']';}
   std::cout<<"],\"events\":[";for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';auto e=events[i];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
   std::cout<<"],\"missiles\":[";
   for(size_t i=0;i<b.missiles.size();i++){if(i)std::cout<<',';auto m=b.missiles[i];std::cout<<'['<<m->mXD<<','<<m->mYD<<','<<m->mVX<<','<<m->mVY<<','<<m->mX<<','<<m->mY<<','<<m->mUpdateCnt<<','<<m->m0x17c<<','<<m->m0x194<<','<<m->m0x1a0<<','<<m->m0x190<<','<<m->mMissleType<<','<<(m->mTarget?m->mTarget->id:-1)<<']';}
   std::cout<<"],\"shots\":[";
   for(size_t i=other;i<b.shots.size();i++){if(i>size_t(other))std::cout<<',';auto q=b.shots[i];std::cout<<'['<<q->mX<<','<<q->mY<<','<<q->m0x158<<','<<q->m0x168<<','<<q->mShotType<<']';}
   std::cout<<"],\"bubbles\":[";
   for(size_t i=cap;i<b.bm.mBubbleList.size();i++){if(i>size_t(cap))std::cout<<',';auto q=b.bm.mBubbleList[i];std::cout<<'['<<q->mType<<','<<q->mX<<','<<q->mY<<','<<q->mVY<<','<<q->mShakeOffset<<']';}
   auto arr=[](const auto& v){for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}};
   std::cout<<"],\"seed\":[";arr(seedDraws);std::cout<<"],\"global\":[";arr(globalDraws);std::cout<<"],\"sounds\":[";arr(sounds);std::cout<<"]}\n";
  }
 }
}
"""

def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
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
 for file,sig in [('Shot.cpp','Sexy::Shot::Shot(int theX, int theY, int theType)'),('Shot.cpp','void Sexy::Shot::Update()'),('Shot.cpp','void Sexy::Shot::Remove()'),('BubbleMgr.cpp','Bubble::Bubble()'),('BubbleMgr.cpp','void BubbleMgr::SpawnBubble(int theX, int theY)'),('Food.cpp','void Sexy::Food::Remove()'),('Fish.cpp','void Sexy::Fish::Remove()'),('Fish.cpp','void Fish::RemoveFromGame(bool aRemoveShadow)'),('Fish.cpp','void Fish::Die(bool flag)'),('GameObject.cpp','void GameObject::UpdateCounters()'),('GameObject.cpp','bool Sexy::GameObject::CanDropCoin()')]:add('WinFish/'+file,sig)
 for sig in ['Sexy::Missle::Missle(int x, int y, GameObject* theTarget, int theType)','void Sexy::Missle::Update()','void Sexy::Missle::Remove()','void Sexy::Missle::OnFoodAte(GameObject* obj)','bool Sexy::Missle::IsTargetless()','void Sexy::Missle::UpdateAnimations()','bool Sexy::Missle::ChaseTarget()','bool Sexy::Missle::CheckCollision()','bool Sexy::Missle::Shot(int x, int y)']:add('WinFish/Missle.cpp',sig)
 for sig in ['Sexy::DeadAlien::DeadAlien(int theX, int theY, int theAlienType, int theAnimIndex, bool facingRight)','void Sexy::DeadAlien::Update()','void Sexy::DeadAlien::RemoveDeadAlien()','bool Sexy::DeadAlien::DeadAlienUnk01()']:add('WinFish/DeadAlien.cpp',sig)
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
   q=c['projectile'];data=[i,c['seed'],c['globalSeed'],c['frames'],c['cap'],c['other'],int(c['paused']),c['kind'],c['weapon'],c['shotEvery'],*c['offset'],int(q is not None),*[c['state'][k] for k in KEYS],len(c['fish']),*[v for f in c['fish'] for v in f]]
   if q:data.extend(q[k] for k in ['energy','x','y','vx','vy','shield','reflected','valid'])
   f.write(' '.join(map(str,data))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-ground-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json'),order],stdout=h,check=True,timeout=120)
 count=matched=seedN=globalN=eventsN=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;seedN+=len(x['seed']);globalN+=len(x['global']);eventsN+=len(x['events']);bad=[]
   for k in x:
    if k=='state':
     for i,(v,w) in enumerate(zip(x[k],y[k])):
      if i in [0,1,2,3,4,5,18,19,22]:
       err=max(err,abs(v-w))
       if abs(v-w)>1e-9:bad.append(k+str(i))
      elif v!=w:bad.append(k+str(i))
    elif k in ('dead','missiles'):
     if len(x[k])!=len(y.get(k,[])):bad.append(k+' length')
     for u,v in zip(x[k],y[k]):
      for i,(av,bv) in enumerate(zip(u,v)):
       if i in ([0,1,4,5,7] if k=='dead' else [0,1,2,3]):
        err=max(err,abs(av-bv))
        if abs(av-bv)>1e-9:bad.append(k+str(i))
       elif av!=bv:bad.append(k+str(i))
    elif x[k]!=y.get(k):bad.append(k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,seedDraws=seedN,globalDraws=globalN,events=eventsN,maxAbsoluteFloatError=err,compiler=a.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Actual ground Alien::Update/Shot/FindObjectToShoot/Remove, Missle ctor/Update/ChaseTarget/CheckCollision/Shot/Remove, Board::SpawnMissle and supporting native functions vs actual Web Board phase methods. Stationary ordered prey, fixed particle occupancy, explicit mapped ownership/OS/dead-fish callbacks, non-Relax, zero-storage Shot convention. Not full native Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
